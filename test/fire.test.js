// fire FX: the CC0 fireball and burning-flame sheets (public/fx, baked by tools/bake-itch-fx.mjs), their gate (graphics low and
// reduced motion), the bullet heading, and the draw call. The sheets are faked here; the real files are checked for size and manifest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { parseManifest, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const { fireOn, fireFrame, trailAngle, drawFire, drawBurnFlame, FIRE_BULLET_COL, FIRE_WEAPON_IDS } = await import('../public/js/fire.js');

const FX = new URL('../public/fx/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('manifest.json', FX), 'utf8'));

const recorder = () => { const calls = []; return { calls, save() {}, restore() {}, translate() {}, rotate(a) { this.angle = a; }, drawImage(...a) { calls.push(a); } }; };
const fake = () => {
  const defs = parseManifest({ effects: { fireball: raw.effects.fireball, 'burn-flame': raw.effects['burn-flame'] } });
  const sheets = { fireball: { w: 1 }, 'burn-flame': { w: 1 } };
  Object.assign(fxPool, { defs, sheets });
};
const reset = () => { prefs.gfx = 'hd'; prefs.reduce = false; };

test('the itch fire entries are in the manifest and their sheets match on disk', () => {
  for (const key of ['fireball', 'burn-flame']) {
    const e = raw.effects[key];
    assert.ok(e, `${key} in the manifest`);
    assert.equal(e.src, 'itch/animated-fires');
    assert.equal(e.loop, true);
    const buf = readFileSync(new URL(e.file, FX));
    assert.equal(buf.readUInt32BE(16), e.frame[0] * e.cols, `${key}: sheet width`);
    assert.equal(buf.readUInt32BE(20), e.frame[1] * Math.ceil(e.frames / e.cols), `${key}: sheet height`);
    assert.ok(statSync(new URL(e.file, FX)).size < 4096, `${key}: a small sheet`);
    assert.ok(e.colors <= 9, `${key}: small palette (${e.colors} colours incl. transparent)`);
  }
  assert.match(readFileSync(new URL('CREDITS.txt', FX), 'utf8'), /Stealthix[\s\S]*CC0/);
});

test('the fire sheets are on in std and hd only, and only when the sheets loaded', () => {
  fake();
  prefs.gfx = 'hd'; assert.equal(fireOn(), true);
  prefs.gfx = 'std'; assert.equal(fireOn(), true);
  prefs.gfx = 'low'; assert.equal(fireOn(), false, 'low keeps the old look');
  prefs.gfx = 'hd'; fxPool.sheets = {}; assert.equal(fireOn(), false, 'no sheet, no fire');
  fake(); reset();
});

test('reduced motion holds frame 0; otherwise the frame runs with the clock and loops', () => {
  fake(); reset();
  assert.equal(fireFrame('fireball', 1000), Math.floor(1 * raw.effects.fireball.fps) % raw.effects.fireball.frames);
  prefs.reduce = true;
  assert.equal(fireFrame('fireball', 1000), 0);
  assert.equal(fireFrame('burn-flame', 3700), 0);
  reset();
  assert.equal(fireFrame('burn-flame', 4000), 0, 'the flame loops after 4 s (60 frames at 15 fps)');
  assert.equal(fireFrame('nope', 0), 0, 'an unknown key draws frame 0');
});

test('trailAngle points a bullet along its last move and holds still ones', () => {
  assert.equal(trailAngle(901, 10, 10), 0, 'first sighting: no heading yet');
  assert.ok(Math.abs(trailAngle(901, 13, 14) - Math.atan2(4, 3)) < 1e-9, 'moved: along the move');
  assert.ok(Math.abs(trailAngle(901, 13, 14) - Math.atan2(4, 3)) < 1e-9, 'still: keeps the heading');
});

test('drawFire cuts the right frame from the sheet and rotates it', () => {
  fake(); reset();
  const ctx = recorder();
  assert.equal(drawFire(ctx, 'fireball', 50, 60, Math.PI / 2, 1, 1000), true);
  const [img, sx, sy, sw, sh, dx, dy, dw, dh] = ctx.calls[0];
  assert.equal(img, fxPool.sheets.fireball);
  assert.equal(sw, 34); assert.equal(sh, 5);
  assert.equal(sx, (fireFrame('fireball', 1000) % 10) * 34);
  assert.equal(sy, Math.floor(fireFrame('fireball', 1000) / 10) * 5);
  assert.equal(dx, -17); assert.equal(dy, -2); assert.equal(dw, 34); assert.equal(dh, 5);
  assert.equal(ctx.angle, Math.PI / 2);
  assert.equal(drawFire({ calls: [], save() {}, restore() {}, translate() {}, drawImage() {} }, 'missing', 0, 0, 0, 1, 0), false);
});

test('the burning flame is drawn at twice the sheet size and anchored at its base', () => {
  fake(); reset();
  const ctx = recorder();
  drawBurnFlame(ctx, 40, 30, 0);
  const [, , , sw, sh, dx, dy, dw, dh] = ctx.calls[0];
  assert.equal(sw, 5); assert.equal(sh, 13);
  assert.equal(dw, 10); assert.equal(dh, 26);
  assert.equal(dx, -4); assert.equal(dy, -24);
});

test('the render hooks: fire-class shots and enemy fire bullets are the only ones that change', () => {
  assert.equal(FIRE_BULLET_COL, 1);
  assert.ok(FIRE_WEAPON_IDS.has('duch'));
  const src = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(src, /from '\.\/fire\.js'/);
  assert.match(src, /drawBurnFlame\(/);
  assert.match(src, /FIRE_WEAPON_IDS\.has\(/);
});
