// The Chaloupka (turret, weapon index 11): its hut and its shots share the weapon index, so the radius tells them apart, and an
// evolved one (Baba Jaga) is tinted like every other evolved weapon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { objSprite } = await import('../public/js/sprites.js');
const { DUNGEON, WEAPON_IDX, MAX_ITEM_LVL } = await import('../shared/data.js');

const W = 200, H = 120, hut = WEAPON_IDX.chaloupka;
const draw = (r, lvl) => {
  const ctx = mk(W, H).getContext('2d'), drawn = [];
  for (const m of ['beginPath', 'rect', 'arc', 'fill', 'moveTo', 'lineTo', 'stroke', 'save', 'restore']) if (!ctx[m]) ctx[m] = () => {};
  const di = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { drawn.push(a[0]); return di(...a); };
  const sc = new Scene(DUNGEON.s1, 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push({ k: 1, T: 1, p: [[1, 0, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [[5, hut, 30, 0, 0, r, 0]], b: [], g: [], v: [], hz: [],
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [[hut, lvl]], ps: {}, dead: 0, boss: 0 } }, 0);
  render(ctx, W, H, sc, 70, 0);
  return drawn;
};

test('the hut is drawn as the hut, its shot as an egg', () => {
  assert.equal(hut, 11);
  assert.ok(draw(7, 1).includes(objSprite(hut)), 'hut');
  const shot = draw(3, 1);
  assert.ok(shot.includes(objSprite('egg')) && !shot.includes(objSprite(hut)), 'egg, no hut');
});

test('an evolved Chaloupka tints both the hut and the egg', () => {
  for (const r of [7, 3]) assert.equal(draw(r, MAX_ITEM_LVL + 1).length, draw(r, MAX_ITEM_LVL).length + 1, `radius ${r}: one tint layer more`);
});
