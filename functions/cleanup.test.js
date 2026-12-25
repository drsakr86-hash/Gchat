import test from 'node:test';
import assert from 'node:assert/strict';
import { chatFilePath, messageFiles } from './cleanup.js';

const url = p => `https://firebasestorage.googleapis.com/v0/b/x.app/o/${encodeURIComponent(p)}?alt=media&token=t`;

test('only files inside the message\'s own chat are deleted', () => {
  assert.equal(chatFilePath(url('chats/a_b/files/1_تقرير.pdf'), 'a_b'), 'chats/a_b/files/1_تقرير.pdf');
  assert.equal(chatFilePath(url('chats/c_d/1.jpg'), 'a_b'), null);
  assert.equal(chatFilePath('https://evil.test/o/chats%2Fa_b%2F1.jpg', 'a_b'), null);
  assert.equal(chatFilePath('', 'a_b'), null);
  assert.deepEqual(messageFiles({ imageUrl: url('chats/a_b/1.jpg'), audioUrl: '' }, 'a_b'), ['chats/a_b/1.jpg']);
});
