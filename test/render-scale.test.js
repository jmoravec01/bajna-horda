// Render scale: the pref values, the resolution rule (HD stays 2x, low and reduced motion force 1x), and the Auto switch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { RSCALES, RSCALE_DEFAULT, AUTO, resolveRes, newAuto, autoStep, cleanRscale } = await import('../public/js/render-scale.js');
const { loadPrefs, prefs } = await import('../public/js/fx.js');

// feed one frame per 16 ms (the same clock the game uses) for `ms` milliseconds at a fixed frame time
function run(st, from, ms, frameMs, step = 16) {
  let t = from;
  for (; t < from + ms; t += step) st = autoStep(st, t, frameMs);
  return { st, t };
}

test('render scale: default 1x, the three values only', () => {
  assert.deepEqual(RSCALES, ['auto', '1x', '2x']);
  assert.equal(RSCALE_DEFAULT, '1x');
  assert.equal(prefs.rscale, '1x');
  assert.equal(cleanRscale('2x'), '2x');
  assert.equal(cleanRscale('3x'), '1x');
  assert.equal(cleanRscale(undefined), '1x');
  assert.equal(cleanRscale(2), '1x');
});

test('render scale: stored prefs keep only known values', () => {
  assert.equal(loadPrefs({ rscale: 'auto' }).rscale, 'auto');
  assert.equal(loadPrefs({ rscale: '2x' }).rscale, '2x');
  assert.equal(loadPrefs({ rscale: '4x' }).rscale, undefined);
  assert.equal(loadPrefs({ rscale: 2 }).rscale, undefined);
  assert.equal(loadPrefs({}).rscale, undefined);
});

test('resolveRes: 1x by default, 2x when chosen, HD unchanged', () => {
  const auto = newAuto();
  assert.equal(resolveRes({ gfx: 'std', scale: '1x', auto, reduce: false }), 1);
  assert.equal(resolveRes({ gfx: 'std', scale: '2x', auto, reduce: false }), 2);
  assert.equal(resolveRes({ gfx: 'std', scale: 'auto', auto, reduce: false }), 1);
  assert.equal(resolveRes({ gfx: 'std', scale: 'auto', auto: { res: 2 }, reduce: false }), 2);
  // existing HD graphics is 2x already; the render scale never takes it back
  assert.equal(resolveRes({ gfx: 'hd', scale: '1x', auto, reduce: false }), 2);
  assert.equal(resolveRes({ gfx: 'hd', scale: 'auto', auto, reduce: false }), 2);
});

test('resolveRes: low graphics and reduced motion force the render scale to 1x', () => {
  assert.equal(resolveRes({ gfx: 'low', scale: '2x', auto: { res: 2 }, reduce: false }), 1);
  assert.equal(resolveRes({ gfx: 'std', scale: '2x', auto: newAuto(), reduce: true }), 1);
  assert.equal(resolveRes({ gfx: 'std', scale: 'auto', auto: { res: 2 }, reduce: true }), 1);
});

test('autoStep: starts at 1x and does not switch before 3 s of fast frames', () => {
  let { st } = run(newAuto(), 0, 2900, 8);
  assert.equal(st.res, 1);
  ({ st } = run(st, 2900, 400, 8));
  assert.equal(st.res, 2);
});

test('autoStep: one frame over 20 ms in the 3 s window keeps it at 1x', () => {
  let s2 = newAuto(), t = 0;
  for (; t < 3500; t += 16) s2 = autoStep(s2, t, t === 1600 ? 25 : 8);
  assert.equal(s2.res, 1);
});

test('autoStep: a slow window (average 12 ms or more) stays at 1x', () => {
  const { st } = run(newAuto(), 0, 8000, 14);
  assert.equal(st.res, 1);
});

test('autoStep: drops to 1x only after the 5 s gap and a 2 s average over 20 ms', () => {
  let { st, t } = run(newAuto(), 0, 4000, 8);
  assert.equal(st.res, 2);
  const up = st.last;
  // slow frames: the 2 s average is still mixed with fast frames for a second, and the gap blocks it
  ({ st, t } = run(st, t, 1000, 26));
  assert.equal(st.res, 2);
  ({ st, t } = run(st, t, up + AUTO.gap - t - 200, 26));
  assert.equal(st.res, 2, 'the 5 s gap is not over yet');
  ({ st, t } = run(st, t, 2500, 26));
  assert.equal(st.res, 1);
  assert.ok(st.last - up >= AUTO.gap);
});

test('autoStep: at least 5 s between switches (no flicker)', () => {
  let { st, t } = run(newAuto(), 0, 4000, 8);
  assert.equal(st.res, 2);
  const up = st.last;
  ({ st, t } = run(st, t, up + AUTO.gap - t - 200, 40));
  assert.equal(st.res, 2);
  assert.equal(st.last, up);
  ({ st, t } = run(st, t, 2000, 40));
  assert.equal(st.res, 1);
  assert.ok(st.last - up >= AUTO.gap);
});

test('autoStep: a stall (tab hidden) restarts the window, no switch from stale numbers', () => {
  let { st, t } = run(newAuto(), 0, 2000, 8);
  t += 3000;                       // nothing ran for 3 s
  ({ st, t } = run(st, t, 2000, 8));
  assert.equal(st.res, 1, 'only 2 s of data since the stall');
  ({ st, t } = run(st, t, 1500, 8));
  assert.equal(st.res, 2);
});

test('autoStep: the window is bounded in memory', () => {
  const { st } = run(newAuto(), 0, 10000, 8);
  assert.ok(st.s.length <= 3000 / 16 + 2, `kept ${st.s.length} samples`);
});
