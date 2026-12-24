// Runs firestore.rules in the local emulator with invented users. Never touches the real project.
import test, { before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit, arrayUnion } from 'firebase/firestore';

let env, a, b, x, anon;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-gchat', firestore: { host: '127.0.0.1', port: 8085, rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
  [a, b, x] = ['a', 'b', 'x'].map(u => env.authenticatedContext(u).firestore()); anon = env.unauthenticatedContext().firestore();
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
  await ok(getDocs(query(collection(b, 'users'), where('email', '==', 'a@t')))); await ok(updateDoc(doc(b, 'users/b'), { fcmTokens: arrayUnion('t') }));
  await ok(getDocs(query(collection(b, 'conversations'), where('members', 'array-contains', 'b')))); await ok(getDoc(doc(b, 'conversations/a_b')));
  await ok(getDocs(query(collection(b, M), orderBy('time'), limit(100)))); await ok(addDoc(collection(b, M), { text: 'yo', senderId: 'b', time: 2, readBy: ['b'] }));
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
  await ok(setDoc(doc(env.authenticatedContext('n').firestore(), 'users/n'), { uid: 'n', name: 'n', email: 'n@t' }));
});
