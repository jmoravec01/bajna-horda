// Pickup glow: HD only, soft flat halo behind gems and coins, static under reduced motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { glowLayers, glowPulse, drawPickupGlow, GLOW_HD, GLOW_AMP } = await import('../public/js/pickup-glow.js');

test('hd has two soft layers, outer first, alpha capped under 0.22 even at the pulse peak', () => {
  const l = glowLayers('hd');
  assert.equal(l, GLOW_HD);
  assert.equal(l.length, 2);
  assert.ok(l[0][0] > l[1][0], 'outer layer is wider');
  for (const [r, a] of l) {
    assert.ok(r > 0 && r < 1.5);
    assert.ok(a * (1 + GLOW_AMP) < 0.22);
  }
});

test('std, low and unknown settings draw no glow', () => {
  for (const g of ['std', 'low', undefined]) {
    assert.equal(glowLayers(g), null);
    const ctx = { calls: 0, ellipse() { this.calls++; }, beginPath() {}, fill() {} };
    assert.equal(drawPickupGlow(ctx, g, false, 10, 10, 8, 0), false);
    assert.equal(ctx.calls, 0);
  }
});

test('reduced motion: pulse is exactly 1 at every time', () => {
  for (const now of [0, 300, 777, 1200, 99999]) assert.equal(glowPulse(now, 1.3, true), 1);
});

test('pulse stays within 1 +/- amplitude', () => {
  for (let now = 0; now < 3000; now += 37) {
    const k = glowPulse(now, 0.5, false);
    assert.ok(k >= 1 - GLOW_AMP - 1e-9 && k <= 1 + GLOW_AMP + 1e-9);
  }
});

test('hd draws two ellipses on whole pixels, min radius 2, no blur filter', () => {
  const made = [];
  const ctx = { fillStyle: '', filter: '', beginPath() {}, fill() {}, ellipse(...a) { made.push(a); } };
  assert.equal(drawPickupGlow(ctx, 'hd', true, 10.4, 20.6, 8, 0), true);
  assert.equal(made.length, 2);
  assert.equal(ctx.filter, '');
  for (const [cx, cy, rx, ry] of made) {
    assert.equal(cx, 10); assert.equal(cy, 21);
    assert.ok(rx >= 2 && ry === rx);
  }
  assert.equal(ctx.fillStyle, 'rgba(255,233,160,0.140)');   // last layer drawn is the inner one
});

test('radius follows the sprite width (render scale safe), zero width draws nothing', () => {
  const made = [];
  const ctx = { fillStyle: '', beginPath() {}, fill() {}, ellipse(...a) { made.push(a[2]); } };
  drawPickupGlow(ctx, 'hd', true, 0, 0, 16, 0);
  drawPickupGlow(ctx, 'hd', true, 0, 0, 32, 0);
  assert.ok(made[2] > made[0]);
  assert.equal(drawPickupGlow(ctx, 'hd', true, 0, 0, 0, 0), false);
});
