// What Firebase Auth (emulator) really reports for a new account and after a password change:
// the old notification list is used only for the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createRegistry, sessionFrom } from '../functions/registry.js';

process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
const app = initializeApp({ projectId: 'demo-gchat' }, 'session');
const reg = createRegistry({ db: getFirestore(app), project: 'demo-gchat' });

// The same REST calls the web SDK makes.
async function client(method, body) {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=fake`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, returnSecureToken: true }) });
  assert.ok(r.ok, method + ' ' + r.status);
  return r.json();
}

test('new account: old-list tokens are used; after a password change: none', { timeout: 120_000 }, async () => {
  const email = `s${Date.now()}@example.com`;
  const u = await client('signUp', { email, password: 'first-password' });
  const read = async () => sessionFrom(await getAuth(app).getUser(u.localId));
  const list = async () => (await reg.targets(u.localId, ['old-token'], await read())).map(t => t.token);
  assert.deepEqual(await list(), ['old-token']);
  await new Promise(r => setTimeout(r, 62_000));   // past the new-account allowance
  // Confirming the e-mail (every Gchat user does) must not look like a password change.
  await client('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: u.idToken });
  const { oobCodes } = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/demo-gchat/oobCodes`)).json();
  await client('update', { oobCode: oobCodes.findLast(c => c.requestType === 'VERIFY_EMAIL' && c.email === email).oobCode });
  assert.ok((await getAuth(app).getUser(u.localId)).emailVerified);
  assert.deepEqual(await list(), ['old-token']);
  await client('update', { idToken: u.idToken, password: 'second-password' });
  const after = await read();
  assert.ok(after.validSince > after.createdAt + 60, JSON.stringify(after));
  assert.deepEqual(await list(), []);
});
