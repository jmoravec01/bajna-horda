// Vibrace (haptics), auto-pause on a hidden tab, and the low-HP pulse toggle: the pure rules in haptics.js,
// the prefs defaults (ON on touch only), the cs/en strings, and the settings row + game wiring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HAPTIC_PATTERNS, defaultHaptic, hapticPattern, vibrateFor, shouldAutoPause, lowHpOn, LOW_HP_RATIO } from '../public/js/haptics.js';
import { prefs, loadPrefs } from '../public/js/fx.js';

const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');

const nav = (vibrate) => ({ vibrate });

test('haptics: the toggle defaults to ON on a touch device only (coarse pointer)', () => {
  assert.equal(defaultHaptic(true), true, 'touch: ON');
  assert.equal(defaultHaptic(false), false, 'mouse: OFF');
  assert.equal(defaultHaptic(undefined), false, 'unknown: OFF');
  assert.equal(prefs.haptic, false, 'node has no matchMedia, so the default here is OFF');
});

test('haptics: each event has a pattern; unknown events have none', () => {
  assert.equal(hapticPattern('hit'), 40);
  assert.ok(Array.isArray(HAPTIC_PATTERNS.level) && HAPTIC_PATTERNS.level.length >= 3, 'level-up pattern');
  assert.ok(Array.isArray(HAPTIC_PATTERNS.boss) && HAPTIC_PATTERNS.boss.length >= 3, 'boss kill pattern');
  assert.equal(hapticPattern('constructor'), null, 'no prototype leak');
  assert.equal(hapticPattern('nope'), null);
});

test('haptics: vibrates only when the toggle is on, reduced motion is off and the device supports it', () => {
  const calls = [];
  const on = { haptic: true, reduce: false };
  assert.equal(vibrateFor('hit', on, nav((p) => calls.push(p))), true);
  assert.equal(vibrateFor('level', on, nav((p) => calls.push(p))), true);
  assert.equal(vibrateFor('boss', on, nav((p) => calls.push(p))), true);
  assert.deepEqual(calls, [40, HAPTIC_PATTERNS.level, HAPTIC_PATTERNS.boss]);
  assert.equal(vibrateFor('hit', { haptic: false, reduce: false }, nav(() => calls.push('x'))), false, 'toggle off');
  assert.equal(vibrateFor('hit', { haptic: true, reduce: true }, nav(() => calls.push('x'))), false, 'reduced motion');
  assert.equal(vibrateFor('hit', on, nav(undefined)), false, 'no navigator.vibrate: no-op');
  assert.equal(vibrateFor('hit', on, {}), false, 'no vibrate at all');
  assert.equal(vibrateFor('hit', on, undefined), false, 'no navigator');
  assert.equal(vibrateFor('bogus', on, nav(() => calls.push('x'))), false, 'unknown event');
  assert.equal(vibrateFor('hit', undefined, nav(() => calls.push('x'))), false, 'no prefs');
  assert.equal(calls.includes('x'), false, 'nothing was vibrated in the no-op cases');
});

test('haptics: the stored toggle survives loadPrefs, a non-boolean is ignored', () => {
  assert.equal(loadPrefs({ haptic: true }).haptic, true);
  assert.equal(loadPrefs({ haptic: false }).haptic, false);
  assert.equal('haptic' in loadPrefs({ haptic: 'yes' }), false);
});

test('auto-pause: a live solo run pauses when the tab is hidden', () => {
  const solo = { hidden: true, mode: 'single', replay: null, net: null, paused: false };
  assert.equal(shouldAutoPause({ autoPause: true }, solo), true);
  assert.equal(shouldAutoPause({ autoPause: true }, { ...solo, hidden: false }), false, 'visible tab');
  assert.equal(shouldAutoPause({ autoPause: true }, { ...solo, paused: true }), false, 'already paused');
  assert.equal(shouldAutoPause({ autoPause: false }, solo), false, 'setting off');
  assert.equal(shouldAutoPause(undefined, solo), false, 'no prefs');
});

test('auto-pause: co-op and server rooms never pause, replays never pause', () => {
  const solo = { hidden: true, mode: 'single', replay: null, net: null, paused: false };
  assert.equal(shouldAutoPause({ autoPause: true }, { ...solo, mode: 'multi', net: {} }), false, 'co-op room');
  assert.equal(shouldAutoPause({ autoPause: true }, { ...solo, net: {} }), false, 'server room flag');
  assert.equal(shouldAutoPause({ autoPause: true }, { ...solo, replay: { log: [] } }), false, 'replay');
});

test('low-HP pulse: under 25 % and toggle on; the toggle defaults ON and is saved as a boolean', () => {
  assert.equal(LOW_HP_RATIO, 0.25);
  assert.equal(lowHpOn({ lowHp: true }, 0.2), true);
  assert.equal(lowHpOn({ lowHp: true }, 0.25), false, 'exactly 25 % is not low');
  assert.equal(lowHpOn({ lowHp: false }, 0.1), false, 'toggle off');
  assert.equal(lowHpOn(undefined, 0.1), true, 'no prefs: default on');
  assert.equal(prefs.lowHp, true, 'default ON');
  assert.equal(loadPrefs({ lowHp: false }).lowHp, false);
  assert.equal('lowHp' in loadPrefs({ lowHp: 0 }), false);
});

test('wiring: game.js uses the helpers for auto-pause, hit, level-up, boss kill and the low-HP pulse', () => {
  assert.match(game, /shouldAutoPause\(prefs, \{ hidden: document\.hidden, mode: this\.mode, replay: this\.replay, net: this\.net, paused: this\.paused \}\)/);
  assert.match(game, /vibrateFor\('hit', prefs\)/);
  assert.match(game, /if \(v\[0\] === 'L' && !this\.replay\) vibrateFor\('level', prefs\)/);
  assert.match(game, /if \(!this\.replay\) vibrateFor\('boss', prefs\)/);
  assert.match(game, /setLowHp\(lowHpOn\(prefs, hpRatio\), hpRatio\)/);
  assert.doesNotMatch(game, /navigator\.vibrate\?\.\(/, 'no direct vibrate call left');
});

test('settings: the Vibrace, low-HP and auto-pause rows sit in the play feel group', () => {
  const from = main.indexOf("grp('feel'");
  const to = main.indexOf("grp('colour'");
  assert.ok(from > 0 && to > from, 'feel group before colour group');
  const feel = main.slice(from, to);
  assert.match(feel, /tog\('haptic', 'haptics'\)/);
  assert.match(feel, /tog\('lowHp', 'lowhp_pulse'\)/);
  assert.match(feel, /tog\('autoPause', 'auto_pause'\)/);
});

test('strings: the new and renamed labels exist in cs and en, one each', () => {
  assert.equal((i18n.match(/haptics: 'Vibrace \(zásah, level, boss\)'/g) || []).length, 1, 'cs haptics');
  assert.equal((i18n.match(/haptics: 'Vibration \(hits, level-up, boss\)'/g) || []).length, 1, 'en haptics');
  assert.equal((i18n.match(/lowhp_pulse: 'Pulz při nízkém životě \(pod 25 %\)'/g) || []).length, 1, 'cs low-HP');
  assert.equal((i18n.match(/lowhp_pulse: 'Low-HP pulse \(under 25 %\)'/g) || []).length, 1, 'en low-HP');
});
