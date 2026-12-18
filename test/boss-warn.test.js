// boss warning text (client only): the boss bar status line and the telegraph subtitle.
// Pure builders in node; wiring checked in the source (game.js template, handlers, css).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { documentElement: {} };
const { t, setLang } = await import('../public/js/i18n.js');
const { bossStatusLabel, telegraphSubtitle, subStill, SUB_MS } = await import('../public/js/boss-warn.js');

const MOVES = [...readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8').matchAll(/\bbm_(\w+):/g)].map((m) => m[1]);
const uniq = [...new Set(MOVES)];

test('every telegraph move has a label in cs and en, and the phase labels exist', () => {
  assert.ok(uniq.length >= 10, 'move list found');
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    for (const m of uniq) assert.notEqual(t('bm_' + m), 'bm_' + m, `${lang}: bm_${m} missing`);
    assert.notEqual(t('boss_p1'), 'boss_p1', `${lang}: boss_p1 missing`);
    assert.notEqual(t('boss_p2'), 'boss_p2', `${lang}: boss_p2 missing`);
  }
  setLang('cs');
});

test('status line shows the current move, else the phase', () => {
  for (const lang of ['cs', 'en']) {
    setLang(lang);
    assert.equal(bossStatusLabel('fan', false, t), t('bm_fan'), lang);
    assert.equal(bossStatusLabel('', false, t), t('boss_p1'), lang);
    assert.equal(bossStatusLabel('', true, t), t('boss_p2'), lang);
    assert.equal(bossStatusLabel('nope', true, t), t('boss_p2'), `${lang}: unknown move falls back to the phase`);
  }
  setLang('cs');
});

test('subtitle fires on a new telegraph only', () => {
  setLang('en');
  assert.equal(telegraphSubtitle('', 'slam', t), t('bm_slam'), 'idle -> move');
  assert.equal(telegraphSubtitle('slam', 'fan', t), t('bm_fan'), 'move -> other move');
  assert.equal(telegraphSubtitle('slam', 'slam', t), '', 'same move, no new subtitle');
  assert.equal(telegraphSubtitle('slam', '', t), '', 'move ends');
  assert.equal(telegraphSubtitle('', undefined, t), '', 'no bm field');
  setLang('cs');
});

test('reduced motion and gfx low keep the text but drop the animation', () => {
  assert.equal(subStill({ reduce: true, gfx: 'hd' }), true);
  assert.equal(subStill({ reduce: false, gfx: 'low' }), true);
  assert.equal(subStill({ reduce: false, gfx: 'std' }), false);
  assert.ok(SUB_MS >= 1000 && SUB_MS <= 3000);
});

test('wiring: template, handlers, css and the subtitle hook exist', () => {
  const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(game, /from '\.\/boss-warn\.js'/);
  assert.match(game, /<b>\$\{t\('boss'\)\}<\/b><div class="bbl" aria-hidden="true"><\/div><\/div>/);
  assert.match(game, /class="bsub" aria-hidden="true"/);
  assert.match(game, /set\('bbl', '\.bbl'/);
  assert.match(game, /this\.subtitle\(sub\)/);
  assert.match(game, /this\.bossPhase2 = true/);
  assert.match(css, /\.bbl \{ top: calc\(100% \+ 2px\)/);
  assert.match(css, /\.bsub:not\(\.still\)\.show/);
});
