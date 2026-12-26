// German UI language (Settings > Language, one-tap button cycles cs -> en -> sk -> de -> cs).
// Client only: every key is translated (i18n-parity.test.js), placeholders must match the Czech text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang, getLang, nextLang } = await import('../public/js/i18n.js');

const src = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const deBlock = src.slice(src.indexOf('  de: {'), src.indexOf('\n  },\n};'));
const deKeys = [...deBlock.matchAll(/(?:^|[\s,{])([a-z_0-9]+): '/g)].map((m) => m[1]);

test('the de block has at least 100 keys and every one exists in the Czech dictionary', () => {
  assert.ok(deKeys.length >= 100, `only ${deKeys.length} de keys`);
  setLang('cs');
  for (const k of new Set(deKeys)) assert.notEqual(t(k), k, `cs lacks ${k}`);
});

test('German strings are returned in de; the label of the button names the next language (PL)', () => {
  setLang('de');
  assert.equal(getLang(), 'de');
  assert.equal(t('settings'), 'Einstellungen');
  assert.equal(t('lang'), 'PL');
  assert.equal(t('boss'), 'BOSS');
  setLang('cs');
});

test('placeholders of every translated key match the Czech text', () => {
  const ph = (s) => [...String(s).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join(',');
  for (const k of new Set(deKeys)) {
    setLang('cs'); const cs = t(k);
    setLang('de'); const de = t(k);
    assert.equal(ph(de), ph(cs), `placeholders differ in ${k}`);
  }
  setLang('cs');
});

test('the Slovak button now names German as the next language', () => {
  setLang('sk');
  assert.equal(t('lang'), 'DE');
  assert.equal(nextLang('sk'), 'de');
  setLang('cs');
});
