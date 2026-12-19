// Back-arrow buttons in the menus carry an accessible name (screen readers), and the aria keys exist in every language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');

// every back-arrow button (‹) must have an aria-label; the ♪ and language buttons are labelled by main.js (tip_snd / tip_lang)
test('back arrow buttons have an aria-label', () => {
  const tags = [...src.matchAll(/<button[^>]*>‹/g)].map((m) => m[0]);
  assert.ok(tags.length >= 5, `expected the back buttons in the menus, found ${tags.length}`);
  for (const tag of tags) assert.match(tag, /aria-label="\$\{t\('back'\)\}"/, tag);
});

// the i18n keys used as labels exist in every language
test('aria label keys exist in all languages', async () => {
  const { t, setLang, getLang } = await import('../public/js/i18n.js');
  const before = getLang();
  if (typeof globalThis.document === 'undefined') globalThis.document = { documentElement: {} };
  for (const lang of ['cs', 'en', 'sk', 'de', 'pl', 'ru']) {
    setLang(lang);
    for (const k of ['back']) {
      assert.notEqual(t(k), k, `${lang}.${k} missing`);
    }
  }
  setLang(before);
});
