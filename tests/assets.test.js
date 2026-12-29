// The ?v= on each file must change with its content, or a phone can mix old and new files after a deploy.
// Run: node --test tests/assets.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
for (const file of ['app.js', 'styles.css'])
  test(`index.html points at the current ${file}`, () => {
    const hash = createHash('sha256').update(read(file)).digest('hex').slice(0, 8);
    assert.ok(read('index.html').includes(`"${file}?v=${hash}"`), `set ${file}?v=${hash} in index.html`);
  });
