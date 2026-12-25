import test from 'node:test';
import assert from 'node:assert/strict';
import { forwardCopy } from './forward.js';
import { silenced, messageText, buildPush } from './notify.js';

const at = ms => ({ toMillis: () => ms });
const url = p => `https://firebasestorage.googleapis.com/v0/b/x/o/${encodeURIComponent(p)}?alt=media&token=old`;
function fake(docs) {
  const copies = [], meta = [];
  return { copies, meta,
    db: { doc: p => ({ get: async () => ({ data: () => docs[p] }) }) },
    bucket: { name: 'x', file: path => ({ path, copy: async d => copies.push([path, d.path]), setMetadata: async m => meta.push(m) }) } };
}
const chats = (msg, extra = {}) => ({ 'conversations/a_b': { members: ['a', 'b'] }, 'conversations/a_c': { members: ['a', 'c'] }, 'conversations/a_b/messages/m': msg, ...extra });
const call = (f, data, uid = 'a') => forwardCopy({ ...f, uid, data: { from: 'a_b', to: 'a_c', messageId: 'm', ...data }, now: 7, token: 't' });

test('a file is copied into the other chat with its own link', async () => {
  const f = fake(chats({ fileUrl: url('chats/a_b/files/1_report.pdf') }));
  const res = await call(f);
  assert.deepEqual(f.copies, [['chats/a_b/files/1_report.pdf', 'chats/a_c/files/7_report.pdf']]);
  assert.ok(res.url.endsWith('chats%2Fa_c%2Ffiles%2F7_report.pdf?alt=media&token=t'));
  assert.equal(f.meta[0].metadata.firebaseStorageDownloadTokens, 't');
});
test('strangers, deleted or disappearing messages, foreign links and bad ids copy nothing', async () => {
  const good = { imageUrl: url('chats/a_b/1_p.jpg') };
  for (const [docs, data, uid] of [[chats(good), {}, 'x'], [chats(good), {}, 'b'], [chats({ ...good, deleted: true }), {}], [chats({ ...good, disappearAt: at(1) }), {}],
    [chats({ imageUrl: url('chats/a_z/1_p.jpg') }), {}], [chats(good), { messageId: '../x' }], [chats(good), { to: 'a_c/messages/x' }]]) {
    const f = fake(docs);
    await assert.rejects(call(f, data, uid));
    assert.deepEqual(f.copies, []);
  }
});
test('a group member cannot forward what was sent before they joined', async () => {
  const g = 'g-abcdefghij';
  const docs = { [`conversations/${g}`]: { type: 'group', members: ['a'], joinedAt: { a: at(100) } }, 'conversations/a_c': { members: ['a', 'c'] },
    [`conversations/${g}/messages/m`]: { imageUrl: url(`chats/${g}/1_p.jpg`), time: at(50) } };
  await assert.rejects(call(fake(docs), { from: g }), { code: 'permission-denied' });
});
test('mute and quiet hours, including a window that crosses midnight', () => {
  const now = new Date('2026-12-25T23:30:00Z');
  const quiet = (from, to) => ({ quiet: { on: true, from, to, tz: 'UTC' } });
  assert.equal(silenced(undefined, 'a_b', now), false);
  assert.equal(silenced({ muted: { a_b: now.getTime() + 1000 } }, 'a_b', now), true);
  assert.equal(silenced({ muted: { a_b: now.getTime() - 1000 } }, 'a_b', now), false);
  assert.equal(silenced(quiet('23:00', '07:00'), 'a_b', now), true);
  assert.equal(silenced(quiet('07:00', '23:00'), 'a_b', now), false);
  assert.equal(silenced({ quiet: { on: true, from: '23:00', to: '07:00', tz: 'Nope/Nowhere' } }, 'a_b', now), false);
});
test('the notification is written in the recipient language', () => {
  assert.equal(messageText({ type: 'image' }, 'en'), '📷 Photo');
  assert.equal(messageText({ type: 'image' }), '📷 صورة');
  assert.equal(buildPush({ tokens: ['t'], msg: {}, generic: true, lang: 'en' }).data.body, 'New message');
});
