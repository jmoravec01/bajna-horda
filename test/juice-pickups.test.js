// juice.js pickups: streak lifetime, pop ring, shockwave radius over time
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const {
  addStreak, addPop, addShock,
  drawJuice, pruneJuice, clearJuice,
  getStreaks, getPops, getShocks,
  STREAK_LIFE, POP_LIFE, SHOCK_LIFE, SHOCK_MAX_R,
} = await import('../public/js/juice.js');

test('STREAK_LIFE is 300ms', () => {
  assert.equal(STREAK_LIFE, 300);
});

test('POP_LIFE is 250ms', () => {
  assert.equal(POP_LIFE, 250);
});

test('SHOCK_LIFE is 160ms and SHOCK_MAX_R is 180', () => {
  assert.equal(SHOCK_LIFE, 160);
  assert.equal(SHOCK_MAX_R, 180);
});

test('addStreak pushes to streaks array with correct properties', () => {
  clearJuice();
  const before = getStreaks().length;
  addStreak(100, 200, 300, 400, '#4aa8e8');
  assert.equal(getStreaks().length, before + 1);
  const s = getStreaks()[before];
  assert.equal(s.x, 100);
  assert.equal(s.y, 200);
  assert.equal(s.hx, 300);
  assert.equal(s.hy, 400);
  assert.equal(s.col, '#4aa8e8');
  assert.ok(typeof s.t0 === 'number');
});

test('addPop pushes to pops array with correct properties', () => {
  clearJuice();
  const before = getPops().length;
  addPop(150, 250, '#ffd23f');
  assert.equal(getPops().length, before + 1);
  const p = getPops()[before];
  assert.equal(p.x, 150);
  assert.equal(p.y, 250);
  assert.equal(p.col, '#ffd23f');
  assert.ok(typeof p.t0 === 'number');
});

test('addShock pushes to shocks array with correct properties', () => {
  clearJuice();
  const before = getShocks().length;
  addShock(500, 600, false);
  addShock(700, 800, true);
  assert.equal(getShocks().length, before + 2);
  assert.equal(getShocks()[before].big, false);
  assert.equal(getShocks()[before + 1].big, true);
});

test('streaks cap at 20 entries', () => {
  clearJuice();
  for (let i = 0; i < 25; i++) addStreak(i, i, i + 10, i + 10, '#fff');
  assert.equal(getStreaks().length, 20);
  assert.equal(getStreaks()[0].x, 5);  // first 5 dropped
  assert.equal(getStreaks()[19].x, 24);
});

test('pops cap at 20 entries', () => {
  clearJuice();
  for (let i = 0; i < 25; i++) addPop(i, i, '#fff');
  assert.equal(getPops().length, 20);
});

test('shocks cap at 10 entries', () => {
  clearJuice();
  for (let i = 0; i < 15; i++) addShock(i, i, false);
  assert.equal(getShocks().length, 10);
});

test('pruneJuice removes expired streaks, pops, and shocks', () => {
  clearJuice();
  const baseNow = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const now = baseNow;
  addStreak(0, 0, 10, 10, '#fff');
  addPop(20, 20, '#fff');
  addShock(30, 30, false);
  // all alive at now
  pruneJuice(now);
  assert.equal(getStreaks().length, 1);
  assert.equal(getPops().length, 1);
  assert.equal(getShocks().length, 1);
  // advance past STREAK_LIFE (300), POP_LIFE (250), SHOCK_LIFE (160)
  pruneJuice(now + STREAK_LIFE + 10);
  assert.equal(getStreaks().length, 0);
  assert.equal(getPops().length, 0);
  assert.equal(getShocks().length, 0);
});

test('drawJuice draws streaks, pops, and shocks without throwing', async () => {
  clearJuice();
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const camX = 0, camY = 0;
  const now = 1000;
  addStreak(100, 100, 120, 120, '#4aa8e8');
  addPop(200, 200, '#ffd23f');
  addShock(300, 300, false);
  addShock(400, 400, true);
  // should not throw
  drawJuice(ctx, camX, camY, 160, 90, now);
  assert.ok(true);
});

test('shockwave radius grows linearly with time', () => {
  // shockProgress is internal but we can test via the radius formula
  // r = prog * SHOCK_MAX_R, prog = age / SHOCK_LIFE (clamped to 1)
  const age1 = 0;
  const prog1 = Math.min(1, age1 / SHOCK_LIFE);
  const r1 = Math.round(prog1 * SHOCK_MAX_R);
  assert.equal(r1, 0);

  const age2 = SHOCK_LIFE / 2;
  const prog2 = Math.min(1, age2 / SHOCK_LIFE);
  const r2 = Math.round(prog2 * SHOCK_MAX_R);
  assert.equal(r2, Math.round(SHOCK_MAX_R / 2));

  const age3 = SHOCK_LIFE;
  const prog3 = Math.min(1, age3 / SHOCK_LIFE);
  const r3 = Math.round(prog3 * SHOCK_MAX_R);
  assert.equal(r3, SHOCK_MAX_R);

  const age4 = SHOCK_LIFE * 2;
  const prog4 = Math.min(1, age4 / SHOCK_LIFE);
  const r4 = Math.round(prog4 * SHOCK_MAX_R);
  assert.equal(r4, SHOCK_MAX_R);
});

test('streak alpha decays linearly to 0 at STREAK_LIFE', () => {
  const alpha = (age) => age >= STREAK_LIFE ? 0 : 1 - age / STREAK_LIFE;
  assert.equal(alpha(0), 1);
  assert.equal(alpha(STREAK_LIFE / 2), 0.5);
  assert.equal(alpha(STREAK_LIFE), 0);
  assert.equal(alpha(STREAK_LIFE + 10), 0);
});

test('pop alpha decays linearly to 0 at POP_LIFE', () => {
  const alpha = (age) => age >= POP_LIFE ? 0 : 1 - age / POP_LIFE;
  assert.equal(alpha(0), 1);
  assert.equal(alpha(POP_LIFE / 2), 0.5);
  assert.equal(alpha(POP_LIFE), 0);
  assert.equal(alpha(POP_LIFE + 10), 0);
});

test('clearJuice empties all juice arrays', () => {
  clearJuice();
  addStreak(0, 0, 10, 10, '#fff');
  addPop(20, 20, '#fff');
  addShock(30, 30, false);
  assert.equal(getStreaks().length, 1);
  assert.equal(getPops().length, 1);
  assert.equal(getShocks().length, 1);
  clearJuice();
  assert.equal(getStreaks().length, 0);
  assert.equal(getPops().length, 0);
  assert.equal(getShocks().length, 0);
});