// Client-side strings for the result screen (build list, personal best) and the off-screen indicators:
// every key exists in Czech and English, and the English one is not the key itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';

installCanvasStub();   // i18n.js reads the document at import (the stub stands in for the browser)
const { setLang, t } = await import('../public/js/i18n.js');

const KEYS = ['build', 'best', 'best_none', 'new_best', 'ind_boss', 'ind_elite'];

test('result screen and off-screen indicator strings exist in CS and EN', () => {
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    for (const k of KEYS) assert.notEqual(t(k), k, `${lang}: missing ${k}`);
  }
  setLang('en');
  assert.equal(t('build'), 'Build');
  assert.equal(t('best_none'), 'No record yet');
  setLang('cs');
  assert.equal(t('build'), 'Sestava');
  assert.equal(t('best_none'), 'Zatím bez rekordu');
});
