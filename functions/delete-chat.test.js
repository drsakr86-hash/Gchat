import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteChat } from './delete-chat.js';

function fake(chat) {
  const log = [];
  const ref = {
    get: async () => ({ data: () => chat }), update: async d => log.push(['update', d]), delete: async () => log.push(['delete']),
    collection: name => name
  };
  return { log, db: { doc: path => (log.push(['doc', path]), ref), recursiveDelete: async c => log.push(['wipe', c]) },
    bucket: { deleteFiles: async o => log.push(['files', o.prefix]) } };
}
const steps = f => f.log.map(l => l[0]);

test('a member deletes a pair chat: marked first, the chat document last', async () => {
  const f = fake({ members: ['a', 'b'] });
  assert.deepEqual(await deleteChat({ ...f, uid: 'b', chatId: 'a_b' }), { deleted: true });
  assert.deepEqual(steps(f), ['doc', 'doc', 'update', 'files', 'wipe', 'wipe', 'files', 'delete']);
  assert.equal(f.log[3][1], 'chats/a_b/');
});
test('strangers and plain group members are refused and nothing is touched', async () => {
  for (const [chat, uid, chatId] of [[{ members: ['a', 'b'] }, 'x', 'a_b'],
    [{ type: 'group', admin: 'a', members: ['a', 'b'] }, 'b', 'g-abcdefghij']]) {
    const f = fake(chat);
    await assert.rejects(deleteChat({ ...f, uid, chatId }), { code: 'permission-denied' });
    assert.deepEqual(steps(f), ['doc']);
  }
});
test('a chat that is already gone is fine, and a bad id never reaches the database', async () => {
  const gone = fake(undefined);
  assert.deepEqual(await deleteChat({ ...gone, uid: 'a', chatId: 'a_b' }), { deleted: false });
  for (const chatId of ['a_b/messages/x', 'a', '', null, 'g-short']) {
    const f = fake({ members: ['a'] });
    await assert.rejects(deleteChat({ ...f, uid: 'a', chatId }), { code: 'invalid-argument' });
    assert.deepEqual(f.log, []);
  }
});
