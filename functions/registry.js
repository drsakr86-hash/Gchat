// Who receives a user's notifications. Every change to ownership happens in one transaction.
// `db` is injected, so this runs against the emulator, the real database or the test double.
//
//   privateUserData/{uid}                      {activeDevices: [deviceId]}
//   privateUserData/{uid}/fcmTokens/{deviceId} {token, tokenHash, platform, authTime, ...}   (the send list)
//   fcmDevices/{deviceId}                      {publicKey, uid, tokenHash, platform, nonce}  (never deleted)
//   fcmTokenOwners/{sha256(token)}             {deviceId, uid}
//   fcmRate/{uid}                              {windowStart, count: changes, calls: all signed requests}
import { randomBytes } from 'node:crypto';
import { parse, keyMatchesDevice, signatureValid, registerPayload, releasePayload, sha256hex, BadRequest } from './device-auth.js';

export const MAX_DEVICES = 20;
export const MAX_REGISTRATIONS_PER_HOUR = 30;   // requests that change the registry
export const MAX_CALLS_PER_HOUR = 300;          // every signed request, repeats and refusals included
const HOUR = 3600_000;

// Whole seconds from one of the Admin SDK's date strings: null if absent, NaN if anything else.
const seconds = v => v === undefined || v === null ? null
  : typeof v === 'string' && new Date(v).toUTCString() === v ? Date.parse(v) / 1000 : NaN;

// What Firebase Auth says about an account, from an Admin SDK UserRecord.
export const sessionFrom = user => ({
  disabled: user.disabled,
  validSince: seconds(user.tokensValidAfterTime),
  createdAt: seconds(user.metadata && user.metadata.creationTime)
});

// True only when Auth shows that no session was revoked after the account was created: both times
// are there, and the revocation time (set at sign-up, moved by a password change or reset) is not
// later than the creation time. Anything missing, invalid or later means false.
// Limit: both are whole seconds, so a change within the second of sign-up cannot be seen.
const validTime = v => Number.isSafeInteger(v) && v > 0;   // never compare anything else
const usable = s => !!s && s.disabled === false && validTime(s.validSince);
const neverRevoked = s => validTime(s.createdAt) && s.validSince <= s.createdAt;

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

  // uid and authTime come from the verified ID token, never from the request body.
  async function register(uid, authTime, data) {
    const r = parse(data, ['deviceId', 'publicKey', 'nonce', 'token', 'platform', 'signature']);
    if (!keyMatchesDevice(r.publicKey, r.deviceId)) throw new BadRequest('deviceId');
    const tokenHash = sha256hex(r.token);
    // The device id is the hash of this key, so the key in the request is the device's key.
    const payload = registerPayload({ project, deviceId: r.deviceId, nonce: r.nonce, uid, tokenHash, platform: r.platform });
    if (!signatureValid(r.publicKey, payload, r.signature)) throw new BadRequest('signature');

    const run = () => db.runTransaction(async tx => {
      const id = r.deviceId;
      // Counted in the same transaction as the change itself, so parallel requests cannot pass the limit.
      const rateRef = db.doc(`fcmRate/${uid}`), rateSnap = await tx.get(rateRef), t = now().getTime();
      const rate = rateSnap.exists && t - rateSnap.data().windowStart < HOUR ? rateSnap.data() : { windowStart: t, count: 0, calls: 0 };
      if ((rate.calls || 0) >= MAX_CALLS_PER_HOUR) return { status: 'rate' };
      const full = rate.count >= MAX_REGISTRATIONS_PER_HOUR;
      // Called once on every way out, after all reads.
      const spend = changed => tx.set(rateRef, { windowStart: rate.windowStart, count: rate.count + (changed ? 1 : 0), calls: (rate.calls || 0) + 1 });
      const tooMany = () => { spend(false); return { status: 'rate' }; };
      const [devSnap, owner, legacy, mine] = [
        await tx.get(deviceRef(id)), await tx.get(ownerRef(tokenHash)),
        await tx.get(db.collection('users').where('fcmTokens', 'array-contains', r.token)), await tx.get(userRef(uid))];
      const dev = devSnap.exists ? devSnap.data() : null;
      const nonceNow = dev ? dev.nonce : '';

      // Nothing to change (also a repeated request): only the call is counted, not a change.
      if (dev && dev.uid === uid && dev.tokenHash === tokenHash && dev.platform === r.platform) {
        const rec = await tx.get(recordRef(uid, id));
        if (rec.exists) {
          const newer = authTime > rec.data().authTime;
          if (newer && full) return tooMany();
          if (newer) tx.update(recordRef(uid, id), { authTime, updatedAt: now() });
          spend(newer);
          return { status: 'ok', nonce: nonceNow };
        }
      }
      if (r.nonce !== nonceNow) { spend(false); return { status: 'conflict', nonce: nonceNow }; }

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
      const writes = !refusal || !!prevUser || !!other;
      if (writes && full) return tooMany();
      spend(writes);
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
  // that no registered device has claimed. `session` = {disabled, validSince, createdAt} from
  // sessionFrom(). Nothing at all is sent unless it was read, the account is enabled and validSince
  // is a positive whole number.
  async function targets(uid, legacyTokens, session) {
    if (!usable(session)) return [];
    const out = new Map();
    const records = await db.collection(`privateUserData/${uid}/fcmTokens`).get();
    for (const d of records.docs) {
      const x = d.data();
      if (validTime(x.authTime) && x.authTime >= session.validSince)
        out.set(x.token, { token: x.token, platform: x.platform, deviceId: d.id, tokenHash: x.tokenHash });
    }
    const old = [...new Set(legacyTokens || [])].filter(t => typeof t === 'string' && t && !out.has(t));
    // Old-list tokens carry no sign-in time, so none of them can be told apart after a password change:
    // they are used only while Auth proves that no session was ever revoked.
    if (old.length && neverRevoked(session)) {
      const owners = await db.getAll(...old.map(t => ownerRef(sha256hex(t))));
      old.forEach((t, i) => { if (!owners[i].exists) out.set(t, { token: t, platform: 'unknown' }); });
    }
    return [...out.values()].slice(0, 500);
  }

  return { register, release, removeDead, targets };
}
