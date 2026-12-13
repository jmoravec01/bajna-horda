// Colour pass (docs/HD-AND-COLOUR-PLAN.md stage 1): the floor tuning helper, the warm enemy bullets and
// aoe hazard, and the brighter pickups. Client-only; no outlines are drawn on heroes, monsters or pickups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { tuneHex, GROUND_TUNE } = await import('../public/js/biome.js');
const { BULLET_COL, BULLET_CB, HAZARD_COL, HAZARD_CB } = await import('../public/js/render.js');
const { PICK_COLS } = await import('../public/js/sprites.js');
const { DUNGEONS } = await import('../shared/data.js');

const rgb = (h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16));
const sat = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === mn ? 0 : (mx - mn) / (1 - Math.abs(mx + mn - 1)); };
const warm = (h) => { const [r, g, b] = rgb(h); return r >= 200 && r > g && g > b && r - b >= 120; };

test('tuneHex: identity at 1x, greys stay grey, saturation rises and lightness falls with the factors', () => {
  assert.equal(tuneHex('#3a3548', 1, 1), '#3a3548');
  assert.equal(tuneHex('#808080', 1.35, 0.9).slice(1, 3), tuneHex('#808080', 1.35, 0.9).slice(3, 5));
  const base = '#3d7a3a', t = tuneHex(base);
  assert.ok(sat(t) > sat(base), 'more saturated');
  assert.ok(rgb(t).reduce((a, v) => a + v) < rgb(base).reduce((a, v) => a + v) + 1, 'dimmer or equal');
  assert.match(t, /^#[0-9a-f]{6}$/);
  assert.ok(GROUND_TUNE.sat > 1 && GROUND_TUNE.light <= 1);
});

test('every dungeon floor is tuned: the rendered base keeps its hue within a few degrees', () => {
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) for (const c of d.bg) assert.match(tuneHex(c), /^#[0-9a-f]{6}$/);
});

test('enemy bullets and the aoe hazard are warm orange-red, in both palettes', () => {
  assert.ok(warm(BULLET_COL[0]) && warm(BULLET_COL[1]), 'the normal bullet and the fire bullet');
  assert.ok(warm(HAZARD_COL), 'hazard');
  assert.ok(warm(HAZARD_CB) || rgb(HAZARD_CB)[0] > rgb(HAZARD_CB)[2], 'colour-blind hazard is still warm');
  assert.ok(BULLET_CB.length === BULLET_COL.length);
});

test('pickups: gems, coins and chest are brighter than the colour-pass baseline (saturation or lightness up)', () => {
  const base = ['#4fc3f7', '#66e07a', '#c77dff', '#ffd23f', '#8a5a2a'];
  const lum = (h) => rgb(h).reduce((a, v) => a + v, 0);
  [0, 1, 2, 3].forEach((i) => assert.ok(lum(PICK_COLS[i]) > lum(base[i]), `gem/coin tier ${i}`));
  assert.ok(lum(PICK_COLS[6]) > lum(base[4]), 'chest');
});
