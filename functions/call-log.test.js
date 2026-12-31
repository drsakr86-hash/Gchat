import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeOf, writeLog } from './call-log.js';

const s = status => ({ status });
test('what a change of the call record means', () => {
  assert.equal(outcomeOf(s('ringing'), s('ended')), 'missed');
  assert.equal(outcomeOf(s('ringing'), s('declined')), 'declined');
  assert.equal(outcomeOf(s('ringing'), s('busy')), 'busy');
  assert.equal(outcomeOf(s('active'), s('ended')), 'answered');
  for (const [b, a] of [[null, s('ringing')], [s('ringing'), s('active')], [s('ended'), s('ended')], [s('ended'), null]])
    assert.equal(outcomeOf(b, a), null);
});

function fake(docs) {
  const db = {
    doc: path => path,
    runTransaction: fn => fn({
      get: async p => ({ exists: p in docs, data: () => docs[p] }),
      create: (p, d) => { docs[p] = d; },
      update: (p, d) => Object.assign(docs[p], d)
    })
  };
  return { db, FieldValue: { serverTimestamp: () => 'now', increment: n => ({ inc: n }) } };
}
const call = { chatId: 'a_b', from: 'a', to: 'b' };
const chat = () => ({ 'conversations/a_b': { members: ['a', 'b'] } });

test('a missed call is unread for the person called, once', async () => {
  const docs = chat(), f = fake(docs);
  assert.equal(await writeLog({ ...f, callId: 'x', call, outcome: 'missed', seconds: 9 }), true);
  assert.deepEqual(docs['conversations/a_b/messages/call_x'],
    { type: 'call', outcome: 'missed', duration: 0, senderId: 'a', time: 'now', readBy: ['a'] });
  assert.deepEqual(docs['conversations/a_b']['unreadCount.b'], { inc: 1 });
  assert.equal(await writeLog({ ...f, callId: 'x', call, outcome: 'missed' }), false);
});

test('an answered call keeps its length and is not unread', async () => {
  const docs = chat();
  await writeLog({ ...fake(docs), callId: 'y', call, outcome: 'answered', seconds: 65.4 });
  assert.equal(docs['conversations/a_b/messages/call_y'].duration, 65);
  assert.deepEqual(docs['conversations/a_b/messages/call_y'].readBy, ['a', 'b']);
  assert.equal(docs['conversations/a_b']['unreadCount.b'], undefined);
});

test('nothing is written for a chat that is gone or not theirs', async () => {
  assert.equal(await writeLog({ ...fake({}), callId: 'z', call, outcome: 'missed' }), false);
  const docs = { 'conversations/a_b': { members: ['a', 'c'] } };
  assert.equal(await writeLog({ ...fake(docs), callId: 'z', call, outcome: 'missed' }), false);
});

test('a video call is logged as video', async () => {
  const docs = chat(), f = fake(docs);
  await writeLog({ ...f, callId: 'v', call: { ...call, video: true }, outcome: 'answered', seconds: 5 });
  assert.equal(docs['conversations/a_b/messages/call_v'].video, true);
  assert.equal(docs['conversations/a_b'].lastMsg, '📹 مكالمة فيديو');
});
