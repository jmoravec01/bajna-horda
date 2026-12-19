// juice.js damage-number stacking: hits on the same spot within 150 ms grow one number; crit bits OR in;
// the pulse is off under reduced motion and gfx low
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const {
  addDmg, mergeDmg, dmgBumpScale, clearJuice, drawJuice, getDmgs,
  STACK_WINDOW, STACK_MAX_AGE,
} = await import('../public/js/juice.js');

test('STACK_WINDOW is 150 ms and STACK_MAX_AGE is 900 ms', () => {
  assert.equal(STACK_WINDOW, 150);
  assert.equal(STACK_MAX_AGE, 900);
});

test('a hit within 150 ms on the same spot merges into the live number', () => {
  clearJuice();
  addDmg(100, 200, 10, 0, 1000);
  assert.equal(mergeDmg(100, 200, 7, 0, 1100), true);
  assert.equal(mergeDmg(102, 198, 5, 0, 1240), true);   // 140 ms after the last hit, within 12 px
  const d = getDmgs();
  assert.equal(d.length, 1);
  assert.equal(d[0].d, 22);
});

test('no merge outside the 150 ms window, the radius or the max age', () => {
  clearJuice();
  addDmg(100, 200, 10, 0, 1000);
  assert.equal(mergeDmg(100, 200, 5, 0, 1000 + STACK_WINDOW + 1), false);   // too late after the last hit
  clearJuice();
  addDmg(100, 200, 10, 0, 1000);
  assert.equal(mergeDmg(115, 200, 5, 0, 1050), false);                       // 15 px away: another enemy
  clearJuice();
  addDmg(100, 200, 10, 0, 1000);
  for (let t = 1000 + 100; t < 1000 + STACK_MAX_AGE; t += 100) assert.equal(mergeDmg(100, 200, 1, 0, t), true);
  assert.equal(mergeDmg(100, 200, 1, 0, 1000 + STACK_MAX_AGE + 50), false); // stream too long: new number
});

test('a merged crit turns the number into a crit; zero damage never merges', () => {
  clearJuice();
  addDmg(50, 50, 10, 0, 0);
  assert.equal(mergeDmg(50, 50, 0, 2, 50), false);
  assert.equal(mergeDmg(50, 50, 9, 2, 60), true);
  const p = getDmgs()[0];
  assert.equal(p.d, 19);
  assert.equal(p.fl & 2, 2);
});

test('the pulse: 1.3 at the merge, back to 1 after 120 ms; off under reduce and gfx low', () => {
  clearJuice();
  addDmg(10, 10, 5, 0, 0);
  mergeDmg(10, 10, 5, 0, 100);
  const p = getDmgs()[0];
  assert.ok(Math.abs(dmgBumpScale(p, 100, {}) - 1.3) < 1e-9);
  assert.equal(dmgBumpScale(p, 220, {}), 1);
  assert.equal(dmgBumpScale(p, 100, { reduce: true }), 1);
  assert.equal(dmgBumpScale(p, 100, { gfx: 'low' }), 1);
  assert.ok(dmgBumpScale(p, 100, { gfx: 'hd' }) > 1);
});

test('drawJuice draws a merged number without throwing', () => {
  clearJuice();
  addDmg(20, 20, 5, 0, 0);
  mergeDmg(20, 20, 5, 2, 50);
  const cv = document.createElement('canvas');
  cv.width = 200; cv.height = 200;
  drawJuice(cv.getContext('2d'), 0, 0, 200, 200, 60, { reduce: false, gfx: 'std', dmg: true });
});
