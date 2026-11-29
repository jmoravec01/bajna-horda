// LANE B of POLISH-PLAN.md: the fx.js core, its render.js hooks and the reduced-motion path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { shake, shakeOffset, decay, burst, drawParticle, crack, crackLines, drawCrack, flash } = await import('../public/js/fx.js');
const { Scene, render } = await import('../public/js/render.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { DUNGEON } = await import('../shared/data.js');

test('shake decays linearly to 0 and the offset stays integer', () => {
  assert.equal(decay(9, 700, 0), 9);
  assert.equal(decay(9, 700, 350), 4.5);
  assert.equal(decay(9, 700, 700), 0);
  assert.equal(decay(9, 700, 4000), 0);
  shake(9, 700);
  const t0 = performance.now();
  let moving = 0;
  for (let i = 0; i <= 10; i++) {
    const [dx, dy] = shakeOffset(t0 + i * 70);
    assert.ok(Number.isInteger(dx) && Number.isInteger(dy), 'integer pixels');
    assert.ok(Math.abs(dx) <= 9 && Math.abs(dy) <= 9, 'never beyond the amplitude');
    if (dx || dy) moving++;
  }
  assert.ok(moving > 5, 'the shake moves while it lives');
  assert.deepEqual(shakeOffset(t0 + 700), [0, 0]);
  assert.deepEqual(shakeOffset(t0 + 9000), [0, 0]);
});

test('reduced motion returns [0,0] from shakeOffset', () => {
  const mm = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  shake(9, 700);
  assert.deepEqual(shakeOffset(performance.now() + 100), [0, 0]);
  globalThis.matchMedia = mm;
  shake(9, 700);
  assert.notDeepEqual(shakeOffset(performance.now() + 100), [0, 0], 'back on, mid-shake it moves');
  shakeOffset(performance.now() + 5000);                    // leave no live shake for the next tests
});

test('burst pushes n particles and drops the oldest at the 200 cap', () => {
  const list = [];
  burst(list, 10, 20, { n: 5, col: '#ddd', speed: 40, life: 350, grav: 120, size: 1 });
  assert.equal(list.length, 5);
  for (const f of list) {
    assert.equal(f.k, 'p');
    assert.equal(f.x, 10); assert.equal(f.y, 20);
    assert.equal(f.col, '#ddd'); assert.equal(f.d, 350); assert.equal(f.g, 120); assert.equal(f.s, 1);
    assert.ok(Math.abs(f.vx) <= 40 && Math.abs(f.vy) <= 40, 'speed is the top speed');
  }
  burst(list, 30, 40, { n: 300, col: '#fff', speed: 90, life: 1100 });
  const parts = list.filter((f) => f.k === 'p');
  assert.equal(parts.length, 200, 'the live cap is 200');
  assert.ok(parts.every((f) => f.col === '#fff'), 'the oldest were dropped, the newest kept');
});

test('crack is deterministic for the same seed and radiates 18..60 px', () => {
  assert.deepEqual(crackLines(7), crackLines(7));
  assert.notDeepEqual(crackLines(7), crackLines(8));
  const lines = crackLines(7);
  assert.equal(lines.length, 8);
  for (const ln of lines) {
    assert.deepEqual(ln[0], [0, 0], 'every crack starts at the hit point');
    const [x, y] = ln[ln.length - 1], d = Math.hypot(x, y);
    assert.ok(d >= 17 && d <= 61, `a crack reaches ${d.toFixed(1)} px, 18..60 planned`);
  }
  const a = [], b = [];
  crack(a, 10, 20, 0, 7); crack(b, 10, 20, 0, 7);
  assert.deepEqual(a, b);
  assert.deepEqual(a[0], { k: 'crack', x: 10, y: 20, t: 0, d: 4500, seed: 7 });
});

test('drawParticle and drawCrack paint on the canvas stub and skip the dead', () => {
  const cv = mk(80, 60), ctx = cv.getContext('2d');
  const list = [];
  burst(list, 40, 30, { n: 6, col: '#ffd23f', speed: 60, life: 800, grav: 120, size: 2 });
  crack(list, 40, 30, 0, 3);
  const sx = (x) => x, sy = (y) => y;
  for (const f of list) {
    if (f.k === 'p') drawParticle(ctx, f, 400, sx, sy);
    if (f.k === 'crack') drawCrack(ctx, f, 400, sx, sy);
  }
  assert.ok(painted(cv) > 0, 'the effects leave pixels');
  const before = painted(cv);
  drawParticle(ctx, list[0], list[0].t + list[0].d + 1, sx, sy);
  drawCrack(ctx, list[6], list[6].t + list[6].d + 1, sx, sy);
  assert.equal(painted(cv), before, 'a dead effect paints nothing');
  assert.doesNotThrow(() => flash(140, '#fff'), 'flash without a body is a no-op');
});

test('render draws the particles and the cracks and shakes the world camera', () => {
  const now = performance.now();
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim.setInput(1, 1, 0); sim.step();
  const snap = sim.snapshot(1), me = snap.p[0];
  const sc = new Scene(DUNGEON['s1'], 1, [{ id: 1, name: 't', cls: 'bohatyr' }]);
  sc.push(snap, now);
  burst(sc.fx, me[1], me[2], { n: 12, col: '#ffd23f', speed: 40, life: 600, grav: 100, size: 2 });
  crack(sc.fx, me[1], me[2], now, 5);
  const W = 160, H = 120;
  const a = mk(W, H); render(a.getContext('2d'), W, H, sc, now + 100, 1);
  assert.ok(painted(a) > 0, 'the frame paints');
  shake(9, 700);
  const b = mk(W, H); render(b.getContext('2d'), W, H, sc, now + 100, 1);
  assert.notDeepEqual([...b.ctx.buf], [...a.ctx.buf], 'the shake moves the world');
  shakeOffset(now + 800);                    // the shake is over again
  const c = mk(W, H); render(c.getContext('2d'), W, H, sc, now + 100, 1);
  assert.deepEqual([...c.ctx.buf], [...a.ctx.buf], 'without a shake the frames match');
});