// HD stage 3 items 6-7: one folk frame rule for every panel, and the settings screen grouped in five sections.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

test('folk frame: one band rule covers every panel, no duplicate band selectors', () => {
  const bands = css.match(/[^{}]*::before \{[^}]*var\(--kroj\) repeat-x 0 0 \/ 16px 8px[^}]*\}/g) || [];
  assert.equal(bands.length, 1, 'exactly one 16px kroj band rule for panels');
  assert.match(bands[0], /\.card:not\(button\)::before/, 'the band covers .card (popups, share box, detail cards are .card)');
  assert.match(bands[0], /\.lvpanel::before/, 'the band covers the level-up panel');
});

test('folk frame: the band lives in the padding, so no panel gets taller', () => {
  // the band is 8 px; the generic .card keeps its 10 px padding, the framed level-up/popup panels keep their 18 px top
  assert.doesNotMatch(css, /\.card:not\(button\)[^{]*\{[^}]*padding-top/, 'generic cards keep their padding');
  assert.match(css, /\.lvpanel, \.popup \.card, \.card\.detail, \.sharebox \.card \{ padding-top: var\(--fpt\); \}/);   // --fpt is 18px, 10px under .nofolk
});

test('settings: five groups in order (sound, language, play feel, colours, display)', () => {
  const at = ['sound', 'lang', 'feel', 'colour', 'screen'].map((g) => main.indexOf(`grp('${g}'`));
  at.forEach((i) => assert.ok(i > 0, 'group present'));
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'groups in the order of the plan');
  // sound holds the two volume sliders, colours hold graphics and the colour-blind palette, display holds render and UI size
  const body = (g) => {
    const from = main.indexOf(`grp('${g}'`);
    const to = main.slice(from + 1).search(/\n {6}(\$\{grp\(|<\/div>)/) + from + 1; // the next group or the closing </div>
    return main.slice(from, to);
  };
  assert.match(body('sound'), /'vol_sfx'[\s\S]*'vol_music'/);
  assert.match(body('colour'), /'gfx'[\s\S]*'cb_bullets'/);
  assert.match(body('screen'), /'rscale'[\s\S]*'ui_scale'/);
});

test('settings: every group title exists in cs and en', () => {
  for (const g of ['sound', 'lang', 'feel', 'colour', 'screen']) {
    assert.equal(i18n.split(`grp_${g}:`).length - 1, 6, `grp_${g} in cs, en, sk, de, pl and ru`);
  }
});
