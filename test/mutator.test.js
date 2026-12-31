import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { MUTATORS, DUNGEON } from '../shared/data.js';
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

// v1.1: four more mutators (appended, so the first four weeks keep their mutator); each one changes the sim in one place
test('the cycle is thirteen weeks and the new mutators sit after the old eight', () => {
  assert.equal(MUTATORS.length, 13);
  assert.deepEqual(MUTATORS.slice(0, 8).map((m) => m.id), ['fast', 'glass', 'nohl', 'slow', 'hejno', 'upir', 'lehka', 'elitni']);
  assert.equal(weeklyMutator(4 + 7 * 4), 'upir');   // week 5 -> index 5
  assert.equal(weeklyMutator(4 + 7 * 8), 'obrnenci'); // week 9 -> index 9 (glass under the old 8-week cycle)
  assert.equal(weeklyMutator(4 + 7 * 10), 'dvoji'); // week 11 -> index 11 (v1.3)
  assert.equal(weeklyMutator(4 + 7 * 11), 'vlci');  // index 12
  assert.equal(weeklyMutator(4 + 7 * 12), 'fast'); // index 0 again after thirteen weeks
});

test('v1.3 mutators: dvoji (xp x2 on the reward only), vlci (1.5x spawn, enemy hits 1.2x)', () => {
  const r = { timeSec: 60, kills: 10, coinsPicked: 100, cleared: true, dungeonId: 's1' };
  const plain = runReward(r), dv = runReward({ ...r, mutator: 'dvoji' });
  assert.equal(dv.xp, plain.xp * 2);
  assert.equal(dv.coins, plain.coins);
  const v = runMods([], 'vlci');
  assert.equal(v.spawn, 1.5); assert.equal(v.dmg, 1.2);
});

test('v1.2 mutators: zlatokop (fragile, coins x1.6 on the reward only), obrnenci (slow and tanky), mekke (enemy damage x0.75)', () => {
  assert.equal(runMods([], 'zlatokop').php, 0.8);
  const r = { timeSec: 60, kills: 10, coinsPicked: 100, cleared: true, dungeonId: 's1' };
  const plain = runReward(r), gold = runReward({ ...r, mutator: 'zlatokop' });
  assert.equal(gold.xp, plain.xp);
  assert.ok(gold.coins > plain.coins && Math.abs(gold.coins - plain.coins * 1.6) <= 1);
  const o = runMods([], 'obrnenci');
  assert.equal(o.spd, 0.8); assert.equal(o.hp, 1.2);
  assert.equal(runMods([], 'mekke').dmg, 0.75);
  const plainSim = new Sim({ seed: 5, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const mekkeSim = new Sim({ seed: 5, dungeonId: 's1', mods: runMods([], 'mekke'), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  assert.ok(Math.abs(mekkeSim.dun.hit / plainSim.dun.hit - 0.75) < 1e-9);   // enemy hit damage x0.75
});

test('hejno: twice the monsters and 90 % hp (the same spawns otherwise)', () => {
  const mods = runMods([], 'hejno');
  assert.equal(mods.spawn, 2); assert.equal(mods.hp, 0.9);
  const plain = new Sim({ seed: 5, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const hejno = new Sim({ seed: 5, dungeonId: 's1', mods, players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  assert.ok(Math.abs(hejno.dun.spawn / DUNGEON.s1.spawn - 2) < 1e-9);
  const a = plain.spawn([plain.players[0]], 0), b = hejno.spawn([hejno.players[0]], 0);
  assert.ok(Math.abs(b.maxHp / a.maxHp - 0.9) < 1e-9);
});

test('upir: a kill heals its hero by 2 % of max hp, and no heart drops', () => {
  const mods = runMods([], 'upir');
  assert.equal(mods.kHeal, 0.02); assert.equal(mods.noHeal, true);
  const sim = new Sim({ seed: 5, dungeonId: 's1', mods, players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const p = sim.players[0];
  p.hp = p.maxHp * 0.5; const before = p.hp;
  const e = sim.spawn([p], 0, false);
  sim.kill(e, p);
  assert.ok(Math.abs(p.hp - (before + p.maxHp * 0.02)) < 1e-9);
  p.hp = p.maxHp; sim.kill(sim.spawn([p], 0, false), p);
  assert.equal(p.hp, p.maxHp);                     // never above max
  const plain = new Sim({ seed: 5, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const q = plain.players[0]; q.hp = q.maxHp * 0.5; plain.kill(plain.spawn([q], 0, false), q);
  assert.equal(q.hp, q.maxHp * 0.5);               // a plain run has no kill heal
});

test('lehke strely: the hero shots fly 1.6x faster', () => {
  const first = (mods) => {
    const sim = new Sim({ seed: 11, dungeonId: 's1', mods, players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
    for (let i = 0; i < 600 && !sim.objs.some((o) => o.kind === 'p'); i++) { sim.setInput(1, 0, 0); sim.step(); }
    return sim.objs.find((o) => o.kind === 'p');
  };
  const a = first(null), b = first(runMods([], 'lehka'));
  assert.ok(a && b, 'both runs fire a shot');
  assert.ok(Math.abs(Math.hypot(b.vx, b.vy) / Math.hypot(a.vx, a.vy) - 1.6) < 1e-9);
});

// the elite rush run: the same fold as the glass test, with the elitni mutator
const ELITE_CHECKSUM = 823985975;   // re-pinned with the 31st relic (was 823988075 with a pool of 30; 823986675 with 28); the elite-rush stream at 0.14 (was 885810080 at 0.08)
test('the elite rush run gives the pinned snapshot fold and spawns no ordinary monsters', () => {
  const R = (v) => Math.floor(v * 100 + 0.5);
  const sim = new Sim({ seed: 11, dungeonId: 's1', mods: runMods([], 'elitni'), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  let h = 0; const push = (v) => { h = (h * 31 + v) % 1000000007; };
  for (let i = 1; i <= 20 * 60; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    if (i % 40 === 0) {
      const p = sim.players[0];
      for (const v of [R(p.hp), R(p.maxHp), sim.picks.length, sim.picks.filter((g) => g.tier === 4).length, sim.enemies.filter((e) => !e.dead).length, R(sim.enemies.reduce((a, e) => a + (e.dead ? 0 : e.hp), 0))]) push(v);
    }
  }
  assert.equal(sim.enemies.filter((e) => !e.elite && !e.boss && !e.mini && !e.child).length, 0);
  assert.ok(sim.enemies.some((e) => e.elite), 'elites come');
  assert.equal(h, ELITE_CHECKSUM);
});
