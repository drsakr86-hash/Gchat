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

export function buildPush({ tokens, senderName, msg, chatId }) {
  return {
    tokens,
    data: { title: cut(senderName, 60) || 'رسالة جديدة', body: messageText(msg), chatId, senderId: msg.senderId },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    android: { priority: 'high' }
  };
}

const GONE = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];
export const deadTokens = (tokens, responses) =>
  tokens.filter((_, i) => responses[i] && !responses[i].success && GONE.includes(responses[i].error && responses[i].error.code));
