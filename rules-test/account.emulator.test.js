// Account deletion against the Firestore emulator (the real queries, recursive delete and field updates).
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { deleteAccount } from '../functions/account.js';

// Its own project: rules.test.js wipes demo-gchat while this file runs.
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
const db = getFirestore(initializeApp({ projectId: 'demo-gchat-account' }, 'account'));
const url = p => `https://firebasestorage.googleapis.com/v0/b/x/o/${encodeURIComponent(p)}?alt=media`;

test('deleting an account removes what the person sent and nothing of the others', async () => {
  const put = (p, d) => db.doc(p).set(d), get = async p => (await db.doc(p).get()).data();
  const T = n => Timestamp.fromMillis(n);
  await put('users/del', { uid: 'del', name: 'D', email: 'd@t' }); await put('users/kim', { uid: 'kim', name: 'K', email: 'k@t' });
  await put('usernames/dee', { uid: 'del' }); await put('settings/del', { blocked: [] }); await put('presence/del', { online: true });
  await put('conversations/del_kim', { members: ['del', 'kim'], lastMsg: 'mine', pinnedMsgId: 'p', pinnedMsgText: 'mine', unreadCount: { kim: 2, del: 1 } });
  await put('conversations/del_kim/messages/p', { senderId: 'del', type: 'image', imageUrl: url('chats/del_kim/a.jpg'), time: T(20) });
  await put('conversations/del_kim/messages/k', { senderId: 'kim', type: 'text', text: 'hers', time: T(10) });
  await put('conversations/del_zed', { members: ['del', 'zed'], lastMsg: 'only mine' });
  await put('conversations/del_zed/messages/1', { senderId: 'del', type: 'text', text: 'x', time: T(1) });
  await put('conversations/g-abcdefghij', { type: 'group', admin: 'del', members: ['del', 'kim'], joinedAt: { del: T(0), kim: T(0) } });
  await put('conversations/g-abcdefghij/messages/1', { senderId: 'del', type: 'text', text: 'x', time: T(1) });
  await put('calls/c1', { from: 'del', to: 'kim' }); await put('calls/c1/ice/1', { from: 'del' });
  await put('fcmDevices/dev1', { uid: 'del', tokenHash: 'h', nonce: 'n' }); await put('fcmTokenOwners/h', { uid: 'del', deviceId: 'dev1' });
  await put('privateUserData/del/fcmTokens/dev1', { token: 't' });
  const files = [], prefixes = [], gone = [];
  const bucket = { file: p => ({ delete: async () => files.push(p) }), deleteFiles: async o => prefixes.push(o.prefix) };

  await deleteAccount({ db, bucket, auth: { deleteUser: async u => gone.push(u) }, FieldValue, uid: 'del' });

  const chat = await get('conversations/del_kim');
  assert.equal(await get('conversations/del_kim/messages/p'), undefined);
  assert.equal((await get('conversations/del_kim/messages/k')).text, 'hers');
  assert.deepEqual([chat.closed, chat.lastMsg, chat.pinnedMsgId, chat.unreadCount], [true, '', null, { kim: 0 }]);
  assert.equal(await get('conversations/del_zed'), undefined);
  const group = await get('conversations/g-abcdefghij');
  assert.deepEqual([group.members, group.admin, Object.keys(group.joinedAt)], [['kim'], 'kim', ['kim']]);
  for (const p of ['users/del', 'usernames/dee', 'settings/del', 'presence/del', 'calls/c1', 'calls/c1/ice/1', 'privateUserData/del/fcmTokens/dev1'])
    assert.equal(await get(p), undefined, p);
  assert.equal((await get('users/kim')).name, 'K');
  assert.deepEqual(await get('profiles/del'), { uid: 'del', name: 'حساب محذوف', deleted: true });
  assert.equal((await get('fcmDevices/dev1')).uid, null); assert.equal((await get('fcmTokenOwners/h')).uid, null);
  assert.deepEqual(files, ['chats/del_kim/a.jpg']);
  assert.ok(prefixes.includes('avatars/del/') && prefixes.includes('chats/del_zed/'));
  assert.deepEqual(gone, ['del']);
});
