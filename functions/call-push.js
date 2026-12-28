// Ringing the Android app while it is closed. The push carries only a random call id: no name, chat or account id,
// because the app does not know who is signed in. The caller's name is shown by the page after it opens.
import { silenced, deadTokens } from './notify.js';

export const CALL_PLATFORM = 'android-call';   // registered only by an app version that can show a ringing screen

export function callEvent(before, after) {
  if (!after) return null;   // cleanup of an old record
  if (!before) return after.status === 'ringing' ? 'call' : null;
  return before.status === 'ringing' && after.status !== 'ringing' ? 'call-end' : null;
}

export async function ringDevices({ registry, send, session, settings, type, callId, call }) {
  if (type === 'call' && silenced(settings, call.chatId)) return null;
  const targets = (await registry.targets(call.to, [], session)).filter(t => t.platform === CALL_PLATFORM);
  if (!targets.length) return null;
  const tokens = targets.map(t => t.token);
  // Short life: a call that arrives late must not ring.
  const res = await send({ tokens, data: { type, callId }, android: { priority: 'high', ttl: 30000 } });
  const dead = deadTokens(tokens, res.responses);
  for (const t of targets) if (dead.includes(t.token)) await registry.removeDead(call.to, t.deviceId, t.tokenHash);
  return { type, sent: res.successCount, failed: res.failureCount };
}
