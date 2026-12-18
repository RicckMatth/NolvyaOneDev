const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('controles usados pelo workspace existem no HTML', () => {
  const html = read('public/studio.html');
  const app = read('public/app.js');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const selectors = [...app.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(selectors.filter(id => !ids.has(id)))], []);
  for (const id of ['wizardBack', 'wizardNext', 'stepHint']) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /class="wizard-foot"[\s\S]*?id="wizardNext"/);
});
