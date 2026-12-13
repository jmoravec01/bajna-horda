// Ambient loops (biome.js AMBIENT_OF): every biome has a quiet preset, dungeons map to theirs, the menu and unknown ids have none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMBIENT_OF, BIOME_SPECK, BIOME_OF, ambientOf } from '../public/js/biome.js';
import { DUNGEONS } from '../shared/data.js';

const ALL = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => d.id);

test('ambient: every biome has a preset with the layers it can build', () => {
  assert.deepEqual(Object.keys(AMBIENT_OF).sort(), Object.keys(BIOME_SPECK).sort());
  for (const [b, p] of Object.entries(AMBIENT_OF)) {
    assert.ok(p.wind || p.drone || p.blip || p.crackle, b);
    if (p.wind) assert.ok(p.wind.f > 50 && p.wind.q > 0 && p.wind.g > 0, b);
    if (p.drone) assert.ok(p.drone.f > 20 && p.drone.g > 0, b);
    if (p.blip) assert.ok(p.blip.lo > 0 && p.blip.hi >= p.blip.lo && p.blip.rate > 0 && p.blip.dur > 0, b);
    if (p.crackle) assert.ok(p.crackle.rate > 0 && p.crackle.dur > 0, b);
    for (const layer of [p.wind, p.drone, p.blip, p.crackle]) if (layer) assert.ok(layer.g <= 0.1, `${b} is quiet`);
  }
});

test('ambient: every dungeon maps to its biome preset; menu and unknown ids have none', () => {
  for (const id of ALL) assert.equal(ambientOf(id), AMBIENT_OF[BIOME_OF[id]], id);
  assert.equal(ambientOf('menu'), null);
  assert.equal(ambientOf(null), null);
  assert.equal(ambientOf('nope'), null);
});
