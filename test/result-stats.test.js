// The result screen's pure helpers (public/js/resultstats.js): the 'new best' test and the count-up easing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewBest, easeOutCubic, countAt } from '../public/js/resultstats.js';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
import { WEAPONS } from '../shared/data.js';

installCanvasStub();   // sprites.js builds the weapon sprites on a canvas (the stub stands in for the browser)

test('a cleared run on a record that is not slower than the best is a new best', () => {
  assert.equal(isNewBest({ time: 200, cleared: true, best: 200, record: true }), true);   // equal counts (this run set it)
  assert.equal(isNewBest({ time: 150, cleared: true, best: 200, record: true }), true);
  assert.equal(isNewBest({ time: 250, cleared: true, best: 200, record: true }), false);  // slower than the saved best
});

test('no new best without a clear, without a record, or without a saved best', () => {
  assert.equal(isNewBest({ time: 100, cleared: false, best: 100, record: true }), false);  // a failed run
  assert.equal(isNewBest({ time: 100, cleared: true, best: 100, record: false }), false);  // a custom or debug run
  assert.equal(isNewBest({ time: 100, cleared: true, best: null, record: true }), false);  // no record of the dungeon
  assert.equal(isNewBest({ time: 100, cleared: true, best: undefined, record: true }), false);
});

test('easing is 0 at the start, 1 at the end, clamped, and ease-out (past half-way at the middle)', () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.equal(easeOutCubic(-3), 0);
  assert.equal(easeOutCubic(7), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  let prev = -1;
  for (let i = 0; i <= 20; i++) { const v = easeOutCubic(i / 20); assert.ok(v >= prev); prev = v; }
});

test('count-up shows whole numbers from 0 to the target and never overshoots', () => {
  assert.equal(countAt(37, 0, 900), 0);
  assert.equal(countAt(37, 900, 900), 37);
  assert.equal(countAt(37, 5000, 900), 37);
  assert.equal(countAt(37, -50, 900), 0);
  assert.equal(countAt(0, 450, 900), 0);
  assert.equal(countAt(12.4, 900, 900), 12);
  for (let ms = 0; ms <= 1000; ms += 25) {
    const v = countAt(50, ms, 900);
    assert.ok(Number.isInteger(v) && v >= 0 && v <= 50);
  }
  assert.equal(countAt(50, 100, 0), 50);   // no duration: the final value at once
});

test('every weapon in the build has an object sprite (the in-run weapons, by their index)', async () => {
  const { objSprite } = await import('../public/js/sprites.js');
  for (let i = 0; i < WEAPONS.length; i++) assert.ok(objSprite(i) || WEAPONS[i].held, `no sprite for ${WEAPONS[i].id}`);
});
