// ui-polish: HUD segmented bars, smooth fill, HP flash, boss bar with tick marks.
// Pure helper tests: segment count for a ratio, boss bar tick positions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const { segCount, bossTickPositions } = await import('../public/js/ui-polish.js');

test('segCount returns correct segment count for ratios', () => {
  // SEG = 10 in ui-polish.js
  assert.equal(segCount(0), 0);
  assert.equal(segCount(0.05), 1);   // 0.5 → rounds to 1
  assert.equal(segCount(0.1), 1);
  assert.equal(segCount(0.15), 2);   // 1.5 → rounds to 2
  assert.equal(segCount(0.5), 5);
  assert.equal(segCount(0.99), 10);
  assert.equal(segCount(1), 10);
  assert.equal(segCount(1.5), 10);   // clamped to 1
  assert.equal(segCount(-0.1), 0);   // clamped to 0
});

test('bossTickPositions returns 33 and 66', () => {
  const ticks = bossTickPositions();
  assert.deepEqual(ticks, [33, 66]);
});
