// Raid r4 Moraniny okovy (Morana's Shackles): every 30 s a chain links two heroes for 8 s, and a linked pair more than 120 px apart is pulled
// back to 120 px. The same runs are pinned in server-rs/src/sim.rs (`r4_...`). Numbers are [guess] (taste), see notes/raid-r4.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, CHAIN_EVERY, CHAIN_FOR, CHAIN_REACH } from '../shared/sim.js';
import { DUNGEONS, DUNGEON, BOSS_LORE, ARM, ARMS, LEGEND_OF } from '../shared/data.js';
import { newChar, newProfile, unlocked } from '../shared/meta.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level, held: 'staff1', arms: { staff1: 0 } });
const keepAll = (sim) => { for (const p of sim.players) p.hp = p.maxHp; sim.setInput(1, 0, 0); sim.setInput(2, 0, 0); };
const two = (dun = 'r4') => { const sim = new Sim({ seed: 7, dungeonId: dun, players: [ch('bohatyr'), ch('bohatyr')] }); for (const p of sim.players) p.weapons.length = 0; return sim; };

test('r4 is a team dungeon after r3 (r5 follows it), unlocked once r3 is cleared', () => {
  assert.equal(DUNGEONS.multi[DUNGEONS.multi.indexOf(DUNGEON.r4) + 1].id, 'r5');   // r5 follows r4 (r5 is the last raid now)
  const d = DUNGEON.r4;
  assert.equal(d.mode, 'multi'); assert.equal(d.raid, true); assert.equal(d.mech, 'chain'); assert.equal(d.shrines, 4);
  assert.ok(d.cs && d.en, 'names');
  assert.ok(BOSS_LORE.r4.cs && BOSS_LORE.r4.en, 'lore');
  assert.equal(d.boss.names.length, 3, 'three bosses (the gauntlet)');
  assert.equal(d.boss.moves.length, 3, 'three stages');
  const p = newProfile();
  const k = DUNGEONS.multi.indexOf(d);
  p.progress.multi = k; assert.ok(!unlocked(p, d), 'locked until r3 is cleared');
  p.progress.multi = k + 1; assert.ok(unlocked(p, d), 'open once r3 (the one before) is cleared');
});

test('r4 legendary: a whip of the seventh slot, stronger than the s24 blade, and the only one with that id', () => {
  assert.equal(LEGEND_OF.r4, 'whip7');
  assert.equal(ARM.whip7.legend, 'r4');
  assert.ok(ARM.whip7.dmg > ARM.sword7.dmg, 'above the s24 blade');
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
  assert.equal(ARMS.filter((w) => w.legend).length, 38);
});

test('r4 bosses: three Czech names, three move sets not used by any other stage', () => {
  const names = DUNGEON.r4.boss.names;
  assert.deepEqual(names, ['Okovan', 'Mrazomil', 'Svorad']);
  const older = Object.values(DUNGEON).filter((d) => d.id !== 'r4').flatMap((d) => d.boss.moves.map((st) => JSON.stringify(st)));
  for (const st of DUNGEON.r4.boss.moves) assert.ok(!older.includes(JSON.stringify(st)), 'a stage repeats an older move set');
  assert.equal(new Set(DUNGEON.r4.boss.moves.map((st) => JSON.stringify(st))).size, 3);
});

test('the chain: constants, and it is set every 30 s between two different heroes, for 8 s', () => {
  assert.deepEqual([CHAIN_EVERY, CHAIN_FOR, CHAIN_REACH], [600, 8, 120]);
  const sim = two();
  assert.equal(sim.chain, null, 'no chain before the first director tick');
  for (let i = 0; i < CHAIN_EVERY; i++) { keepAll(sim); sim.step(); }
  assert.ok(sim.chain, 'a chain at tick 600');
  assert.notEqual(sim.chain.a, sim.chain.b, 'two different heroes');
  assert.ok([1, 2].includes(sim.chain.a) && [1, 2].includes(sim.chain.b));
  assert.ok(Math.abs(sim.chain.until - (CHAIN_EVERY * 0.05 + CHAIN_FOR)) < 1e-9, 'it holds until 30 s + 8 s');
});

test('the chain pulls a stretched pair back to the reach, each by half the excess', () => {
  const sim = two();
  const [a, b] = sim.players;
  a.x = 0; a.y = 0; b.x = 300; b.y = 0;
  sim.chain = { a: a.id, b: b.id, until: 100 };
  keepAll(sim); sim.step();
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - CHAIN_REACH) < 1e-9, 'the distance is the reach');
  assert.ok(Math.abs(a.x - 90) < 1e-9 && Math.abs(b.x - 210) < 1e-9, `each moved half of the 180 px excess: ${a.x} ${b.x}`);
});

test('a pair within the reach is not touched, an expired chain pulls nothing, a dead partner breaks the pull', () => {
  const sim = two();
  const [a, b] = sim.players;
  a.x = 0; a.y = 0; b.x = 100; b.y = 0;
  sim.chain = { a: a.id, b: b.id, until: 100 };
  keepAll(sim); sim.step();
  assert.deepEqual([a.x, b.x], [0, 100], 'inside the reach nothing moves');
  b.x = 300; sim.chain = { a: a.id, b: b.id, until: 0 };
  keepAll(sim); sim.step();
  assert.equal(b.x, 300, 'an expired chain pulls nothing');
  sim.chain = { a: a.id, b: b.id, until: 100 }; b.dead = true;
  keepAll(sim); sim.step();
  assert.equal(b.x, 300, 'a dead partner: no pull');
});

test('the snapshot gives the chain (cn) only while it holds, and only in r4', () => {
  const sim = two();
  const [a, b] = sim.players;
  assert.equal(sim.snapshot(1).cn, undefined, 'no chain yet');
  a.x = -10; a.y = 0; b.x = 10; b.y = 0;
  sim.chain = { a: a.id, b: b.id, until: 100 };
  assert.deepEqual(sim.snapshot(1).cn, [-10, 0, 10, 0]);
  sim.chain = { a: a.id, b: b.id, until: 0 };
  assert.equal(sim.snapshot(1).cn, undefined, 'an expired chain is not drawn');
  assert.equal(two('s23').snapshot(1).cn, undefined, 'no chain outside r4');
});

test('r4 scene: 600 idle ticks with two heroes (seed 7), no monsters (spawns pushed off, as the other scene pins do), the same numbers as the Rust sim', () => {
  // the spawns are the one rnd user that differs between the two sims in team runs (the difficulty clock: PACE here, dun.pace in Rust; see notes/raid-r4.md),
  // so the chain pick, which follows the rnd stream, is pinned without them
  const sim = two();
  sim.spawnAcc = -1e9;
  for (let i = 0; i < 600; i++) { keepAll(sim); sim.step(); }
  assert.equal(sim.enemies.length, 0);
  assert.deepEqual([sim.chain.a, sim.chain.b], [1, 2]);
  assert.ok(Math.abs(sim.chain.until - 38) < 1e-9, 'until 38 s');
  assert.deepEqual(sim.snapshot(1).cn, [12, 0, -12, 0]);
});
