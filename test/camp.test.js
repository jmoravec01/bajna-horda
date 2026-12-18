// Title scene (camp.js): the procedural campfire is deterministic, stays inside its palette, and the time-of-day glow classes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flameFrame, timeOfDay, CAMP_W, CAMP_H, CAMP_PAL } from '../public/js/camp.js';

test('flame: 16x20 indices, every index is a palette entry', () => {
  const f = flameFrame(1234);
  assert.equal(f.length, CAMP_W * CAMP_H);
  for (const v of f) assert.ok(v >= 0 && v < CAMP_PAL.length, `index ${v} out of palette`);
});

test('flame: same time gives the same frame, a later time changes it', () => {
  assert.deepEqual(flameFrame(500), flameFrame(500));
  assert.notDeepEqual(flameFrame(500), flameFrame(9000));
});

test('flame: hotter at the logs (bottom) than at the tip (top)', () => {
  const f = flameFrame(4000), avg = (y) => { let s = 0; for (let x = 0; x < CAMP_W; x++) s += f[y * CAMP_W + x]; return s / CAMP_W; };
  assert.ok(avg(CAMP_H - 3) > avg(2), 'bottom rows should carry more heat than the top');
});

test('flame: the top row is mostly empty (the tip is thin)', () => {
  const f = flameFrame(777); let empty = 0;
  for (let x = 0; x < CAMP_W; x++) if (f[x] === 0) empty++;
  assert.ok(empty >= CAMP_W / 2, `only ${empty} empty cells on the top row`);
});

test('time of day: night 21-04, dusk 17-20, day otherwise', () => {
  assert.equal(timeOfDay(0), 'night');
  assert.equal(timeOfDay(4), 'night');
  assert.equal(timeOfDay(5), 'day');
  assert.equal(timeOfDay(16), 'day');
  assert.equal(timeOfDay(17), 'dusk');
  assert.equal(timeOfDay(20), 'dusk');
  assert.equal(timeOfDay(21), 'night');
  assert.equal(timeOfDay(23), 'night');
});
