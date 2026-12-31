import test from 'node:test';
import assert from 'node:assert/strict';
import { removeUnsentFiles } from './unsend.js';

const url = p => `https://firebasestorage.googleapis.com/v0/b/x/o/${encodeURIComponent(p)}?alt=media&token=t`;
function fake(others = []) {
  const deleted = [];
  return {
    deleted,
    db: { collection: () => ({ select: () => ({ get: async () => ({ docs: others.map(m => ({ data: () => m })) }) }) }) },
    bucket: { file: p => ({ delete: async () => { deleted.push(p); } }) }
  };
}
const mine = { imageUrl: url('chats/a_b/1.jpg') }, gone = { deleted: true, imageUrl: '' };
const run = (f, before, after) => removeUnsentFiles({ ...f, chatId: 'a_b', before, after });

test('unsending a photo removes its file', async () => {
  const f = fake([gone]);
  assert.equal(await run(f, mine, gone), 1); assert.deepEqual(f.deleted, ['chats/a_b/1.jpg']);
});
test('a file another message still shows is kept, whatever the link looks like', async () => {
  const f = fake([{ imageUrl: url('chats/a_b/1.jpg').replace('token=t', 'token=z') }]);
  assert.equal(await run(f, mine, gone), 0); assert.deepEqual(f.deleted, []);
});
test('other edits, other chats and repeated events delete nothing', async () => {
  const f = fake();
  await run(f, mine, { ...mine, readBy: ['b'] });
  await run(f, gone, gone);
  await run(f, { imageUrl: url('chats/c_d/1.jpg') }, gone);
  await run(f, { text: 'hi' }, gone);
  assert.deepEqual(f.deleted, []);
});
