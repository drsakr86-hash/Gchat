import test from 'node:test';
import assert from 'node:assert/strict';
import { createLimiter } from './limiter.js';

test('limits one caller, then everybody, and resets with the window', () => {
  let t = 0;
  const allow = createLimiter({ perKey: 2, total: 3, now: () => t });
  assert.deepEqual([allow('a'), allow('a'), allow('a')], [true, true, false]);
  assert.deepEqual([allow('b'), allow('c')], [true, false]);
  t = 60_000;
  assert.equal(allow('a'), true);
});
