import test from 'node:test';
import assert from 'node:assert/strict';
import { iceServers } from './ice.js';

const db = { doc: path => ({ get: async () => ({ data: () => path === 'conversations/a_b' ? { members: ['a', 'b'] } : undefined }) }) };
const reply = (status, body) => async (url, opts) => { reply.last = { url, opts }; return { ok: status < 300, status, json: async () => body }; };

test('a member gets the temporary servers; the key stays in the request', async () => {
  const servers = [{ urls: ['turn:x'], username: 'u', credential: 'c' }];
  const out = await iceServers({ db, uid: 'a', chatId: 'a_b', keyId: 'K\n', token: ' T\n', fetch: reply(201, { iceServers: servers }) });
  assert.deepEqual(out, { iceServers: servers });
  assert.match(reply.last.url, /\/keys\/K\/credentials\/generate-ice-servers$/);
  assert.equal(reply.last.opts.headers.Authorization, 'Bearer T');
});
test('strangers, groups and unknown chats are refused without calling Cloudflare', async () => {
  const fetch = async () => { throw new Error('should not be called'); };
  for (const [uid, chatId] of [['x', 'a_b'], ['a', 'a_z'], ['a', 'g-abcdefghij'], ['a', 5]])
    await assert.rejects(iceServers({ db, uid, chatId, keyId: 'K', token: 'T', fetch }), e => ['permission-denied', 'invalid-argument'].includes(e.code));
});
test('a Cloudflare error does not leak the token', async () => {
  await assert.rejects(iceServers({ db, uid: 'a', chatId: 'a_b', keyId: 'K', token: 'SECRET', fetch: reply(401, {}) }),
    e => e.message === 'turn 401');
});
