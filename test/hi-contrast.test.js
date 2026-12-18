// High-contrast toggle (Settings > Colours and graphics, default OFF): the pref default and its load rule,
// the cs/en strings, the settings row, the <html> class, and the CSS variables it overrides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prefs, loadPrefs } from '../public/js/fx.js';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

test('high contrast: off by default, kept as a boolean, dropped otherwise', () => {
  assert.equal(prefs.hc, false, 'default OFF');
  assert.equal(loadPrefs({ hc: true }).hc, true);
  assert.equal(loadPrefs({ hc: false }).hc, false);
  assert.equal('hc' in loadPrefs({ hc: 'yes' }), false, 'a non-boolean is ignored');
  assert.equal('hc' in loadPrefs({}), false);
});

test('high contrast: the label exists in cs and en, one each', () => {
  assert.equal((i18n.match(/hi_contrast: 'Vysoký kontrast'/g) || []).length, 2, 'cs and sk string (the same word in Slovak)');
  assert.equal((i18n.match(/hi_contrast: 'High contrast'/g) || []).length, 1, 'en string');
});

test('high contrast: the settings row sits in the colours group, bound to the pref, applied at boot and on change', () => {
  const from = main.indexOf("grp('colour'");
  const to = main.indexOf("grp('screen'");
  assert.ok(from > 0 && to > from, 'colour group before display group');
  assert.match(main.slice(from, to), /tog\('hc', 'hi_contrast'\)/);
  assert.match(main, /data-pf[\s\S]*applyHc\(\)/);
  assert.match(main, /applyCb\(prefs\); applyFolk\(\); applyHc\(\);/);
});

test('high contrast: the hicontrast class on <html> is driven by prefs.hc only', () => {
  assert.match(main, /classList\.toggle\('hicontrast', prefs\.hc === true\)/);
});

test('high contrast: CSS lifts the frame edge and the dim text, and nothing else', () => {
  assert.match(css, /\.hicontrast \{ --edge: #e9e1f7; --dim: #d8cfea; \}/);
});
