// Slovak UI language (Settings > Language, one-tap button cycles cs -> en -> sk -> cs).
// Client only: missing sk keys fall back to Czech, placeholders must match the Czech text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang, getLang, nextLang, detectLang } = await import('../public/js/i18n.js');

const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const skBlock = src.slice(src.indexOf('  sk: {'), src.indexOf('\n  },\n  de: {'));
const skKeys = [...skBlock.matchAll(/(?:^|[\s,{])([a-z_0-9]+): '/g)].map((m) => m[1]);

test('the sk block has keys and every one exists in the Czech dictionary', () => {
  assert.ok(skKeys.length >= 100, `only ${skKeys.length} sk keys`);
  setLang('cs');
  for (const k of new Set(skKeys)) assert.notEqual(t(k), k, `cs lacks ${k}`);
});

test('Slovak strings are returned in sk and missing keys fall back to Czech', () => {
  setLang('sk');
  assert.equal(t('pause'), 'Pauza');
  assert.equal(t('play'), 'Hrať');
  assert.equal(getLang(), 'sk');
  setLang('cs');
  const czech = t('sell_note');                     // not translated: must come back as Czech, not the key
  setLang('sk');
  assert.equal(t('sell_note'), czech);
  assert.notEqual(czech, 'sell_note');
  setLang('cs');
});

test('placeholders of every translated key match the Czech text', () => {
  const ph = (s) => [...String(s).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(',');
  for (const k of new Set(skKeys)) {
    setLang('cs'); const cs = t(k);
    setLang('sk'); const sk = t(k);
    assert.equal(ph(sk), ph(cs), `placeholders differ in ${k}`);
  }
  setLang('cs');
});

test('the one-tap language button cycles cs -> en -> sk -> de -> pl -> ru -> cs', () => {
  assert.equal(nextLang('cs'), 'en');
  assert.equal(nextLang('en'), 'sk');
  assert.equal(nextLang('sk'), 'de');
  assert.equal(nextLang('de'), 'pl');
  assert.equal(nextLang('pl'), 'ru');
  assert.equal(nextLang('ru'), 'cs');
  setLang('ru'); setLang(nextLang(getLang()));
  assert.equal(getLang(), 'cs');
});

test('an unknown language falls back to Czech; a Slovak browser starts in Slovak', () => {
  setLang('xx');
  assert.equal(getLang(), 'cs');
  const nav = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'sk-SK' }, configurable: true });
  assert.equal(detectLang(), 'sk');
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'cs-CZ' }, configurable: true });
  assert.equal(detectLang(), 'cs');
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'de-DE' }, configurable: true });
  assert.equal(detectLang(), 'en');
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  setLang('cs');
});
