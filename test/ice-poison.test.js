// Ice and poison balls: the fireball streak palette-swapped to cyan (frost) and green (poison) in tools/bake-itch-fx.mjs, their manifest
// entries and sheets on disk (same shape as the fireball, one palette each), the bullet and shot mapping (colour ids 2 and 3, the led
// ice shards), the graphics and reduced-motion gates, and the draw call. Client only; the sim is not touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { parseManifest, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const fire = await import('../public/js/fire.js');
const { fxOn, fireFrame, drawFire, bulletSheet, shotSheet, ICE_BULLET_COL, POISON_BULLET_COL, FIRE_BULLET_COL, ICE_WEAPON_IDS, POISON_WEAPON_IDS } = fire;

const FX = new URL('../public/fx/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('manifest.json', FX), 'utf8'));
const KEYS = ['fireball', 'ice-ball', 'poison-ball'];

// a PNG's size, palette (PLTE), and the index bytes of its scanlines (8 bit, filter 0 as the baker writes it)
function readIndexedPng(file) {
  const b = readFileSync(new URL(file, FX));
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  let p = 8, plte = null, idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len);
    if (type === 'PLTE') plte = [...Array(len / 3)].map((_, i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]);
    if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), idx = [];
  for (let y = 0; y < h; y++) idx.push(...raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)));
  return { w, h, plte, idx };
}

const recorder = () => { const calls = []; return { calls, save() {}, restore() {}, translate() {}, rotate() {}, drawImage(...a) { calls.push(a); } }; };
const fake = () => {
  const effects = Object.fromEntries(KEYS.map((k) => [k, raw.effects[k]]).concat([['burn-flame', raw.effects['burn-flame']]]));
  const defs = parseManifest({ effects });
  Object.assign(fxPool, { defs, sheets: Object.fromEntries([...KEYS, 'burn-flame'].map((k) => [k, { w: 1 }])) });
};
const reset = () => { prefs.gfx = 'hd'; prefs.reduce = false; };

test('the ice and poison balls are baked from the fireball shape, one palette each', () => {
  const fb = readIndexedPng('fireball.png');
  for (const key of ['ice-ball', 'poison-ball']) {
    const e = raw.effects[key];
    assert.ok(e, `${key} in the manifest`);
    assert.equal(e.src, 'itch/animated-fires');
    assert.equal(e.file, `${key}.png`);
    assert.equal(e.loop, true);
    assert.deepEqual(e.frame, raw.effects.fireball.frame, `${key}: same frame as the fireball`);
    assert.equal(e.frames, raw.effects.fireball.frames);
    assert.ok(e.colors <= 9, `${key}: small palette (${e.colors} colours incl. transparent)`);
    const s = readIndexedPng(e.file);
    assert.equal(s.w, fb.w, `${key}: sheet width`);
    assert.equal(s.h, fb.h, `${key}: sheet height`);
    assert.deepEqual(s.idx, fb.idx, `${key}: same pixels and alpha as the fireball, only the colours differ`);
    assert.notDeepEqual(s.plte, fb.plte, `${key}: a different palette`);
  }
});

test('frost is cyan to white and poison is green: no fire colour is left in either palette', () => {
  const ice = readIndexedPng('ice-ball.png').plte.slice(1), poison = readIndexedPng('poison-ball.png').plte.slice(1);
  assert.ok(ice.length > 1 && poison.length > 1);
  for (const [r, g, b] of ice) assert.ok(b >= r && g >= r, `ice step rgb(${r},${g},${b}) is cool`);
  for (const [r, g, b] of poison) assert.ok(g >= r && g >= b, `poison step rgb(${r},${g},${b}) is green`);
  const warm = readIndexedPng('fireball.png').plte.slice(1);
  assert.ok(warm.some(([r, , b]) => r > b + 60), 'the fireball palette is the warm one (sanity)');
});

test('the bake script holds the two palette swaps and the shared fireball source', () => {
  const src = readFileSync(new URL('../tools/bake-itch-fx.mjs', import.meta.url), 'utf8');
  assert.match(src, /key: "ice-ball", file: "Fireball_68x9\.png"/);
  assert.match(src, /key: "poison-ball", file: "Fireball_68x9\.png"/);
  assert.match(src, /ramp: ICE/);
  assert.match(src, /ramp: POISON/);
  assert.match(src, /quantize\(frames, s\.ramp \|\| FIRE\)/);
});

test('the bullet colours and the led ice shards map to the ice ball, the duch souls to fire', () => {
  assert.equal(ICE_BULLET_COL, 2);
  assert.equal(POISON_BULLET_COL, 3);
  assert.equal(bulletSheet(FIRE_BULLET_COL), 'fireball');
  assert.equal(bulletSheet(ICE_BULLET_COL), 'ice-ball');
  assert.equal(bulletSheet(POISON_BULLET_COL), 'poison-ball');
  assert.equal(bulletSheet(0), null, 'normal bullets keep the sprite');
  assert.equal(bulletSheet(4), null, 'gold bullets keep the sprite');
  assert.equal(shotSheet('led'), 'ice-ball');
  assert.equal(shotSheet('duch'), 'fireball');
  assert.equal(shotSheet('boure'), null, 'a water orb is not frost');
  assert.equal(shotSheet('jed'), null, 'the poison cloud is a zone, not a shot');
  assert.ok(ICE_WEAPON_IDS.has('led'));
  assert.equal(POISON_WEAPON_IDS.size, 0, 'no hero projectile is poison yet');
});

test('the ice and poison sheets are off on graphics low and when they did not load', () => {
  fake(); reset();
  prefs.gfx = 'low'; assert.equal(fxOn('ice-ball'), false, 'low keeps the old sprite');
  assert.equal(fxOn('poison-ball'), false);
  prefs.gfx = 'std'; assert.equal(fxOn('ice-ball'), true);
  prefs.gfx = 'hd'; assert.equal(fxOn('poison-ball'), true);
  fxPool.sheets = { fireball: { w: 1 }, 'burn-flame': { w: 1 } };
  assert.equal(fxOn('ice-ball'), false, 'no sheet, no ball');
  fake(); reset();
});

test('reduced motion holds the ice and poison balls on frame 0; otherwise they run and loop', () => {
  fake(); reset();
  assert.equal(fireFrame('ice-ball', 1000), Math.floor(1 * raw.effects['ice-ball'].fps) % raw.effects['ice-ball'].frames);
  assert.equal(fireFrame('poison-ball', 1000), Math.floor(1 * raw.effects['poison-ball'].fps) % raw.effects['poison-ball'].frames);
  assert.equal(fireFrame('ice-ball', 2000), fireFrame('ice-ball', 2000 + raw.effects['ice-ball'].frames * 1000 / 15), 'loops');
  prefs.reduce = true;
  assert.equal(fireFrame('ice-ball', 1000), 0);
  assert.equal(fireFrame('poison-ball', 1000), 0);
  reset();
});

test('drawFire cuts the ball frame from its own sheet, rotated and pixel-crisp', () => {
  fake(); reset();
  for (const key of ['ice-ball', 'poison-ball']) {
    const ctx = recorder();
    assert.equal(drawFire(ctx, key, 50.4, 60.6, Math.PI / 4, 0.5, 1000), true);
    const [img, sx, sy, sw, sh, dx, dy, dw, dh] = ctx.calls[0];
    assert.equal(img, fxPool.sheets[key]);
    assert.equal(sw, 34); assert.equal(sh, 5);
    assert.equal(sx, (fireFrame(key, 1000) % 10) * 34);
    assert.equal(sy, Math.floor(fireFrame(key, 1000) / 10) * 5);
    assert.equal(dx, -8.5); assert.equal(dy, -1); assert.equal(dw, 17); assert.equal(dh, 2.5);
  }
  assert.equal(fire.FIRE_WEAPON_IDS.has('duch'), true, 'the fire souls keep their set');
});

test('the render hooks: the shot and enemy-bullet mapping is used in render.js, and only the mapped ones change', () => {
  const src = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(src, /shotSheet\(WEAPONS\[o\[1\]\]\?\.id\)/);
  assert.match(src, /bulletSheet\(b\[3\] \|\| 0\)/);
  assert.match(src, /fxOn\(shot\)/);
  assert.match(src, /fxOn\(bs\)/);
});
