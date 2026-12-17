// Torches and braziers in the dark biomes (fire.js): where they stand, which dungeons get them, the graphics and reduced-motion gates,
// and the draw call. Client only; the sim is not touched. Uses the CC0 burn-flame sheet already in public/fx (see CREDITS.txt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { parseManifest, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const { TORCH_DUNGEONS, torchesIn, drawTorches } = await import('../public/js/fire.js');
const { DUNGEON } = await import('../shared/data.js');

const FX = new URL('../public/fx/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('manifest.json', FX), 'utf8'));

const recorder = () => {
  const calls = [], fills = [];
  return {
    calls, fills,
    fillStyle: '', globalAlpha: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, fill() {}, ellipse() {},   // the floor pool (hd) is an ellipse fill
    fillRect(...a) { fills.push([this.fillStyle, this.globalAlpha, ...a]); },
    drawImage(...a) { calls.push(a); },
  };
};
const fake = () => {
  const defs = parseManifest({ effects: { 'burn-flame': raw.effects['burn-flame'] } });
  fxPool.defs = defs;
  fxPool.sheets = { fireball: { w: 1 }, 'burn-flame': { w: 1 } };   // fireOn() wants both fire sheets
};
const reset = () => { prefs.gfx = 'hd'; prefs.reduce = false; };
const ident = (x) => x;   // a world px is a canvas px in these tests
const VIEW = [0, 0, 400, 300];

test('torches go in Krypta, Hradiště and Houska only', () => {
  assert.deepEqual([...TORCH_DUNGEONS].sort(), ['s13', 's2', 's5']);
  for (const id of TORCH_DUNGEONS) assert.ok(DUNGEON[id], `${id} exists in shared/data.js`);
  assert.equal(DUNGEON.s2.cs, 'Krypta');
  assert.equal(DUNGEON.s5.cs, 'Hradiště');
  assert.equal(DUNGEON.s13.cs, 'Houska');
  for (const id of Object.keys(DUNGEON)) if (!TORCH_DUNGEONS.has(id)) assert.deepEqual(torchesIn(id, -2000, -2000, 2000, 2000), [], `${id} has none`);
});

test('the placement is deterministic and the same torch shows in any view that covers it', () => {
  const a = torchesIn('s2', 0, 0, 400, 300), b = torchesIn('s2', 0, 0, 400, 300);
  assert.deepEqual(a, b, 'same view, same torches');
  assert.ok(a.length > 0, 'a 400x300 view of the crypt has torches');
  assert.ok(a.length <= 12, `a screen holds a few torches, not ${a.length}`);
  const wide = torchesIn('s2', -400, -300, 800, 600);
  for (const t of a) assert.ok(wide.some((w) => w[0] === t[0] && w[1] === t[1]), 'the same torch in a bigger view');
  assert.notDeepEqual(torchesIn('s5', 0, 0, 400, 300).map((t) => t.slice(0, 2)), a.map((t) => t.slice(0, 2)), 'each dungeon has its own layout');
  for (const [, , phase] of a) assert.ok(phase >= 0 && phase < 4000);
});

test('the sheet is the one already in the manifest: no new raw asset, and the flame loops', () => {
  assert.equal(raw.effects['burn-flame'].src, 'itch/animated-fires');
  assert.equal(raw.effects['burn-flame'].loop, true);
});

test('graphics low draws no torches; std and hd draw them when the sheet loaded', () => {
  fake(); reset();
  prefs.gfx = 'low';
  assert.equal(drawTorches(recorder(), 's2', 0, 0, 400, 300, ident, ident, 1000), 0);
  prefs.gfx = 'std';
  const n = drawTorches(recorder(), 's2', 0, 0, 400, 300, ident, ident, 1000);
  assert.ok(n > 0);
  fxPool.sheets = {};
  assert.equal(drawTorches(recorder(), 's2', 0, 0, 400, 300, ident, ident, 1000), 0, 'no sheet, no torches');
  fake(); reset();
});

test('a dungeon outside the list draws nothing', () => {
  fake(); reset();
  assert.equal(drawTorches(recorder(), 's1', 0, 0, 400, 300, ident, ident, 1000), 0);
  assert.equal(drawTorches(recorder(), undefined, 0, 0, 400, 300, ident, ident, 1000), 0);
});

test('hd adds the warm halo under the flame; std does not', () => {
  fake(); reset();
  const std = recorder(), hd = recorder();
  const n = drawTorches(std, 's13', 0, 0, 400, 300, ident, ident, 1000, false);
  drawTorches(hd, 's13', 0, 0, 400, 300, ident, ident, 1000, true);
  const halo = (r) => r.fills.filter(([col]) => col === '#ff9a3a').length;
  assert.equal(halo(std), 0, 'no halo on std');
  assert.ok(halo(hd) > 0, 'halo on hd');
  assert.equal(std.calls.length, n, 'one flame per torch');
  assert.equal(hd.calls.length, n);
  for (const f of hd.fills) if (f[0] === '#ff9a3a') assert.ok(f[1] <= 0.1, 'the halo stays faint');
  assert.equal(hd.globalAlpha, 1, 'alpha restored after the halo');
});

test('reduced motion holds every flame on frame 0; otherwise the frames run with the clock', () => {
  fake(); reset();
  prefs.reduce = true;
  const still = recorder();
  drawTorches(still, 's5', 0, 0, 400, 300, ident, ident, 3777);
  for (const c of still.calls) { assert.equal(c[1], 0, 'sx: frame 0 column'); assert.equal(c[2], 0, 'sy: frame 0 row'); }
  reset();
  const moving = recorder();
  drawTorches(moving, 's5', 0, 0, 400, 300, ident, ident, 3777);
  assert.ok(moving.calls.some((c) => c[1] !== 0 || c[2] !== 0), 'some flame is past frame 0 at 3.7 s');
  for (const c of moving.calls) { assert.equal(c[3], 5); assert.equal(c[4], 13); }
});

test('the torch is drawn with no outline: a dark pole, an iron bowl, then the flame sheet', () => {
  fake(); reset();
  const r = recorder();
  drawTorches(r, 's2', 0, 0, 400, 300, ident, ident, 500, false);
  const cols = new Set(r.fills.map((f) => f[0]));
  assert.ok(cols.has('#3a2614') && cols.has('#1a1a20'), 'pole and bowl drawn');
  for (const f of r.fills) assert.ok(f[0] !== '#000' && f[0] !== '#000000', 'no black outline');
  for (const f of r.fills) for (const v of f.slice(2)) assert.ok(Number.isInteger(v), 'integer pixel coordinates');
});

test('the render calls the torches under the sprites and only from the render path', () => {
  const src = readFileSync(new URL('../public/js/render.js', import.meta.url), 'utf8');
  assert.match(src, /drawTorches\(ctx, d\?\.id, camX, camY, W, H, sx, sy, now, prefs\.gfx === 'hd'\)/);
  assert.ok(src.indexOf('drawTorches(') < src.indexOf('// m5 tide'), 'drawn before the entities');
});
