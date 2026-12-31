// The public card of a person: what others may see. The e-mail and everything else stay in users/{uid}.
// No Firebase imports, so it can be tested on its own (npm test).
import { Refused } from './delete-chat.js';

const FIELDS = ['name', 'username', 'photo', 'about'];
const HANDLE = /^[a-z][a-z0-9_]{2,19}$/;

export function cardOf(uid, user) {
  const card = { uid };
  for (const f of FIELDS) if (typeof user?.[f] === 'string') card[f] = user[f];
  return card;
}

// Copies the current users/{uid} into profiles/{uid}. It reads the document again instead of
// trusting the event, so events arriving late or out of order cannot bring back an old card.
export async function syncProfile({ db, uid }) {
  await db.runTransaction(async tx => {
    const user = await tx.get(db.doc(`users/${uid}`));
    const ref = db.doc(`profiles/${uid}`), old = await tx.get(ref);
    // A deleted account keeps a nameless card (account.js), so it is not removed here.
    if (!user.exists) { if (old.exists && !old.data().deleted) tx.delete(ref); return; }
    const card = cardOf(uid, user.data());
    if (old.exists && same(old.data(), card)) return;
    tx.set(ref, card);
  });
}
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(b).every(k => a[k] === b[k]);

// One person, by the exact e-mail or username. Returns the card only, never the address.
export async function findProfile({ db, text }) {
  if (typeof text !== 'string' || text.length > 254) throw new Refused('invalid-argument');
  const value = text.trim().toLowerCase();
  let uid = null;
  if (value.indexOf('@') > 0) {
    const found = await db.collection('users').where('email', '==', value).limit(1).get();
    if (!found.empty) uid = found.docs[0].id;
  } else {
    const handle = value.replace(/^@/, '');
    if (HANDLE.test(handle)) uid = (await db.doc(`usernames/${handle}`).get()).data()?.uid || null;
  }
  if (!uid) return { user: null };
  const user = await db.doc(`users/${uid}`).get();
  return { user: user.exists ? cardOf(uid, user.data()) : null };
}
