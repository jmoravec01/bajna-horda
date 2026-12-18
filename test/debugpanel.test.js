import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim } from '../shared/replay.js';
import { DT, WEAPONS, MAX_ITEM_LVL } from '../shared/data.js';
import { debugAllowed, spawnEnemy, setLevel, giveWeapon, frozenAcc } from '../shared/debug.js';

const hero = () => ({ ...newChar(1, 'Test', 'bohatyr'), level: 1, talents: {}, companion: '' });
const solo = (seed = 7) => makeSim(runMeta({ seed, dun: 's1', char: hero(), mods: null, skin: '', comp: '' }));
const ALL = { local: true, single: true, replay: false };

test('debug gate: only ?debug=1 on a local solo run, never co-op, replay or a logged-in server run', () => {
  assert.equal(debugAllowed('?debug=1', ALL), true);
  assert.equal(debugAllowed('?x=1&debug=1', ALL), true);
  assert.equal(debugAllowed('', ALL), false);
  assert.equal(debugAllowed('?debug=0', ALL), false);
  assert.equal(debugAllowed('?debug=true', ALL), false);
  assert.equal(debugAllowed('?debug=1', { ...ALL, local: false }), false, 'logged-in solo via the server');
  assert.equal(debugAllowed('?debug=1', { ...ALL, single: false }), false, 'co-op room');
  assert.equal(debugAllowed('?debug=1', { ...ALL, replay: true }), false, 'replay');
  assert.equal(debugAllowed(undefined), false);
});

test('spawn: adds one monster of the roster slot next to a living hero', () => {
  const sim = solo();
  const before = sim.enemies.length;
  assert.equal(spawnEnemy(sim, 0), true);
  assert.equal(sim.enemies.length, before + 1);
  const e = sim.enemies[sim.enemies.length - 1];
  assert.equal(e.type, 0);
  assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y));
});

test('spawn: refuses bad slots and a run with no living hero', () => {
  const sim = solo();
  const n = sim.enemies.length;
  assert.equal(spawnEnemy(sim, -1), false);
  assert.equal(spawnEnemy(sim, sim.dun.roster.length), false);
  assert.equal(spawnEnemy(sim, 1.5), false);
  assert.equal(sim.enemies.length, n);
  sim.players[0].dead = true;
  assert.equal(spawnEnemy(sim, 0), false);
  assert.equal(sim.enemies.length, n);
});

test('level: raises the hero to the target and queues one level-up offer per level', () => {
  const sim = solo();
  assert.equal(setLevel(sim, 1, 5), true);
  const p = sim.players[0];
  assert.equal(p.level, 5);
  assert.equal(p.pending.length, 4);
  assert.ok(p.pending.every((offer) => offer.length === 3));
});

test('level: no-op for a target at or below the current level, clamped to 100', () => {
  const sim = solo();
  assert.equal(setLevel(sim, 1, 1), false);
  assert.equal(setLevel(sim, 1, 0), false);
  assert.equal(sim.players[0].level, 1);
  assert.equal(setLevel(sim, 1, 500), true);
  assert.equal(sim.players[0].level, 100);
});

test('weapon: a new one at level 1, then one level up; held attacks and maxed weapons refused', () => {
  const sim = solo();
  const p = sim.players[0];
  const id = WEAPONS.find((w) => !w.held && !p.weapons.some((x) => x.id === w.id)).id;
  assert.equal(giveWeapon(sim, 1, id), true);
  assert.equal(p.weapons.find((w) => w.id === id).lvl, 1);
  assert.equal(giveWeapon(sim, 1, id), true);
  assert.equal(p.weapons.find((w) => w.id === id).lvl, 2);
  const held = WEAPONS.find((w) => w.held).id;
  assert.equal(giveWeapon(sim, 1, held), false);
  assert.equal(giveWeapon(sim, 1, 'nope'), false);
  p.weapons.find((w) => w.id === id).lvl = MAX_ITEM_LVL;
  assert.equal(giveWeapon(sim, 1, id), false);
});

test('freeze: no time passes while frozen; one step request is exactly one tick', () => {
  assert.equal(frozenAcc(false, false, DT), null, 'not frozen: the normal accumulator');
  assert.equal(frozenAcc(true, false, DT), 0);
  assert.equal(frozenAcc(true, true, DT), DT);
  const sim = solo();
  const acc = frozenAcc(true, false, DT);
  for (let i = 0; i < 5; i++) if (acc >= DT) sim.step();   // what the frame loop does with a zero accumulator
  assert.equal(sim.tick, 0);
  const step = frozenAcc(true, true, DT);
  if (step >= DT) sim.step();
  assert.equal(sim.tick, 1);
});
