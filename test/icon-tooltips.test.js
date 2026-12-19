// IMPROVEMENT-LIST A6: the language and music icons in the top bar have a tooltip and an accessible name, in cs and en.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

test('top bar: the language and music buttons are rendered with data-act lang / snd', () => {
  assert.match(main, /data-act=\\"lang\\"|data-act="lang"/, 'lang button in the top bar');
  assert.match(main, /data-act=\\"snd\\"|data-act="snd"/, 'music button in the top bar');
});

test('tooltips: every render sets title and aria-label from tip_lang / tip_snd', () => {
  const line = main.split('\n').find((l) => l.includes("querySelectorAll('[data-act=lang],[data-act=snd]')"));
  assert.ok(line, 'tooltip loop present after the render');
  assert.match(line, /e\.title\s*=\s*e\.ariaLabel\s*=/, 'title and aria-label both set');
  assert.match(line, /'tip_lang'/, 'language tooltip key');
  assert.match(line, /'tip_snd'/, 'music tooltip key');
});

test('tooltips: tip_lang and tip_snd exist in cs and en, with non-empty text', () => {
  for (const key of ['tip_lang', 'tip_snd']) {
    const hits = [...i18n.matchAll(new RegExp(`${key}: '([^']+)'`, 'g'))].map((m) => m[1]);
    assert.equal(hits.length, 6, `${key} in cs, en, sk, de, pl and ru`);
    for (const text of hits) assert.ok(text.trim().length > 0, `${key} is not empty`);
  }
});
