// s29: the arrow to the mountain top (sc.goal, public/js/render.js) draws without errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

test('s29: a goal far off the screen draws its arrow', () => {
  const cv = mk(200, 120), ctx = cv.getContext('2d');
  for (const m of ['beginPath', 'rect', 'arc', 'fill']) if (!ctx[m]) ctx[m] = () => {};
  const sc = new Scene(DUNGEON.s29, 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 0 }]);
  sc.push({ k: 1, T: 1, p: [[1, 0, 0, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: [], hz: [],
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 } }, 0);
  sc.goal = { x: 0, y: -2000 };
  assert.doesNotThrow(() => render(ctx, 200, 120, sc, 70, 0));
});
