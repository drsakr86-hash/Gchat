import test from 'node:test';
import assert from 'node:assert/strict';
import { messageText, recipients, buildPush, deadTokens, deliver } from './notify.js';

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

// ── delivery across the new private records and the old list ──
function fakes(targets, goneTokens = []) {
  const sent = [], deadRecords = [], deadLegacy = [];
  return {
    sent, deadRecords, deadLegacy,
    args: {
      uid: 'bob', session: { disabled: false, validSince: 0 }, senderName: 'Alice', chatId: 'a_b', msg: { senderId: 'alice', text: 'secret', type: 'text' },
      legacy: targets.filter(t => !t.deviceId).map(t => t.token),
      registry: { targets: async () => targets, removeDead: async (...a) => deadRecords.push(a) },
      removeLegacy: async d => deadLegacy.push(...d),
      send: async m => { sent.push(m); const responses = m.tokens.map(t => goneTokens.includes(t)
        ? { success: false, error: { code: 'messaging/registration-token-not-registered' } } : { success: true });
        return { responses, successCount: responses.filter(r => r.success).length, failureCount: responses.filter(r => !r.success).length }; }
    }
  };
}
const rec = (token, platform, deviceId = 'd-' + token) => ({ token, platform, deviceId, tokenHash: 'h-' + token });

test('only registered web devices get name and text; Android and unknown do not', async () => {
  const f = fakes([rec('web1', 'web'), rec('and1', 'android'), { token: 'old1', platform: 'unknown' }]);
  await deliver(f.args);
  const by = Object.fromEntries(f.sent.flatMap(m => m.tokens.map(t => [t, m])));
  assert.deepEqual(Object.keys(by).sort(), ['and1', 'old1', 'web1']);
  assert.equal(f.sent.flatMap(m => m.tokens).length, 3);   // each token once
  assert.deepEqual(by.and1.data, { title: 'Gchat', body: 'رسالة جديدة' });
  assert.ok(!JSON.stringify(by.and1).includes('secret') && !JSON.stringify(by.and1).includes('Alice'));
  assert.deepEqual(by.old1.data, { title: 'Gchat', body: 'رسالة جديدة' });
  assert.deepEqual([by.web1.data.chatId, by.web1.data.senderId, by.web1.data.recipientUid], ['a_b', 'alice', 'bob']);
  assert.deepEqual([by.web1.data.title, by.web1.data.body], ['Alice', 'secret']);
  assert.equal(by.web1.android.ttl, 86400000);
});

test('a gone token is removed from the place it was in, and only it', async () => {
  const f = fakes([rec('a', 'web'), rec('b', 'web'), { token: 'old', platform: 'unknown' }], ['a', 'old']);
  await deliver(f.args);
  assert.deepEqual(f.deadRecords, [['bob', 'd-a', 'h-a']]);
  assert.deepEqual(f.deadLegacy, ['old']);
});

test('nobody to send to: nothing is sent', async () => {
  const f = fakes([]);
  await deliver(f.args);
  assert.equal(f.sent.length, 0);
});

test('a failing send or clean-up does not stop the other group, and records only the error code', async () => {
  const f = fakes([rec('web1', 'web'), rec('and1', 'android')], ['and1']);
  const send = f.args.send;
  f.args.send = async m => { if (m.tokens[0] === 'web1') throw Object.assign(new Error('web1 leaked in message'), { code: 'messaging/internal-error' }); return send(m); };
  f.args.registry.removeDead = async () => { throw Object.assign(new Error('x'), { code: 14 }); };
  const totals = await deliver(f.args);
  assert.deepEqual(totals.errors, ['messaging/internal-error', '14']);
  assert.equal(f.sent.length, 1);
  assert.ok(!JSON.stringify(totals).includes('web1'));
});

test('an unknown or missing platform never receives message content, whatever the message type', async () => {
  for (const msg of [{ type: 'text', text: 'secret' }, { type: 'image', url: 'https://x/secret' }, { type: 'audio' }, { type: 'file', fileName: 'secret.pdf' }]) {
    const f = fakes([{ token: 'u', platform: 'unknown' }, { token: 'n' }, { token: 'w', platform: 'WEB' }]);
    await deliver({ ...f.args, msg: { ...msg, senderId: 'alice' } });
    assert.equal(f.sent.length, 1);
    assert.deepEqual(f.sent[0].tokens, ['u', 'n', 'w']);
    assert.deepEqual(f.sent[0].data, { title: 'Gchat', body: 'رسالة جديدة' });
    assert.ok(!/secret|Alice|📷|🎤|📎/.test(JSON.stringify(f.sent[0])));
    assert.equal(f.sent[0].notification, undefined);   // data only: nothing is drawn by FCM itself
  }
});

test('Android, unknown and missing platform learn nothing about the chat or the people', async () => {
  for (const platform of ['android', 'unknown', undefined]) {
    const f = fakes([{ token: 't', platform }]);
    await deliver({ ...f.args, uid: 'uid-recipient', chatId: 'uid-recipient_uid-sender', senderName: 'Alice',
      msg: { type: 'text', text: 'secret', senderId: 'uid-sender' } });
    const { tokens, ...rest } = f.sent[0];
    assert.deepEqual(rest.data, { title: 'Gchat', body: 'رسالة جديدة' });
    assert.ok(!/uid-|secret|Alice|chatId|senderId|recipientUid/.test(JSON.stringify(rest)));
  }
});
