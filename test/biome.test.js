// Biomes (public/js/biome.js): every dungeon has a biome, every dungeon maps to a known particle kind, the speck
// pattern is a colour, and the ambient particle layers stay under the per-frame cap and draw nothing when gated off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';   // also registers the ../shared/ resolve hook the client modules need
installCanvasStub();
const { BIOME_OF, BIOME_SPECK, PARTICLE_OF, biomeOf, specksOf, particleKindOf } = await import('../public/js/biome.js');
const { drawWeather, weatherFor } = await import('../public/js/weather.js');
const { DUNGEONS, DUNGEON } = await import('../shared/data.js');

const ALL = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => d.id);
const KINDS = new Set(['fireflies', 'ash', 'spores', 'snow', 'rain', 'blizzard', 'fog', 'godrays', 'stars', 'wind']);

test('biome: every dungeon id maps to a biome that has a speck colour', () => {
  assert.equal(ALL.length, 34);
  for (const id of ALL) {
    assert.ok(biomeOf(id), `${id} has a biome`);
    assert.match(specksOf(id), /^#[0-9a-f]{6}$/i, `${id} speck colour`);
  }
  for (const id of Object.keys(BIOME_OF)) assert.ok(DUNGEON[id], `${id} is a real dungeon`);
  assert.equal(biomeOf('nope'), null);
});

test('biome: particle kind mapping covers every dungeon id', () => {
  for (const id of ALL) {
    const k = particleKindOf(id);
    assert.ok(k === null || KINDS.has(k), `${id} -> ${k}`);
  }
  for (const k of Object.values(PARTICLE_OF)) assert.ok(KINDS.has(k), k);
  for (const b of Object.keys(BIOME_SPECK)) assert.ok(Object.values(BIOME_OF).includes(b), `${b} is used`);
});

test('biome: forest fireflies, volcanic ash, swamp and cave spores, frozen snow', () => {
  assert.equal(particleKindOf('s4'), 'fireflies');
  assert.equal(particleKindOf('s17'), 'fireflies');
  for (const id of ['s3', 's18']) assert.equal(particleKindOf(id), 'ash', id);
  for (const id of ['m1', 'm4', 'm2', 's10', 's14']) assert.equal(particleKindOf(id), 'spores', id);
  for (const id of ['m3', 's9', 's12']) assert.equal(particleKindOf(id), 'snow', id);
  assert.equal(particleKindOf('s1'), null, 'meadow has no particles');
  for (const id of ['s20', 'r2']) assert.equal(particleKindOf(id), 'stars', id);
  for (const id of ['s16', 's23']) assert.equal(particleKindOf(id), 'wind', id);
  assert.equal(particleKindOf('s7'), 'wind', 's7 is peak too; render.js uses its rain weather first (weatherFor)');
  assert.equal(weatherFor('s7'), 'rain');
  assert.equal(weatherFor('s20'), null, 'night has no weather layer, so the stars show');
});

test('biome: a particle layer draws at most 60 pixels a frame and nothing when gated off', () => {
  for (const kind of ['ash', 'spores', 'fireflies', 'stars', 'wind']) {
    const calls = [];
    const ctx = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect() { calls.push(1); } };
    drawWeather(ctx, kind, 5000, 160, 90, () => true);
    assert.ok(calls.length > 0 && calls.length <= 60, `${kind}: ${calls.length} rects`);
    const off = [];
    drawWeather({ globalAlpha: 1, save() {}, restore() {}, fillRect() { off.push(1); } }, kind, 5000, 160, 90, () => false);
    assert.equal(off.length, 0, `${kind} gated off`);
  }
});
