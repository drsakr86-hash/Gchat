import test from 'node:test';
import assert from 'node:assert/strict';
import { cardOf, syncProfile, findProfile } from './profiles.js';

function fake(initial) {
  const docs = new Map(Object.entries(initial));
  const snap = p => ({ id: p.split('/')[1], exists: docs.has(p), data: () => docs.get(p) });
  const db = {
    doc: p => ({ path: p, get: async () => snap(p) }),
    collection: c => ({ where: (f, op, v) => ({ limit: n => ({ get: async () => {
      const d = [...docs.keys()].filter(k => k.startsWith(c + '/') && docs.get(k)[f] === v).slice(0, n).map(snap);
      return { docs: d, empty: !d.length };
    } }) }) }),
    runTransaction: fn => fn({ get: async r => snap(r.path), set: (r, d) => { docs.set(r.path, d); db.writes++; }, delete: r => { docs.delete(r.path); db.writes++; } }),
    writes: 0
  };
  return { db, docs };
}
const me = { uid: 'a', name: 'A', email: 'a@t', fcmTokens: ['secret'], about: 'hi', username: 'ann', createdAt: 1 };

test('a card never carries the address or tokens', () => {
  assert.deepEqual(cardOf('a', me), { uid: 'a', name: 'A', about: 'hi', username: 'ann' });
  assert.deepEqual(cardOf('a', { uid: 'evil', name: 5 }), { uid: 'a' });
});

test('the card follows the profile, is not rewritten for nothing, and goes with it', async () => {
  const s = fake({ 'users/a': me });
  await syncProfile({ db: s.db, uid: 'a' });
  assert.deepEqual(s.docs.get('profiles/a'), cardOf('a', me));
  await syncProfile({ db: s.db, uid: 'a' });
  assert.equal(s.db.writes, 1);
  s.docs.set('users/a', { uid: 'a', name: 'B' });
  await syncProfile({ db: s.db, uid: 'a' });
  assert.deepEqual(s.docs.get('profiles/a'), { uid: 'a', name: 'B' });
  s.docs.delete('users/a');
  await syncProfile({ db: s.db, uid: 'a' });
  assert.equal(s.docs.has('profiles/a'), false);
});

test('found by exact e-mail or username, without the address', async () => {
  const s = fake({ 'users/a': me, 'usernames/ann': { uid: 'a' } });
  for (const text of ['a@t', ' A@T ', 'ann', '@Ann'])
    assert.deepEqual(await findProfile({ db: s.db, text }), { user: cardOf('a', me) }, text);
  for (const text of ['z@t', 'nobody', '', '@', 'a/b', 'a'])
    assert.deepEqual(await findProfile({ db: s.db, text }), { user: null }, text);
});

test('anything but a short text is refused', async () => {
  const s = fake({});
  for (const text of [undefined, null, 5, {}, 'x'.repeat(255)])
    await assert.rejects(findProfile({ db: s.db, text }), { code: 'invalid-argument' });
});
