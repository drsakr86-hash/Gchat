// Run once by the owner (Cloud Shell): makes a public card for every existing account.
// It only writes profiles/; users/ is read, never changed. Prints counts, never addresses or tokens.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { syncProfile } from './profiles.js';

initializeApp({ projectId: 'chat-641b0' });
const db = getFirestore();
const users = await db.collection('users').get();
let withOldTokens = 0;
for (const u of users.docs) {
  await syncProfile({ db, uid: u.id });
  if ((u.get('fcmTokens') || []).length) withOldTokens++;
}
const cards = await db.collection('profiles').count().get();
console.log(JSON.stringify({ users: users.size, profiles: cards.data().count, usersWithOldTokens: withOldTokens }));
