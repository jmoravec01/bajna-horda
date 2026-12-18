// Dark-biome colour grade (public/js/biome.js DARK_TINT_OF): every dark biome has an entry, the colours are bytes,
// the edge alpha stays within DARK_EDGE_MAX so enemies and bullets at the screen edge stay readable, and graphics low gets no grade.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { BIOME_OF, DARK_TINT_OF, DARK_EDGE_MAX, darkTintOf } = await import('../public/js/biome.js');

const DARK = ['crypt', 'volcanic', 'cave', 'swamp', 'night'];   // the dark biomes (Krypta s2, Houska s13 is volcanic, night s20/r2)

test('dark tint: every dark biome has an entry', () => {
  for (const b of DARK) assert.ok(DARK_TINT_OF[b], `${b} has a grade`);
  assert.equal(Object.keys(DARK_TINT_OF).length, DARK.length);
});

test('dark tint: colours are bytes and the edge alpha is in (0, DARK_EDGE_MAX]', () => {
  assert.equal(DARK_EDGE_MAX, 0.45);
  for (const b of DARK) {
    const { rgb, edge } = DARK_TINT_OF[b];
    assert.equal(rgb.length, 3, `${b} rgb`);
    for (const v of rgb) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, `${b} channel ${v}`);
    assert.ok(edge > 0 && edge <= DARK_EDGE_MAX, `${b} edge ${edge}`);
  }
});

test('dark tint: Krypta, Houska, the s20 and r2 night dungeons get a grade on std and hd, none on low', () => {
  for (const id of ['s2', 's13', 's20', 'r2']) {
    assert.ok(darkTintOf(id, 'std'), `${id} std`);
    assert.ok(darkTintOf(id, 'hd'), `${id} hd`);
    assert.equal(darkTintOf(id, 'low'), null, `${id} low is off`);
  }
  assert.equal(darkTintOf('s1', 'std'), null, 'meadow is not dark');
  assert.equal(darkTintOf('nope', 'hd'), null);
  assert.equal(BIOME_OF.s13, 'volcanic', 'Houska is volcanic');
});
