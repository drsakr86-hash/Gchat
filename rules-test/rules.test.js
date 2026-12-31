// Runs firestore.rules in the local emulator with invented users. Never touches the real project.
import test, { before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, arrayUnion, arrayRemove, serverTimestamp, deleteField, writeBatch, increment, Timestamp } from 'firebase/firestore';

let env, a, b, x, anon;
const as = (u, extra = {}) => env.authenticatedContext(u, { email: u + '@t', email_verified: true, ...extra });
const file = (p, chat = 'a_b') => `https://firebasestorage.googleapis.com/v0/b/x.app/o/chats%2F${chat}%2F${p}?alt=media&token=t`;
// What index.html writes: server time, and the sender as the only reader.
const msg = (from, extra = {}) => ({ type: 'text', text: 'yo', senderId: from, time: serverTimestamp(), readBy: [from], ...extra });
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-gchat', firestore: { host: '127.0.0.1', port: 8085, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
  [a, b, x] = ['a', 'b', 'x'].map(u => as(u).firestore()); anon = env.unauthenticatedContext().firestore();
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    for (const u of ['a', 'b', 'x']) await setDoc(doc(d, 'users', u), { uid: u, name: u, email: u + '@t' });
    await setDoc(doc(d, 'conversations/a_b'), { members: ['a', 'b'], lastMsg: '', unreadCount: { a: 1 } });
    await setDoc(doc(d, 'conversations/a_b/messages/m'), { text: 'hi', senderId: 'a', time: 1, readBy: ['a'] });
  });
});
const M = 'conversations/a_b/messages';

test('a stranger cannot read or change a chat', async () => {
  await no(getDoc(doc(x, 'conversations/a_b'))); await no(getDocs(collection(x, M))); await no(getDocs(collection(x, 'conversations')));
  await no(addDoc(collection(x, M), { text: 'x', senderId: 'x' })); await no(updateDoc(doc(x, 'conversations/a_b'), { members: ['a', 'b', 'x'] }));
  await no(deleteDoc(doc(x, M, 'm'))); await no(getDoc(doc(anon, 'users/a')));
});
test('everything the app does still works for members', async () => {
  await ok(getDoc(doc(b, 'users/b'))); await ok(updateDoc(doc(b, 'users/b'), { fcmTokens: arrayUnion('t') }));
  await ok(getDocs(query(collection(b, 'conversations'), where('members', 'array-contains', 'b')))); await ok(getDoc(doc(b, 'conversations/a_b')));
  await ok(getDocs(query(collection(b, M), orderBy('time'), limit(100)))); await ok(addDoc(collection(b, M), msg('b')));
  await ok(updateDoc(doc(b, 'conversations/a_b'), { lastMsg: 'yo', 'unreadCount.a': 2, pinnedMsgId: 'm', disappearAfter: 5 }));
  await ok(updateDoc(doc(b, M, 'm'), { readBy: arrayUnion('b') })); await ok(updateDoc(doc(b, M, 'm'), { 'reactions.b': '👍' }));
  await ok(updateDoc(doc(a, M, 'm'), { deleted: true, text: '' }));
  await ok(setDoc(doc(b, 'conversations/a_b/typing/b'), { isTyping: true })); await ok(getDoc(doc(a, 'conversations/a_b/typing/b')));
});
test('starting a new chat works', async () => {
  await ok(getDoc(doc(a, 'conversations/a_x'))); await ok(setDoc(doc(a, 'conversations/a_x'), { members: ['a', 'x'], lastMsg: '' }));
  await no(setDoc(doc(x, 'conversations/fake'), { members: ['a', 'b'] }));
});
test('no impersonation: other sender, other text, other profile', async () => {
  await no(addDoc(collection(b, M), { text: 'x', senderId: 'a' })); await no(updateDoc(doc(b, M, 'm'), { text: 'changed' })); await no(updateDoc(doc(b, 'users/a'), { name: 'z' }));
  await ok(setDoc(doc(as('n').firestore(), 'users/n'), { uid: 'n', name: 'n', email: 'n@t' }));
});

test('an unconfirmed e-mail reaches nothing but its own profile', async () => {
  const u = as('a', { email_verified: false }).firestore();
  await no(getDoc(doc(u, 'conversations/a_b'))); await no(getDocs(query(collection(u, M), limit(10)))); await no(addDoc(collection(u, M), msg('a')));
  await no(getDoc(doc(u, 'users/b'))); await ok(getDoc(doc(u, 'users/a')));
  await ok(setDoc(doc(as('n', { email_verified: false }).firestore(), 'users/n'), { uid: 'n', name: 'n', email: 'n@t', createdAt: serverTimestamp() }));
});
test('nobody can pose as another address or download the user list', async () => {
  await no(updateDoc(doc(x, 'users/x'), { email: 'a@t' }));
  await no(setDoc(doc(as('n').firestore(), 'users/n'), { uid: 'n', name: 'n', email: 'a@t' }));
  await no(getDocs(collection(x, 'users'))); await no(getDocs(query(collection(x, 'users'), limit(2))));
  await ok(updateDoc(doc(x, 'users/x'), { email: 'x@t', fcmTokens: arrayRemove('gone') }));
});
test('a third person cannot take or forge another pair\'s chat', async () => {
  await env.clearFirestore();
  await no(setDoc(doc(x, 'conversations/a_b'), { members: ['a', 'x'], lastMsg: '' }));
  await no(setDoc(doc(x, 'conversations/a_b'), { members: ['x', 'a'], lastMsg: '' }));
  await no(setDoc(doc(a, 'conversations/a_a'), { members: ['a', 'a'], lastMsg: '' }));
  await ok(setDoc(doc(b, 'conversations/a_b'), { members: ['b', 'a'], lastMsg: '', lastTime: serverTimestamp() }));
});
test('every message type the app sends is accepted, with the counter, in one batch', async () => {
  const at = Timestamp.fromMillis(Date.now() + 30000);
  for (const m of [
    msg('b', { disappearAt: at, expireAt: at, replyTo: { id: 'm', text: 'hi', senderName: 'a' } }),
    msg('b', { type: 'image', text: deleteField(), imageUrl: file('1.jpg') }),
    msg('b', { type: 'audio', text: deleteField(), audioUrl: file('v.webm'), duration: 3 }),
    msg('b', { type: 'file', text: deleteField(), fileUrl: file('files%2Fr.pdf'), fileName: 'r.pdf', fileSize: 9 })
  ]) {
    const data = Object.fromEntries(Object.entries(m).filter(([k]) => !(k === 'text' && m.type !== 'text')));
    const batch = writeBatch(b);
    batch.set(doc(collection(b, M)), data);
    batch.update(doc(b, 'conversations/a_b'), { lastMsg: 'x', lastTime: serverTimestamp(), 'unreadCount.a': increment(1) });
    await ok(batch.commit());
  }
});
test('forged or oversized messages are refused', async () => {
  const bad = [
    msg('b', { text: 'x'.repeat(10001) }), msg('b', { type: 'html' }), msg('b', { time: Timestamp.fromMillis(0) }),
    msg('b', { readBy: ['b', 'a'] }), msg('b', { admin: true }),
    msg('b', { type: 'image', imageUrl: 'https://evil.test/x.jpg' }), msg('b', { type: 'image', imageUrl: file('1.jpg', 'c_d') }),
    msg('b', { type: 'file', fileUrl: "javascript:alert(1)", fileName: 'x' })
  ];
  for (const m of bad) await no(addDoc(collection(b, M), m));
});
test('the other side may only add their own delivery mark', async () => {
  await no(updateDoc(doc(b, M, 'm'), { deliveredTo: ['a'] }));
  await no(updateDoc(doc(b, M, 'm'), { deliveredTo: arrayUnion('a', 'b') }));
  await ok(updateDoc(doc(b, M, 'm'), { deliveredTo: arrayUnion('b') }));
  await no(updateDoc(doc(b, M, 'm'), { deliveredTo: [] }));
});

test('the other side may only add their own read mark and reaction', async () => {
  await no(updateDoc(doc(b, M, 'm'), { 'reactions.a': '👍' }));
  await no(updateDoc(doc(b, M, 'm'), { readBy: ['b'] }));
  await no(updateDoc(doc(b, M, 'm'), { deleted: true, text: '' }));
  await no(updateDoc(doc(b, M, 'm'), { 'reactions.b': 'x'.repeat(100) }));
  await ok(updateDoc(doc(b, M, 'm'), { 'reactions.b': '👍' }));
  await ok(updateDoc(doc(b, M, 'm'), { 'reactions.b': deleteField() }));
});
test('the sender can delete but not rewrite or bring back', async () => {
  await no(updateDoc(doc(a, M, 'm'), { text: 'rewritten' })); await no(updateDoc(doc(a, M, 'm'), { deleted: true, text: 'rewritten' }));
  await ok(updateDoc(doc(a, M, 'm'), { deleted: true, text: '', imageUrl: '', audioUrl: '', fileUrl: '', fileName: '', replyTo: deleteField() }));
  await no(updateDoc(doc(a, M, 'm'), { deleted: false }));
});
test('chat settings: only the known fields', async () => {
  await no(updateDoc(doc(b, 'conversations/a_b'), { owner: 'b' })); await no(updateDoc(doc(b, 'conversations/a_b'), { members: ['b', 'x'] }));
});

test('the notification registry is closed to every client, the owner included', async () => {
  const paths = ['privateUserData/a', 'privateUserData/a/fcmTokens/d1', 'fcmDevices/d1', 'fcmTokenOwners/h1', 'fcmRate/a'];
  await env.withSecurityRulesDisabled(async c => { for (const p of paths) await setDoc(doc(c.firestore(), p), { token: 't', uid: 'a', activeDevices: [] }); });
  for (const who of [a, b, anon]) {
    for (const p of paths) {
      await no(getDoc(doc(who, p)));
      await no(setDoc(doc(who, p), { token: 'x' }));
      await no(updateDoc(doc(who, p), { uid: 'b' }));
      await no(deleteDoc(doc(who, p)));
    }
    for (const col of ['privateUserData', 'privateUserData/a/fcmTokens', 'fcmDevices', 'fcmTokenOwners', 'fcmRate']) await no(getDocs(collection(who, col)));
  }
  const { collectionGroup } = await import('firebase/firestore');
  await no(getDocs(collectionGroup(a, 'fcmTokens')));
});

// ─── Groups, "delete for me", whole-chat deletion ──────────
const G = 'conversations/g-abcdefghij0123456789';
const group = (extra = {}) => ({ type: 'group', name: 'n', admin: 'a', members: ['a', 'b'],
  joinedAt: { a: serverTimestamp(), b: serverTimestamp() }, lastMsg: '', lastTime: serverTimestamp(), ...extra });
const seedGroup = () => env.withSecurityRulesDisabled(async c => {
  const d = c.firestore(), at = ms => Timestamp.fromMillis(ms);
  await setDoc(doc(d, G), { type: 'group', name: 'n', admin: 'a', members: ['a', 'b'], joinedAt: { a: at(1000), b: at(5000) }, lastMsg: '' });
  await setDoc(doc(d, G + '/messages/early'), { text: 'before b', senderId: 'a', type: 'text', time: at(2000), readBy: ['a'] });
  await setDoc(doc(d, G + '/messages/late'), { text: 'after b', senderId: 'a', type: 'text', time: at(9000), readBy: ['a'] });
});
const since = (db, ms) => getDocs(query(collection(db, G + '/messages'), where('time', '>=', Timestamp.fromMillis(ms)), orderBy('time'), limit(100)));

test('a group is created by its admin only, with a proper id and fields', async () => {
  await ok(getDoc(doc(a, G)));
  await ok(setDoc(doc(a, G), group()));
  await no(setDoc(doc(a, 'conversations/a_zz'), group()));
  await no(setDoc(doc(a, 'conversations/g-bbbbbbbbbbbb'), group({ admin: 'b' })));
  await no(setDoc(doc(x, 'conversations/g-cccccccccccc'), group()));
  await no(setDoc(doc(a, 'conversations/g-dddddddddddd'), group({ name: '' })));
  await no(setDoc(doc(a, 'conversations/g-eeeeeeeeeeee'), group({ members: ['a', 'a'] })));
  await no(updateDoc(doc(a, 'conversations/a_b'), { type: 'group', admin: 'a' }));
});
test('members see only what was sent since they joined; strangers nothing', async () => {
  await seedGroup();
  await ok(since(a, 1000)); await ok(since(b, 5000)); await ok(getDoc(doc(b, G + '/messages/late')));
  await no(since(b, 1000)); await no(getDoc(doc(b, G + '/messages/early'))); await no(updateDoc(doc(b, G + '/messages/early'), { readBy: arrayUnion('b') }));
  await no(since(x, 5000)); await no(getDoc(doc(x, G))); await no(addDoc(collection(x, G + '/messages'), msg('x')));
});
test('what a group member does every day works', async () => {
  await seedGroup();
  const batch = writeBatch(b);
  batch.set(doc(collection(b, G + '/messages')), msg('b'));
  batch.update(doc(b, G), { lastMsg: 'b: yo', lastTime: serverTimestamp(), 'unreadCount.a': increment(1) });
  await ok(batch.commit());
  await ok(updateDoc(doc(b, G + '/messages/late'), { deliveredTo: arrayUnion('b') }));
  await ok(updateDoc(doc(b, G + '/messages/late'), { readBy: arrayUnion('b') }));
  await ok(setDoc(doc(b, G + '/typing/b'), { isTyping: true })); await ok(getDocs(collection(a, G + '/typing')));
});
test('only the admin renames, adds and removes; a member may only leave', async () => {
  await seedGroup();
  await no(updateDoc(doc(b, G), { name: 'z' })); await no(updateDoc(doc(b, G), { admin: 'b' }));
  await no(updateDoc(doc(b, G), { members: arrayUnion('x') })); await no(updateDoc(doc(b, G), { members: arrayRemove('a') }));
  await no(updateDoc(doc(b, G), { 'joinedAt.b': Timestamp.fromMillis(0) }));
  await ok(updateDoc(doc(a, G), { name: 'z' }));
  await ok(updateDoc(doc(a, G), { members: arrayUnion('x'), 'joinedAt.x': serverTimestamp() }));
  await ok(updateDoc(doc(a, G), { members: arrayRemove('x'), 'joinedAt.x': deleteField() }));
  await ok(updateDoc(doc(b, G), { members: arrayRemove('b') }));
  await no(getDoc(doc(b, G)));
});
test('join dates come from the server and cannot be rewritten', async () => {
  await seedGroup();
  const early = Timestamp.fromMillis(0);
  await no(updateDoc(doc(a, G), { 'joinedAt.b': early }));
  await no(updateDoc(doc(a, G), { 'joinedAt.b': serverTimestamp() }));
  await no(updateDoc(doc(a, G), { 'joinedAt.b': deleteField() }));
  await no(updateDoc(doc(a, G), { members: arrayUnion('x'), 'joinedAt.x': early }));
  await no(updateDoc(doc(a, G), { members: arrayUnion('x') }));
  await no(updateDoc(doc(a, G), { members: arrayUnion('x'), 'joinedAt.x': serverTimestamp(), 'joinedAt.b': early }));
  await no(updateDoc(doc(a, G), { members: arrayUnion('x', 'y'), 'joinedAt.x': serverTimestamp(), 'joinedAt.y': serverTimestamp() }));
  await no(updateDoc(doc(a, G), { 'joinedAt.x': early }));
  // Someone who left and is added again starts from now, not from the old date.
  await ok(updateDoc(doc(b, G), { members: arrayRemove('b') }));
  await no(updateDoc(doc(a, G), { members: arrayUnion('b') }));
  await ok(updateDoc(doc(a, G), { members: arrayUnion('b'), 'joinedAt.b': serverTimestamp() }));
  await no(since(b, 5000));
});

test('a leaving admin must hand over to someone who stays', async () => {
  await seedGroup();
  await no(updateDoc(doc(a, G), { members: arrayRemove('a') }));
  await no(updateDoc(doc(a, G), { members: arrayRemove('a'), admin: 'x' }));
  await ok(updateDoc(doc(a, G), { members: arrayRemove('a'), admin: 'b' }));
});
test('delete for me: only your own mark and your own list preview', async () => {
  await no(updateDoc(doc(b, M, 'm'), { hiddenFor: ['a'] }));
  await ok(updateDoc(doc(b, M, 'm'), { hiddenFor: arrayUnion('b') }));
  await no(updateDoc(doc(b, M, 'm'), { hiddenFor: [] }));
  await ok(updateDoc(doc(b, 'conversations/a_b'), { 'hiddenPreview.b': 5 }));
  await no(updateDoc(doc(b, 'conversations/a_b'), { 'hiddenPreview.a': 5 }));
});
test('no client deletes a chat or writes into one that is being deleted', async () => {
  await seedGroup();
  await no(deleteDoc(doc(a, 'conversations/a_b'))); await no(deleteDoc(doc(a, G)));
  await no(updateDoc(doc(a, 'conversations/a_b'), { deleting: true }));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'conversations/a_b'), { deleting: true }));
  await no(addDoc(collection(b, M), msg('b')));
});

test('settings are private to their owner and typed', async () => {
  await ok(setDoc(doc(a, 'settings/a'), { blocked: ['x'], muted: { a_b: 1 }, quiet: { on: true }, hideRead: true, lang: 'en' }));
  await ok(getDoc(doc(a, 'settings/a'))); await no(getDoc(doc(b, 'settings/a'))); await no(setDoc(doc(b, 'settings/a'), { blocked: [] }));
  await no(setDoc(doc(a, 'settings/a'), { lang: 'xx' })); await no(setDoc(doc(a, 'settings/a'), { admin: true }));
  await ok(setDoc(doc(a, 'settings/a'), { pinned: ['a_b'] }));
  await no(setDoc(doc(a, 'settings/a'), { pinned: 'a_b' })); await no(setDoc(doc(a, 'settings/a'), { pinned: ['1', '2', '3', '4', '5', '6'] }));
});
test('a blocked person cannot send, edit, react, type or touch the chat; unblocking restores it', async () => {
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'settings/a'), { blocked: ['b'] });
    await setDoc(doc(c.firestore(), M, 'theirs'), { text: 'hi', senderId: 'b', type: 'text', time: Timestamp.now(), readBy: ['b'] });
  });
  await no(addDoc(collection(b, M), msg('b')));
  await no(updateDoc(doc(b, M, 'theirs'), { text: 'new', editedAt: serverTimestamp() }));
  await no(updateDoc(doc(b, M, 'm'), { 'reactions.b': '👍' }));
  await no(updateDoc(doc(b, 'conversations/a_b'), { lastMsg: 'ha' }));
  await no(setDoc(doc(b, 'conversations/a_b/typing/b'), { isTyping: true }));
  await ok(getDoc(doc(b, M, 'm')));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'settings/a'), { blocked: [] }));
  await ok(addDoc(collection(b, M), msg('b')));
});
test('a text message can be edited by its sender for 15 minutes only, and is marked', async () => {
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, M, 'new'), { text: 'hi', senderId: 'a', type: 'text', time: Timestamp.now(), readBy: ['a'] });
    await setDoc(doc(d, M, 'old'), { text: 'hi', senderId: 'a', type: 'text', time: Timestamp.fromMillis(Date.now() - 16 * 60000), readBy: ['a'] });
  });
  const edit = (db, id, extra = {}) => updateDoc(doc(db, M, id), { text: 'fixed', editedAt: serverTimestamp(), ...extra });
  await no(edit(b, 'new')); await no(edit(a, 'old')); await no(updateDoc(doc(a, M, 'new'), { text: 'silent change' }));
  await no(edit(a, 'new', { senderId: 'b' }));
  await ok(edit(a, 'new'));
});
test('a profile photo must be from the owner folder', async () => {
  const url = u => `https://firebasestorage.googleapis.com/v0/b/x/o/avatars%2F${u}%2F1.jpg?alt=media`;
  await ok(updateDoc(doc(a, 'users/a'), { about: 'hi', photo: url('a') }));
  await no(updateDoc(doc(a, 'users/a'), { photo: url('b') })); await no(updateDoc(doc(a, 'users/a'), { photo: 'https://evil.example/x.jpg' }));
  await no(updateDoc(doc(a, 'users/a'), { about: 'x'.repeat(141) }));
});
test('a username is taken once, claimed with the profile, and never listed', async () => {
  const claim = (db, who, name, old) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'usernames', name), { uid: who });
    if (old) batch.delete(doc(db, 'usernames', old));
    batch.update(doc(db, 'users', who), { username: name });
    return batch.commit();
  };
  await no(updateDoc(doc(a, 'users/a'), { username: 'free_name' }));
  await no(setDoc(doc(a, 'usernames/lonely'), { uid: 'a' }));
  await no(claim(a, 'a', 'Bad Name'));
  await ok(claim(a, 'a', 'ahmed'));
  await no(claim(b, 'b', 'ahmed'));
  await no(updateDoc(doc(b, 'users/b'), { username: 'ahmed' }));
  await no(deleteDoc(doc(b, 'usernames/ahmed'))); await no(deleteDoc(doc(a, 'usernames/ahmed')));
  await ok(getDoc(doc(b, 'usernames/ahmed')));
  await no(getDocs(collection(b, 'usernames')));
  await ok(claim(a, 'a', 'ahmed2', 'ahmed'));
  await ok(claim(b, 'b', 'ahmed'));
  const off = writeBatch(a);
  off.delete(doc(a, 'usernames/ahmed2'));
  off.update(doc(a, 'users/a'), { username: deleteField() });
  await ok(off.commit());
});

test('voice calls: only the two of a chat, forward-only states, and no call past a block', async () => {
  const call = (extra = {}) => ({ chatId: 'a_b', from: 'a', to: 'b', members: ['a', 'b'], status: 'ringing', offer: 'sdp', createdAt: serverTimestamp(), ...extra });
  await no(setDoc(doc(x, 'calls/1'), call({ from: 'x', members: ['x', 'b'] })));
  await no(setDoc(doc(b, 'calls/1'), call()));                                   // in somebody else's name
  await no(setDoc(doc(a, 'calls/1'), call({ to: 'x', members: ['a', 'x'], chatId: 'a_x' })));   // no chat with x yet
  await no(setDoc(doc(a, 'calls/1'), call({ status: 'active' })));
  await no(setDoc(doc(a, 'calls/2'), call({ video: 'yes' })));
  await ok(setDoc(doc(a, 'calls/2'), call({ video: true })));
  await ok(setDoc(doc(a, 'calls/1'), call()));
  await ok(getDocs(query(collection(b, 'calls'), where('to', '==', 'b'), where('status', '==', 'ringing'))));
  await no(getDocs(query(collection(x, 'calls'), where('to', '==', 'b'), where('status', '==', 'ringing'))));
  await no(getDoc(doc(x, 'calls/1')));
  await ok(addDoc(collection(a, 'calls/1/ice'), { from: 'a', c: '{}' }));
  await no(addDoc(collection(x, 'calls/1/ice'), { from: 'x', c: '{}' }));
  await no(addDoc(collection(b, 'calls/1/ice'), { from: 'a', c: '{}' }));
  await ok(getDocs(collection(b, 'calls/1/ice')));
  await no(getDocs(collection(x, 'calls/1/ice')));
  await no(updateDoc(doc(a, 'calls/1'), { status: 'active', answer: 'sdp' }));     // the caller cannot answer
  await ok(updateDoc(doc(b, 'calls/1'), { status: 'active', answer: 'sdp' }));
  await no(updateDoc(doc(b, 'calls/1'), { status: 'active', answer: 'other' }));   // a second device
  await no(updateDoc(doc(b, 'calls/1'), { status: 'declined' }));
  await no(updateDoc(doc(a, 'calls/1'), { offer: 'z' }));
  await ok(updateDoc(doc(a, 'calls/1'), { status: 'ended' }));
  await no(updateDoc(doc(b, 'calls/1'), { status: 'ringing' }));
  await no(addDoc(collection(a, 'calls/1/ice'), { from: 'a', c: '{}' }));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'settings/b'), { blocked: ['a'] }));
  await no(setDoc(doc(a, 'calls/2'), call()));
  await no(setDoc(doc(b, 'calls/3'), call({ from: 'b', to: 'a', members: ['b', 'a'] })));
});

test('public cards: read one by id, never listed or written by a client', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'profiles/a'), { uid: 'a', name: 'a' }));
  await ok(getDoc(doc(x, 'profiles/a'))); await ok(getDoc(doc(a, 'profiles/a')));
  await no(getDocs(collection(x, 'profiles'))); await no(getDocs(query(collection(x, 'profiles'), limit(1))));
  await no(setDoc(doc(a, 'profiles/a'), { uid: 'a', name: 'z' })); await no(deleteDoc(doc(a, 'profiles/a')));
  await no(getDoc(doc(anon, 'profiles/a'))); await no(getDoc(doc(as('a', { email_verified: false }).firestore(), 'profiles/a')));
});

test('an account record is private: not readable or searchable by anyone else', async () => {
  await ok(getDoc(doc(a, 'users/a'))); await no(getDoc(doc(x, 'users/a')));
  await no(getDocs(query(collection(x, 'users'), where('email', '==', 'a@t'), limit(1))));
  await no(getDocs(query(collection(x, 'users'), limit(1))));
  await no(getDocs(query(collection(a, 'users'), where('email', '==', 'a@t'), limit(1))));
});

test('online status: written by its owner, read only by a chat partner who is not blocked', async () => {
  const on = { online: true, at: serverTimestamp() };
  await ok(setDoc(doc(a, 'presence/a'), on)); await ok(setDoc(doc(a, 'presence/a'), { online: false, at: serverTimestamp() }));
  await ok(getDoc(doc(a, 'presence/a'))); await ok(getDoc(doc(b, 'presence/a'))); await ok(getDoc(doc(a, 'presence/b')));
  await no(getDoc(doc(x, 'presence/a'))); await no(getDoc(doc(anon, 'presence/a'))); await no(getDocs(collection(b, 'presence')));
  await no(setDoc(doc(b, 'presence/a'), on)); await no(deleteDoc(doc(b, 'presence/a')));
  await no(setDoc(doc(a, 'presence/a'), { online: true, at: Timestamp.fromMillis(1) }));
  await no(setDoc(doc(a, 'presence/a'), { ...on, where: 'x' }));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'settings/a'), { blocked: ['b'] }));
  await no(getDoc(doc(b, 'presence/a')));
  await ok(setDoc(doc(a, 'settings/a'), { hidePresence: true })); await no(setDoc(doc(a, 'settings/a'), { hidePresence: 'yes' }));
  await ok(deleteDoc(doc(a, 'presence/a')));
});

test('a chat whose other side deleted their account takes no new messages or calls', async () => {
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'conversations/a_b'), { closed: true }));
  await no(addDoc(collection(b, M), msg('b')));
  await no(setDoc(doc(b, 'calls/c9'), { chatId: 'a_b', from: 'b', to: 'a', members: ['b', 'a'], status: 'ringing', offer: 'o', createdAt: serverTimestamp() }));
  await ok(getDocs(collection(b, M)));
  await no(updateDoc(doc(b, 'conversations/a_b'), { closed: false }));
});
test('reports are for the server only', async () => {
  await no(setDoc(doc(a, 'reports/r'), { from: 'a' })); await no(getDocs(collection(a, 'reports')));
});
