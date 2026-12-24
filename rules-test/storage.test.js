// Runs storage.rules in the local emulator with invented users. Never touches the real project.
import test, { before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { ref, uploadBytes, uploadBytesResumable, getDownloadURL, getBytes, deleteObject, listAll } from 'firebase/storage';

let env, a, b, x, anon;
const data = new Uint8Array([1, 2, 3]);
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-gchat', storage: { host: '127.0.0.1', port: 9199, rules: fs.readFileSync(new URL('../storage.rules', import.meta.url), 'utf8') } });
  [a, b, x] = ['a1', 'b2', 'x3'].map(u => env.authenticatedContext(u).storage()); anon = env.unauthenticatedContext().storage();
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async c => { await uploadBytes(ref(c.storage(), 'chats/a1_b2/photo.jpg'), data); });
});

test('both members upload the way the app does, and open each other\'s files', async () => {
  for (const s of [a, b]) {
    for (const p of ['1_صورة.jpg', 'voice_1.webm', 'files/1_report.pdf']) {
      const t = await ok(uploadBytesResumable(ref(s, `chats/a1_b2/${s === a ? 'a' : 'b'}${p}`), data).then(r => r));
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
  await no(getBytes(ref(env.authenticatedContext('a').storage(), 'chats/a1_b2/photo.jpg')));
  await no(uploadBytes(ref(b, 'chats/a1_b2/photo.jpg'), data)); await no(deleteObject(ref(b, 'chats/a1_b2/photo.jpg')));
});
