// first-run guided run (guided.js): the step order, each step's end rule, the time caps, the i18n keys, and the wiring in game.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
globalThis.document ??= { documentElement: {} };   // i18n.setLang writes <html lang>; there is no DOM in node
const { t, setLang } = await import('../public/js/i18n.js');
const G = await import('../public/js/guided.js');
const game = read('public/js/game.js');

const ctx = (o = {}) => ({ now: 0, picks: 0, moved: 0, bossSeen: false, ...o });

test('guide: four steps in the fixed order', () => {
  assert.deepEqual(G.GUIDE_STEPS.map((s) => s.k), ['tut_move', 'tut_fight', 'tut_cards', 'tut_boss']);
});

test('guide: move step ends after 60 px of movement, not before', () => {
  let g = G.guideStart(0);
  assert.equal(G.guideTick(g, ctx({ now: 5, moved: 59 })).i, 0);
  assert.equal(G.guideTick(g, ctx({ now: 5, moved: 60 })).i, 1);
});

test('guide: move step is capped at 25 s when the player never moves', () => {
  const g = G.guideStart(0);
  assert.equal(G.guideTick(g, ctx({ now: 24.9 })).i, 0);
  assert.equal(G.guideTick(g, ctx({ now: 25 })).i, 1);
});

test('guide: fight step lasts 10 s', () => {
  let g = G.guideTick(G.guideStart(0), ctx({ now: 1, moved: 80 }));   // now on fight, entered at 1 s
  assert.equal(g.i, 1);
  assert.equal(G.guideTick(g, ctx({ now: 10.9 })).i, 1);
  assert.equal(G.guideTick(g, ctx({ now: 11 })).i, 2);
});

test('guide: cards step waits for one more pick than when it started, capped at 60 s', () => {
  let g = { ...G.guideStart(0), i: 2, at: 20, picks0: 1 };
  assert.equal(G.guideTick(g, ctx({ now: 30, picks: 1 })).i, 2);
  assert.equal(G.guideTick(g, ctx({ now: 30, picks: 2 })).i, 3);
  assert.equal(G.guideTick(g, ctx({ now: 80, picks: 1 })).i, 3, 'cap at 60 s after entering');
});

test('guide: boss step ends 6 s after the boss shows up, even if the boss came before the step', () => {
  let g = { ...G.guideStart(0), i: 3, at: 100, picks0: 0 };
  g = G.guideTick(g, ctx({ now: 101, bossSeen: true }));           // boss seen at 101 s
  assert.equal(g.on, true);
  assert.equal(g.bossAt, 101);
  assert.equal(G.guideTick(g, ctx({ now: 106.9, bossSeen: true })).on, true);
  assert.equal(G.guideTick(g, ctx({ now: 107, bossSeen: true })).on, false);
});

test('guide: boss step with no boss ends at its 90 s cap', () => {
  const g = { ...G.guideStart(0), i: 3, at: 100 };
  assert.equal(G.guideTick(g, ctx({ now: 189.9 })).on, true);
  assert.equal(G.guideTick(g, ctx({ now: 190 })).on, false);
});

test('guide: finished guide stays finished and returns the same object', () => {
  const g = { ...G.guideStart(0), on: false };
  assert.equal(G.guideTick(g, ctx({ now: 999, moved: 999 })), g);
});

test('guide: each step text exists in cs and en, with the skip hint', () => {
  for (const st of G.GUIDE_STEPS) {
    setLang('cs'); assert.notEqual(t(st.k), st.k, `cs: ${st.k}`);
    setLang('en'); assert.notEqual(t(st.k), st.k, `en: ${st.k}`);
  }
  for (const l of ['cs', 'en']) { setLang(l); assert.notEqual(t('tut_skip'), 'tut_skip', `${l}: tut_skip`); }
});

test('guide: game.js wires the guide on the first single run only, and the hint timer does not hide it', () => {
  assert.match(game, /import \{ guideStart, guideTick, guideText \} from '\.\/guided\.js'/);
  assert.match(game, /if \(this\.tips && h && !this\.replay && !this\.spectate\)/);
  assert.match(game, /!this\.watchLast && !this\.guide\?\.on/);
  assert.match(game, /this\.bossSeen = true/);
  assert.match(game, /now: this\.sim\.tick \/ 20/);   // sim time, not wall clock: a paused tab does not run the steps down
  assert.match(game, /this\.picks = \(this\.picks \|\| 0\) \+ 1;/);
});
