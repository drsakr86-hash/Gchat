// Runs on Google's servers for every new Gchat message and notifies the other side, even when their app is closed.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { onDocumentCreated, onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { recipients, deliver, silenced } from './notify.js';
import { forwardCopy } from './forward.js';
import { messageFiles } from './cleanup.js';
import { removeUnsentFiles } from './unsend.js';
import { deleteChat, Refused } from './delete-chat.js';
import { createRegistry, sessionFrom } from './registry.js';
import { BadRequest } from './device-auth.js';
import { createLimiter } from './limiter.js';
import { defineSecret } from 'firebase-functions/params';
import { iceServers } from './ice.js';
import { callEvent, ringDevices } from './call-push.js';
import { findProfile, syncProfile } from './profiles.js';
import { outcomeOf, writeLog } from './call-log.js';
import { deleteAccount } from './account.js';
import { fileReport } from './report.js';

initializeApp();
const db = getFirestore();
const project = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId;
const registry = createRegistry({ db, project });

// App Check is deliberately not enforced yet (decided after the migration).
// Cost guard: two small instances (a fraction of a CPU, one request at a time each).
const CALL = { maxInstances: 2, memory: '256MiB', cpu: 'gcf_gen1', timeoutSeconds: 30, enforceAppCheck: false };
// Per instance and per minute. The address can be forged by a caller, so `total` is the real bound.
const registerLimit = createLimiter({ perKey: 10, total: 60 });
const releaseLimit = createLimiter({ perKey: 10, total: 30 });
const deleteLimit = createLimiter({ perKey: 10, total: 30 });
const forwardLimit = createLimiter({ perKey: 20, total: 60 });
const callLimit = createLimiter({ perKey: 20, total: 60 });
const TURN_KEY_ID = defineSecret('TURN_KEY_ID');
const TURN_KEY_API_TOKEN = defineSecret('TURN_KEY_API_TOKEN');
const findLimit = createLimiter({ perKey: 10, total: 60 });
const accountLimit = createLimiter({ perKey: 3, total: 10 });
const reportLimit = createLimiter({ perKey: 5, total: 60 });
const busy = () => new HttpsError('resource-exhausted', 'later');   // not logged: a flood must not fill the logs

async function deviceCall(op, work) {
  try {
    const res = await work();
    logger.info('device', { op, status: res.status });   // never tokens, keys, signatures or ids
    return res;
  } catch (e) {
    if (e instanceof BadRequest) throw new HttpsError('invalid-argument', e.reason);
    logger.error('device failed', { op, code: e.code });   // not e.message: it can quote input
    throw new HttpsError('internal', 'failed');
  }
}

export const registerDevice = onCall(CALL, req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!registerLimit(req.auth.uid)) throw busy();
  return deviceCall('register', () => registry.register(req.auth.uid, req.auth.token.auth_time, req.data));
});

// No sign-in required: a sign-out made offline arrives later, signed with the device key.
export const releaseDevice = onCall(CALL, req => {
  if (!releaseLimit(req.rawRequest?.ip || 'unknown')) throw busy();
  return deviceCall('release', () => registry.release(req.data));
});

export const deleteConversation = onCall({ ...CALL, timeoutSeconds: 300 }, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!deleteLimit(req.auth.uid)) throw busy();
  try {
    return await deleteChat({ db, bucket: getStorage().bucket(), uid: req.auth.uid, chatId: req.data && req.data.chatId });
  } catch (e) {
    if (e instanceof Refused) throw new HttpsError(e.code, 'refused');
    logger.error('delete failed', { code: e.code });   // no ids
    throw new HttpsError('internal', 'failed');
  }
});

// «حذف حسابي». The password must have been typed in the last five minutes.
export const removeAccount = onCall({ ...CALL, timeoutSeconds: 540 }, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (Date.now() / 1000 - req.auth.token.auth_time > 300) throw new HttpsError('failed-precondition', 'sign-in-again');
  if (!accountLimit(req.auth.uid)) throw busy();
  try {
    const res = await deleteAccount({ db, bucket: getStorage().bucket(), auth: getAuth(), FieldValue, uid: req.auth.uid });
    logger.info('account deleted');   // no id
    return res;
  } catch (e) {
    logger.error('account delete failed', { code: e.code });
    throw new HttpsError('internal', 'failed');
  }
});

export const reportContent = onCall(CALL, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!reportLimit(req.auth.uid)) throw busy();
  try {
    const res = await fileReport({ db, FieldValue, uid: req.auth.uid, data: req.data });
    logger.warn('new report');   // the details are in the reports collection only
    return res;
  } catch (e) {
    if (e instanceof Refused) throw new HttpsError(e.code, 'refused');
    logger.error('report failed', { code: e.code });
    throw new HttpsError('internal', 'failed');
  }
});

// Forwarding a photo, voice note or file: copied here into the other chat's folder.
export const forwardFile = onCall({ ...CALL, timeoutSeconds: 60 }, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!forwardLimit(req.auth.uid)) throw busy();
  try {
    return await forwardCopy({ db, bucket: getStorage().bucket(), uid: req.auth.uid, data: req.data });
  } catch (e) {
    if (e instanceof Refused) throw new HttpsError(e.code, 'refused');
    logger.error('forward failed', { code: e.code });   // no ids or names
    throw new HttpsError('internal', 'failed');
  }
});

// Voice calls: a temporary pass to the relay server, for networks that block a direct connection.
export const getIceServers = onCall({ ...CALL, secrets: [TURN_KEY_ID, TURN_KEY_API_TOKEN] }, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!callLimit(req.auth.uid)) throw busy();
  try {
    return await iceServers({ db, uid: req.auth.uid, chatId: req.data && req.data.chatId,
      keyId: TURN_KEY_ID.value(), token: TURN_KEY_API_TOKEN.value() });
  } catch (e) {
    if (e instanceof Refused) throw new HttpsError(e.code, 'refused');
    logger.error('ice failed', { code: e.code, name: e.name });   // never the key or the token
    throw new HttpsError('internal', 'failed');
  }
});

// Starting a chat: one person by exact e-mail or username. Clients cannot search profiles themselves.
export const findUser = onCall(CALL, async req => {
  if (!req.auth || req.auth.token.email_verified !== true) throw new HttpsError('unauthenticated', 'sign-in');
  if (!findLimit(req.auth.uid)) throw busy();
  try {
    return await findProfile({ db, text: req.data && req.data.text });
  } catch (e) {
    if (e instanceof Refused) throw new HttpsError(e.code, 'refused');
    logger.error('find failed', { code: e.code });   // never the searched text
    throw new HttpsError('internal', 'failed');
  }
});

// Keeps profiles/{uid}, the card other people read, in step with users/{uid}.
export const syncUserProfile = onDocumentWritten(
  { document: 'users/{userId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
  event => syncProfile({ db, uid: event.params.userId })
);

// Devices signed in before a password change (or of a disabled account) stop receiving.
// null = could not be read: nothing is then sent to this user (old-list tokens included).
async function sessionOf(uid) {
  try {
    const user = await getAuth().getUser(uid);
    return sessionFrom(user);
  } catch (e) {
    logger.warn('session check failed', { code: e.code });
    return e.code === 'auth/user-not-found' ? { disabled: true, validSince: 0 } : null;
  }
}

export const notifyNewMessage = onDocumentCreated(
  // maxInstances is a cost guard: a burst of messages waits in a queue instead of starting more servers.
  { document: 'conversations/{chatId}/messages/{messageId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 60 },
  async event => {
    const msg = event.data && event.data.data();
    if (!msg) return;
    const { chatId } = event.params;
    const chat = (await db.doc(`conversations/${chatId}`).get()).data();
    const to = recipients(chat, msg);
    // Of the call lines in a chat, only a call nobody took is worth a notification.
    if (!to.length || (msg.type === 'call' && !['missed', 'busy'].includes(msg.outcome))) return;

    const [sender, ...users] = await db.getAll(...[msg.senderId, ...to].map(uid => db.doc(`users/${uid}`)));
    const senderName = chat.type === 'group' ? `${sender.get('name') || 'عضو'} - ${chat.name}` : sender.get('name');
    const settings = await db.getAll(...to.map(uid => db.doc(`settings/${uid}`)));
    await Promise.all(users.map(async (user, i) => {
      if (silenced(settings[i].data(), chatId)) return;
      const totals = await deliver({
        registry, uid: to[i], session: await sessionOf(to[i]), legacy: user.get('fcmTokens') || [], senderName, msg, chatId,
        lang: settings[i].get('lang'),
        send: message => getMessaging().sendEachForMulticast(message),
        removeLegacy: dead => user.ref.update({ fcmTokens: FieldValue.arrayRemove(...dead) })
      });
      if (totals.sent || totals.failed || totals.errors.length) logger.info('notified', totals); // counts and error codes only
    }));
  }
);

// «حذف عند الجميع» also removes the photo, voice note or file itself.
export const removeUnsent = onDocumentUpdated(
  { document: 'conversations/{chatId}/messages/{messageId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 60 },
  async event => {
    const removed = await removeUnsentFiles({
      db, bucket: getStorage().bucket(), chatId: event.params.chatId,
      before: event.data?.before.data(), after: event.data?.after.data()
    });
    if (removed) logger.info('unsent', { removed });   // counts only
  }
);

// Ring the Android app of the person being called, and stop it when the call is no longer waiting.
export const notifyCall = onDocumentWritten(
  { document: 'calls/{callId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
  async event => {
    const before = event.data?.before.data(), after = event.data?.after.data();
    const type = callEvent(before, after);
    if (!type) return;
    const settings = (await db.doc(`settings/${after.to}`).get()).data();
    const totals = await ringDevices({
      registry, type, callId: event.params.callId, call: after, settings, session: await sessionOf(after.to),
      send: message => getMessaging().sendEachForMulticast(message)
    });
    if (totals) logger.info('ring', totals);   // counts only
  }
);

// A call that is over leaves a line in the chat (who called, answered or not, how long).
export const logCall = onDocumentWritten(
  { document: 'calls/{callId}', maxInstances: 3, memory: '256MiB', timeoutSeconds: 30 },
  async event => {
    const before = event.data?.before, after = event.data?.after;
    const outcome = outcomeOf(before?.data(), after?.data());
    if (!outcome) return;
    // While a call is active, the last write before it ends is the answer itself.
    const seconds = outcome === 'answered' ? (after.updateTime.toMillis() - before.updateTime.toMillis()) / 1000 : 0;
    await writeLog({ db, FieldValue, callId: event.params.callId, call: after.data(), outcome, seconds });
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
    // Call records are only needed while the call is set up.
    const old = await db.collection('calls').where('createdAt', '<=', Timestamp.fromMillis(Date.now() - 86400000)).limit(50).get();
    await Promise.all(old.docs.map(d => db.recursiveDelete(d.ref)));
  }
);
