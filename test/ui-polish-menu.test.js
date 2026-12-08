// ui-polish menus (B3): screen transition state machine, ember count cap, reduce switch.
// Pure helpers only: the canvas overlay and the title canvas itself need a real browser and are
// exercised on public/dev/ui-polish.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const { transitionPhase, capEmbers, spawnEmber, emberUpdate, reduceMotion, TRANS_MS, DISSOLVE_MS, EMBER_CAP } =
  await import('../public/js/ui-polish.js');
const { prefs } = await import('../public/js/fx.js');

test('the transition state machine walks dissolve -> fade -> idle', () => {
  assert.equal(DISSOLVE_MS, 150);
  assert.equal(TRANS_MS, 250);
  assert.equal(transitionPhase(0), 'dissolve');      // the cover is complete at the swap
  assert.equal(transitionPhase(DISSOLVE_MS - 1), 'dissolve');
  assert.equal(transitionPhase(DISSOLVE_MS), 'fade');
  assert.equal(transitionPhase(TRANS_MS - 1), 'fade');
  assert.equal(transitionPhase(TRANS_MS), 'idle');
  assert.equal(transitionPhase(TRANS_MS + 1000), 'idle');
  assert.equal(transitionPhase(-1), 'idle');
});

test('the reduce switch turns the transition off', () => {
  const was = prefs.reduce;
  try {
    prefs.reduce = true;
    assert.equal(reduceMotion(), true, 'reduceMotion follows prefs.reduce');
    for (const e of [0, 50, 149, 150, 200, 250]) assert.equal(transitionPhase(e), 'off', `off at ${e} ms`);
    prefs.reduce = false;
    assert.equal(reduceMotion(), false);
    assert.equal(transitionPhase(0), 'dissolve');
  } finally {
    prefs.reduce = was;
  }
});

test('the ember count is capped at EMBER_CAP', () => {
  assert.equal(EMBER_CAP, 20);
  assert.equal(capEmbers(5), 5);
  assert.equal(capEmbers(20), 20);
  assert.equal(capEmbers(64), EMBER_CAP);
  assert.equal(capEmbers(0), 0);
  assert.equal(capEmbers(-4), 0);
});

test('an ember rises, sways and is eventually recycled', () => {
  const w = 360, h = 640;
  const p = spawnEmber(w, h);
  assert.ok(p.y > h, 'born below the bottom edge');
  assert.ok(p.x >= 0 && p.x <= w);
  assert.ok(p.life > 4 && p.life < 12);
  let alive = true, steps = 0;
  let minX = p.x, maxX = p.x;
  while (alive && steps < 60 * 60) {           // a minute of 60fps steps at most
    alive = emberUpdate(p, 1 / 60);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    steps++;
  }
  assert.equal(alive, false, 'the ember dies instead of living forever');
  assert.ok(steps < 60 * 30, `it recycles within 30 s (took ${(steps / 60).toFixed(1)} s)`);
  assert.ok(maxX - minX > 0.05, 'the ember sways sideways on the way up');
});