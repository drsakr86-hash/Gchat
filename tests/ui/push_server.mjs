// The real registry on the in-memory database, driven by test_push.py with one JSON request per line.
import readline from 'node:readline';
import { createRegistry } from '../../functions/registry.js';
import { memoryDb } from '../../functions/memory-db.js';

const { db } = memoryDb();
const reg = createRegistry({ db, project: 'chat-641b0' });
for await (const line of readline.createInterface({ input: process.stdin })) {
  const { op, uid, data } = JSON.parse(line);
  let out;
  try {
    const result = op === 'platforms' ? (await reg.targets(uid, [], { disabled: false, validSince: 10, createdAt: 10 })).map(t => t.platform)
      : op === 'registerDevice' ? await reg.register(uid, 100, data)
      : op === 'releaseDevice' ? await reg.release(data)
      : (await reg.targets(uid, data || [], { disabled: false, validSince: 10, createdAt: 10 })).map(t => t.token);
    out = { result };
  } catch (e) {
    out = { error: 'functions/invalid-argument', reason: e.reason || String(e) };
  }
  console.log(JSON.stringify(out));
}
