// Boss fire trails: the small flames behind a dashing stage boss and behind the shots it fires. The step reads snapshots, the draw
// paints the burn-flame sheet (faked here, the real manifest entry is checked), with the graphics and reduced-motion gates and the caps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { parseManifest, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const T = await import('../public/js/boss-trail.js');
const { bossTrailStep, drawBossTrail, resetBossTrail, trailCount, TRAIL_LIFE, TRAIL_MAX, TRAIL_MAX_REDUCED, isBossEnemy } = T;

const FX = new URL('../public/fx/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('manifest.json', FX), 'utf8'));

const recorder = () => { const calls = []; return { calls, save() {}, restore() {}, translate() {}, rotate() {}, drawImage(...a) { calls.push(a); } }; };
const fake = () => {
  const defs = parseManifest({ effects: { 'burn-flame': raw.effects['burn-flame'] } });
  Object.assign(fxPool, { defs, sheets: { 'burn-flame': { w: 1 } } });
};
const reset = () => { prefs.gfx = 'hd'; prefs.reduce = false; resetBossTrail(); };
const ident = { sx: (x) => x, sy: (y) => y };
// a snapshot: a boss (enemy type 6, stage 1) at (bx, by) and bullets [id, x, y, col]. Every call returns a new object (a new snapshot).
const snap = (bx, by, bullets = []) => ({ e: [[7, 6, bx, by, 100, 0]], b: bullets.map((b) => [...b]) });


test('the boss test matches the stage bosses in render.js (types 6 to 9)', () => {
  assert.equal(isBossEnemy([0, 6]), true);
  assert.equal(isBossEnemy([0, 8]), true);
  assert.equal(isBossEnemy([0, 5]), false);   // an elite
  assert.equal(isBossEnemy([0, 10]), false);  // a boss helper
});

test('the burn-flame entry is in the manifest, a loop, on the same sheet as the torches', () => {
  const e = raw.effects['burn-flame'];
  assert.ok(e, 'burn-flame in the manifest');
  assert.equal(e.loop, true);
  assert.equal(e.src, 'itch/animated-fires');
});

test('a boss that stands still leaves no trail', () => {
  reset(); fake();
  bossTrailStep(snap(100, 100), 1000);
  bossTrailStep(snap(100, 100), 1100);
  assert.equal(trailCount(), 0);
});

test('a dash leaves puffs along the way, the old place first, then fades out', () => {
  reset(); fake();
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(120, 0), 1100);   // a 120 px dash: 4 puffs (the cap per dash), from x=0 to x=90
  assert.equal(trailCount(), 4);
  const rec = recorder();
  const n = drawBossTrail(rec, 1100, ident.sx, ident.sy);
  assert.equal(n, 4);
  const xs = rec.calls.map((c) => c[5]);     // the destination x of each drawImage (the sheet's ax offset is added in fire.js)
  assert.ok(xs.every((x) => x <= 120), 'puffs lie on the dash');
  // after TRAIL_LIFE the trail is gone
  drawBossTrail(recorder(), 1100 + TRAIL_LIFE + 1, ident.sx, ident.sy);
  assert.equal(trailCount(), 0);
});

test('the same snapshot read twice lays no more puffs', () => {
  reset(); fake();
  const a = snap(0, 0), b = snap(60, 0);
  bossTrailStep(a, 1000);
  bossTrailStep(b, 1100);
  const once = trailCount();
  bossTrailStep(b, 1110);
  assert.equal(trailCount(), once);
});

test('a short move under the dash threshold leaves nothing', () => {
  reset(); fake();
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(3, 0), 1100);
  assert.equal(trailCount(), 0);
});

test('a bullet that appears next to a boss is its shot and leaves a puff; a far bullet does not', () => {
  reset(); fake();
  bossTrailStep(snap(0, 0, [[50, 20, 0, 1], [51, 400, 400, 1]]), 1000);
  assert.equal(trailCount(), 1, 'only the near shot (id 50) leaves a puff, the far one none');
  // the shot keeps flying: one puff per SHOT_GAP (60 ms) while it is in the snapshot
  bossTrailStep(snap(0, 0, [[50, 30, 0, 1], [51, 400, 400, 1]]), 1030);   // 30 ms later: too soon
  assert.equal(trailCount(), 1);
  bossTrailStep(snap(0, 0, [[50, 40, 0, 1], [51, 400, 400, 1]]), 1070);   // 70 ms later: a puff
  assert.equal(trailCount(), 2);
});

test('the puffs never pass the cap of 60', () => {
  reset(); fake();
  bossTrailStep(snap(0, 0), 1000);
  // many shots fired at once from the boss, each a puff; 90 bullets right next to it
  const bullets = [...Array(90)].map((_, i) => [1000 + i, i % 5, i % 7, 1]);
  bossTrailStep(snap(0, 0, bullets), 1000);
  assert.ok(trailCount() <= TRAIL_MAX, `at most ${TRAIL_MAX}, got ${trailCount()}`);
  assert.equal(trailCount(), TRAIL_MAX);
});

test('graphics low: no trails are laid and none are drawn', () => {
  reset(); fake();
  prefs.gfx = 'low';
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(120, 0, [[9, 5, 5, 1]]), 1100);
  assert.equal(trailCount(), 0);
  const rec = recorder();
  assert.equal(drawBossTrail(rec, 1100, ident.sx, ident.sy), 0);
  assert.equal(rec.calls.length, 0);
});

test('reduced motion: frame 0, one puff per dash, a slower shot trail, and a cap of 20', () => {
  reset(); fake();
  prefs.reduce = true;
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(120, 0), 1100);
  assert.equal(trailCount(), 1, 'one puff per dash under reduced motion');
  bossTrailStep(snap(120, 0, [[50, 140, 0, 1]]), 1200);   // the boss stays put at 120; a shot fired next to it
  bossTrailStep(snap(120, 0, [[50, 150, 0, 1]]), 1300);   // 100 ms later: under the 240 ms reduced gap, none
  assert.equal(trailCount(), 2, 'the shot leaves one puff, the next one only after 240 ms');
  // the cap is 20 under reduced motion
  reset(); fake(); prefs.reduce = true;
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(0, 0, [...Array(90)].map((_, i) => [2000 + i, i % 5, i % 7, 1])), 1000);
  assert.equal(trailCount(), TRAIL_MAX_REDUCED);
  // every puff draws frame 0 of the sheet (the source x is 0 for a one-frame fake; the frame index comes from fireFrame)
  const rec = recorder();
  drawBossTrail(rec, 1100, ident.sx, ident.sy);
  assert.ok(rec.calls.length > 0);
  for (const c of rec.calls) assert.equal(c[1], 0, 'the frame at source x 0 (frame 0)');
  prefs.reduce = false;
});

test('the fade: alpha falls from 1 toward 0 over TRAIL_LIFE', () => {
  reset(); fake();
  bossTrailStep(snap(0, 0), 1000);
  bossTrailStep(snap(0, 0, [[50, 0, 0, 1]]), 1000);
  const alphas = [];
  const ctx = recorder();
  Object.defineProperty(ctx, 'globalAlpha', { set(v) { alphas.push(v); }, get() { return 1; } });
  drawBossTrail(ctx, 1000 + TRAIL_LIFE / 2, ident.sx, ident.sy);
  assert.ok(Math.abs(alphas[0] - 0.5) < 1e-9, `half-way alpha 0.5, got ${alphas[0]}`);
});
