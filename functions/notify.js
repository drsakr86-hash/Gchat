// What to send and to whom. No Firebase calls here, so it can be tested on its own (npm test).

const cut = (s, n) => { const a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };

const KINDS = { image: '📷 صورة', audio: '🎤 رسالة صوتية', file: '📎 ملف' };

export function messageText(msg) {
  if (msg.disappearAt) return 'رسالة جديدة';   // disappearing messages must not stay readable in the notification
  if (KINDS[msg.type]) return KINDS[msg.type];
  return cut(msg.text, 150) || 'رسالة جديدة';
}

// Everybody in the chat except the sender. Nobody, if the sender is not a member of the chat.
export function recipients(conversation, msg) {
  const members = Array.isArray(conversation && conversation.members) ? conversation.members : [];
  return msg.senderId && members.includes(msg.senderId) ? members.filter(m => m !== msg.senderId) : [];
}

// `generic` carries only the fixed title and body: no text, no sender, no chat, no account id.
// Details go to registered web devices only: the Android app shows whatever arrives without
// knowing who is signed in, and an old-list token could be either.
export function buildPush({ tokens, senderName, msg, chatId, recipientUid, generic = false }) {
  const data = generic ? { title: 'Gchat', body: 'رسالة جديدة' }
    : { title: cut(senderName, 60) || 'رسالة جديدة', body: messageText(msg), chatId, senderId: msg.senderId,
      ...(recipientUid ? { recipientUid } : {}) };
  return {
    tokens,
    data,
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    android: { priority: 'high', ttl: 86400000 }   // a waiting push expires after a day, not four weeks
  };
}

const GONE = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];
export const deadTokens = (tokens, responses) =>
  tokens.filter((_, i) => responses[i] && !responses[i].success && GONE.includes(responses[i].error && responses[i].error.code));

// Sends one message to one user and cleans up tokens that Firebase reports as gone.
export async function deliver({ registry, send, removeLegacy, session, uid, legacy, senderName, msg, chatId }) {
  const targets = await registry.targets(uid, legacy, session);
  const totals = { sent: 0, failed: 0, removed: 0, errors: [] };
  const attempt = async work => { try { await work(); } catch (e) { totals.errors.push(String(e.code || 'unknown')); } };
  for (const generic of [false, true]) {
    const group = targets.filter(t => (t.platform !== 'web') === generic);
    if (!group.length) continue;
    const tokens = group.map(t => t.token);
    await attempt(async () => {
      const res = await send(buildPush({ tokens, senderName, msg, chatId, recipientUid: uid, generic }));
      totals.sent += res.successCount;
      totals.failed += res.failureCount;
      const dead = deadTokens(tokens, res.responses);
      for (const t of group) if (t.deviceId && dead.includes(t.token)) await attempt(() => registry.removeDead(uid, t.deviceId, t.tokenHash));
      const old = dead.filter(t => (legacy || []).includes(t));
      if (old.length) await attempt(() => removeLegacy(old));
      totals.removed += dead.length;
    });
  }
  return totals;
}
