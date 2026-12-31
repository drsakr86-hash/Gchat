// Runs storage.rules in the local emulator with invented users. Never touches the real project.
import test, { before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { doc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, uploadBytesResumable, getDownloadURL, getBytes, deleteObject, listAll } from 'firebase/storage';

let env, a, b, x, anon;
const data = new Uint8Array([1, 2, 3]);
const type = p => ({ contentType: p.endsWith('.jpg') ? 'image/jpeg' : p.endsWith('.webm') ? 'audio/webm;codecs=opus' : p.endsWith('.html') ? 'text/html' : p.endsWith('.svg') ? 'image/svg+xml' : 'application/pdf' });
const as = (u, verified = true) => env.authenticatedContext(u, { email: u + '@t', email_verified: verified }).storage();
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-gchat', firestore: { host: '127.0.0.1', port: 8085 }, storage: { host: '127.0.0.1', port: 9199, rules: fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8') } });
  [a, b, x] = ['a1', 'b2', 'x3'].map(u => as(u)); anon = env.unauthenticatedContext().storage();
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearStorage();
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    await setDoc(doc(c.firestore(), 'conversations/a1_b2'), { members: ['a1', 'b2'] });
    await uploadBytes(ref(c.storage(), 'chats/a1_b2/photo.jpg'), data, type('.jpg'));
  });
});

test('a chat id containing your user id is not enough: the conversation must exist', async () => {
  await no(uploadBytes(ref(a, 'chats/a1_zz/1.jpg'), data, type('.jpg')));
  await no(uploadBytes(ref(a, 'chats/a1_zz/files/1.pdf'), data, type('.pdf')));
  await env.withSecurityRulesDisabled(c => uploadBytes(ref(c.storage(), 'chats/a1_zz/old.jpg'), data, type('.jpg')));
  await no(getBytes(ref(a, 'chats/a1_zz/old.jpg')));
});

test('both members upload the way the app does, and open each other\'s files', async () => {
  for (const s of [a, b]) {
    for (const p of ['1_صورة.jpg', 'voice_1.webm', 'files/1_report.pdf']) {
      const t = await ok(uploadBytesResumable(ref(s, p.startsWith('files/') ? `chats/a1_b2/files/${s === a ? 'a' : 'b'}${p.slice(6)}` : `chats/a1_b2/${s === a ? 'a' : 'b'}${p}`), data, type(p)).then(r => r));
      await ok(getDownloadURL(t.ref));
    }
    await ok(getDownloadURL(ref(s, 'chats/a1_b2/photo.jpg')));
  }
});
test('strangers and signed-out visitors can do nothing', async () => {
  for (const s of [x, anon]) {
    await no(getBytes(ref(s, 'chats/a1_b2/photo.jpg'))); await no(getDownloadURL(ref(s, 'chats/a1_b2/photo.jpg')));
    await no(uploadBytes(ref(s, 'chats/a1_b2/new.jpg'), data)); await no(uploadBytes(ref(s, 'chats/a1_b2/photo.jpg'), data));
    await no(deleteObject(ref(s, 'chats/a1_b2/photo.jpg'))); await no(listAll(ref(s, 'chats/a1_b2'))); await no(uploadBytes(ref(s, 'other/x.jpg'), data));
  }
});
test('part of a user id is not a member; members cannot replace or delete', async () => {
  await no(getBytes(ref(as('a'), 'chats/a1_b2/photo.jpg')));
  await no(uploadBytes(ref(b, 'chats/a1_b2/photo.jpg'), data)); await no(deleteObject(ref(b, 'chats/a1_b2/photo.jpg')));
});

test('wrong type, too big, or unconfirmed e-mail is refused', async () => {
  await no(uploadBytes(ref(a, 'chats/a1_b2/page.html'), data, type('.html')));
  await no(uploadBytes(ref(a, 'chats/a1_b2/files/page.html'), data, type('.html')));
  await no(uploadBytes(ref(a, 'chats/a1_b2/files/x.svg'), data, type('.svg')));
  await no(uploadBytes(ref(a, 'chats/a1_b2/x.svg'), data, type('.svg')));
  await no(uploadBytes(ref(a, 'chats/a1_b2/doc.pdf'), data, type('.pdf')));
  await no(uploadBytes(ref(a, 'chats/a1_b2/big.jpg'), new Uint8Array(10 * 1024 * 1024 + 1), type('.jpg')));
  await no(uploadBytes(ref(as('a1', false), 'chats/a1_b2/n.jpg'), data, type('.jpg')));
  await no(getBytes(ref(as('a1', false), 'chats/a1_b2/photo.jpg')));
});

test('group files belong to whoever is in the group right now', async () => {
  const chat = 'g-abcdefghij0123456789';
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'conversations/' + chat), { type: 'group', members: ['a1', 'b2'] }));
  await ok(uploadBytes(ref(a, `chats/${chat}/1.jpg`), data, type('.jpg')));
  await ok(getBytes(ref(b, `chats/${chat}/1.jpg`)));
  await no(getBytes(ref(x, `chats/${chat}/1.jpg`))); await no(uploadBytes(ref(x, `chats/${chat}/2.jpg`), data, type('.jpg')));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'conversations/' + chat), { type: 'group', members: ['a1'] }));
  await no(getBytes(ref(b, `chats/${chat}/1.jpg`)));
});
