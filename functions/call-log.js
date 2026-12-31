// The line a finished call leaves in the chat. Written by the server, so it is there even if a phone
// closed the app, and no client can invent one (the rules allow no client to create type "call").
export const PREVIEW = '📞 مكالمة صوتية';
export const VIDEO_PREVIEW = '📹 مكالمة فيديو';

export function outcomeOf(before, after) {
  if (!before || !after || before.status === after.status) return null;
  if (before.status === 'active') return after.status === 'ended' ? 'answered' : null;
  if (before.status !== 'ringing') return null;
  return { ended: 'missed', declined: 'declined', busy: 'busy' }[after.status] || null;
}

// `seconds` counts only for an answered call.
export async function writeLog({ db, FieldValue, callId, call, outcome, seconds }) {
  const chat = db.doc(`conversations/${call.chatId}`);
  const message = db.doc(`conversations/${call.chatId}/messages/call_${callId}`);
  return db.runTransaction(async tx => {
    const [c, m] = [await tx.get(chat), await tx.get(message)];
    const members = c.exists ? c.data().members || [] : [];
    if (m.exists || !members.includes(call.from) || !members.includes(call.to)) return false;
    // The person called has already seen an answered or declined call on their screen.
    const unseen = outcome === 'missed' || outcome === 'busy';
    tx.create(message, {
      type: 'call', outcome, duration: outcome === 'answered' ? Math.max(0, Math.min(86400, Math.round(seconds) || 0)) : 0,
      ...(call.video === true && { video: true }), senderId: call.from, time: FieldValue.serverTimestamp(), readBy: unseen ? [call.from] : [call.from, call.to]
    });
    const change = { lastMsg: call.video === true ? VIDEO_PREVIEW : PREVIEW, lastTime: FieldValue.serverTimestamp() };
    if (unseen) change[`unreadCount.${call.to}`] = FieldValue.increment(1);
    tx.update(chat, change);
    return true;
  });
}
