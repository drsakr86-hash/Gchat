// Copies a photo, voice note or file into another chat's folder so it can be forwarded there.
// No Firebase imports, so it can be tested on its own (npm test).
import { randomUUID } from 'node:crypto';
import { messageFiles } from './cleanup.js';
import { CHAT_ID, Refused } from './delete-chat.js';

export async function forwardCopy({ db, bucket, uid, data, now = Date.now(), token = randomUUID() }) {
  const { from, messageId, to } = data || {};
  const okId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
  if (![from, to].every(c => typeof c === 'string' && CHAT_ID.test(c)) || !okId(messageId)) throw new Refused('invalid-argument');
  const [source, target, message] = await Promise.all(
    [`conversations/${from}`, `conversations/${to}`, `conversations/${from}/messages/${messageId}`].map(async p => (await db.doc(p).get()).data()));
  const member = c => !!c && Array.isArray(c.members) && c.members.includes(uid) && !c.deleting;
  if (!member(source) || !member(target) || !message) throw new Refused('permission-denied');
  // Only what this person can actually see.
  if (message.deleted || message.disappearAt) throw new Refused('permission-denied');
  if (source.type === 'group') {
    const joined = source.joinedAt && source.joinedAt[uid];
    if (!joined || !message.time || message.time.toMillis() < joined.toMillis()) throw new Refused('permission-denied');
  }
  const [path] = messageFiles(message, from);
  if (!path) throw new Refused('invalid-argument');
  const name = path.split('/').pop().replace(/^\d+_/, '');
  const dest = message.fileUrl ? `chats/${to}/files/${now}_${name}` : `chats/${to}/${now}_${name}`;
  const copy = bucket.file(dest);
  await bucket.file(path).copy(copy);
  await copy.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });   // its own link, not the source's
  return { url: `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(dest)}?alt=media&token=${token}` };
}
