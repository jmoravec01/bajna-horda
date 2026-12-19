// Weekly mutator names and descriptions are translated in sk, de, pl and ru (no Czech fallback).
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
const { t, setLang } = await import('../public/js/i18n.js');

const MUTS = ['fast', 'glass', 'nohl', 'slow', 'hejno', 'upir', 'lehka', 'elitni', 'zlatokop', 'obrnenci', 'dvoji', 'vlci', 'mekke'];
const KEYS = ['mutator', ...MUTS.flatMap((m) => [`mut_${m}`, `mut_${m}_d`])];
// Slovak words that are the same as the Czech ones (upír, zlatokop): the name is the right word, not a fallback
const SAME_IN_SK = ['mut_upir', 'mut_zlatokop'];

test('every weekly mutator key has its own text in sk, de, pl and ru', () => {
  setLang('cs');
  const czech = Object.fromEntries(KEYS.map((k) => [k, t(k)]));
  for (const lang of ['sk', 'de', 'pl', 'ru']) {
    setLang(lang);
    for (const k of KEYS) {
      assert.notEqual(t(k), k, `${lang} shows the key name for ${k}`);
      if (lang === 'sk' && SAME_IN_SK.includes(k)) continue;
      assert.notEqual(t(k), czech[k], `${lang} falls back to Czech for ${k}`);
    }
  }
  setLang('cs');
});
