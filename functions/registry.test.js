// Ownership rules on the in-memory double. The same behaviour is checked against the real
// Firestore emulator by rules-test/registry.emulator.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, MAX_DEVICES, MAX_CALLS_PER_HOUR, sessionFrom } from './registry.js';
import { deliver } from './notify.js';
import { sha256hex } from './device-auth.js';
import { memoryDb } from './memory-db.js';
import { testDevice } from './device-fixture.js';

const NOW = { disabled: false, validSince: 10, createdAt: 10 };   // never revoked
function setup() {
  const mem = memoryDb();
  let clock = Date.parse('2026-12-25T00:00:00Z'), n = 0;
  const reg = createRegistry({ db: mem.db, project: 'demo-gchat', now: () => new Date(clock), newNonce: () => String(++n).padStart(22, 'n') });
  const sendList = async (uid, legacy = [], session = NOW) => (await reg.targets(uid, legacy, session)).map(t => t.token).sort();
  const join = async (d, uid, token, nonce = '', platform = 'web', authTime = 100) => reg.register(uid, authTime, await d.register(uid, token, nonce, platform));
  const leave = async (d, uid, nonce) => reg.release(await d.release(uid, nonce));
  return { ...mem, reg, sendList, join, leave, pass: ms => { clock += ms; } };
}

test('registering puts the token on that user\'s list only; repeating it writes nothing', async () => {
  const s = setup(), d = await testDevice();
  const a = await s.join(d, 'alice', 't1');
  assert.equal(a.status, 'ok');
  assert.deepEqual([await s.sendList('alice'), await s.sendList('bob')], [['t1'], []]);
  const before = s.docs.get(`privateUserData/alice/fcmTokens/${d.deviceId}`);
  const again = await s.join(d, 'alice', 't1', '');   // the answer to the first request was lost
  assert.deepEqual(again, { status: 'ok', nonce: a.nonce });
  assert.deepEqual(s.docs.get(`privateUserData/alice/fcmTokens/${d.deviceId}`), before);
});

test('a bad signature, a swapped key or a foreign device id is refused and writes nothing', async () => {
  const s = setup(), d = await testDevice(), e = await testDevice();
  const good = await d.register('alice', 't1');
  for (const bad of [{ ...good, token: 't2' }, { ...good, deviceId: e.deviceId }, { ...good, publicKey: e.publicKey }])
    await assert.rejects(s.reg.register('alice', 100, bad));
  await assert.rejects(s.reg.register('mallory', 100, good));   // signed for alice
  assert.equal(s.writes(), 0);
});

test('phone moves from A to B, and A\'s delayed sign-out changes nothing', async () => {
  const s = setup(), d = await testDevice();
  const a = await s.join(d, 'alice', 't1');
  const oldRelease = await d.release('alice', a.nonce);
  assert.equal((await s.join(d, 'bob', 't1', a.nonce)).status, 'ok');
  assert.equal((await s.reg.release(oldRelease)).status, 'stale');
  assert.deepEqual([await s.sendList('alice'), await s.sendList('bob')], [[], ['t1']]);
});

test('the other order: A\'s sign-out arrives first, B re-signs with the new nonce', async () => {
  const s = setup(), d = await testDevice();
  const a = await s.join(d, 'alice', 't1');
  assert.equal((await s.leave(d, 'alice', a.nonce)).status, 'ok');
  const c = await s.join(d, 'bob', 't1', a.nonce);
  assert.equal(c.status, 'conflict');
  assert.equal((await s.join(d, 'bob', 't1', c.nonce)).status, 'ok');
  assert.deepEqual([await s.sendList('alice'), await s.sendList('bob')], [[], ['t1']]);
});

test('an old registration cannot be replayed after sign-out', async () => {
  const s = setup(), d = await testDevice();
  const first = await d.register('alice', 't1');
  const a = await s.reg.register('alice', 100, first);
  await s.leave(d, 'alice', a.nonce);
  assert.equal((await s.reg.register('alice', 100, first)).status, 'conflict');
  assert.deepEqual(await s.sendList('alice'), []);
});

test('device A cannot release device B', async () => {
  const s = setup(), a = await testDevice(), b = await testDevice();
  await s.join(a, 'alice', 't1');
  const rb = await s.join(b, 'alice', 't2');
  const fromA = await a.release('alice', rb.nonce);
  await assert.rejects(s.reg.release({ ...fromA, deviceId: b.deviceId }), e => e.reason === 'deviceId');
  await assert.rejects(s.reg.release({ ...fromA, deviceId: b.deviceId, publicKey: b.publicKey }), e => e.reason === 'signature');
  assert.equal((await s.leave(await testDevice(), 'alice', rb.nonce)).status, 'ignored');
  assert.deepEqual(await s.sendList('alice'), ['t1', 't2']);
});

test('signing out one device leaves the user\'s other devices', async () => {
  const s = setup(), a = await testDevice(), b = await testDevice();
  const ra = await s.join(a, 'alice', 't1');
  await s.join(b, 'alice', 't2');
  await s.leave(a, 'alice', ra.nonce);
  assert.deepEqual(await s.sendList('alice'), ['t2']);
});

test('a new token replaces the old one on the same device', async () => {
  const s = setup(), d = await testDevice();
  const a = await s.join(d, 'alice', 't1');
  await s.join(d, 'alice', 't2', a.nonce);
  assert.deepEqual(await s.sendList('alice'), ['t2']);
  // the released old token is not sent from the old list either
  assert.deepEqual(await s.sendList('alice', ['t1']), ['t2']);
});

test('21st device is refused and nothing is deleted', async () => {
  const s = setup();
  for (let i = 0; i < MAX_DEVICES; i++) assert.equal((await s.join(await testDevice(), 'bob', 'b' + i)).status, 'ok');
  assert.equal((await s.join(await testDevice(), 'bob', 'extra')).status, 'limit');
  assert.equal((await s.sendList('bob')).length, MAX_DEVICES);
});

test('refused because of the limit: the previous account is still detached', async () => {
  const s = setup(), d = await testDevice();
  for (let i = 0; i < MAX_DEVICES; i++) await s.join(await testDevice(), 'bob', 'b' + i);
  const a = await s.join(d, 'alice', 't1');
  assert.equal((await s.join(d, 'bob', 't1', a.nonce)).status, 'limit');
  assert.deepEqual(await s.sendList('alice'), []);
});

test('two devices racing for the last slot: exactly one gets it', async () => {
  const s = setup();
  for (let i = 0; i < MAX_DEVICES - 1; i++) await s.join(await testDevice(), 'bob', 'b' + i);
  const [x, y] = [await testDevice(), await testDevice()];
  const res = await Promise.all([s.join(x, 'bob', 'x'), s.join(y, 'bob', 'y')]);
  assert.deepEqual(res.map(r => r.status).sort(), ['limit', 'ok']);
  assert.equal(s.docs.get('privateUserData/bob').activeDevices.length, MAX_DEVICES);
});

test('two devices racing for one token: exactly one gets it', async () => {
  const s = setup(), x = await testDevice(), y = await testDevice();
  const res = await Promise.all([s.join(x, 'alice', 'same'), s.join(y, 'bob', 'same')]);
  assert.deepEqual(res.map(r => r.status).sort(), ['ok', 'rotate']);
  assert.ok((await s.sendList('alice')).length + (await s.sendList('bob')).length <= 1);
});

test('storage wiped, same token: must rotate; the earlier account stops if the token was never public', async () => {
  const s = setup(), before = await testDevice(), after = await testDevice();
  await s.join(before, 'alice', 't1');
  assert.equal((await s.join(after, 'bob', 't1')).status, 'rotate');
  assert.deepEqual(await s.sendList('alice'), []);
  assert.equal((await s.join(after, 'bob', 't2')).status, 'ok');
});

test('a token that was readable in the old list cannot be used to cut its owner off', async () => {
  const s = setup(), owner = await testDevice(), thief = await testDevice();
  await s.db.doc('users/alice').set({ fcmTokens: ['t1'] });
  await s.join(owner, 'alice', 't1');
  assert.equal((await s.join(thief, 'mallory', 't1')).status, 'rotate');
  assert.deepEqual(await s.sendList('alice', ['t1']), ['t1']);
  assert.deepEqual(await s.sendList('mallory'), []);
});

test('a token still in another user\'s old list must be rotated', async () => {
  const s = setup(), d = await testDevice();
  await s.db.doc('users/alice').set({ fcmTokens: ['t1'] });
  assert.equal((await s.join(d, 'bob', 't1')).status, 'rotate');
});

test('old list: unclaimed tokens are still sent, claimed or repeated ones once or not at all', async () => {
  const s = setup(), d = await testDevice();
  await s.join(d, 'alice', 't1', '', 'android');
  const list = await s.reg.targets('alice', ['t1', 'old', 'old'], NOW);
  assert.deepEqual(list.map(t => [t.token, t.platform]).sort(), [['old', 'unknown'], ['t1', 'android']]);
});

test('password change, disabled account or unreadable session', async () => {
  const s = setup(), lost = await testDevice(), mine = await testDevice();
  await s.join(lost, 'alice', 'lost', '', 'web', 100);
  const m = await s.join(mine, 'alice', 'mine', '', 'web', 100);
  await s.join(mine, 'alice', 'mine', m.nonce, 'web', 300);   // signed in again after the change
  assert.deepEqual(await s.sendList('alice', ['lost'], { disabled: false, validSince: 200 }), ['mine']);
  assert.deepEqual(await s.sendList('alice', ['old'], { disabled: true, validSince: 0 }), []);
  assert.deepEqual(await s.sendList('alice', ['old', 'mine'], null), []);
});

test('without a positive whole validSince nothing is sent: neither registered devices nor the old list', async () => {
  const s = setup(), d = await testDevice();
  await s.join(d, 'alice', 'mine', '', 'web', 100);
  const send = over => s.sendList('alice', ['old'], { disabled: false, validSince: 50, createdAt: 50, ...over });
  assert.deepEqual(await send({}), ['mine', 'old']);
  for (const bad of [undefined, null, NaN, Infinity, -Infinity, 0, -5, 50.5, '50', '', true, false, [], [50], {}, 2 ** 53])
    assert.deepEqual(await send({ validSince: bad }), [], 'validSince ' + String(bad));
  for (const disabled of [true, undefined, null, 0, 'false'])
    assert.deepEqual(await send({ disabled }), [], 'disabled ' + String(disabled));
  for (const session of [null, undefined, {}]) assert.deepEqual(await s.reg.targets('alice', ['old'], session), []);
});

test('a record whose authTime is missing or invalid is never sent', async () => {
  const s = setup(), d = await testDevice();
  await s.join(d, 'alice', 'mine', '', 'web', 100);
  const ref = s.db.doc(`privateUserData/alice/fcmTokens/${d.deviceId}`), good = (await ref.get()).data();
  for (const bad of [undefined, null, NaN, Infinity, 0, -1, 100.5, '100', true, [100], {}]) {
    await ref.set({ ...good, authTime: bad });
    assert.deepEqual(await s.sendList('alice', [], { disabled: false, validSince: 50 }), [], 'authTime ' + String(bad));
  }
  for (const [authTime, sent] of [[49, []], [50, ['mine']], [51, ['mine']]]) {
    await ref.set({ ...good, authTime });
    assert.deepEqual(await s.sendList('alice', [], { disabled: false, validSince: 50 }), sent, 'authTime ' + authTime);
  }
});

test('dead token removal is exact, and the device can come back', async () => {
  const s = setup(), d = await testDevice();
  const a = await s.join(d, 'alice', 't2');
  assert.equal(await s.reg.removeDead('alice', d.deviceId, sha256hex('older')), false);
  assert.equal(await s.reg.removeDead('alice', d.deviceId, sha256hex('t2')), true);
  assert.deepEqual(await s.sendList('alice'), []);
  const c = await s.join(d, 'alice', 't2', a.nonce);
  assert.equal(c.status, 'conflict');
  assert.equal((await s.join(d, 'alice', 't2', c.nonce)).status, 'ok');
  assert.deepEqual(await s.sendList('alice'), ['t2']);
});

test('30 identical registrations do not use up the changes: a new token is still accepted', async () => {
  const s = setup(), d = await testDevice();
  let nonce = (await s.join(d, 'alice', 't1')).nonce;
  for (let i = 0; i < 30; i++) assert.equal((await s.join(d, 'alice', 't1', nonce)).status, 'ok');
  assert.equal(s.docs.get('fcmRate/alice').count, 1);
  assert.equal((await s.join(d, 'alice', 't2', nonce)).status, 'ok');
  assert.deepEqual(await s.sendList('alice'), ['t2']);
});

test('30 changes an hour; repeats still answer, and nothing changes once the limit is hit', async () => {
  const s = setup(), d = await testDevice();
  let nonce = '';
  for (let i = 0; i < 30; i++) ({ nonce } = await s.join(d, 'alice', 't' + i, nonce));
  assert.equal((await s.join(d, 'alice', 'one-more', nonce)).status, 'rate');
  assert.equal((await s.join(d, 'alice', 't29', nonce, 'web', 200)).status, 'rate');   // a newer sign-in is a change too
  assert.equal((await s.join(d, 'alice', 't29', nonce)).status, 'ok');
  assert.deepEqual(await s.sendList('alice'), ['t29']);
  s.pass(3600_001);
  assert.equal((await s.join(d, 'alice', 'one-more', nonce)).status, 'ok');
});

test('every signed request counts towards a ceiling, then nothing more is written', async () => {
  const s = setup(), d = await testDevice();
  const first = await d.register('alice', 't1');
  await s.reg.register('alice', 100, first);
  for (let i = 1; i < MAX_CALLS_PER_HOUR; i++) assert.equal((await s.reg.register('alice', 100, first)).status, 'ok');
  const writes = s.writes();
  assert.equal((await s.reg.register('alice', 100, first)).status, 'rate');
  assert.equal(s.writes(), writes);
  s.pass(3600_001);
  assert.equal((await s.reg.register('alice', 100, first)).status, 'ok');
});

test('parallel changes cannot pass the limit', async () => {
  const s = setup();
  await s.db.doc('fcmRate/alice').set({ windowStart: Date.parse('2026-12-25T00:00:00Z'), count: 29, calls: 29 });
  const res = await Promise.all([1, 2, 3].map(async i => s.join(await testDevice(), 'alice', 'p' + i)));
  assert.deepEqual(res.map(r => r.status).sort(), ['ok', 'rate', 'rate']);
  assert.equal((await s.sendList('alice')).length, 1);
});

test('old-list tokens are used only while Auth proves no session was revoked', async () => {
  const s = setup(), created = 1000;
  const old = over => s.sendList('alice', ['old'], { disabled: false, validSince: created, createdAt: created, ...over });
  assert.deepEqual(await old({}), ['old']);                              // new account: both set at sign-up
  assert.deepEqual(await old({ validSince: created - 1 }), ['old']);
  for (const later of [1, 2, 59, 60, 61, 86400])                         // changed or reset, also in the first minute
    assert.deepEqual(await old({ validSince: created + later }), [], 'changed after ' + later);
  for (const bad of [undefined, null, NaN, Infinity, 0, -5, 999.5, '1000', true, {}]) {
    assert.deepEqual(await old({ validSince: bad }), [], 'validSince ' + String(bad));
    assert.deepEqual(await old({ createdAt: bad }), [], 'createdAt ' + String(bad));
  }
  for (const disabled of [true, undefined, null, 0, 'false'])
    assert.deepEqual(await old({ disabled }), [], 'disabled ' + String(disabled));
  assert.deepEqual(await s.sendList('alice', ['old'], null), []);
});

test('sessionFrom: missing or malformed Auth values never allow the old list', async () => {
  const s = setup(), at = new Date('2026-01-01T00:00:00Z').toUTCString();
  const list = async user => s.sendList('alice', ['old'], sessionFrom(user));
  const user = (over = {}, metadata = { creationTime: at }) => ({ disabled: false, tokensValidAfterTime: at, metadata, ...over });
  assert.deepEqual(await list(user()), ['old']);
  assert.deepEqual(await list(user({ tokensValidAfterTime: new Date('2026-01-01T00:00:30Z').toUTCString() })), []);
  for (const bad of [undefined, null, '', 'soon', 'Invalid Date', '2026', '1', 0, 1767225600000, new Date()]) {
    assert.deepEqual(await list(user({ tokensValidAfterTime: bad })), [], 'validSince ' + String(bad));
    assert.deepEqual(await list(user({}, { creationTime: bad })), [], 'creationTime ' + String(bad));
  }
  assert.deepEqual(await list(user({}, null)), []);
  assert.deepEqual(await list(user({}, {})), []);
  assert.deepEqual(await list(user({ disabled: undefined })), []);
});

test('after a password change a re-registered device is served and the old list is not', async () => {
  const s = setup(), d = await testDevice(), session = { disabled: false, validSince: 500, createdAt: 10 };
  const a = await s.join(d, 'alice', 'mine', '', 'web', 100);
  assert.deepEqual(await s.sendList('alice', ['old', 'mine'], session), []);
  await s.join(d, 'alice', 'mine', a.nonce, 'web', 600);
  assert.deepEqual(await s.sendList('alice', ['old', 'mine'], session), ['mine']);
});

test('the old list is never written by the registry', async () => {
  const s = setup(), d = await testDevice();
  await s.db.doc('users/alice').set({ fcmTokens: ['t1', 'other'] });
  const a = await s.join(d, 'alice', 't1');
  await s.leave(d, 'alice', a.nonce);
  assert.deepEqual(s.docs.get('users/alice'), { fcmTokens: ['t1', 'other'] });
});

test('two devices of one account detached together leave no ghost slot', async () => {
  const s = setup(), d = await testDevice(), e = await testDevice();
  const a = await s.join(d, 'alice', 't1');
  await s.join(e, 'alice', 't2');
  assert.equal((await s.join(d, 'bob', 't2', a.nonce)).status, 'rotate');   // t2 belongs to e, never public
  assert.deepEqual(s.docs.get('privateUserData/alice').activeDevices, []);
  assert.deepEqual(await s.sendList('alice'), []);
});

test('junk release requests are refused before any database read', async () => {
  const reg = createRegistry({ db: { doc: () => ({}), runTransaction: () => assert.fail('database touched') }, project: 'demo-gchat' });
  const d = await testDevice(), e = await testDevice();
  const good = await d.release('alice', '');
  for (const bad of [{}, { ...good, uid: 'bob' }, { ...good, publicKey: e.publicKey }, { ...good, signature: 'A'.repeat(86) }])
    await assert.rejects(reg.release(bad), err => !!err.reason);
});

test('through the real registry, an old-list token gets a generic push and only the web record gets details', async () => {
  const s = setup(), d = await testDevice(), sent = [];
  await s.join(d, 'alice', 'web-token');
  await deliver({ registry: s.reg, uid: 'alice', legacy: ['old-token', 'web-token'], session: NOW,
    senderName: 'Bob', msg: { type: 'text', text: 'secret', senderId: 'bob' }, chatId: 'alice_bob', removeLegacy: async () => {},
    send: async m => { sent.push(m); return { responses: m.tokens.map(() => ({ success: true })), successCount: m.tokens.length, failureCount: 0 }; } });
  assert.deepEqual(sent.map(m => [m.tokens, m.data.body]), [[['web-token'], 'secret'], [['old-token'], 'رسالة جديدة']]);
});
