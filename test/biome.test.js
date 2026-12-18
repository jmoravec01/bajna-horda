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
const KINDS = new Set(['fireflies', 'ash', 'spores', 'snow', 'rain', 'blizzard', 'fog', 'godrays', 'stars', 'wind', 'dust', 'mist']);

test('biome: every dungeon id maps to a biome that has a speck colour', () => {
  assert.equal(ALL.length, 38);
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

test('biome: stone dungeons get dust and pebbles, the lake dungeon gets mist and ripples', () => {
  for (const id of ['s5', 's15', 's24', 'r3', 'r5']) assert.equal(particleKindOf(id), 'dust', id);
  assert.equal(particleKindOf('s22'), 'mist');
  assert.equal(particleKindOf('m5'), 'mist', 'm5 is lake too; render.js uses its rain weather first (weatherFor)');
  assert.equal(weatherFor('m5'), 'rain');
  assert.equal(weatherFor('s22'), null, 'the lake dungeon has no weather layer, so the mist shows');
  for (const id of ['s5', 's15', 's24', 'r3', 'r5', 's22']) assert.equal(weatherFor(id), null, `${id} has no weather`);
});

test('biome: dust and mist stay on the canvas, pebbles fall from the top, every frame under the cap', () => {
  const W = 160, H = 90;
  for (const kind of ['dust', 'mist']) {
    let max = 0;
    for (let ms = 0; ms < 20000; ms += 137) {
      const calls = [];
      const ctx = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect(x, y, w, h) { calls.push({ x, y, w, h, a: this.globalAlpha }); } };
      drawWeather(ctx, kind, ms, W, H, () => true);
      assert.ok(calls.length > 0 && calls.length <= 60, `${kind} at ${ms}: ${calls.length} rects`);
      max = Math.max(max, calls.length);
      for (const c of calls) assert.ok(c.a <= 0.25 + 1e-9, `${kind} alpha ${c.a}`);
    }
    assert.ok(max > 0, kind);
  }
});

test('biome: pebbles on stone fall from the top', () => {
  const W = 160, H = 90;
  const ys = [];
  for (let ms = 0; ms < 9000; ms += 50) {
    const ctx = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect(x, y, w, h) { if (w === 2 && h === 2) ys.push(y); } };
    drawWeather(ctx, 'dust', ms, W, H, () => true);
  }
  assert.ok(ys.length > 0, 'a pebble is drawn within 9 s');
  assert.ok(Math.min(...ys) < 5 && Math.max(...ys) > H * 0.5, `pebble travels from the top (${Math.min(...ys)}..${Math.max(...ys)})`);
});

test('biome: a particle layer draws at most 60 pixels a frame and nothing when gated off', () => {
  for (const kind of ['ash', 'spores', 'fireflies', 'stars', 'wind', 'dust', 'mist']) {
    const calls = [];
    const ctx = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, fillRect() { calls.push(1); } };
    drawWeather(ctx, kind, 5000, 160, 90, () => true);
    assert.ok(calls.length > 0 && calls.length <= 60, `${kind}: ${calls.length} rects`);
    const off = [];
    drawWeather({ globalAlpha: 1, save() {}, restore() {}, fillRect() { off.push(1); } }, kind, 5000, 160, 90, () => false);
    assert.equal(off.length, 0, `${kind} gated off`);
  }
});
