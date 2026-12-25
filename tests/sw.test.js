// firebase-messaging-sw.js with a stand-in for the browser. Run: node --test tests/sw.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../firebase-messaging-sw.js', import.meta.url), 'utf8');

async function push(data, { uid = null, noDb = false } = {}) {
  const handlers = {}, shown = [];
  const answer = result => { const r = {}; queueMicrotask(() => { r.result = result; r.onsuccess(); }); return r; };
  const db = { close() {}, transaction: () => ({ objectStore: () => ({ get: () => answer(uid) }) }) };
  const self = {
    addEventListener: (n, f) => { handlers[n] = f; },
    clients: { matchAll: async () => [] },
    registration: { showNotification: async (title, o) => shown.push({ title, ...o }) }
  };
  vm.runInNewContext(code, { self, indexedDB: { open: () => { if (noDb) throw new Error('no'); return answer(db); } } });
  let work;
  handlers.push({ data: { json: () => ({ data }) }, waitUntil: p => { work = p; } });
  await work;
  return JSON.parse(JSON.stringify(shown[0]));
}
const msg = { title: 'Alice', body: 'secret', chatId: 'a_b', senderId: 'alice', recipientUid: 'bob' };
const hidden = n => assert.deepEqual([n.title, n.body, n.tag, n.data], ['Gchat', 'رسالة جديدة', 'gchat', { chatId: '', senderId: '' }]);

test('the signed-in recipient sees sender and text', async () => {
  const n = await push(msg, { uid: 'bob' });
  assert.deepEqual([n.title, n.body, n.data.chatId], ['Alice', 'secret', 'a_b']);
});
test('another account, signed out, or no storage: nothing about the message', async () => {
  hidden(await push(msg, { uid: 'carol' }));
  hidden(await push(msg));
  hidden(await push(msg, { noDb: true }));
});
test('a push without recipientUid (old server) is shown as before', async () => {
  const { recipientUid, ...old } = msg;
  assert.equal((await push(old)).body, 'secret');
});
