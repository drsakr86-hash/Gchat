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
// Auth users live in demo-gchat (the emulator's project); Firestore data in a project of its own,
// because rules.test.js wipes demo-gchat while this file runs.
const db = getFirestore(initializeApp({ projectId: 'demo-gchat-session' }, 'session-db'));
const reg = createRegistry({ db, project: 'demo-gchat-session' });

// The same REST calls the web SDK makes.
async function client(method, body) {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:${method}?key=fake`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, returnSecureToken: true }) });
  assert.ok(r.ok, method + ' ' + r.status);
  return r.json();
}

const pause = ms => new Promise(r => setTimeout(r, ms));
let n = 0;
async function account() {
  // Sign up early in a second: the emulator takes the two timestamps a moment apart.
  while (Date.now() % 1000 > 300) await pause(20);
  const email = `s${Date.now()}-${n++}@example.com`;
  const u = await client('signUp', { email, password: 'first-password' });
  const read = async () => sessionFrom(await getAuth(app).getUser(u.localId));
  const list = async () => (await reg.targets(u.localId, ['old-token'], await read())).map(t => t.token);
  return { ...u, email, read, list };
}
async function verifyEmail(u) {
  await client('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: u.idToken });
  const { oobCodes } = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/demo-gchat/oobCodes`)).json();
  await client('update', { oobCode: oobCodes.findLast(c => c.requestType === 'VERIFY_EMAIL' && c.email === u.email).oobCode });
  assert.ok((await getAuth(app).getUser(u.localId)).emailVerified);
}

test('new account and e-mail confirmation: the old list is used', async () => {
  const u = await account(), before = await u.read();
  assert.ok(before.validSince <= before.createdAt, JSON.stringify(before));
  assert.deepEqual(await u.list(), ['old-token']);
  // A registered device record with the real sign-in time is sent too.
  const authTime = JSON.parse(Buffer.from(u.idToken.split('.')[1], 'base64url')).auth_time;
  await db.doc(`privateUserData/${u.localId}/fcmTokens/d1`).set({ token: 'mine', platform: 'web', authTime });
  assert.deepEqual((await u.list()).sort(), ['mine', 'old-token']);
  await pause(2000);
  await verifyEmail(u);   // every Gchat user does this; it must not look like a password change
  assert.deepEqual(await u.read(), before);
  assert.deepEqual((await u.list()).sort(), ['mine', 'old-token']);
});

test('password change seconds after sign-up: the old list is not used', async () => {
  const u = await account();
  await verifyEmail(u);
  await db.doc(`privateUserData/${u.localId}/fcmTokens/d1`)
    .set({ token: 'mine', platform: 'web', authTime: (await u.read()).createdAt });
  assert.deepEqual((await u.list()).sort(), ['mine', 'old-token']);   // both were sent before the change
  await pause(2000);
  await client('update', { idToken: u.idToken, password: 'second-password' });
  const after = await u.read();
  assert.ok(after.validSince > after.createdAt && after.validSince - after.createdAt < 60, JSON.stringify(after));
  assert.deepEqual(await u.list(), []);
});

test('password reset: the old list is not used', async () => {
  const u = await account();
  await pause(2000);
  await client('sendOobCode', { requestType: 'PASSWORD_RESET', email: u.email });
  const { oobCodes } = await (await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/demo-gchat/oobCodes`)).json();
  const oobCode = oobCodes.findLast(c => c.requestType === 'PASSWORD_RESET' && c.email === u.email).oobCode;
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=fake`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode, newPassword: 'third-password' }) });
  assert.ok(r.ok, 'reset ' + r.status);
  assert.deepEqual(await u.list(), []);
});
