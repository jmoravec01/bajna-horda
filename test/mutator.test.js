import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { MUTATORS } from '../shared/data.js';
import { weekNumber, weeklyMutator, runMods, curseMods, runReward, newChar } from '../shared/meta.js';

test('the weekly mutator rotates by Monday-based UTC week and repeats every MUTATORS.length weeks', () => {
  assert.ok(MUTATORS.length >= 4);
  assert.equal(weekNumber(0), 0);            // Thu 1970-01-01
  assert.equal(weekNumber(3), 0);            // Sun 1970-01-04
  assert.equal(weekNumber(4), 1);            // Mon 1970-01-05
  assert.equal(weekNumber(20000), 2857);
  assert.equal(weeklyMutator(4), 'glass');   // week 1 -> index 1
  assert.equal(weeklyMutator(10), 'glass');  // the whole week shares one mutator
  assert.equal(weeklyMutator(11), 'nohl');   // next Monday
  assert.equal(weeklyMutator(4 + 7 * MUTATORS.length), weeklyMutator(4));
  const seen = new Set(Array.from({ length: MUTATORS.length }, (_, w) => weeklyMutator(4 + 7 * w)));
  assert.equal(seen.size, MUTATORS.length);
});

test('no mutator and no curses: no sim mods, as before', () => {
  assert.equal(runMods([], ''), null);
  assert.equal(runMods([], null), null);
  assert.deepEqual(runMods(['hp'], ''), curseMods(['hp']));
});

test('a mutator merges into the run mods; the xp mutator changes only the xp', () => {
  assert.deepEqual(runMods([], 'glass'), { pdmg: 2, hp: 1, dmg: 1, spd: 1, spawn: 1, php: 0.5, noHeal: false });
  assert.equal(runMods([], 'fast').spd, 2);
  assert.equal(runMods([], 'nohl').noHeal, true);
  assert.equal(runMods(['krehky'], 'nohl').php, 0.7);
  const r = { timeSec: 60, kills: 10, coinsPicked: 100, cleared: true, dungeonId: 's1' };
  const plain = runReward(r), slow = runReward({ ...r, mutator: 'slow' }), glass = runReward({ ...r, mutator: 'glass' });
  assert.equal(slow.xp, Math.floor(plain.xp / 2));
  assert.equal(slow.coins, plain.coins);
  assert.equal(glass.xp, plain.xp);
});

test('the glass cannon: hero damage x2 and max hp x0.5', () => {
  const plain = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const glass = new Sim({ seed: 3, dungeonId: 's1', mods: runMods([], 'glass'), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  assert.ok(Math.abs(glass.players[0].maxHp - plain.players[0].maxHp * 0.5) <= 1);
  const dm = (s) => s.dmgMul(s.players[0]);
  assert.ok(Math.abs(dm(glass) / dm(plain) - 2) < 1e-9);
});

// the same run as the Rust test the_same_glass_run_as_the_js_sim: seed 11, s1, a standing bohatyr topped up before each step,
// 60 s with the glass cannon mutator; the fold reads hp, max hp, pick count, heart picks, alive enemies and their hp every 2 s
const GLASS_CHECKSUM = 975011611;
test('the glass cannon run gives the pinned snapshot fold', () => {
  const R = (v) => Math.floor(v * 100 + 0.5);
  const sim = new Sim({ seed: 11, dungeonId: 's1', mods: runMods([], 'glass'), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  let h = 0; const push = (v) => { h = (h * 31 + v) % 1000000007; };
  for (let i = 1; i <= 20 * 60; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    if (i % 40 === 0) {
      const p = sim.players[0];
      for (const v of [R(p.hp), R(p.maxHp), sim.picks.length, sim.picks.filter((g) => g.tier === 4).length, sim.enemies.filter((e) => !e.dead).length, R(sim.enemies.reduce((a, e) => a + (e.dead ? 0 : e.hp), 0))]) push(v);
    }
  }
  assert.equal(h, GLASS_CHECKSUM);
});
