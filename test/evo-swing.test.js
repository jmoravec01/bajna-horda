// The thrown weapon in a hero's swing is tinted by MY evolution only on my own hero: a team mate with the same weapon
// gets no tint from my build (the snapshot does not carry their weapon levels).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON, WEAPON_IDX, MAX_ITEM_LVL } = await import('../shared/data.js');

const W = 200, H = 120, wix = WEAPON_IDX.valaska;
const draws = (who, lvl) => {
  const ctx = mk(W, H).getContext('2d'); let n = 0;
  for (const m of ['beginPath', 'rect', 'arc', 'fill', 'moveTo', 'lineTo', 'stroke', 'save', 'restore']) if (!ctx[m]) ctx[m] = () => {};
  const di = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { n++; return di(...a); };
  const sc = new Scene(DUNGEON.s1, 1, [1, 2].map((id) => ({ id, name: 'P' + id, cls: 'bohatyr', arm: 'sword2', plus: 0 })));
  sc.push({ k: 1, T: 1, p: [[1, -30, 0, 100, 100, 0, 1, 0, 0], [2, 30, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], hz: [], v: [['a', 0, 0, who, wix]],
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [[wix, lvl]], ps: {}, dead: 0, boss: 0 } }, 0);
  render(ctx, W, H, sc, 70, 0);
  return n;
};

test('my swing with an evolved weapon has one tint layer more', () => {
  assert.equal(draws(1, MAX_ITEM_LVL + 1), draws(1, MAX_ITEM_LVL) + 1);
});

test("a team mate's swing does not take my evolution tint", () => {
  assert.equal(draws(2, MAX_ITEM_LVL + 1), draws(2, MAX_ITEM_LVL));
});
