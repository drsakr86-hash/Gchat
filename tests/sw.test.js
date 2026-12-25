// firebase-messaging-sw.js with a stand-in for the browser. Run: node --test tests/sw.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../firebase-messaging-sw.js', import.meta.url), 'utf8');

// db: 'ok' | 'throws' | 'openError' | 'noStore' | 'getError' - the ways storage can fail.
async function load({ uid = null, db: mode = 'ok' } = {}) {
  const handlers = {}, shown = [], opened = [];
  const request = (result, event = 'onsuccess') => { const r = {}; queueMicrotask(() => { r.result = result; r[event](); }); return r; };
  const db = { close() {}, transaction: () => {
    if (mode === 'noStore') throw new Error('NotFoundError');
    return { objectStore: () => ({ get: () => request(uid, mode === 'getError' ? 'onerror' : 'onsuccess') }) };
  } };
  const self = {
    addEventListener: (n, f) => { handlers[n] = f; },
    clients: { matchAll: async () => [], openWindow: async url => opened.push(url) },
    registration: { showNotification: async (title, o) => shown.push({ title, ...o }) }
  };
  vm.runInNewContext(code, { self, URL, encodeURIComponent, indexedDB: { open: () => {
    if (mode === 'throws') throw new Error('no');
    return request(db, mode === 'openError' ? 'onerror' : 'onsuccess');
  } } });
  const fire = async (name, event) => { let work; handlers[name]({ ...event, waitUntil: p => { work = p; } }); await work; };
  return { fire, shown, opened };
}
async function push(data, options) {
  const sw = await load(options);
  await sw.fire('push', { data: { json: () => ({ data }) } });
  assert.equal(sw.shown.length, 1);   // exactly one notification for one push
  return JSON.parse(JSON.stringify(sw.shown[0]));
}
const msg = { title: 'Alice', body: 'secret', chatId: 'a_b', senderId: 'alice', recipientUid: 'bob' };
const hidden = n => {
  assert.deepEqual([n.title, n.body, n.tag, n.data], ['Gchat', 'رسالة جديدة', 'gchat', { chatId: '', senderId: '' }]);
  assert.ok(!/Alice|secret|a_b|alice/.test(JSON.stringify(n)));
};
const { recipientUid, ...old } = msg;   // what the old Cloud Function sends, possibly still queued in FCM

test('the signed-in recipient sees sender and text', async () => {
  const n = await push(msg, { uid: 'bob' });
  assert.deepEqual([n.title, n.body, n.data.chatId], ['Alice', 'secret', 'a_b']);
});
test('another account is signed in: generic', async () => hidden(await push(msg, { uid: 'carol' })));
test('signed out: generic', async () => hidden(await push(msg)));
test('the signed-in account cannot be read: generic, and still shown', async () => {
  for (const db of ['throws', 'openError', 'noStore', 'getError']) hidden(await push(msg, { uid: 'bob', db }));
});
test('a push without recipientUid (old server, still queued) is generic for everyone', async () => {
  for (const uid of ['bob', 'alice', null]) hidden(await push(old, { uid }));
  hidden(await push({ ...msg, recipientUid: '' }, { uid: 'bob' }));
});
test('tapping a generic notification opens the app without any chat or sender', async () => {
  const sw = await load({ uid: 'carol' });
  await sw.fire('push', { data: { json: () => ({ data: msg }) } });
  await sw.fire('notificationclick', { notification: { close() {}, data: sw.shown[0].data } });
  assert.deepEqual(sw.opened, ['/Gchat/']);
});
