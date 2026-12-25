// The registry against the real Firestore emulator: transactions, concurrency and queries.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createRegistry, MAX_DEVICES, MAX_CALLS_PER_HOUR } from '../functions/registry.js';
import { testDevice } from '../functions/device-fixture.js';

const PROJECT = 'demo-gchat-registry';   // its own project: the rules tests clear theirs
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
const db = getFirestore(initializeApp({ projectId: PROJECT }));
const reg = createRegistry({ db, project: PROJECT });
const NOW = { disabled: false, validSince: 10, createdAt: 10 };
const list = async uid => (await reg.targets(uid, [], NOW)).map(t => t.token).sort();
const join = async (d, uid, token, nonce = '') => reg.register(uid, 100, await d.register(uid, token, nonce));
const device = () => testDevice(PROJECT);

beforeEach(async () => {
  const r = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  assert.ok(r.ok);
});

test('register, move to another account, late release from the first', async () => {
  const d = await device();
  const a = await join(d, 'alice', 't1');
  assert.equal(a.status, 'ok');
  const old = await d.release('alice', a.nonce);
  assert.equal((await join(d, 'bob', 't1', a.nonce)).status, 'ok');
  assert.equal((await reg.release(old)).status, 'stale');
  assert.deepEqual([await list('alice'), await list('bob')], [[], ['t1']]);
});

test('release detaches; the legacy query finds tokens in other users', async () => {
  const d = await device(), e = await device();
  const a = await join(d, 'alice', 't1');
  assert.equal((await reg.release(await d.release('alice', a.nonce))).status, 'ok');
  assert.deepEqual(await list('alice'), []);
  await db.doc('users/carol').set({ fcmTokens: ['legacy'] });
  assert.equal((await join(e, 'bob', 'legacy')).status, 'rotate');
});

test('concurrent: one token, two devices, one winner', async () => {
  for (let i = 0; i < 5; i++) {
    const x = await device(), y = await device();
    const res = await Promise.all([join(x, 'alice', 'same' + i), join(y, 'bob', 'same' + i)]);
    assert.equal(res.filter(r => r.status === 'ok').length, 1, JSON.stringify(res.map(r => r.status)));
    assert.ok([...(await list('alice')), ...(await list('bob'))].filter(t => t === 'same' + i).length <= 1);
  }
});

test('concurrent: the 20th slot goes to one device', async () => {
  for (let i = 0; i < MAX_DEVICES - 1; i++) await join(await device(), 'bob', 'b' + i);
  const x = await device(), y = await device(), z = await device();
  const res = await Promise.all([join(x, 'bob', 'x'), join(y, 'bob', 'y'), join(z, 'bob', 'z')]);
  assert.equal(res.filter(r => r.status === 'ok').length, 1);
  assert.equal((await db.doc('privateUserData/bob').get()).get('activeDevices').length, MAX_DEVICES);
});

test('concurrent: the same new device signs in twice at once', async () => {
  const d = await device();
  const res = await Promise.all([join(d, 'alice', 't1'), join(d, 'bob', 't1')]);
  assert.equal(res.filter(r => r.status === 'ok').length, 1);
  assert.equal((await list('alice')).length + (await list('bob')).length, 1);
});

test('dead token removal', async () => {
  const d = await device();
  await join(d, 'alice', 't1');
  const [t] = await reg.targets('alice', [], NOW);
  assert.equal(await reg.removeDead('alice', t.deviceId, t.tokenHash), true);
  assert.deepEqual(await list('alice'), []);
});

test('identical repeats leave room for a real change; parallel changes stop at the limit', async () => {
  const d = await device();
  const { nonce } = await join(d, 'alice', 't1');
  for (let i = 0; i < 30; i++) assert.equal((await join(d, 'alice', 't1', nonce)).status, 'ok');
  assert.equal((await join(d, 'alice', 't2', nonce)).status, 'ok');
  const rate = (await db.doc('fcmRate/alice').get()).data();
  assert.deepEqual([rate.count, rate.calls], [2, 32]);
  assert.ok(rate.calls < MAX_CALLS_PER_HOUR);
  await db.doc('fcmRate/bob').set({ windowStart: Date.now(), count: 29, calls: 29 });
  const res = await Promise.all([join(await device(), 'bob', 'p1'), join(await device(), 'bob', 'p2'), join(await device(), 'bob', 'p3')]);
  assert.equal(res.filter(r => r.status === 'ok').length, 1, JSON.stringify(res.map(r => r.status)));
});
