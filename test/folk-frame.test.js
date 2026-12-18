// Folk frame toggle (Settings > Folk frame, default on): the pref default and its load rule, the cs/en strings,
// the settings row, the <html> class that switches the CSS off, and the three-colour kroj band (red, white, dark blue).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prefs, loadPrefs } from '../public/js/fx.js';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

test('folk frame: on by default, kept as a boolean, dropped otherwise', () => {
  assert.equal(prefs.folk, true, 'default ON');
  assert.equal(loadPrefs({ folk: false }).folk, false);
  assert.equal(loadPrefs({ folk: true }).folk, true);
  assert.equal('folk' in loadPrefs({ folk: 'no' }), false, 'a non-boolean is ignored, the default stays');
  assert.equal('folk' in loadPrefs({}), false);
});

test('folk frame: the label exists in cs (Lidový rámeček) and en (Folk frame), one each', () => {
  assert.equal((i18n.match(/folk_frame: 'Lidový rámeček'/g) || []).length, 1, 'cs string');
  assert.equal((i18n.match(/folk_frame: 'Folk frame'/g) || []).length, 1, 'en string');
});

test('folk frame: the settings row sits in the colours group, bound to the pref', () => {
  const from = main.indexOf("grp('colour'");
  const to = main.indexOf("grp('screen'");
  assert.ok(from > 0 && to > from, 'colour group before display group');
  assert.match(main.slice(from, to), /tog\('folk', 'folk_frame'\)/);
  // the checkbox handler applies the class at once, and boot applies it from the saved prefs
  assert.match(main, /data-pf[\s\S]*applyFolk\(\)/);
  assert.match(main, /applyUi\(\); applyCb\(prefs\); applyFolk\(\);/);
});

test('folk frame: the nofolk class on <html> removes the band and ornament dividers, padding back to 10 px', () => {
  assert.match(main, /classList\.toggle\('nofolk', prefs\.folk === false\)/);
  assert.match(css, /\.nofolk \.card:not\(button\)::before/);
  assert.match(css, /\.nofolk \.lvpanel::before/);
  assert.match(css, /\.nofolk \.orn::before, \.nofolk \.orn::after/);
  assert.match(css, /\.nofolk \{ --fpt: 10px; \}/);
  assert.match(css, /padding-top: var\(--fpt\)/);
});

test('folk frame: the band is CSS only (data URI), in red, white and dark blue, with no black fill', () => {
  const kroj = css.match(/--kroj: url\("data:image\/svg\+xml,[^"]+"\)/);
  assert.ok(kroj, 'kroj is a data-URI background');
  const fills = [...kroj[0].matchAll(/fill='%23([0-9a-f]{6})'/gi)].map((m) => m[1].toLowerCase());
  assert.ok(fills.includes('1c2d5e'), 'dark blue base');
  assert.ok(fills.includes('d8403f'), 'red stitches');
  assert.ok(fills.includes('f3eefc'), 'white stitches');
  assert.ok(!fills.some((c) => c === '000000' || c === '0b0814'), 'no black or near-black outline colour');
});

test('folk frame: the band never grows the panel (height 8 px, inside the top padding)', () => {
  assert.match(css, /top: 0; height: 8px; background: var\(--kroj\) repeat-x 0 0 \/ 16px 8px/);
});
