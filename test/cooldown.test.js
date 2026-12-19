// Weapon cooldown readout: the formula (weapon cd x spech x quick), the tracker that learns the real gap from
// shots at ready, the seconds left, the label, and the 'cdShow' pref (boolean, off by default).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { cdFormula, CdTracker, cdLabel } = await import('../public/js/cooldown.js');
const { weaponStats } = await import('../shared/sim.js');
const { DT, WEAPONS } = await import('../shared/data.js');
const { dep } = await import('../public/js/cooldown.js');
dep.weaponStats = weaponStats; dep.DT = DT;
const { loadPrefs, prefs } = await import('../public/js/fx.js');

const id = WEAPONS.find((w) => w.kind === 'proj').id;   // any non-orbit weapon: a shot fires a cooldown
const base = weaponStats(id, 1).cd;

test('formula: the weapon cd alone with no passive or relic', () => {
  assert.equal(cdFormula(id, 1), base);
  assert.equal(cdFormula(id, 1, {}, []), base);
});

test('formula: spech (-6 % per level) and the quick relic (x0.92) are applied like the sim cdMul', () => {
  assert.ok(Math.abs(cdFormula(id, 1, { spech: 2 }) - base * 0.88) < 1e-9);
  assert.ok(Math.abs(cdFormula(id, 1, {}, ['quick']) - base * 0.92) < 1e-9);
  assert.ok(Math.abs(cdFormula(id, 1, { spech: 1 }, ['quick']) - base * 0.94 * 0.92) < 1e-9);
});

test('formula: never below the 0.4 floor of the sim cdMul', () => {
  assert.ok(Math.abs(cdFormula(id, 1, { spech: 50 }) - base * 0.4) < 1e-9);
});

test('formula: a higher level is faster (weaponStats cd shrinks with level)', () => {
  assert.ok(cdFormula(id, 3) < cdFormula(id, 1));
});

test('tracker: nothing fired is ready (0 s left)', () => {
  const t = new CdTracker();
  assert.equal(t.remaining(3, 100, 2), 0);
  assert.equal(t.length(3, 2), 2);
});

test('tracker: counts down from the fire tick and reaches 0 at the cooldown', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  assert.ok(Math.abs(t.remaining(3, 100, 2) - 2) < 1e-9);
  assert.ok(Math.abs(t.remaining(3, 120, 2) - (2 - 20 * DT)) < 1e-9);   // 20 ticks = 1 s later
  assert.equal(t.remaining(3, 140, 2), 0);                              // 2 s later: ready
  assert.equal(t.remaining(3, 400, 2), 0);
});

test('tracker: the gap of two shots that came at ready is learned (talents make the real cd shorter)', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  t.fired(3, 100 + 30, 2);                       // 1.5 s gap, the formula said 2 s
  assert.ok(Math.abs(t.length(3, 2) - 30 * DT) < 1e-9);
  assert.ok(Math.abs(t.remaining(3, 130 + 10, 2) - (1.5 - 0.5)) < 1e-9);
});

test('tracker: a long idle gap (no target) is not learned, the formula stays', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  t.fired(3, 100 + 400, 2);                      // 20 s later: idle, not a cooldown
  assert.equal(t.length(3, 2), 2);
});

test('tracker: a gap far shorter than the formula is not learned either (two events in one snapshot)', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  t.fired(3, 101, 2);                            // 0.05 s
  assert.equal(t.length(3, 2), 2);
});

test('tracker: the same tick twice or a tick going back does not change the record', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  t.fired(3, 100, 2);
  t.fired(3, 90, 2);
  assert.equal(t.remaining(3, 100, 2), 2);
});

test('tracker: each weapon keeps its own clock', () => {
  const t = new CdTracker();
  t.fired(3, 100, 2);
  t.fired(4, 110, 2);
  assert.equal(t.remaining(4, 110, 2), 2);
  assert.ok(Math.abs(t.remaining(3, 110, 2) - 1.5) < 1e-9);
});

test('label: empty when ready, one decimal under 10 s, whole seconds above', () => {
  assert.equal(cdLabel(0), '');
  assert.equal(cdLabel(-1), '');
  assert.equal(cdLabel(0.04), '0.0');
  assert.equal(cdLabel(1.26), '1.3');
  assert.equal(cdLabel(9.94), '9.9');
  assert.equal(cdLabel(10.2), '11');
});

test('prefs: cdShow is off by default, kept when a boolean, dropped otherwise', () => {
  assert.equal(prefs.cdShow, false);
  assert.equal(loadPrefs({ cdShow: true }).cdShow, true);
  assert.equal(loadPrefs({ cdShow: false }).cdShow, false);
  assert.equal('cdShow' in loadPrefs({ cdShow: 'yes' }), false);
  assert.equal('cdShow' in loadPrefs({ cdShow: 1 }), false);
  assert.equal('cdShow' in loadPrefs({}), false);
});
