// Runs on Google's servers for every new Gchat message and notifies the other side, even when their app is closed.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { recipients, buildPush, deadTokens } from './notify.js';
import { messageFiles } from './cleanup.js';

initializeApp();
const db = getFirestore();

export const notifyNewMessage = onDocumentCreated(
  // maxInstances is a cost guard: a burst of messages waits in a queue instead of starting more servers.
  { document: 'conversations/{chatId}/messages/{messageId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 60 },
  async event => {
    const msg = event.data && event.data.data();
    if (!msg) return;
    const { chatId } = event.params;
    const to = recipients((await db.doc(`conversations/${chatId}`).get()).data(), msg);
    if (!to.length) return;

    const [sender, ...users] = await db.getAll(...[msg.senderId, ...to].map(uid => db.doc(`users/${uid}`)));
    const senderName = sender.get('name');
    await Promise.all(users.map(async user => {
      const tokens = [...new Set(user.get('fcmTokens') || [])].slice(0, 500);
      if (!tokens.length) return;
      const res = await getMessaging().sendEachForMulticast(buildPush({ tokens, senderName, msg, chatId }));
      const dead = deadTokens(tokens, res.responses);
      if (dead.length) await user.ref.update({ fcmTokens: FieldValue.arrayRemove(...dead) });
      logger.info('notified', { sent: res.successCount, failed: res.failureCount, removed: dead.length }); // no names or text
    }));
  }
);

// Disappearing messages: deleted here, on the server, even if nobody opens the app.
// Only messages carrying `expireAt` are touched, so older history is never removed by surprise.
export const purgeExpiredMessages = onSchedule(
  { schedule: 'every 1 minutes', maxInstances: 1, memory: '256MiB', timeoutSeconds: 60 },
  async () => {
    const due = await db.collectionGroup('messages').where('expireAt', '<=', Timestamp.now()).limit(200).get();
    const bucket = getStorage().bucket();
    let removed = 0;
    for (const snap of due.docs) {
      const chat = snap.ref.parent.parent;
      try {
        // Files first: if this fails the message stays and is retried on the next run.
        await Promise.all(messageFiles(snap.data(), chat.id).map(p => bucket.file(p).delete({ ignoreNotFound: true })));
        await snap.ref.delete();
        if ((await chat.get()).get('pinnedMsgId') === snap.id) await chat.update({ pinnedMsgId: null, pinnedMsgText: '' });
        removed++;
      } catch (e) {
        logger.error('purge failed', { code: e.code }); // no ids or text
      }
    }
    if (removed) logger.info('purged', { removed });
  }
);
