import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { parse, keyMatchesDevice, signatureValid, registerPayload, releasePayload, sha256hex } from './device-auth.js';
import { testDevice } from './device-fixture.js';

const d = await testDevice();
const base = { project: 'demo-gchat', deviceId: d.deviceId, nonce: 'A'.repeat(22), uid: 'alice', tokenHash: sha256hex('tok'), platform: 'web' };

test('a WebCrypto signature verifies on the server', async () => {
  assert.ok(signatureValid(d.publicKey, registerPayload(base), await d.sign(registerPayload(base))));
});

test('changing any signed field breaks the signature', async () => {
  const sig = await d.sign(registerPayload(base));
  const changes = { project: 'other', deviceId: sha256hex('x'), nonce: 'B'.repeat(22), uid: 'bob', tokenHash: sha256hex('t2'), platform: 'android' };
  for (const [k, v] of Object.entries(changes)) assert.equal(signatureValid(d.publicKey, registerPayload({ ...base, [k]: v }), sig), false, k);
});

test('a signature for one operation is useless for the other', async () => {
  assert.equal(signatureValid(d.publicKey, releasePayload(base), await d.sign(registerPayload(base))), false);
  assert.equal(signatureValid(d.publicKey, registerPayload(base), await d.sign(releasePayload(base))), false);
});

test('another device key does not verify, and does not match the device id', async () => {
  const e = await testDevice();
  assert.equal(signatureValid(d.publicKey, registerPayload(base), await e.sign(registerPayload(base))), false);
  assert.equal(keyMatchesDevice(e.publicKey, d.deviceId), false);
  assert.ok(keyMatchesDevice(d.publicKey, d.deviceId));
});

test('garbage keys and signatures are refused, not thrown', () => {
  assert.equal(signatureValid('B' + 'A'.repeat(86), 'x', 'A'.repeat(86)), false);
  assert.equal(signatureValid(d.publicKey, 'x', ''), false);
});

test('the private key cannot be exported', async () => {
  for (const f of ['pkcs8', 'jwk']) await assert.rejects(webcrypto.subtle.exportKey(f, d.keys.privateKey));
});

test('requests must have exactly the expected, well formed fields', async () => {
  const fields = ['deviceId', 'publicKey', 'nonce', 'token', 'platform', 'signature'];
  const good = await d.register('alice', 'tok');
  assert.equal(parse(good, fields), good);
  const bad = [null, [], 'x', { ...good, extra: '1' }, { ...good, token: '' }, { ...good, token: 'a b' },
    { ...good, token: 'x'.repeat(4097) }, { ...good, token: 5 }, { ...good, platform: 'ios' }, { ...good, nonce: 'short' },
    { ...good, deviceId: '../x' }, { ...good, signature: good.signature.slice(1) }];
  for (const b of bad) assert.throws(() => parse(b, fields), e => !!e.reason);
});
