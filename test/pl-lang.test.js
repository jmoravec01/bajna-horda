// Polish UI language (Settings > Language, one-tap button cycles cs -> en -> sk -> de -> pl -> cs).
// Client only: missing pl keys fall back to Czech, placeholders must match the Czech text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang, getLang, nextLang } = await import('../public/js/i18n.js');

const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const plBlock = src.slice(src.indexOf('  pl: {'), src.indexOf('\n  },\n};'));
const plKeys = [...plBlock.matchAll(/(?:^|[\s,{])([a-z_0-9]+): '/g)].map((m) => m[1]);

test('the pl block has at least 100 keys and every one exists in the Czech dictionary', () => {
  assert.ok(plKeys.length >= 100, `only ${plKeys.length} pl keys`);
  setLang('cs');
  for (const k of new Set(plKeys)) assert.notEqual(t(k), k, `cs lacks ${k}`);
});

test('Polish strings come back in pl; the button names the next language (RU)', () => {
  setLang('pl');
  assert.equal(getLang(), 'pl');
  assert.equal(t('settings'), 'Ustawienia');
  assert.equal(t('lang'), 'RU');
  assert.equal(t('boss'), 'BOSS');
  setLang('cs');
});

test('missing Polish keys fall back to Czech, not to the key name', () => {
  setLang('cs');
  const czech = t('sell_note');
  setLang('pl');
  assert.equal(t('sell_note'), czech);
  assert.notEqual(czech, 'sell_note');
  setLang('cs');
});

test('placeholders of every translated key match the Czech text', () => {
  const ph = (s) => [...String(s).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(',');
  for (const k of new Set(plKeys)) {
    setLang('cs'); const cs = t(k);
    setLang('pl'); const pl = t(k);
    assert.equal(ph(pl), ph(cs), `placeholders differ in ${k}`);
  }
  setLang('cs');
});

test('the one-tap button cycles cs -> en -> sk -> de -> pl -> ru -> cs', () => {
  assert.equal(nextLang('de'), 'pl');
  assert.equal(nextLang('pl'), 'ru');
  assert.equal(nextLang('ru'), 'cs');
  setLang('ru'); setLang(nextLang(getLang()));
  assert.equal(getLang(), 'cs');
});

test('the German button now names Polish as the next language', () => {
  setLang('de');
  assert.equal(t('lang'), 'PL');
  setLang('cs');
});
