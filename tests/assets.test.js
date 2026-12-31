// The ?v= on each file must change with its content, or a phone can mix old and new files after a deploy.
// Run: node --test tests/assets.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
for (const [page, file] of [['index.html', 'app.js'], ['index.html', 'styles.css'], ['app.js', 'i18n.js'], ['app.js', 'notifications.js'], ['notifications.js', 'i18n.js'], ['app.js', 'calls.js'], ['calls.js', 'i18n.js'], ['app.js', 'presence.js'], ['presence.js', 'i18n.js'], ['app.js', 'account.js'], ['account.js', 'i18n.js']])
  test(`${page} points at the current ${file}`, () => {
    const hash = createHash('sha256').update(read(file)).digest('hex').slice(0, 8);
    assert.ok(read(page).includes(`${file}?v=${hash}"`), `set ${file}?v=${hash} in ${page}`);
  });
