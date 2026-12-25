// Deletes a whole chat for everybody: messages, typing marks, files, then the chat itself.
// No Firebase imports, so it can be tested on its own (npm test).
export const CHAT_ID = /^(g-[A-Za-z0-9]{10,40}|[A-Za-z0-9]{1,128}_[A-Za-z0-9]{1,128})$/;

export class Refused extends Error {
  constructor(code) { super(code); this.code = code; }
}

export async function deleteChat({ db, bucket, uid, chatId }) {
  if (typeof chatId !== 'string' || !CHAT_ID.test(chatId)) throw new Refused('invalid-argument');
  const ref = db.doc(`conversations/${chatId}`);
  const chat = (await ref.get()).data();
  if (!chat) return { deleted: false };   // already gone: a repeated call is fine
  if (!Array.isArray(chat.members) || !chat.members.includes(uid)) throw new Refused('permission-denied');
  // Either side of a pair may delete it; a group only its admin (others leave instead).
  if (chat.type === 'group' && chat.admin !== uid) throw new Refused('permission-denied');
  // Someone who was blocked cannot wipe the other person's copy.
  if (chat.type !== 'group') {
    const other = chat.members.find(m => m !== uid);
    const theirs = other && (await db.doc(`settings/${other}`).get()).data();
    if (theirs && Array.isArray(theirs.blocked) && theirs.blocked.includes(uid)) throw new Refused('permission-denied');
  }
  const files = () => bucket.deleteFiles({ prefix: `chats/${chatId}/` });
  await ref.update({ deleting: true });   // the rules refuse new messages from here on
  await files();
  await db.recursiveDelete(ref.collection('messages'));
  await db.recursiveDelete(ref.collection('typing'));
  await files();                          // an upload that was already on its way
  await ref.delete();
  return { deleted: true };
}
