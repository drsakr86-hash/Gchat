import test from 'node:test';
import assert from 'node:assert/strict';
import { messageText, recipients, buildPush, deadTokens } from './notify.js';

test('the other member is notified, never the sender', () => {
  assert.deepEqual(recipients({ members: ['a', 'b'] }, { senderId: 'a' }), ['b']);
  assert.deepEqual(recipients({ members: ['a', 'b'] }, { senderId: 'x' }), []);
  assert.deepEqual(recipients(undefined, { senderId: 'a' }), []);
});
test('text per message type; long text is cut; disappearing text is hidden', () => {
  assert.equal(messageText({ type: 'text', text: 'أهلا' }), 'أهلا');
  assert.equal(messageText({ type: 'image' }), '📷 صورة');
  assert.equal(messageText({ type: 'audio' }), '🎤 رسالة صوتية');
  assert.equal(Array.from(messageText({ type: 'text', text: '😀'.repeat(400) })).length, 151);
  assert.equal(messageText({ type: 'text', text: 'سر', disappearAt: new Date() }), 'رسالة جديدة');
});
test('push is data-only with string values', () => {
  const p = buildPush({ tokens: ['t'], senderName: undefined, msg: { type: 'text', text: 'x', senderId: 'a' }, chatId: 'a_b' });
  assert.equal(p.notification, undefined);
  assert.ok(Object.values(p.data).every(v => typeof v === 'string'));
});
test('only unregistered phones are forgotten', () => {
  const r = [{ success: true }, { success: false, error: { code: 'messaging/registration-token-not-registered' } }, { success: false, error: { code: 'messaging/internal-error' } }];
  assert.deepEqual(deadTokens(['1', '2', '3'], r), ['2']);
});
