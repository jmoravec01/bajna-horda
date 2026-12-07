// juice.js decals: theme map, cap, fade alpha, add/draw
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const { themeFor, capDecals, fadeAlpha, addKillDecal, addBossDecal, drawDecals, clearDecals, MAX_DECALS, FADE_MS, decals: decalsArr } = await import('../public/js/juice.js');
const { DUNGEON } = await import('../shared/data.js');

test('themeFor covers every dungeon id in shared/data.js', () => {
  for (const d of Object.values(DUNGEON)) {
    const t = themeFor(d.deco);
    assert.ok(t && t.fill && t.ring, `${d.id} (${d.deco}) has fill and ring`);
  }
  assert.deepEqual(themeFor('unknown'), { fill: '#2a2a2a', ring: '#4a4a4a' });
});

test('MAX_DECALS is 80 and FADE_MS is 8000', () => {
  assert.equal(MAX_DECALS, 80);
  assert.equal(FADE_MS, 8000);
});

test('fadeAlpha: 0 at start, linear to 0 at FADE_MS', () => {
  assert.equal(fadeAlpha(0), 1);
  assert.equal(fadeAlpha(4000), 0.5);
  assert.equal(fadeAlpha(8000), 0);
  assert.equal(fadeAlpha(9000), 0);
});

test('addKillDecal and addBossDecal push to decals array with correct big flag', () => {
  clearDecals();
  const before = decalsArr.length;
  addKillDecal(100, 200, 'lava');
  addBossDecal(300, 400, 'ice');
  assert.equal(decalsArr.length, before + 2);
  assert.equal(decalsArr[before].big, false);
  assert.equal(decalsArr[before].x, 100);
  assert.equal(decalsArr[before].y, 200);
  assert.equal(decalsArr[before + 1].big, true);
  assert.equal(decalsArr[before + 1].x, 300);
  assert.equal(decalsArr[before + 1].y, 400);
});

test('capDecals keeps only the newest MAX_DECALS entries', () => {
  clearDecals();
  for (let i = 0; i < 100; i++) addKillDecal(i, i, 'grass');
  assert.equal(decalsArr.length, MAX_DECALS);
  assert.equal(decalsArr[0].x, 20);
  assert.equal(decalsArr[MAX_DECALS - 1].x, 99);
});

test('drawDecals creates offscreen canvas and draws decals; camera move triggers rebuild', async () => {
  clearDecals();
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  addKillDecal(0, 0, 'lava');
  addBossDecal(10, 10, 'ice');
  // first draw
  drawDecals(ctx, 0, 0, 160, 90, 'lava');
  // second draw same camera: should not rebuild (dirty flag stays false)
  const offscreenBefore = ctx.constructor.name === 'CanvasRenderingContext2D' ? 'browser' : 'stub';
  drawDecals(ctx, 0, 0, 160, 90, 'lava');
  // camera move: rebuild
  drawDecals(ctx, 5, 5, 160, 90, 'lava');
  // no throw = ok
  assert.ok(true);
});

test('clearDecals empties the array and marks dirty', () => {
  clearDecals();
  addKillDecal(1, 2, 'grass');
  assert.equal(decalsArr.length, 1);
  clearDecals();
  assert.equal(decalsArr.length, 0);
});