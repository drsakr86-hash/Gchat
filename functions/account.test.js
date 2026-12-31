import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileReport } from './report.js';

const docs = data => {
  const saved = new Map();
  return { saved, db: { doc: path => ({ get: async () => ({ data: () => data[path] }), set: async v => saved.set(path, v) }) } };
};
const at = n => ({ toMillis: () => n });
const FieldValue = { serverTimestamp: () => 'now' };
const data = {
  'conversations/a_b': { members: ['a', 'b'] },
  'conversations/a_b/messages/m': { senderId: 'b', type: 'text', text: 'bad words', time: at(5) },
  'conversations/g-abcdefghij': { type: 'group', members: ['a', 'b', 'c'], joinedAt: { a: at(10) } },
  'conversations/g-abcdefghij/messages/old': { senderId: 'b', type: 'text', text: 'before', time: at(5) },
  'users/b': { name: 'Bee', email: 'b@t' }
};
const send = (d, uid = 'a') => { const { db, saved } = docs(data); return fileReport({ db, FieldValue, uid, data: d }).then(() => [...saved.values()][0]); };

test('a reported message is copied by the server, with its sender', async () => {
  const r = await send({ chatId: 'a_b', messageId: 'm', reason: 'abuse', about: 'somebody-else', message: { text: 'invented' } });
  assert.equal(r.about, 'b'); assert.equal(r.message.text, 'bad words'); assert.equal(r.aboutName, 'Bee'); assert.equal(r.from, 'a');
  assert.ok(!JSON.stringify(r).includes('b@t'));
});
test('the other person of a chat can be reported', async () => {
  assert.equal((await send({ chatId: 'a_b', about: 'b', reason: 'spam' })).message, null);
});
test('refusals', async () => {
  const no = (d, code, uid) => assert.rejects(send(d, uid), e => e.code === code);
  await no({ chatId: 'a_b', messageId: 'm', reason: 'abuse' }, 'permission-denied', 'x');      // not in the chat
  await no({ chatId: 'a_b', messageId: 'm', reason: 'abuse' }, 'invalid-argument', 'b');       // my own message
  await no({ chatId: 'a_b', messageId: 'zz', reason: 'abuse' }, 'not-found');
  await no({ chatId: 'a_b', about: 'x', reason: 'abuse' }, 'invalid-argument');                // not the other person
  await no({ chatId: 'a_b', about: 'b', reason: 'nonsense' }, 'invalid-argument');
  await no({ chatId: 'g-abcdefghij', messageId: 'old', reason: 'abuse' }, 'permission-denied'); // sent before I joined
  await no({ chatId: 'g-abcdefghij', about: 'b', reason: 'abuse' }, 'invalid-argument');       // a group: messages only
});
