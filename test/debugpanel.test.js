import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim } from '../shared/replay.js';
import { DT, WEAPONS, MAX_ITEM_LVL } from '../shared/data.js';
import { debugAllowed, spawnEnemy, setLevel, giveWeapon, frozenAcc, inspectSim, teleportToBoss } from '../shared/debug.js';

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

test('inspect: counts live monsters and lists the nearest ones to the hero, nearest first', () => {
  const sim = solo();
  const me = sim.players[0];
  sim.enemies.length = 0;
  sim.enemies.push({ id: 90, kid: 'bat', boss: false, hp: 5, maxHp: 10, x: me.x + 300, y: me.y, dead: false });
  sim.enemies.push({ id: 91, kid: 'slime', boss: false, hp: 3, maxHp: 4, x: me.x + 30, y: me.y + 40, dead: false });
  sim.enemies.push({ id: 92, kid: 'ogre', boss: true, hp: 1, maxHp: 0, x: me.x, y: me.y - 10, dead: false });
  sim.enemies.push({ id: 93, kid: 'ghost', boss: false, hp: 1, maxHp: 1, x: me.x, y: me.y, dead: true });
  const s = inspectSim(sim, 1, 2);
  assert.equal(s.counts.enemies, 3, 'the dead one is not counted');
  assert.deepEqual(s.near.map((e) => e.id), [92, 91], 'nearest first, capped at n');
  assert.equal(s.near[0].dist, 10);
  assert.equal(s.near[0].hp, 100, 'maxHp 0 reads as full hp');
  assert.equal(s.near[1].dist, 50);
  assert.equal(s.near[1].hp, 75);
  assert.equal(s.near[0].boss, true);
  assert.equal(typeof s.counts.bullets, 'number');
  assert.equal(typeof s.counts.hazards, 'number');
  assert.equal(typeof s.counts.pickups, 'number');
  assert.equal(typeof s.counts.objects, 'number');
});

test('inspect: read-only, a bad hero id gives empty lists, n = 0 gives counts only', () => {
  const sim = solo();
  const before = JSON.stringify(sim.enemies.map((e) => [e.id, e.x, e.y, e.hp]));
  const tick = sim.tick;
  const s = inspectSim(sim, 1, 6);
  assert.equal(sim.tick, tick);
  assert.equal(JSON.stringify(sim.enemies.map((e) => [e.id, e.x, e.y, e.hp])), before);
  assert.deepEqual(inspectSim(sim, 9, 6).near, []);
  assert.deepEqual(inspectSim(sim, 1, 0).near, []);
  assert.equal(s.counts.enemies, sim.enemies.filter((e) => !e.dead).length);
});

test('teleport to boss: moves the hero next to the nearest live boss, inside the arena', () => {
  const sim = solo();
  const me = sim.players[0];
  assert.equal(teleportToBoss(sim, 1), false, 'no boss alive: refused');
  const b = { id: 999, kid: 'x', boss: true, dead: false, x: 0, y: 0, hp: 10, maxHp: 10 };
  sim.enemies.push(b);
  assert.equal(teleportToBoss(sim, 1), true);
  const ok = sim.bound(0, 140, 0);
  assert.deepEqual([me.x, me.y], ok, 'placed 140 px below the boss, clamped by the arena');
  b.dead = true;
  assert.equal(teleportToBoss(sim, 1), false, 'dead boss refused');
  b.dead = false;
  me.dead = true;
  assert.equal(teleportToBoss(sim, 1), false, 'dead hero refused');
  assert.equal(teleportToBoss(sim, 9), false, 'bad pid refused');
});
