import test from 'node:test';
import assert from 'node:assert/strict';
import { callEvent, ringDevices } from './call-push.js';

const call = { from: 'alice', to: 'bob', chatId: 'alice_bob', status: 'ringing', offer: 'sdp' };
function fakes(records) {
  const sent = [], removed = [];
  return { sent, removed,
    registry: { targets: async (uid, legacy) => (assert.equal(uid, 'bob'), assert.deepEqual(legacy, []), records), removeDead: async (...a) => removed.push(a) },
    send: async m => { sent.push(m); return { successCount: m.tokens.length, failureCount: 0, responses: m.tokens.map(() => ({ success: true })) }; } };
}
const rec = (token, platform) => ({ token, platform, deviceId: 'd-' + token, tokenHash: 'h-' + token });
const ring = (f, extra = {}) => ringDevices({ ...f, session: {}, type: 'call', callId: 'c1', call, ...extra });

test('a new ringing call rings; leaving "ringing" stops it; nothing else does anything', () => {
  assert.equal(callEvent(undefined, call), 'call');
  for (const status of ['active', 'declined', 'busy', 'ended']) assert.equal(callEvent(call, { ...call, status }), 'call-end');
  assert.equal(callEvent(call, call), null);
  assert.equal(callEvent({ ...call, status: 'active' }, { ...call, status: 'ended' }), null);
  assert.equal(callEvent(call, undefined), null);
});

test('only apps that can ring get it, and it says nothing about who is calling', async () => {
  const f = fakes([rec('new', 'android-call'), rec('old', 'android'), rec('web', 'web'), { token: 'x', platform: 'unknown' }]);
  await ring(f);
  assert.deepEqual(f.sent, [{ tokens: ['new'], data: { type: 'call', callId: 'c1' }, android: { priority: 'high', ttl: 30000 } }]);
});

test('a muted chat does not ring, but ringing is still stopped', async () => {
  const settings = { muted: { alice_bob: Date.now() + 60000 } };
  const f = fakes([rec('new', 'android-call')]);
  await ring(f, { settings });
  assert.equal(f.sent.length, 0);
  await ring(f, { settings, type: 'call-end' });
  assert.equal(f.sent[0].data.type, 'call-end');
});

test('a token Firebase no longer knows is removed', async () => {
  const f = fakes([rec('gone', 'android-call')]);
  f.send = async () => ({ successCount: 0, failureCount: 1, responses: [{ success: false, error: { code: 'messaging/registration-token-not-registered' } }] });
  await ring(f);
  assert.deepEqual(f.removed, [['bob', 'd-gone', 'h-gone']]);
});
