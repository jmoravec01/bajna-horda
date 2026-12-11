import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { cleanCurses, curseMods, curseBonus, runReward, newChar } from '../shared/meta.js';

test('curses: unknown and duplicate ids are dropped, mods multiply, bonus adds', () => {
  assert.deepEqual(cleanCurses(['hp', 'hp', 'nope', 7, 'spawn']), ['hp', 'spawn']);
  assert.deepEqual(cleanCurses('hp'), []);
  assert.deepEqual(curseMods(['hp', 'spawn']), { hp: 1.5, dmg: 1, spd: 1, spawn: 1.5, php: 1, endless: false, noHeal: false });
  assert.ok(Math.abs(curseBonus(['hp', 'spawn']) - 0.45) < 1e-9);
});

test('curses: at most three per run, the first three valid ids win', () => {
  assert.deepEqual(cleanCurses(['hp', 'dmg', 'spd', 'spawn']), ['hp', 'dmg', 'spd']);
  assert.deepEqual(cleanCurses(['nope', 'krehky', 'hp', 'dmg', 'spawn']), ['krehky', 'hp', 'dmg']);
  assert.ok(Math.abs(curseBonus(['hp', 'dmg', 'spd', 'spawn']) - 0.60) < 1e-9);
});

test('curses: the new handicaps set the hero hp and the heal switch', () => {
  assert.deepEqual(curseMods(['krehky', 'bez_leceni']), { hp: 1, dmg: 1, spd: 1, spawn: 1, php: 0.7, endless: false, noHeal: true });
  assert.ok(Math.abs(curseBonus(['krehky', 'bez_leceni']) - 0.30) < 1e-9);
});

test('curses raise the coins of a run but not the xp', () => {
  const r = { timeSec: 60, kills: 10, coinsPicked: 100, cleared: true, dungeonId: 's1' };
  const a = runReward(r), b = runReward({ ...r, curses: ['hp', 'dmg'] });
  assert.equal(b.xp, a.xp);
  assert.ok(b.coins > a.coins);
});

test('krehky: the hero has 30 % less max hp', () => {
  const plain = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  const frail = new Sim({ seed: 3, dungeonId: 's1', mods: curseMods(['krehky']), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  assert.ok(Math.abs(frail.players[0].maxHp - plain.players[0].maxHp * 0.7) <= 1);
  assert.equal(frail.players[0].hp, frail.players[0].maxHp);
});

// the same run as the Rust test the_same_curse_run_as_the_js_sim: seed 11, s1, a standing bohatyr topped up before each step,
// 60 s with krehky + bez_leceni; the fold reads hp, max hp, pick count, heart picks, alive enemies and their hp every 2 s
const CURSE_CHECKSUM = 110261118;
test('the curse run (krehky + bez_leceni) gives the pinned snapshot fold', () => {
  const R = (v) => Math.floor(v * 100 + 0.5);
  const sim = new Sim({ seed: 11, dungeonId: 's1', mods: curseMods(['krehky', 'bez_leceni']), players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  let h = 0; const push = (v) => { h = (h * 31 + v) % 1000000007; };
  for (let i = 1; i <= 20 * 60; i++) {
    sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp;
    sim.step();
    if (i % 40 === 0) {
      const p = sim.players[0];
      for (const v of [R(p.hp), R(p.maxHp), sim.picks.length, sim.picks.filter((g) => g.tier === 4).length, sim.enemies.filter((e) => !e.dead).length, R(sim.enemies.reduce((a, e) => a + (e.dead ? 0 : e.hp), 0))]) push(v);
    }
  }
  assert.equal(h, CURSE_CHECKSUM);
});

test('bez_leceni: no heart drop is created, while the same run without it makes some', () => {
  const hearts = (curses) => {
    const sim = new Sim({ seed: 11, dungeonId: 's1', mods: curses.length ? curseMods(curses) : null, players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
    let n = 0; const drop = sim.drop.bind(sim); sim.drop = (x, y, tier, v) => { if (tier === 4) n++; return drop(x, y, tier, v); };
    for (let i = 0; i < 20 * 120; i++) { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step(); }
    return n;
  };
  assert.ok(hearts([]) > 0);
  assert.equal(hearts(['bez_leceni']), 0);
});
