// HD ground light: the floor tile variation, the warm pool under the hero and the torch floor pools.
// All of it is gfx 'hd' only; std and low draw what they drew before. No outlines anywhere. Client only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { VAR_TILE, VAR_COUNT, varSpecks, groundVarPattern } = await import('../public/js/ground-var.js');
const { heroPoolTint, HERO_POOL_A } = await import('../public/js/hero-light.js');
const { torchPoolAlpha, TORCH_POOL_A, TORCH_POOL_AMP, drawTorches } = await import('../public/js/fire.js');
const { parseManifest, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const MANIFEST = JSON.parse(readFileSync(new URL('../public/fx/manifest.json', import.meta.url), 'utf8'));

const recorder = () => {
  const ell = [], fills = [];
  return {
    ell, fills, fillStyle: '', globalAlpha: 1,
    save() {}, restore() {}, translate() {}, beginPath() {}, fill() {},
    fillRect(...a) { fills.push([this.fillStyle, ...a]); },
    ellipse(...a) { ell.push(a); },
    drawImage() {},
    createPattern(img, rep) { return { img, rep }; },
  };
};

test('tile variation: fixed patch count, whole pixels, inside the tile, same every call', () => {
  const a = varSpecks('s2');
  assert.equal(a.length, VAR_COUNT);
  for (const [x, y, w, h, light] of a) {
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(w) && Number.isInteger(h));
    assert.ok(x >= 0 && y >= 0 && x + w <= VAR_TILE && y + h <= VAR_TILE, 'no seam wrap');
    assert.ok(w <= 3 && h <= 2, 'small pixel patches');
    assert.equal(typeof light, 'boolean');
  }
  assert.deepEqual(varSpecks('s2'), a);
});

test('tile variation: each dungeon has its own floor, and both tones appear', () => {
  assert.notDeepEqual(varSpecks('s2'), varSpecks('s5'));
  const flags = varSpecks('s2').map((s) => s[4]);
  assert.ok(flags.includes(true) && flags.includes(false));
});

test('tile variation: only gfx hd gets the pattern', () => {
  const ctx = recorder();
  assert.ok(groundVarPattern(ctx, 'bog', 'hd'));
  assert.equal(groundVarPattern(ctx, 'bog', 'std'), null);
  assert.equal(groundVarPattern(ctx, 'bog', 'low'), null);
});

test('hero pool: warm and faint on hd only', () => {
  const t = heroPoolTint('hd');
  assert.equal(t.a, HERO_POOL_A);
  assert.ok(t.a > 0 && t.a <= 0.12, 'faint: the vignette and sprites keep their contrast');
  assert.equal(heroPoolTint('std'), null);
  assert.equal(heroPoolTint('low'), null);
  assert.equal(heroPoolTint(null), null);
});

test('torch floor pool: alpha breathes on hd, holds still under reduced motion', () => {
  const lo = TORCH_POOL_A - TORCH_POOL_AMP, hi = TORCH_POOL_A + TORCH_POOL_AMP;
  for (let t = 0; t < 2000; t += 37) {
    const v = torchPoolAlpha(t, false);
    assert.ok(v >= lo - 1e-9 && v <= hi + 1e-9);
  }
  assert.equal(torchPoolAlpha(0, true), TORCH_POOL_A);
  assert.equal(torchPoolAlpha(555, true), TORCH_POOL_A);
  assert.ok(hi < 0.12, 'stays faint');
});

test('torch floor pool: one ellipse per torch on hd only, none on std', () => {
  fxPool.defs = parseManifest({ effects: { 'burn-flame': MANIFEST.effects['burn-flame'] } });
  fxPool.sheets = { fireball: { w: 1 }, 'burn-flame': { w: 1 } };
  const id = (x) => x;
  prefs.gfx = 'hd'; prefs.reduce = false;
  const hd = recorder(), std = recorder();
  const n = drawTorches(hd, 's2', 0, 0, 400, 300, id, id, 1000, true);
  drawTorches(std, 's2', 0, 0, 400, 300, id, id, 1000, false);
  assert.ok(n > 0, 'the dungeon has torches in view');
  assert.equal(hd.ell.length, n, 'hd: one pool per torch (the halo is fills, not ellipses)');
  assert.equal(std.ell.length, 0, 'std: no pool');
});

test('no outlines: the new layers use fills only, never strokes', () => {
  for (const f of ['ground-var.js', 'hero-light.js']) {
    const src = readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
    assert.ok(!/\.stroke\(|strokeRect|lineWidth/.test(src), `${f} draws no outline`);
  }
});
