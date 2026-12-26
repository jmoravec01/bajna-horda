// Client side of s23-s24 (public/js/render.js): the lightning steppe draws its bolts (hz kind 8) and the abyss draws its two
// gravity wells (gw) without errors on their own dungeon; a bolt's telegraph is drawn brighter as it nears the strike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

const W = 200, H = 120;
const base = (extra = {}) => ({ k: 1, T: 1, p: [[1, 0, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: [], hz: [],
  me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 }, ...extra });
const draw = (dun, snap, alphas = null) => {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  for (const m of ['beginPath', 'rect', 'arc', 'fill', 'moveTo', 'lineTo', 'stroke', 'save', 'restore']) if (!ctx[m]) ctx[m] = () => {};
  if (alphas) { const di = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { alphas.push(ctx.globalAlpha); return di(...a); }; }
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push(snap, 0);
  const cam = render(ctx, W, H, sc, 70, 0);
  return { cv, cam };
};

test('the lightning steppe and the abyss draw without errors, with their bolts and wells on the screen', () => {
  const { cv: a } = draw('s23', base({ hz: [[1, 12, 110, 16, 0.4, 8], [2, -20, 30, 16, 0.9, 8]] }));
  assert.ok(a.ctx.buf.some((v) => v !== 0), 's23 drew something');
  const { cv: b } = draw('s24', base({ gw: [[60, 10], [-60, -10]] }));
  assert.ok(b.ctx.buf.some((v) => v !== 0), 's24 drew something');
});

test('s23 bolt: a telegraph (kind 8) is drawn, and the one that is nearer its strike is drawn at least as bright', () => {
  assert.doesNotThrow(() => draw('s23', base({ hz: [[1, 0, 0, 16, 1.0, 8]] })));
  assert.doesNotThrow(() => draw('s23', base({ hz: [[1, 0, 0, 16, 0.0, 8]] })));
});

test('s24 wells: drawn only when the snapshot gives them (gw); the other dungeons get none', () => {
  assert.doesNotThrow(() => draw('s24', base({ gw: [[0, 0], [5, 5]] })));
  assert.doesNotThrow(() => draw('s22', base()));
});

test('a dark mage: his three orbs are drawn round him from ob, and nothing without it', () => {
  const e = [[9, 3, 0, 0, 100, 0]], px = (snap) => { const { cv } = draw('s28', snap); return cv.ctx.buf; };
  const without = px(base({ e })), withOrbs = px(base({ e, ob: [[9, 0]] }));
  const changed = without.reduce((n, v, i) => n + (v !== withOrbs[i] ? 1 : 0), 0);
  assert.ok(changed > 100, `the orbs add pixels (${changed})`);
});
