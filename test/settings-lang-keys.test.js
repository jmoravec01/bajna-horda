// Settings screen and daily/character labels are translated in sk, de, pl and ru (no Czech fallback).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang } = await import('../public/js/i18n.js');

const KEYS = ['auto_sell_common', 'auto_sell_common_d', 'bes_btn', 'cb_type', 'controls_open', 'dz_stick',
  'gfx_d', 'ob_again', 'part_d', 'part_q', 'rscale', 'rscale_d', 'shrine', 'chars_arms', 'daily_board',
  'daily_d', 'relic_lektvar', 'relic_perun'];

test('every Settings key has its own text in sk, de, pl and ru', () => {
  setLang('cs');
  const czech = Object.fromEntries(KEYS.map((k) => [k, t(k)]));
  for (const lang of ['sk', 'de', 'pl', 'ru']) {
    setLang(lang);
    for (const k of KEYS) {
      assert.notEqual(t(k), k, `${lang} shows the key name for ${k}`);
      assert.notEqual(t(k), czech[k], `${lang} falls back to Czech for ${k}`);
    }
  }
  setLang('cs');
});
