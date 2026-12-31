// A report of a person or a message. Kept for the app's administrator (Firebase console, collection "reports").
// The server copies the message itself, so a report cannot be invented and stays after the message is removed.
import { CHAT_ID, Refused } from './delete-chat.js';

export const REASONS = ['harassment', 'abuse', 'spam', 'impersonation', 'other'];
const ID = /^[^/]{1,200}$/;
const short = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

export async function fileReport({ db, FieldValue, uid, data }) {
  const { chatId, messageId, reason, note = '' } = data || {};
  let { about } = data || {};
  if (typeof chatId !== 'string' || !CHAT_ID.test(chatId) || !REASONS.includes(reason) || typeof note !== 'string' || note.length > 500
      || (messageId !== undefined && !(typeof messageId === 'string' && ID.test(messageId)))) throw new Refused('invalid-argument');
  const chat = (await db.doc(`conversations/${chatId}`).get()).data();
  if (!chat || !Array.isArray(chat.members) || !chat.members.includes(uid)) throw new Refused('permission-denied');
  let message = null;
  if (messageId !== undefined) {
    const m = (await db.doc(`conversations/${chatId}/messages/${messageId}`).get()).data();
    if (!m) throw new Refused('not-found');
    // In a group you can only report what you were able to see.
    const joined = chat.type === 'group' && chat.joinedAt?.[uid];
    if (joined && m.time.toMillis() < joined.toMillis()) throw new Refused('permission-denied');
    about = m.senderId;
    message = {
      type: short(m.type, 20), text: short(m.text, 2000), fileName: short(m.fileName, 300),
      url: short(m.imageUrl || m.audioUrl || m.fileUrl, 1000)
    };
  } else if (chat.type === 'group' || !chat.members.includes(about)) throw new Refused('invalid-argument');
  if (typeof about !== 'string' || !ID.test(about) || about === uid) throw new Refused('invalid-argument');
  const person = (await db.doc(`users/${about}`).get()).data();
  // One report per person and message: sending it again only updates it.
  await db.doc(`reports/${uid}_${chatId}_${messageId ?? about}`).set({
    from: uid, about, aboutName: short(person?.name, 100), chatId, messageId: messageId ?? null,
    reason, note, message, status: 'new', createdAt: FieldValue.serverTimestamp()
  });
  return { sent: true };
}
