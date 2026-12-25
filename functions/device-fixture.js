// A browser-like device for tests: WebCrypto, non-extractable private key, same payloads as index.html.
import { webcrypto } from 'node:crypto';
import { registerPayload, releasePayload, sha256hex } from './device-auth.js';

export async function testDevice(project = 'demo-gchat') {
  const keys = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const raw = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey));
  const publicKey = raw.toString('base64url'), deviceId = sha256hex(raw);
  const sign = async text => Buffer.from(await webcrypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, Buffer.from(text))).toString('base64url');
  return {
    keys, publicKey, deviceId, sign,
    async register(uid, token, nonce = '', platform = 'web') {
      return { deviceId, publicKey, nonce, token, platform,
        signature: await sign(registerPayload({ project, deviceId, nonce, uid, tokenHash: sha256hex(token), platform })) };
    },
    async release(uid, nonce) {
      return { deviceId, publicKey, uid, nonce, signature: await sign(releasePayload({ project, deviceId, nonce, uid })) };
    }
  };
}
