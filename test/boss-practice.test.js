// Boss practice: a local solo run that starts at a stage boss (Sim.startPractice). The Rust twin is
// server-rs/src/sim.rs `boss_practice_*` and pins the same state hash (PRACTICE_STATE_HASH).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, PRACTICE_LEVEL, PRACTICE_WEAPONS } from '../shared/sim.js';
import { DT, DUNGEON, WEAPONS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';
import { runMeta, makeSim, Recorder, Replayer, stateHash } from '../shared/replay.js';

const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
const PRACTICE_STATE_HASH = 'b2056841';   // the same hash as PRACTICE_STATE_HASH in server-rs/src/sim.rs
// the same hero as the Rust twin's input("bohatyr", 1): a bohatyr holding staff1 (test/sim.test.js pinned runs)
const hero = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });
const nonHeld = (p) => p.weapons.filter((w) => !WEAPONS.find((d) => d.id === w.id).held).length;

test('practice starts at the stage boss time, with the boss spawning on the first step', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  assert.equal(sim.startPractice(0), true);
  assert.equal(Math.round(sim.tick * DT), 60);
  sim.step();
  assert.equal(sim.enemies.filter((e) => e.boss && !e.dead).length, 1);
  assert.equal(sim.bossN, 1);
});

test('practice hero: level 20, no xp, three non-held weapons, the class weapon among them', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  sim.startPractice(0);
  const p = sim.players[0];
  assert.equal(p.level, PRACTICE_LEVEL);
  assert.equal(p.xp, 0);
  assert.equal(nonHeld(p), PRACTICE_WEAPONS);
  assert.ok(p.weapons.some((w) => w.id === sim.players[0].cl.weapon));
  assert.equal(p.pending.length, 0, 'no level-up offers for the granted levels');
});

test('practice counts the earlier mini-bosses as done and can start at a later stage', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  sim.startPractice(2);
  sim.step();
  assert.equal(Math.round(sim.tick * DT), 300);
  assert.equal(sim.miniDone, DUNGEON.s1.mini.filter((t) => t < 300).length);
  assert.equal(sim.bossN, 3);
});

test('practice runs once, only before the first tick', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  sim.step();
  assert.equal(sim.startPractice(0), false);
  const fresh = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  assert.equal(fresh.startPractice(0), true);
  assert.equal(fresh.startPractice(0), false);
  assert.equal(fresh.startPractice(9), false);
});

test('a normal run log keeps its shape; a practice log carries its stage and replays to the same hash', () => {
  const plain = runMeta({ seed: 7, dun: 's1', char: hero(), mods: null, skin: '', comp: '' });
  assert.equal('practice' in plain, false);
  const meta = runMeta({ seed: 7, dun: 's1', char: hero(), mods: null, skin: '', comp: '', practice: { stage: 0 } });
  assert.deepEqual(meta.practice, { stage: 0 });
  const rec = new Recorder(meta), sim = makeSim(meta);
  for (let i = 0; i < 200; i++) sim.step();
  const log = rec.finish(sim);
  const rp = new Replayer(JSON.parse(JSON.stringify(log)));
  while (rp.advance(1));
  rp.finish();
  assert.equal(rp.ok, true);
});

test('the same practice scene gives the same state hash as the Rust twin', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero()] });
  sim.startPractice(0);
  for (let i = 0; i < 600; i++) sim.step();
  assert.equal(stateHash(sim), PRACTICE_STATE_HASH);
});
