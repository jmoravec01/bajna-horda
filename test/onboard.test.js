// first-run guide (onboard.js): the tips and their i18n, the onboarding state transitions, the daily streak by local date, and the hub/settings wiring
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
globalThis.document ??= { documentElement: {} };   // i18n.setLang writes <html lang>; there is no DOM in node
const { t, setLang } = await import('../public/js/i18n.js');
const O = await import('../public/js/onboard.js');
const main = read('public/js/main.js');
const css = read('public/style.css');

test('onboarding: 4 tips, each with its i18n text in cs and en', () => {
  assert.equal(O.ONB_STEPS.length, 4);
  for (const st of O.ONB_STEPS) {
    setLang('cs'); assert.notEqual(t(st.k), st.k, `cs: ${st.k}`);
    setLang('en'); assert.notEqual(t(st.k), st.k, `en: ${st.k}`);
  }
  for (const k of ['ob_title', 'ob_next', 'ob_done', 'ob_skip', 'ob_again', 'streak_n', 'streak_d']) {
    setLang('cs'); assert.notEqual(t(k), k, `cs: ${k}`);
    setLang('en'); assert.notEqual(t(k), k, `en: ${k}`);
  }
  setLang('cs');
  assert.match(t('streak_n'), /\{n\}/);
});

test('onboarding: next walks the tips and finishes after the last one; the state is clamped', () => {
  let s = O.onbStart(undefined);
  assert.deepEqual(s, { done: false, step: 0 });
  s = O.onbNext(s); assert.deepEqual(s, { done: false, step: 1 });
  s = O.onbNext({ done: false, step: 2 }); assert.deepEqual(s, { done: false, step: 3 });
  assert.deepEqual(O.onbNext({ done: false, step: 3 }), { done: true, step: 0 }, 'last tip finishes');
  assert.deepEqual(O.onbStart({ done: false, step: 99 }), { done: false, step: 3 }, 'step clamped to the last tip');
  assert.deepEqual(O.onbStart({ done: false, step: -4 }), { done: false, step: 0 }, 'negative step clamped');
  assert.deepEqual(O.onbStart({ done: true, step: 2 }), { done: true, step: 2 });
});

test('onboarding: skip finishes at once, reset re-opens from the first tip', () => {
  assert.deepEqual(O.onbSkip(), { done: true, step: 0 });
  assert.deepEqual(O.onbReset(), { done: false, step: 0 });
  assert.deepEqual(O.onbReset(O.onbSkip()), { done: false, step: 0 }, 'settings re-open after a skip');
});

test('streak: the local day key and the previous day across month, year and leap-day edges', () => {
  assert.equal(O.dayKey(new Date(2026, 11, 17, 23, 59)), '2026-12-17');
  assert.equal(O.dayKey(new Date(2026, 0, 5)), '2026-01-05', 'zero padded');
  assert.equal(O.prevDay('2026-12-17'), '2026-12-16');
  assert.equal(O.prevDay('2027-01-01'), '2026-12-31', 'year wrap');
  assert.equal(O.prevDay('2026-03-01'), '2026-02-28', 'no leap day in 2026');
  assert.equal(O.prevDay('2028-03-01'), '2028-02-29', 'leap day in 2028');
});

test('streak: first visit is day 1, a same-day visit changes nothing, the next day adds one', () => {
  const d1 = O.touchStreak(undefined, '2026-12-17');
  assert.deepEqual(d1, { last: '2026-12-17', n: 1, changed: true });
  assert.deepEqual(O.touchStreak(d1, '2026-12-17'), { last: '2026-12-17', n: 1, changed: false });
  const d2 = O.touchStreak(d1, '2026-12-18');
  assert.deepEqual(d2, { last: '2026-12-18', n: 2, changed: true });
  assert.equal(O.touchStreak(d2, '2026-12-19').n, 3);
});

test('streak: a missed day restarts at 1; a clock moved back keeps the stored streak', () => {
  assert.deepEqual(O.touchStreak({ last: '2026-12-10', n: 7 }, '2026-12-17'), { last: '2026-12-17', n: 1, changed: true }, 'gap of a week');
  assert.deepEqual(O.touchStreak({ last: '2026-12-31', n: 4 }, '2027-01-01').n, 5, 'continues over new year');
  assert.deepEqual(O.touchStreak({ last: '2026-12-18', n: 4 }, '2026-12-17'), { last: '2026-12-18', n: 4, changed: false });
});

test('streak: a corrupt stored value is treated as no streak', () => {
  assert.equal(O.touchStreak({ last: 'x', n: 'many' }, '2026-12-17').n, 1);
  assert.equal(O.touchStreak({ last: '2026-12-17', n: 0 }, '2026-12-17').n, 1);
  assert.equal(O.touchStreak(null, '2026-12-17').changed, true);
});

test('hub: the guide mounts on the home screen after the render, the streak is kept in the store', () => {
  const home = main.slice(main.indexOf('  home() {'), main.indexOf('  create() {'));
  assert.match(home, /touchStreak\(store\.d\.streak, dayKey\(\)\)/);
  assert.match(home, /topbar\(undefined, sk\.n\)/);
  assert.match(home, /mountOnboarding\(store\)/);
  assert.match(main, /const topbar = \(back, streak = 0\)/);
  assert.match(main, /class="streak"/);
  assert.match(main, /unmountOnboarding\(\);\s+\/\/ the guide/, 'every screen drops the tips');
});

test('settings: the guide can be re-opened, the button resets the state and goes home', () => {
  assert.match(main, /data-act="onb"/);
  assert.match(main, /if \(e\.target\.closest\('\[data-act=onb\]'\)\) \{ store\.d\.onb = onbReset\(\);/);
});

test('guide styles: a non-modal tip above the tab bar, a gold ring on the target, the streak badge, static (reduced motion is respected by having no motion)', () => {
  for (const sel of ['.obtip', '.obhl', '.streak']) assert.ok(css.includes(sel), sel);
  assert.doesNotMatch(css, /obin/, 'the tip has no entrance animation');
});
