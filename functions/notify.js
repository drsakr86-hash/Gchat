// What to send and to whom. No Firebase calls here, so it can be tested on its own (npm test).

const cut = (s, n) => { const a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };

const WORDS = {
  ar: { image: '📷 صورة', audio: '🎤 رسالة صوتية', file: '📎 ملف', call: '📞 مكالمة فائتة', new: 'رسالة جديدة' },
  en: { image: '📷 Photo', audio: '🎤 Voice message', file: '📎 File', call: '📞 Missed call', new: 'New message' }
};
const words = lang => WORDS[lang] || WORDS.ar;

// Muted chat or quiet hours: the recipient asked not to be disturbed (the message itself still arrives).
export function silenced(settings, chatId, now = new Date()) {
  if (!settings) return false;
  if (((settings.muted || {})[chatId] || 0) > now.getTime()) return true;
  const q = settings.quiet;
  if (!q || !q.on || !q.from || !q.to || q.from === q.to) return false;
  let t;
  try {
    t = new Intl.DateTimeFormat('en-GB', { timeZone: q.tz || 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  } catch { return false; }   // an unknown time zone must not stop notifications
  return q.from < q.to ? t >= q.from && t < q.to : t >= q.from || t < q.to;
}

export function messageText(msg, lang) {
  const w = words(lang);
  if (msg.disappearAt) return w.new;   // disappearing messages must not stay readable in the notification
  if (['image', 'audio', 'file', 'call'].includes(msg.type)) return w[msg.type];
  return cut(msg.text, 150) || w.new;
}

// Everybody in the chat except the sender. Nobody, if the sender is not a member of the chat.
export function recipients(conversation, msg) {
  const members = Array.isArray(conversation && conversation.members) ? conversation.members : [];
  return msg.senderId && members.includes(msg.senderId) ? members.filter(m => m !== msg.senderId) : [];
}

// `generic` carries only the fixed title and body: no text, no sender, no chat, no account id.
// Details go to registered web devices only: the Android app shows whatever arrives without
// knowing who is signed in, and an old-list token could be either.
export function buildPush({ tokens, senderName, msg, chatId, recipientUid, generic = false, lang }) {
  const data = generic ? { title: 'Gchat', body: words(lang).new }
    : { title: cut(senderName, 60) || words(lang).new, body: messageText(msg, lang), chatId, senderId: msg.senderId,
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
export async function deliver({ registry, send, removeLegacy, session, uid, legacy, senderName, msg, chatId, lang }) {
  const targets = await registry.targets(uid, legacy, session);
  const totals = { sent: 0, failed: 0, removed: 0, errors: [] };
  const attempt = async work => { try { await work(); } catch (e) { totals.errors.push(String(e.code || 'unknown')); } };
  for (const generic of [false, true]) {
    const group = targets.filter(t => (t.platform !== 'web') === generic);
    if (!group.length) continue;
    const tokens = group.map(t => t.token);
    await attempt(async () => {
      const res = await send(buildPush({ tokens, senderName, msg, chatId, recipientUid: uid, generic, lang }));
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
