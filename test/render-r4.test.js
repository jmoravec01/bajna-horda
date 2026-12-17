// Client side of r4 (public/js/render.js): the chain (cn) is drawn as a dotted line between the two linked heroes, and nothing is drawn without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

const W = 200, H = 120;
const base = (extra = {}) => ({ k: 1, T: 1, p: [[1, -40, 0, 100, 100, 0, 1, 0, 0], [2, 40, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: [], hz: [],
  me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 }, ...extra });
const draw = (dun, snap) => {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  for (const m of ['beginPath', 'rect', 'arc', 'fill', 'moveTo', 'lineTo', 'stroke', 'save', 'restore']) if (!ctx[m]) ctx[m] = () => {};
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'A', cls: 'bohatyr', arm: 'sword2', plus: 0 }, { id: 2, name: 'B', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push(snap, 0);
  render(ctx, W, H, sc, 70, 0);
  return cv;
};

test('r4 draws without errors, with and without the chain on the screen', () => {
  const plain = draw('r4', base());
  assert.ok(plain.ctx.buf.some((v) => v !== 0), 'r4 drew something');
  const linked = draw('r4', base({ cn: [-40, 0, 40, 0] }));
  assert.ok(linked.ctx.buf.some((v) => v !== 0), 'linked drew');
  assert.notDeepEqual(Array.from(linked.ctx.buf), Array.from(plain.ctx.buf), 'the chain changes the picture');
});
