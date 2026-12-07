// The off-screen indicators of render(): a boss (red arrow) or an elite (amber arrow) that is out of view gets an arrow
// on the screen edge in its direction, and nothing when it is in view. Drawn on the same canvas stub as fx.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEON } from '../shared/data.js';

const mk = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');

const W = 160, H = 120;
function frame(snap, extra, now) {
  const sc = new Scene(DUNGEON['s1'], 1, [{ id: 1, name: 't', cls: 'bohatyr' }]);
  sc.push({ ...snap, e: [...snap.e, ...extra] }, now);
  const cv = mk(W, H); render(cv.getContext('2d'), W, H, sc, now + 100, 1);
  return cv;
}
// the pixels that differ between two frames, as [x, y] pairs
function diffPixels(a, b) {
  const out = [];
  for (let i = 0; i < a.ctx.buf.length; i += 4) {
    if (a.ctx.buf[i] !== b.ctx.buf[i] || a.ctx.buf[i + 1] !== b.ctx.buf[i + 1] || a.ctx.buf[i + 2] !== b.ctx.buf[i + 2]) out.push([(i / 4) % W, Math.floor(i / 4 / W)]);
  }
  return out;
}

test('an off-screen boss gets a red arrow on the screen edge in its direction, an elite an amber one', () => {
  const now = performance.now();
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim.step();
  const snap = sim.snapshot(1), me = snap.p[0];
  const base = frame(snap, [], now);
  const bossRight = frame(snap, [[901, 6, me[1] + 400, me[2], 100, 0]], now);   // boss 400 units to the right: out of view
  const eliteLeft = frame(snap, [[902, 5, me[1] - 400, me[2], 100, 0]], now);   // elite 400 units to the left
  const inView = frame(snap, [[903, 6, me[1] + 4, me[2], 100, 0]], now);        // a boss in view is drawn as a sprite, no arrow

  const right = diffPixels(base, bossRight);
  assert.ok(right.length > 0, 'the red arrow paints');
  assert.ok(right.every(([x]) => x > W - 40), 'the arrow sits on the right edge');
  const left = diffPixels(base, eliteLeft);
  assert.ok(left.length > 0, 'the amber arrow paints');
  assert.ok(left.every(([x]) => x < 40), 'the arrow sits on the left edge');
  const edge = ([x, y]) => x < 12 || x > W - 12 || y < 12 || y > H - 12;
  assert.equal(diffPixels(base, inView).filter(edge).length, 0, 'a boss in view paints no arrow on the edge');
});

test('the indicator shows at most four off-screen enemies, the nearest ones', () => {
  const now = performance.now();
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim.step();
  const snap = sim.snapshot(1), me = snap.p[0];
  const four = frame(snap, [[911, 6, me[1] + 300, me[2], 100, 0], [912, 6, me[1] + 320, me[2], 100, 0], [913, 6, me[1] + 340, me[2], 100, 0], [914, 6, me[1] + 360, me[2], 100, 0]], now);
  const five = frame(snap, [[911, 6, me[1] + 300, me[2], 100, 0], [912, 6, me[1] + 320, me[2], 100, 0], [913, 6, me[1] + 340, me[2], 100, 0], [914, 6, me[1] + 360, me[2], 100, 0], [915, 6, me[1] + 380, me[2], 100, 0]], now);
  assert.deepEqual([...five.ctx.buf], [...four.ctx.buf], 'a fifth off-screen boss adds no arrow');
});
