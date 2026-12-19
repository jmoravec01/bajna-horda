// Russian UI language (Settings > Language, one-tap button cycles cs -> en -> sk -> de -> pl -> ru -> cs).
// Client only: missing ru keys fall back to Czech, placeholders must match the Czech text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang, getLang, nextLang } = await import('../public/js/i18n.js');

const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const ruBlock = src.slice(src.indexOf('  ru: {'), src.indexOf('\n  },\n};'));
const ruKeys = [...ruBlock.matchAll(/(?:^|[\s,{])([a-z_0-9]+): '/g)].map((m) => m[1]);

test('the ru block has at least 100 keys and every one exists in the Czech dictionary', () => {
  assert.ok(ruKeys.length >= 100, `only ${ruKeys.length} ru keys`);
  setLang('cs');
  for (const k of new Set(ruKeys)) assert.notEqual(t(k), k, `cs lacks ${k}`);
});

test('Russian strings come back in ru; the button names the next language (CS)', () => {
  setLang('ru');
  assert.equal(getLang(), 'ru');
  assert.equal(t('settings'), 'Настройки');
  assert.equal(t('lang'), 'CS');
  assert.equal(t('boss'), 'БОСС');
  assert.equal(document.documentElement.lang, 'ru');
  setLang('cs');
});

test('missing Russian keys fall back to Czech, not to the key name', () => {
  setLang('cs');
  const czech = t('sell_note');
  setLang('ru');
  assert.equal(t('sell_note'), czech);
  assert.notEqual(czech, 'sell_note');
  setLang('cs');
});

test('placeholders of every translated key match the Czech text', () => {
  const ph = (s) => [...String(s).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(',');
  for (const k of new Set(ruKeys)) {
    setLang('cs'); const cs = t(k);
    setLang('ru'); const ru = t(k);
    assert.equal(ph(ru), ph(cs), `placeholders differ in ${k}`);
  }
  setLang('cs');
});

test('the Polish button now names Russian; the Russian button names Czech', () => {
  assert.equal(nextLang('pl'), 'ru');
  assert.equal(nextLang('ru'), 'cs');
  setLang('pl');
  assert.equal(t('lang'), 'RU');
  setLang('cs');
});
