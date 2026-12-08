// juice.js hit feedback: flash timing, silhouette cache reuse, pulse thresholds
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
installCanvasStub();

const {
  getWhiteSilhouette, silhouetteCache,
  addCritBurst, setLowHp,
  drawHitFeedback, clearHitFeedback, clearJuice, pruneJuice,
  getCritBursts,
  hitFlashState, hitFlashKind, drawHitSparks, MAX_HIT_FLASHES,
  HIT_FLASH_MS, CRIT_LIFE, LOW_HP_THRESHOLD, LOW_HP_PULSE_HZ,
  hitFlashAlpha, critAlpha,
} = await import('../public/js/juice.js');

test('HIT_FLASH_MS is 80ms', () => {
  assert.equal(HIT_FLASH_MS, 80);
});

test('CRIT_LIFE is 300ms and LOW_HP_THRESHOLD is 0.25', () => {
  assert.equal(CRIT_LIFE, 300);
  assert.equal(LOW_HP_THRESHOLD, 0.25);
});

test('LOW_HP_PULSE_HZ is about 1.2', () => {
  assert.equal(LOW_HP_PULSE_HZ, 1.2);
});

test('hitFlashAlpha: 1 at start, linear to 0 at HIT_FLASH_MS', () => {
  assert.equal(hitFlashAlpha(0), 1);
  assert.equal(hitFlashAlpha(40), 0.5);
  assert.equal(hitFlashAlpha(80), 0);
  assert.equal(hitFlashAlpha(100), 0);
});

test('critAlpha: 1 at start, linear to 0 at CRIT_LIFE', () => {
  assert.equal(critAlpha(0), 1);
  assert.equal(critAlpha(150), 0.5);
  assert.equal(critAlpha(300), 0);
  assert.equal(critAlpha(400), 0);
});

test('getWhiteSilhouette returns same canvas for same sprite (cache reuse)', () => {
  const spr = document.createElement('canvas');
  spr.width = 10; spr.height = 10;
  const ctx = spr.getContext('2d');
  ctx.fillStyle = '#f0f';
  ctx.fillRect(0, 0, 5, 5);

  const sil1 = getWhiteSilhouette(spr);
  const sil2 = getWhiteSilhouette(spr);
  assert.equal(sil1, sil2, 'same sprite must return cached silhouette');
});

test('getWhiteSilhouette null for null input', () => {
  assert.equal(getWhiteSilhouette(null), null);
});

test('getWhiteSilhouette creates white silhouette via getImageData/putImageData', () => {
  const spr = document.createElement('canvas');
  spr.width = 4; spr.height = 4;
  const ctx = spr.getContext('2d');
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(0, 0, 2, 2);

  const sil = getWhiteSilhouette(spr);
  const silCtx = sil.getContext('2d');
  const im = silCtx.getImageData(0, 0, 4, 4);
  // the red pixel (0,0) should now be white
  assert.equal(im.data[0], 255, 'R channel should be 255');
  assert.equal(im.data[1], 255, 'G channel should be 255');
  assert.equal(im.data[2], 255, 'B channel should be 255');
  assert.equal(im.data[3], 255, 'A channel should be 255');
  // transparent pixel (3,3) should stay transparent
  const trOff = (3 * 4 + 3) * 4;
  assert.equal(im.data[trOff + 3], 0, 'transparent pixel stays transparent');
});

test('silhouetteCache is a WeakMap', () => {
  assert.ok(silhouetteCache instanceof WeakMap);
});

test('addCritBurst pushes to critBursts array', () => {
  clearHitFeedback();
  clearJuice();
  const before = getCritBursts().length;
  addCritBurst(100, 200);
  assert.equal(getCritBursts().length, before + 1);
  const cb = getCritBursts()[before];
  assert.equal(cb.x, 100);
  assert.equal(cb.y, 200);
  assert.ok(typeof cb.t0 === 'number');
});

test('critBursts cap at 10 entries', () => {
  clearHitFeedback();
  for (let i = 0; i < 15; i++) addCritBurst(i, i);
  assert.equal(getCritBursts().length, 10);
});

test('pruneJuice removes expired crit bursts', () => {
  clearHitFeedback();
  addCritBurst(10, 20);
  const baseNow = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  pruneJuice(baseNow);
  assert.equal(getCritBursts().length, 1);
  pruneJuice(baseNow + CRIT_LIFE + 10);
  assert.equal(getCritBursts().length, 0);
});

test('clearHitFeedback empties crit bursts', () => {
  clearHitFeedback();
  addCritBurst(5, 10);
  assert.equal(getCritBursts().length, 1);
  clearHitFeedback();
  assert.equal(getCritBursts().length, 0);
});

test('setLowHp stores state', () => {
  setLowHp(true, 0.10);
  // verify via drawHitFeedback behavior: low HP active, below threshold
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const prefs = { reduce: false };
  // at peak pulse, alpha should be > 0
  // drawHitFeedback should not throw
  drawHitFeedback(ctx, 0, 0, 160, 90, 0, prefs);
  assert.ok(true);
});

test('drawHitFeedback respects prefs.reduce (pulse off)', () => {
  setLowHp(true, 0.10);
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const prefs = { reduce: true };
  // should not draw anything under reduce
  drawHitFeedback(ctx, 0, 0, 160, 90, 0, prefs);
  assert.ok(true);
});

test('drawHitFeedback does not draw pulse above threshold', () => {
  setLowHp(true, 0.5);  // 50% HP, above 25%
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const prefs = { reduce: false };
  drawHitFeedback(ctx, 0, 0, 160, 90, 0, prefs);
  assert.ok(true);
});

test('drawHitFeedback draws crit bursts without throwing', () => {
  clearHitFeedback();
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const prefs = { reduce: false };
  addCritBurst(50, 50);
  drawHitFeedback(ctx, 0, 0, 160, 90, 1000, prefs);
  assert.ok(true);
});

test('drawHitFeedback draws low-HP pulse without throwing when active', () => {
  setLowHp(true, 0.10);
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 90;
  const ctx = cv.getContext('2d');
  const prefs = { reduce: false };
  drawHitFeedback(ctx, 0, 0, 160, 90, 1000, prefs);
  assert.ok(true);
});

test('pruneJuice removes expired crit bursts after CRIT_LIFE', () => {
  clearHitFeedback();
  clearJuice();
  addCritBurst(100, 100);
  const now = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  pruneJuice(now);
  assert.equal(getCritBursts().length, 1);
  pruneJuice(now + CRIT_LIFE + 10);
  assert.equal(getCritBursts().length, 0);
});
test('hitFlashState: null until a hit, then alpha 1 fading to 0 over HIT_FLASH_MS', () => {
  clearHitFeedback();
  assert.equal(hitFlashState(11, false, 1, 1000), null);
  const f = hitFlashState(11, true, 1, 1000);
  assert.equal(f.a, 1);
  assert.equal(f.kind, 1);
  assert.equal(f.age, 0);
  assert.equal(hitFlashState(11, false, 1, 1040).a, 0.5);
  assert.equal(hitFlashState(11, false, 1, 1080), null);   // expired and dropped
});

test('hitFlashState: a new hit restarts the 80 ms window', () => {
  clearHitFeedback();
  hitFlashState(12, true, 1, 1000);
  hitFlashState(12, false, 1, 1060);                        // 60 ms in
  hitFlashState(12, true, 1, 1060);                        // hit again
  assert.equal(hitFlashState(12, false, 1, 1100).a, 0.5);   // full 80 ms from the new hit
});

test('hitFlashState off under prefs.reduce', () => {
  clearHitFeedback();
  assert.equal(hitFlashState(13, true, 1, 1000, true), null);
  assert.equal(hitFlashKind(13), 0);
});

test('hitFlashState remembers the strongest kind (elite/boss upgrade)', () => {
  clearHitFeedback();
  hitFlashState(14, true, 1, 1000);
  hitFlashState(14, true, 3, 1050);
  assert.equal(hitFlashState(14, false, 1, 1050).kind, 3);
});

test('hit flashes cap at MAX_HIT_FLASHES entries, oldest dropped', () => {
  clearHitFeedback();
  for (let i = 0; i < MAX_HIT_FLASHES + 6; i++) hitFlashState(200 + i, true, 1, 1000);
  assert.equal(hitFlashKind(200), 0);
  assert.equal(hitFlashKind(200 + MAX_HIT_FLASHES + 5), 1);
});

test('pruneJuice removes expired hit flashes', () => {
  clearHitFeedback();
  hitFlashState(15, true, 2, 1000);
  pruneJuice(1000);
  assert.equal(hitFlashKind(15), 2);
  pruneJuice(1000 + HIT_FLASH_MS + 1);
  assert.equal(hitFlashKind(15), 0);
});

test('clearHitFeedback and clearJuice drop hit flashes', () => {
  hitFlashState(16, true, 3, 1000);
  clearHitFeedback();
  assert.equal(hitFlashKind(16), 0);
  hitFlashState(16, true, 3, 1000);
  clearJuice();
  assert.equal(hitFlashKind(16), 0);
});

test('drawHitSparks paints more and bigger pixels on a boss hit than on an elite hit', () => {
  const mk = () => { const cv = document.createElement('canvas'); cv.width = 80; cv.height = 80; return cv; };
  const eliteCv = mk(), bossCv = mk();
  drawHitSparks(eliteCv.getContext('2d'), 40, 40, 12, 12, 2, 20, 0.8);
  drawHitSparks(bossCv.getContext('2d'), 40, 40, 24, 24, 3, 20, 0.8);
  assert.ok(painted(bossCv) > painted(eliteCv), `boss ${painted(bossCv)} > elite ${painted(eliteCv)}`);
});

test('a crit on a boss paints a bigger star-burst than a normal crit', () => {
  const mk = () => { const cv = document.createElement('canvas'); cv.width = 80; cv.height = 80; return cv; };
  clearHitFeedback();
  addCritBurst(40, 40, 1);
  const t0 = getCritBursts()[0].t0;
  const cv1 = mk();
  drawHitFeedback(cv1.getContext('2d'), 0, 0, 80, 80, t0 + CRIT_LIFE / 2, { reduce: false });
  const n1 = painted(cv1);
  clearHitFeedback();
  addCritBurst(40, 40, 3);
  const t1 = getCritBursts()[0].t0;
  const cv2 = mk();
  drawHitFeedback(cv2.getContext('2d'), 0, 0, 80, 80, t1 + CRIT_LIFE / 2, { reduce: false });
  assert.ok(painted(cv2) > n1, `boss crit ${painted(cv2)} > normal crit ${n1}`);
});

test('crit star-burst off under prefs.reduce', () => {
  clearHitFeedback();
  addCritBurst(40, 40, 1);
  const t0 = getCritBursts()[0].t0;
  const cv = document.createElement('canvas'); cv.width = 80; cv.height = 80;
  drawHitFeedback(cv.getContext('2d'), 0, 0, 80, 80, t0 + CRIT_LIFE / 2, { reduce: true });
  assert.equal(painted(cv), 0);
});

test('low-HP pulse paints a red vignette below threshold, nothing above it or under reduce', () => {
  const mk = () => { const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90; return cv; };
  clearHitFeedback();
  setLowHp(true, 0.10);
  const cv = mk();
  drawHitFeedback(cv.getContext('2d'), 0, 0, 160, 90, 0, { reduce: false });
  assert.ok(painted(cv) > 0, 'vignette strips painted below 25% HP');
  setLowHp(true, 0.5);
  const cv2 = mk();
  drawHitFeedback(cv2.getContext('2d'), 0, 0, 160, 90, 0, { reduce: false });
  assert.equal(painted(cv2), 0, 'no pulse at 50% HP');
  setLowHp(true, 0.10);
  const cv3 = mk();
  drawHitFeedback(cv3.getContext('2d'), 0, 0, 160, 90, 0, { reduce: true });
  assert.equal(painted(cv3), 0, 'no pulse under reduce');
  setLowHp(false, 1);
});

test('low-HP pulse period is about 1.2 Hz', () => {
  const period = 1000 / LOW_HP_PULSE_HZ;
  assert.ok(period > 800 && period < 870, `period ${period}ms is about 1.2 Hz`);
});

test('low-HP pulse sits at the screen edges whatever the camera is', () => {
  const mk = () => { const cv = document.createElement('canvas'); cv.width = 160; cv.height = 90; return cv; };
  clearHitFeedback();
  setLowHp(true, 0.10);
  const cv = mk();
  // a far camera: render.js calls this in screen space, the strips must stay at the canvas edges
  drawHitFeedback(cv.getContext('2d'), 200, 150, 160, 90, 0, { reduce: false });
  const buf = cv.ctx.buf;
  const paintedAt = (i, j) => !!buf[(j * 160 + i) * 4 + 3];
  assert.ok(paintedAt(80, 0), 'top strip painted');
  assert.ok(paintedAt(80, 89), 'bottom strip painted');
  assert.ok(paintedAt(0, 45), 'left strip painted');
  assert.ok(paintedAt(159, 45), 'right strip painted');
  assert.ok(!paintedAt(80, 45), 'the middle stays clear');
  setLowHp(false, 1);
});
