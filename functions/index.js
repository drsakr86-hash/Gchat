// Runs on Google's servers for every new Gchat message and notifies the other side, even when their app is closed.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { recipients, buildPush, deadTokens } from './notify.js';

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
