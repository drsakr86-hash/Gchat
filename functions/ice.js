// Short-lived TURN credentials from Cloudflare, only for the two people of a private chat.
// The TURN key stays here; the app only ever gets a username and password that expire.
import { Refused } from './delete-chat.js';

export async function iceServers({ db, uid, chatId, keyId, token, fetch = globalThis.fetch }) {
  if (typeof chatId !== 'string' || !/^[A-Za-z0-9]{1,128}_[A-Za-z0-9]{1,128}$/.test(chatId)) throw new Refused('invalid-argument');
  const chat = (await db.doc(`conversations/${chatId}`).get()).data();
  if (!chat || !chat.members.includes(uid)) throw new Refused('permission-denied');
  const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId.trim())}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 7200 }),
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`turn ${res.status}`);
  return { iceServers: (await res.json()).iceServers };
}
