// Elite variants: each dungeon's elite carries one modifier (shield, summoner, enrage), set in shared/data.js by dungeon index.
// The scripted scene at the end is pinned in server-rs/src/sim.rs (`the_same_elite_variants_checksum_as_the_js_sim`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS, DUNGEON, ELITE_MODS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes elsewhere
const hero = (sim) => sim.players[0];
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const ELITE = 5;   // the elite's roster slot in the sim
const near = (sim, e, dx) => { e.x = hero(sim).x + dx; e.y = hero(sim).y; };

test('every dungeon has one elite modifier, the three in turn', () => {
  // the older 30 keep their modifiers (the in-turn order of the list before s23); s23 and s24 were added later and take their own (shared/data.js EM_LATE)
  const OLD = ALL.filter((d) => d.id !== 's23' && d.id !== 's24');
  assert.deepEqual(OLD.map((d) => d.em), OLD.map((_, i) => ELITE_MODS[i % 3]));
  assert.equal(DUNGEON.s23.em, 'enrage'); assert.equal(DUNGEON.s24.em, 'shield');
  assert.deepEqual([...ELITE_MODS].sort(), ['enrage', 'shield', 'summon']);
  assert.equal(DUNGEON.s1.em, 'shield');
  assert.equal(DUNGEON.s2.em, 'summon');
  assert.equal(DUNGEON.s3.em, 'enrage');
});

test('shield: the first hits go to the shield, the elite keeps its hp until the shield is down', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  sim.enemies = [];
  const e = sim.spawn([hero(sim)], ELITE, true);
  near(sim, e, 30);
  const sh0 = e.shield, hp0 = e.hp;
  assert.ok(sh0 > 0 && sh0 === e.maxHp * 0.25, 'a shield of a quarter of its hp');
  sim.hurtEnemy(e, 10, null, true);
  assert.equal(e.shield, sh0 - 10);
  assert.equal(e.hp, hp0);
  const row = () => sim.snapshot(1).e.find((r) => r[0] === e.id)[5];
  assert.equal(row() & 128, 128, 'the shield ring flag is up');
  sim.hurtEnemy(e, sh0, null, true);     // the rest of the shield, then 10 through
  assert.equal(e.shield, 0);
  assert.ok(Math.abs(e.hp - (hp0 - 10)) < 1e-9, 'only the overflow reaches the hp');
  assert.equal(row() & 128, 0, 'the ring goes down with the shield');
});

test('summoner: two adds every 7 s beside the elite, none while six summoned are alive', () => {
  // the hero's own attacks kill the adds, so the timing is counted at the summon call, and the cap with six frozen adds out of reach
  const sim = new Sim({ seed: 7, dungeonId: 's2', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim.enemies = [];
  const e = sim.spawn([hero(sim)], ELITE, true);
  near(sim, e, 60);
  e.hp = e.maxHp = 1e9;   // it must live through the run
  let calls = 0; const so = sim.summon.bind(sim); sim.summon = (x, a) => { calls++; so(x, a); };
  for (let i = 1; i <= 20 * 15; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); }
  assert.ok(calls >= 2, 'the summons came every 7 s');
  const sim2 = new Sim({ seed: 7, dungeonId: 's2', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim2.enemies = [];
  const e2 = sim2.spawn([hero(sim2)], ELITE, true);
  near(sim2, e2, 60);
  e2.hp = e2.maxHp = 1e9;
  for (let k = 0; k < 6; k++) { const m = sim2.spawn([hero(sim2)], 0, false); m.x = hero(sim2).x + 250; m.y = hero(sim2).y; m.summoned = true; m.freezeUntil = 1e9; m.hp = m.maxHp = 1e9; }
  const alive = () => sim2.enemies.filter((x) => x.summoned && !x.dead).length;
  for (let i = 1; i <= 20 * 15; i++) { hero(sim2).hp = hero(sim2).maxHp; sim2.setInput(1, 0, 0); sim2.step(); }
  assert.equal(alive(), 6, 'six alive, and the elite adds no more');
});

test('enrage: below 30 % hp the elite is 35 % faster and 30 % harder-hitting, once', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's3', players: [scene()] });
  sim.enemies = [];
  const e = sim.spawn([hero(sim)], ELITE, true);
  near(sim, e, 400);   // far off: nothing bites here
  e.hp = e.maxHp * 0.31;
  sim.step();
  assert.equal(e.enraged, false, 'not yet at 31 %');
  const spd0 = e.spd, dmg0 = e.dmg;
  e.hp = e.maxHp * 0.29;
  sim.step();
  assert.equal(e.enraged, true);
  assert.equal(e.spd, spd0 * 1.35);
  assert.equal(e.dmg, dmg0 * 1.3);
  sim.step();
  assert.equal(e.spd, spd0 * 1.35, 'applied once');
});

// the scripted scene: a shield elite in s1 hit at 3 s, a summoner in s2 (20 s), an enraged elite in s3 dropped to 25 % at 5 s.
// The fold is the same as in test/monsters-per-map.test.js (the Rust twin is fp_snapshot).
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

function eliteChecksum() {
  let h = 0;
  const shield = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  shield.enemies = [];
  const sh = shield.spawn([hero(shield)], ELITE, true);
  near(shield, sh, 40);
  for (let i = 1; i <= 20 * 12; i++) { hero(shield).hp = hero(shield).maxHp; shield.setInput(1, 0, 0); shield.step(); if (i === 60) shield.hurtEnemy(sh, 30, null, false); if (i % 40 === 0) h = fold(h, shield.snapshot(1)); }
  const summon = new Sim({ seed: 7, dungeonId: 's2', players: [scene()] });
  summon.enemies = [];
  const su = summon.spawn([hero(summon)], ELITE, true);
  near(summon, su, 60);
  su.hp = su.maxHp = 1e9;
  for (let i = 1; i <= 20 * 20; i++) { hero(summon).hp = hero(summon).maxHp; summon.setInput(1, 0, 0); summon.step(); if (i % 40 === 0) h = fold(h, summon.snapshot(1)); }
  const enrage = new Sim({ seed: 7, dungeonId: 's3', players: [scene()] });
  enrage.enemies = [];
  const en = enrage.spawn([hero(enrage)], ELITE, true);
  near(enrage, en, 40);
  for (let i = 1; i <= 20 * 12; i++) { hero(enrage).hp = hero(enrage).maxHp; enrage.setInput(1, 0, 0); if (i === 100) en.hp = en.maxHp * 0.25; enrage.step(); if (i % 40 === 0) h = fold(h, enrage.snapshot(1)); }
  return h;
}
const ELITE_CHECKSUM = 810442322;   // pinned below; the same number as the Rust test the_same_elite_variants_checksum_as_the_js_sim

test('the scripted elite scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(eliteChecksum(), ELITE_CHECKSUM);
});
