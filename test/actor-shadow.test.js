// Actor ground shadow: HD gets the soft two-step ellipse, std and low keep the old 2 px bar (no outlines anywhere).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { shadowLayers, drawActorShadow, SHADOW_HD } = await import('../public/js/actor-shadow.js');

test('hd uses two soft layers, outer first, alpha under 0.3', () => {
  const l = shadowLayers('hd');
  assert.equal(l, SHADOW_HD);
  assert.equal(l.length, 2);
  assert.ok(l[0][0] > l[1][0], 'outer layer is wider');
  for (const [k, r, a] of l) { assert.ok(k > 0 && k <= 1); assert.ok(r > 0 && r < 1); assert.ok(a > 0 && a < 0.3); }
});

test('std and low keep the old bar (null layers, draw returns false)', () => {
  for (const g of ['std', 'low', undefined]) {
    assert.equal(shadowLayers(g), null);
    const ctx = { calls: 0, ellipse() { this.calls++; }, beginPath() {}, fill() {} };
    assert.equal(drawActorShadow(ctx, g, 10, 10, 5), false);
    assert.equal(ctx.calls, 0);
  }
});

test('hd draws two ellipses on whole world units, min radius 2', () => {
  const made = [];
  const ctx = { fillStyle: '', beginPath() {}, fill() {}, ellipse(...a) { made.push(a); } };
  assert.equal(drawActorShadow(ctx, 'hd', 10.4, 20.6, 0), true);
  assert.equal(made.length, 2);
  for (const [cx, cy, rx, ry] of made) {
    assert.equal(cx, 10); assert.equal(cy, 21);
    assert.ok(rx >= 2 && ry >= 1);
  }
});

test('hd in a crowd: the ellipses are painted once per size, then copied', () => {
  let made = 0;
  globalThis.document = { createElement: () => ({ getContext: () => ({ scale() {}, beginPath() {}, fill() {}, ellipse() { made++; } }) }) };
  const at = [], ctx = { drawImage: (cv, ...a) => at.push(a) };
  assert.equal(drawActorShadow(ctx, 'hd', 10, 20, 5, 2), true);
  drawActorShadow(ctx, 'hd', 30, 40, 5, 2);
  delete globalThis.document;
  assert.equal(made, 2);   // two layers, one painting
  assert.deepEqual(at[1], [at[0][0] + 20, at[0][1] + 20, at[0][2], at[0][3]]);
  assert.equal(drawActorShadow(ctx, 'std', 10, 20, 5, 2), false);
});
