// Who receives a user's notifications. Every change to ownership happens in one transaction.
// `db` is injected, so this runs against the emulator, the real database or the test double.
//
//   privateUserData/{uid}                      {activeDevices: [deviceId]}
//   privateUserData/{uid}/fcmTokens/{deviceId} {token, tokenHash, platform, authTime, ...}   (the send list)
//   fcmDevices/{deviceId}                      {publicKey, uid, tokenHash, platform, nonce}  (never deleted)
//   fcmTokenOwners/{sha256(token)}             {deviceId, uid}
//   fcmRate/{uid}                              {windowStart, count}
import { randomBytes } from 'node:crypto';
import { parse, keyMatchesDevice, signatureValid, registerPayload, releasePayload, sha256hex, BadRequest } from './device-auth.js';

export const MAX_DEVICES = 20;
export const MAX_REGISTRATIONS_PER_HOUR = 30;
const HOUR = 3600_000;

export function createRegistry({ db, project, now = () => new Date(), newNonce = () => randomBytes(16).toString('base64url') }) {
  const userRef = uid => db.doc(`privateUserData/${uid}`);
  const recordRef = (uid, id) => db.doc(`privateUserData/${uid}/fcmTokens/${id}`);
  const deviceRef = id => db.doc(`fcmDevices/${id}`);
  const ownerRef = hash => db.doc(`fcmTokenOwners/${hash}`);
  const activeOf = snap => (snap && snap.exists && snap.data().activeDevices) || [];

  // Takes a device off its user's send list and changes its nonce. All reads must already be done.
  function detach(tx, { id, dev, userSnap, ownerSnap }) {
    const nonce = newNonce();
    if (dev.uid) {
      tx.delete(recordRef(dev.uid, id));
      tx.set(userRef(dev.uid), { activeDevices: activeOf(userSnap).filter(x => x !== id) });
    }
    if (ownerSnap && ownerSnap.exists && ownerSnap.data().deviceId === id)
      tx.set(ownerRef(dev.tokenHash), { deviceId: id, uid: null, updatedAt: now() });
    tx.set(deviceRef(id), { ...dev, uid: null, tokenHash: null, nonce, updatedAt: now() });
    return nonce;
  }

  async function takeRateSlot(uid) {
    const ref = db.doc(`fcmRate/${uid}`);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref), t = now().getTime();
      const cur = snap.exists && t - snap.data().windowStart < HOUR ? snap.data() : { windowStart: t, count: 0 };
      if (cur.count >= MAX_REGISTRATIONS_PER_HOUR) return false;
      tx.set(ref, { windowStart: cur.windowStart, count: cur.count + 1 });
      return true;
    });
  }

  // uid and authTime come from the verified ID token, never from the request body.
  async function register(uid, authTime, data) {
    const r = parse(data, ['deviceId', 'publicKey', 'nonce', 'token', 'platform', 'signature']);
    if (!keyMatchesDevice(r.publicKey, r.deviceId)) throw new BadRequest('deviceId');
    const tokenHash = sha256hex(r.token);
    // The device id is the hash of this key, so the key in the request is the device's key.
    const payload = registerPayload({ project, deviceId: r.deviceId, nonce: r.nonce, uid, tokenHash, platform: r.platform });
    if (!signatureValid(r.publicKey, payload, r.signature)) throw new BadRequest('signature');
    if (!(await takeRateSlot(uid))) return { status: 'rate' };

    const run = () => db.runTransaction(async tx => {
      const id = r.deviceId;
      const [devSnap, owner, legacy, mine] = [
        await tx.get(deviceRef(id)), await tx.get(ownerRef(tokenHash)),
        await tx.get(db.collection('users').where('fcmTokens', 'array-contains', r.token)), await tx.get(userRef(uid))];
      const dev = devSnap.exists ? devSnap.data() : null;
      const nonceNow = dev ? dev.nonce : '';

      // Nothing to change: answer without writing (also the answer to a repeated request).
      if (dev && dev.uid === uid && dev.tokenHash === tokenHash && dev.platform === r.platform) {
        const rec = await tx.get(recordRef(uid, id));
        if (rec.exists) {
          if (authTime > rec.data().authTime) tx.update(recordRef(uid, id), { authTime, updatedAt: now() });
          return { status: 'ok', nonce: nonceNow };
        }
      }
      if (r.nonce !== nonceNow) return { status: 'conflict', nonce: nonceNow };

      const inLegacy = legacy.docs.length > 0;
      const foreignLegacy = legacy.docs.some(d => d.id !== uid);
      const foreignDevice = owner.exists && owner.data().deviceId !== id;
      const active = activeOf(mine);
      const refusal = foreignDevice || foreignLegacy ? 'rotate'
        : !active.includes(id) && active.length >= MAX_DEVICES ? 'limit' : null;

      // ── remaining reads ──
      const prevUid = dev && dev.uid;
      const prevUser = prevUid && prevUid !== uid ? await tx.get(userRef(prevUid)) : null;
      const oldOwner = dev && dev.tokenHash ? await tx.get(ownerRef(dev.tokenHash)) : null;
      let other = null;
      // The token was never exposed in the old public list, so presenting it shows possession of
      // the phone: stop sending it to the account that registered it before.
      if (refusal === 'rotate' && foreignDevice && !inLegacy && owner.data().uid && owner.data().uid !== uid) {
        const otherId = owner.data().deviceId, snap = await tx.get(deviceRef(otherId));
        if (snap.exists && snap.data().uid === owner.data().uid && snap.data().tokenHash === tokenHash)
          other = { id: otherId, dev: snap.data(), userSnap: await tx.get(userRef(snap.data().uid)), ownerSnap: owner };
      }

      // ── writes ──
      if (refusal) {
        // A refused request must still not leave the previous account attached to this device.
        let nonce = nonceNow;
        if (prevUser) nonce = detach(tx, { id, dev, userSnap: prevUser, ownerSnap: oldOwner });
        // Both devices may belong to the same account: the second write must not bring the first back.
        if (other && prevUser && other.dev.uid === prevUid) {
          const activeDevices = activeOf(prevUser).filter(x => x !== id);
          other.userSnap = { exists: true, data: () => ({ activeDevices }) };
        }
        if (other) detach(tx, other);
        return { status: refusal, nonce };
      }
      const nonce = newNonce();
      if (prevUser) {
        tx.delete(recordRef(prevUid, id));
        tx.set(userRef(prevUid), { activeDevices: activeOf(prevUser).filter(x => x !== id) });
      }
      if (oldOwner && oldOwner.exists && dev.tokenHash !== tokenHash && oldOwner.data().deviceId === id)
        tx.set(ownerRef(dev.tokenHash), { deviceId: id, uid: null, updatedAt: now() });
      // `create` fails if someone else claimed the token meanwhile; the transaction is then run again.
      const claim = { deviceId: id, uid, updatedAt: now() };
      if (owner.exists) tx.set(ownerRef(tokenHash), claim); else tx.create(ownerRef(tokenHash), claim);
      const device = { publicKey: r.publicKey, uid, tokenHash, platform: r.platform, nonce, updatedAt: now() };
      if (dev) tx.set(deviceRef(id), device); else tx.create(deviceRef(id), device);
      tx.set(recordRef(uid, id), { token: r.token, tokenHash, platform: r.platform, authTime, updatedAt: now() });
      tx.set(userRef(uid), { activeDevices: active.includes(id) ? active : [...active, id] });
      return { status: 'ok', nonce };
    });

    try {
      return await run();
    } catch (e) {
      if (e.code !== 6) throw e;   // 6 = ALREADY_EXISTS
      return run();
    }
  }

  // No sign-in needed (an offline sign-out is delivered later): the device signature is the proof.
  async function release(data) {
    const r = parse(data, ['deviceId', 'publicKey', 'uid', 'nonce', 'signature']);
    // The device id is the hash of the key, so junk is refused here without a single database read.
    if (!keyMatchesDevice(r.publicKey, r.deviceId)) throw new BadRequest('deviceId');
    if (!signatureValid(r.publicKey, releasePayload({ project, ...r }), r.signature)) throw new BadRequest('signature');
    return db.runTransaction(async tx => {
      const devSnap = await tx.get(deviceRef(r.deviceId));
      if (!devSnap.exists) return { status: 'ignored' };   // never creates anything
      const dev = devSnap.data();
      if (dev.uid !== r.uid) return { status: 'stale', nonce: dev.nonce };   // someone else is signed in there now
      if (dev.nonce !== r.nonce) return { status: 'conflict', nonce: dev.nonce };
      const userSnap = await tx.get(userRef(dev.uid));
      const ownerSnap = dev.tokenHash ? await tx.get(ownerRef(dev.tokenHash)) : null;
      return { status: 'ok', nonce: detach(tx, { id: r.deviceId, dev, userSnap, ownerSnap }) };
    });
  }

  // Firebase said the token is gone. Only removes it if the device still holds that same token.
  async function removeDead(uid, deviceId, tokenHash) {
    return db.runTransaction(async tx => {
      const rec = await tx.get(recordRef(uid, deviceId));
      if (!rec.exists || rec.data().tokenHash !== tokenHash) return false;
      const dev = await tx.get(deviceRef(deviceId)), mine = await tx.get(userRef(uid)), owner = await tx.get(ownerRef(tokenHash));
      tx.delete(recordRef(uid, deviceId));
      tx.set(userRef(uid), { activeDevices: activeOf(mine).filter(x => x !== deviceId) });
      if (owner.exists && owner.data().deviceId === deviceId) tx.set(ownerRef(tokenHash), { deviceId, uid: null, updatedAt: now() });
      // Forget the token on the device too, so the next registration is not answered "already done".
      if (dev.exists && dev.data().uid === uid && dev.data().tokenHash === tokenHash)
        tx.set(deviceRef(deviceId), { ...dev.data(), tokenHash: null, nonce: newNonce(), updatedAt: now() });
      return true;
    });
  }

  // The tokens to send to one user: the new private records first, then old-list tokens
  // that no registered device has claimed. `session` = {disabled, validSince} from Firebase Auth,
  // or null if it could not be read (then the new records are skipped rather than trusted).
  async function targets(uid, legacyTokens, session) {
    const out = new Map();
    if (session && !session.disabled) {
      const records = await db.collection(`privateUserData/${uid}/fcmTokens`).get();
      for (const d of records.docs) {
        const x = d.data();
        if (x.authTime >= session.validSince) out.set(x.token, { token: x.token, platform: x.platform, deviceId: d.id, tokenHash: x.tokenHash });
      }
    }
    const old = [...new Set(legacyTokens || [])].filter(t => typeof t === 'string' && t && !out.has(t));
    if (old.length && !(session && session.disabled)) {
      const owners = await db.getAll(...old.map(t => ownerRef(sha256hex(t))));
      old.forEach((t, i) => { if (!owners[i].exists) out.set(t, { token: t, platform: 'unknown' }); });
    }
    return [...out.values()].slice(0, 500);
  }

  return { register, release, removeDead, targets };
}
