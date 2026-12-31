// «حذف حسابي»: removes the person, what they sent and their files. What others wrote stays with them.
// No Firebase imports, so it can be tested on its own (npm test) and on the emulator.
import { randomBytes } from 'node:crypto';
import { messageFiles } from './cleanup.js';

export const GONE = 'حساب محذوف';   // the name left on the card, so the other side knows who the chat was with
const millis = t => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);

async function sweepMessages({ db, bucket, uid, touched }) {
  for (;;) {
    const page = (await db.collectionGroup('messages').where('senderId', '==', uid).limit(300).get()).docs;
    if (!page.length) return;
    for (const snap of page) {
      const [, chatId, , id] = snap.ref.path.split('/'), msg = snap.data();
      // The file first: if this fails the message stays and a second attempt finds it again.
      await Promise.all(messageFiles(msg, chatId).map(p => bucket.file(p).delete({ ignoreNotFound: true })));
      await snap.ref.delete();
      const t = touched.get(chatId) || { newest: 0, ids: new Set() };
      t.newest = Math.max(t.newest, millis(msg.time)); t.ids.add(id);
      touched.set(chatId, t);
    }
  }
}

async function tidyChat({ db, bucket, FieldValue, uid, chatId, gone }) {
  const ref = db.doc(`conversations/${chatId}`);
  const chat = (await ref.get()).data();
  if (!chat) return;
  const member = Array.isArray(chat.members) && chat.members.includes(uid), group = chat.type === 'group';
  const others = (chat.members || []).filter(m => m !== uid);
  const last = (await ref.collection('messages').orderBy('time', 'desc').limit(1).get()).docs[0];
  // Nobody else's words left in it: the whole chat goes.
  if (member && (group ? !others.length : !last)) {
    await bucket.deleteFiles({ prefix: `chats/${chatId}/` });
    await db.recursiveDelete(ref.collection('messages'));
    await db.recursiveDelete(ref.collection('typing'));
    await ref.delete();
    return;
  }
  const change = {};
  const stale = gone && gone.newest > millis(last && last.data().time);
  if (stale) change.lastMsg = '';   // the list must not keep showing their words
  if (gone && gone.ids.has(chat.pinnedMsgId)) Object.assign(change, { pinnedMsgId: null, pinnedMsgText: '' });
  if (member) {
    await db.doc(`conversations/${chatId}/typing/${uid}`).delete();
    change[`unreadCount.${uid}`] = FieldValue.delete();
    if (group) {
      change.members = FieldValue.arrayRemove(uid);
      change[`joinedAt.${uid}`] = FieldValue.delete();
      if (chat.admin === uid) change.admin = others[0];
    } else {
      change.closed = true;   // the rules refuse new messages and calls from here on
      if (stale) change[`unreadCount.${others[0]}`] = 0;
    }
  }
  if (Object.keys(change).length) await ref.update(change);
}

export async function deleteAccount({ db, bucket, auth, FieldValue, uid }) {
  const touched = new Map();
  const mine = (await db.collection('conversations').where('members', 'array-contains', uid).get()).docs.map(d => d.id);
  await sweepMessages({ db, bucket, uid, touched });
  for (const chatId of new Set([...mine, ...touched.keys()]))
    await tidyChat({ db, bucket, FieldValue, uid, chatId, gone: touched.get(chatId) });
  await sweepMessages({ db, bucket, uid, touched });   // anything sent while this was running

  for (const field of ['from', 'to'])
    for (const d of (await db.collection('calls').where(field, '==', uid).get()).docs) await db.recursiveDelete(d.ref);

  // Phones stop receiving for this account.
  const nonce = () => randomBytes(16).toString('base64url');
  for (const d of (await db.collection('fcmDevices').where('uid', '==', uid).get()).docs)
    await d.ref.update({ uid: null, tokenHash: null, nonce: nonce() });
  for (const d of (await db.collection('fcmTokenOwners').where('uid', '==', uid).get()).docs) await d.ref.update({ uid: null });
  await db.recursiveDelete(db.doc(`privateUserData/${uid}`));
  await db.doc(`fcmRate/${uid}`).delete();

  for (const d of (await db.collection('usernames').where('uid', '==', uid).get()).docs) await d.ref.delete();
  await db.doc(`settings/${uid}`).delete();
  await db.doc(`presence/${uid}`).delete();
  await bucket.deleteFiles({ prefix: `avatars/${uid}/` });
  await db.doc(`users/${uid}`).delete();
  await db.doc(`profiles/${uid}`).set({ uid, name: GONE, deleted: true });
  // Last: if anything above failed, the person can still sign in and try again.
  await auth.deleteUser(uid);
  return { deleted: true };
}
