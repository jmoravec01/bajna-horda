// Class select scene (class-scene.js): the idle is two frames at 500 ms steps; a still scene (reduced motion or gfx low) never starts the loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idleFrame, IDLE_MS, startClassScene } from '../public/js/class-scene.js';

test('idle: two frames, switching every 500 ms', () => {
  assert.equal(IDLE_MS, 500);
  assert.deepEqual([0, 499, 500, 999, 1000, 1499].map(idleFrame), [0, 0, 1, 1, 0, 0]);
});

// a fake create screen: a .cscene (optionally .still) with a hero canvas; no .camp, so the campfire part is a no-op
const fakeRoot = (still) => {
  const scene = { classList: { contains: (c) => c === 'still' && still }, querySelector: (s) => (s === 'canvas.hero' ? cv : null) };
  const cv = { isConnected: false, width: 12, height: 17, getContext: () => ({}) };
  return { querySelector: (s) => (s === '.cscene' ? scene : null) };
};

test('still scene (reduced motion or gfx low): no idle loop is started', () => {
  let drawn = 0;
  assert.equal(startClassScene(fakeRoot(true), () => { drawn++; return {}; }), false);
  assert.equal(drawn, 0);
});

test('no scene on the page: nothing happens', () => {
  assert.equal(startClassScene({ querySelector: () => null }, () => ({})), false);
  assert.equal(startClassScene(null, () => ({})), false);
});
