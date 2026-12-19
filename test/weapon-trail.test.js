// weapon swing trail toggle (HUGE_UPDATE_PLAN D1): default on, saved as a boolean, gates the club/fist arc in render.js,
// and the label exists in cs and en.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { prefs, loadPrefs } = await import('../public/js/fx.js');

test('weapon trail is on by default (today look)', () => {
  assert.equal(prefs.wtrail, true);
});

test('loadPrefs keeps a boolean wtrail and drops junk', () => {
  assert.equal(loadPrefs({ wtrail: false }).wtrail, false);
  assert.equal(loadPrefs({ wtrail: 'no' }).wtrail, undefined, 'a non-boolean is dropped');
});

test('render.js gates the club/fist swing arc on the toggle', () => {
  const src = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(src, /if \(t < 0\.8 && prefs\.wtrail !== false\)/, 'the arc loop checks prefs.wtrail');
});

test('the settings toggle and its labels exist', async () => {
  const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /tog\('wtrail', 'wtrail'\)/);
  globalThis.document ??= { documentElement: {} };   // setLang sets the html lang attribute
  const { setLang, t } = await import('../public/js/i18n.js');
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    assert.notEqual(t('wtrail'), 'wtrail', `${lang}.wtrail missing`);
  }
  setLang('cs');
});
