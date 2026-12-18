// Mini-bosses: a tougher roster monster at fixed times between the stage bosses (shared/data.js MINI_AT), a chest on its death.
// The scripted scene at the end is pinned in server-rs/src/sim.rs (`the_same_mini_boss_checksum_as_the_js_sim`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes elsewhere
const hero = (sim) => sim.players[0];
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const DT = 0.05;
const near = (sim, e, dx) => { e.x = hero(sim).x + dx; e.y = hero(sim).y; };

test('two mini-boss times per dungeon, each one between two stage bosses', () => {
  for (const d of ALL) {
    assert.equal(d.mini.length, 2, d.id);
    assert.ok(d.mini[0] > d.stages[0].at && d.mini[0] < d.stages[1].at, `${d.id} first mini-boss`);
    assert.ok(d.mini[1] > d.stages[1].at && d.mini[1] < d.stages[2].at, `${d.id} second mini-boss`);
  }
  assert.deepEqual(DUNGEONS.single[0].mini, [90, 210]);   // s1: 1:30 and 3:30
});

test('a mini-boss comes at 1:30 and at 3:30, and no other time', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  const seen = new Map();
  for (let i = 1; i <= 20 * 215; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (e.mini && !seen.has(e.id)) seen.set(e.id, sim.tick * DT);
    for (const e of sim.enemies) if (e.boss && !e.dead) sim.kill(e, hero(sim));   // each stage boss is cut down at once, so no fight holds a mini-boss back
  }
  const times = [...seen.values()];
  assert.equal(times.length, 2);
  assert.ok(Math.abs(times[0] - 90) < 0.1 && Math.abs(times[1] - 210) < 0.1, `came at ${times}`);
});

test('a mini-boss is four times the archetype hp, 1.5x its size and 1.2x its damage, and the snapshot flags it', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  sim.enemies = [];
  const plain = sim.spawn([hero(sim)], 4, false);
  const mini = sim.spawn([hero(sim)], 4, false, true);
  near(sim, mini, 50);
  assert.ok(Math.abs(mini.maxHp / plain.maxHp - 4) < 1e-9, 'hp');
  assert.ok(Math.abs(mini.r / plain.r - 1.5) < 1e-9, 'size');
  assert.ok(Math.abs(mini.dmg / plain.dmg - 1.2) < 1e-9, 'damage');
  assert.equal(mini.elite, false, 'not an elite: no elite drop or ring');
  assert.equal(mini.type, 4, 'the roster monster of the dungeon, last slot');
  const row = sim.snapshot(1).e.find((r) => r[0] === mini.id);
  assert.equal(row[5] & 256, 256, 'the mini-boss flag');
});

test('a mini-boss drops a guaranteed chest where it dies', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  sim.enemies = [];
  const mini = sim.spawn([hero(sim)], 4, false, true);
  near(sim, mini, 60);
  sim.kill(mini, hero(sim));
  const chest = sim.picks.find((g) => g.tier === 6);
  assert.ok(chest, 'a chest');
  assert.equal(chest.x, mini.x + 4);
  assert.equal(chest.y, mini.y);
});

// the scripted scene: s1 for 110 s with the hero standing still; the mini-boss at 1:30 is hit for 30 at 92.5 s.
// The fold is the same as in test/elite-variants.test.js (the Rust twin is fp_snapshot).
const MOD = 1000000007;
function fold(h, s) {
  const push = (v) => { h = (h * 31 + v) % MOD; };
  const R = (v) => Math.round(v * 100);
  const num = (v) => (typeof v === 'number' ? R(v) : v);
  const flat = (a) => { for (const x of a) { if (Array.isArray(x)) flat(x); else if (typeof x === 'string') { for (const c of x) push(c.codePointAt(0)); } else if (typeof x === 'boolean') push(x ? 1 : 0); else push(num(x)); } };
  push(num(s.k)); push(num(s.T));
  for (const k of ['p', 'e', 'o', 'b', 'g', 'hz']) flat(s[k]);
  for (const v of s.v) flat([v]);
  for (const k of ['xp', 'need', 'level', 'coins', 'kills', 'spd', 'pend']) push(num(s.me[k]));
  push(s.me.dead ? 1 : 0); push(num(s.me.boss)); flat(s.me.w);
  for (const k of ['pl', 'gt', 'mk', 'tr', 'wd', 'ar']) { if (s[k] === undefined) push(0); else { push(1); flat([s[k]]); } }
  return h;
}

function miniChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  for (let i = 1; i <= 20 * 110; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i === 1850) { const m = sim.enemies.find((e) => e.mini); if (m) sim.hurtEnemy(m, 30, null, false); }
    if (i >= 1780 && i % 40 === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
const MINI_CHECKSUM = 151449419;   // re-pinned for the artifact chest: the scene kills the s1 boss at 28 s, which now drops it (test/artifacts.test.js); the same number as the Rust test the_same_mini_boss_checksum_as_the_js_sim

test('the scripted mini-boss scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(miniChecksum(), MINI_CHECKSUM);
});
