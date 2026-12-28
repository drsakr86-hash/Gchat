// Proof that a request comes from the holder of a device key (ECDSA P-256). No Firebase here (npm test).
// A device is its key: deviceId = SHA-256(public key). The private key never leaves the browser.
import { createHash, createPublicKey, verify } from 'node:crypto';

export const sha256hex = v => createHash('sha256').update(v).digest('hex');

// The signed bytes. The first element separates the two operations; the order never changes.
export const registerPayload = o => JSON.stringify(
  ['gchat:device:register:v1', o.project, o.deviceId, o.nonce, o.uid, o.tokenHash, o.platform]);
export const releasePayload = o => JSON.stringify(
  ['gchat:device:release:v1', o.project, o.deviceId, o.nonce, o.uid]);

export class BadRequest extends Error {
  constructor(reason) { super(reason); this.reason = reason; }   // the reason never contains input
}

const FORMATS = {
  deviceId: /^[0-9a-f]{64}$/,
  publicKey: /^B[A-Za-z0-9_-]{86}$/,   // 65 raw bytes, uncompressed point
  signature: /^[A-Za-z0-9_-]{86}$/,    // r||s, 64 bytes
  nonce: /^([A-Za-z0-9_-]{22})?$/,     // 128 bits from the server, empty for a device it never saw
  token: /^[\x21-\x7e]{1,4096}$/,
  platform: /^(web|android|android-call)$/,
  uid: /^[A-Za-z0-9_-]{1,128}$/
};

// Exactly these fields, each well formed.
export function parse(data, fields) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BadRequest('shape');
  if (Object.keys(data).sort().join() !== [...fields].sort().join()) throw new BadRequest('fields');
  for (const f of fields) if (typeof data[f] !== 'string' || !FORMATS[f].test(data[f])) throw new BadRequest(f);
  return data;
}

export function keyMatchesDevice(publicKey, deviceId) {
  return sha256hex(Buffer.from(publicKey, 'base64url')) === deviceId;
}

export function signatureValid(publicKey, payload, signature) {
  try {
    const raw = Buffer.from(publicKey, 'base64url');
    if (raw.length !== 65 || raw[0] !== 4) return false;
    const key = createPublicKey({ format: 'jwk', key: {
      kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
    return verify('sha256', Buffer.from(payload, 'utf8'), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'));
  } catch {
    return false;   // e.g. a point that is not on the curve
  }
}
