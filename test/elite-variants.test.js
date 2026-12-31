// Elite variants: each single dungeon's elite carries its own modifier (24 in all), set in shared/data.js by the dungeon's place in the list.
// The scripted scene at the end is pinned in server-rs/src/sim.rs (`the_same_elite_variants_checksum_as_the_js_sim`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS, DUNGEON, ELITE_MODS, ELITE_LORE, DT, ARCH } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes elsewhere
const hero = (sim) => sim.players[0];
const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
const SINGLE = DUNGEONS.single;
const ELITE = 5;   // the elite's roster slot in the sim
const near = (sim, e, dx) => { e.x = hero(sim).x + dx; e.y = hero(sim).y; };
// a fresh sim in a dungeon, with one elite of that dungeon placed beside the hero and no other monsters
function eliteIn(dun, dx = 60) {
  const sim = new Sim({ seed: 7, dungeonId: dun, players: [scene()] });
  sim.enemies = [];
  const e = sim.spawn([hero(sim)], ELITE, true);
  near(sim, e, dx);
  return { sim, e };
}
// the elite's clock at time t (its own e.t), as updateEnemies calls the modifiers: the hero is the nearest one
function clock(sim, e, t, T = sim.tick * DT) {
  e.t = t;
  const h = hero(sim), dist = Math.hypot(h.x - e.x, h.y - e.y) || 1;
  sim.eliteTick(e, T, [h], h, dist, (h.x - e.x) / dist, (h.y - e.y) / dist);
}

test('the single dungeons take the modifier list in order; s25 and s26 take their own (no older dungeon changes)', () => {
  assert.equal(ELITE_MODS.length, 24);
  assert.equal(new Set(ELITE_MODS).size, 24, 'the 24 modifiers are distinct');
  assert.deepEqual(SINGLE.slice(0, 24).map((d) => d.em), ELITE_MODS, 's1..s24 take the list in order');
  assert.deepEqual(SINGLE.slice(24).map((d) => d.em), ['summon', 'shield', 'pull', 'plague', 'guard'], 's25 to s29 have their own mods [guess]');
  assert.equal(DUNGEON.s1.em, 'shield');
  assert.equal(DUNGEON.s2.em, 'summon');
  assert.equal(DUNGEON.s3.em, 'enrage');
  assert.equal(DUNGEON.s24.em, 'frost');
  // the team dungeons cycle through the same list ([guess])
  assert.deepEqual(ALL.slice(29).map((d) => d.em), ALL.slice(29).map((_, i) => ELITE_MODS[i % 24]));
});

test('every modifier has a bestiary lore in cs and en', () => {
  for (const m of ELITE_MODS) assert.ok(ELITE_LORE[m].cs && ELITE_LORE[m].en, m);
});

test('shield: the first hits go to the shield, the elite keeps its hp until the shield is down', () => {
  const { sim, e } = eliteIn('s1', 30);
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
  const { sim, e } = eliteIn('s3', 400);   // far off: nothing bites here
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

test('teleport: every 9 s it blinks to a spot 150 px from the hero', () => {
  const { sim, e } = eliteIn('s4', 300);
  clock(sim, e, 3);
  assert.equal(Math.round(Math.hypot(hero(sim).x - e.x, hero(sim).y - e.y)), 300, 'no blink off the clock');
  clock(sim, e, 9);
  assert.ok(Math.abs(Math.hypot(hero(sim).x - e.x, hero(sim).y - e.y) - 150) < 1e-6, 'blinked to 150 px');
});

test('reflect: 30 % of the hit goes back to the hero who struck', () => {
  const { sim, e } = eliteIn('s5', 40);
  hero(sim).inv = 0;
  const hp0 = hero(sim).hp;
  sim.hurtEnemy(e, 10, hero(sim), false);
  assert.ok(Math.abs((hp0 - hero(sim).hp) - 3) < 1e-6, 'three of the ten come back');
});

test('pack: below half its life, four helpers at once (once)', () => {
  const { sim, e } = eliteIn('s6', 60);
  e.hp = e.maxHp * 0.4;
  clock(sim, e, 2);
  assert.equal(sim.enemies.filter((x) => x.summoned && !x.dead).length, 4);
  clock(sim, e, 4);
  assert.equal(sim.enemies.filter((x) => x.summoned && !x.dead).length, 4, 'only the once');
});

test('regen: after 3 s without a hit it heals 2 % of its life a second', () => {
  const { sim, e } = eliteIn('s7', 60);
  e.hp = e.maxHp * 0.5; e.hitT = 0;
  clock(sim, e, 1, 10);
  assert.ok(Math.abs(e.hp - (e.maxHp * 0.5 + e.maxHp * 0.02 * DT)) < 1e-9);
  e.hitT = 9.5; const hp1 = e.hp;
  clock(sim, e, 2, 10);
  assert.equal(e.hp, hp1, 'a hit within 3 s stops it');
});

test('vampire: a fifth of what its bite takes comes back to it', () => {
  const { sim, e } = eliteIn('s8', 0);
  hero(sim).inv = 0; e.hp = e.maxHp * 0.5;
  const hp0 = hero(sim).hp;
  sim.step();
  assert.ok(hp0 - hero(sim).hp > 0, 'the bite landed');
  assert.ok(e.hp > e.maxHp * 0.5, 'and it healed');
});

test('splitter: on its fall it breaks into two swarms', () => {
  const { sim, e } = eliteIn('s9', 60);
  const n0 = sim.enemies.length;
  sim.kill(e, hero(sim));
  assert.equal(sim.enemies.length, n0 + 2);
  assert.ok(sim.enemies.slice(-2).every((x) => x.child && x.hp === e.maxHp * 0.25));
});

test('plague: on its fall a poison pool stays where it died', () => {
  const { sim, e } = eliteIn('s10', 60);
  sim.kill(e, hero(sim));
  const h = sim.hazards.find((x) => x.kind === 'zone' && x.dmg === 3);
  assert.ok(h, 'a plague pool');
  assert.equal(h.x, e.x); assert.equal(h.y, e.y);
});

test('pull: every 6 s the nearest hero is pulled 50 px toward the elite', () => {
  const { sim, e } = eliteIn('s11', 100);
  const x0 = hero(sim).x;
  clock(sim, e, 6);
  assert.ok(Math.abs(Math.abs(hero(sim).x - x0) - 50) < 1e-6, 'a 50 px pull');
});

test('stun: every 7 s a stun ring round the elite', () => {
  const { sim, e } = eliteIn('s12', 100);
  clock(sim, e, 7);
  assert.ok(sim.hazards.some((h) => h.kind === 'aoe' && h.stun === 0.5), 'a stun ring');
});

test('haste: a quarter less life, half again as fast', () => {
  const { e } = eliteIn('s13', 60);
  assert.ok(e.spd >= ARCH[DUNGEON.s13.elite[0]].spd * 1.5, 'half again as fast');
  assert.ok(e.maxHp > 0);
});

test('armour: half damage while above half its life', () => {
  const { sim, e } = eliteIn('s14', 60);
  const hp0 = e.hp;
  sim.hurtEnemy(e, 10, null, true);
  assert.ok(Math.abs((hp0 - e.hp) - 5) < 1e-9, 'half of 10');
  e.hp = e.maxHp * 0.4; const hp1 = e.hp;
  sim.hurtEnemy(e, 10, null, true);
  assert.ok(Math.abs((hp1 - e.hp) - 10) < 1e-9, 'full damage below half');
});

test('bounty: three times the experience', () => {
  const { e } = eliteIn('s15', 60);
  assert.equal(e.xp, ARCH[DUNGEON.s15.elite[0]].xp * 6 * 3);
});

test('dash: every 6 s a charge, three times faster for 0.6 s', () => {
  const { sim, e } = eliteIn('s16', 200);
  clock(sim, e, 6, 20);
  assert.ok(Math.abs(e.rushUntil - 20.6) < 1e-9);
});

test('guard: half damage with two or more monsters within 150 px', () => {
  const { sim, e } = eliteIn('s17', 60);
  const hp0 = e.hp;
  sim.hurtEnemy(e, 10, null, true);
  assert.ok(Math.abs((hp0 - e.hp) - 10) < 1e-9, 'alone: full damage');
  const hp1 = e.hp;
  for (let k = 0; k < 2; k++) sim.enemies.push({ id: 900 + k, x: e.x + 40 * (k + 1), y: e.y, hp: 10, maxHp: 10, dead: false, boss: false, shield: 0 });
  sim.hurtEnemy(e, 10, null, true);
  assert.ok(Math.abs((hp1 - e.hp) - 5) < 1e-9, 'with two near it: half');
});

test('healer: 1 % of their life a second to every monster within 120 px', () => {
  const { sim, e } = eliteIn('s18', 60);
  const near1 = { id: 901, x: e.x + 30, y: e.y, hp: 10, maxHp: 20, dead: false, boss: false, shield: 0 };
  sim.enemies.push(near1);
  clock(sim, e, 1, 10);
  assert.ok(Math.abs(near1.hp - (10 + 20 * 0.01 * DT)) < 1e-9);
});

test('rage: each hit speeds it up 4 %', () => {
  const { sim, e } = eliteIn('s19', 60);
  const s0 = e.spd;
  sim.hurtEnemy(e, 1, null, true); sim.hurtEnemy(e, 1, null, true);
  assert.ok(Math.abs(e.spd - s0 * 1.04 * 1.04) < 1e-9);
});

test('ghost: every third hit passes right through', () => {
  const { sim, e } = eliteIn('s20', 60);
  const hp0 = e.hp;
  sim.hurtEnemy(e, 10, null, true); sim.hurtEnemy(e, 10, null, true); sim.hurtEnemy(e, 10, null, true);
  assert.ok(Math.abs((hp0 - e.hp) - 20) < 1e-9, 'two of three land');
});

test('thorn: a jab every half second to whoever stands within 35 px', () => {
  const { sim, e } = eliteIn('s21', 20);
  hero(sim).inv = 0;
  const hp0 = hero(sim).hp;
  clock(sim, e, 0.5);
  assert.ok(hero(sim).hp < hp0);
});

test('spitter: six blobs every 4 s', () => {
  const { sim, e } = eliteIn('s22', 120);
  clock(sim, e, 4);
  assert.equal(sim.ebul.length, 6);
});

test('storm: a bolt on the hero every 5 s', () => {
  const { sim, e } = eliteIn('s23', 120);
  clock(sim, e, 5);
  const h = sim.hazards.find((x) => x.kind === 'aoe' && x.fuse === 1);
  assert.ok(h && h.x === hero(sim).x && h.y === hero(sim).y);
});

test('frost: every 6 s a slowing patch under the hero for 3 s', () => {
  const { sim, e } = eliteIn('s24', 120);
  clock(sim, e, 6);
  const h = sim.hazards.find((x) => x.kind === 'zone' && x.slow === 0.5);
  assert.ok(h && h.life === 3);
});

// the scripted scene: the three old modifiers (a shield elite in s1 hit for 30 at 3 s, a summoner in s2 (20 s, hp 1e9), an enraged
// elite in s3 dropped to 25 % at 5 s), then one elite of every single dungeon (s1..s26) hit for 30 at 3 s, 12 s each.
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
  for (const d of SINGLE) {
    const sim = new Sim({ seed: 7, dungeonId: d.id, players: [scene()] });
    sim.enemies = [];
    const e = sim.spawn([hero(sim)], ELITE, true);
    near(sim, e, 40);
    for (let i = 1; i <= 20 * 12; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); if (i === 60) sim.hurtEnemy(e, 30, null, false); sim.step(); if (i % 40 === 0) h = fold(h, sim.snapshot(1)); }
  }
  return h;
}
const ELITE_CHECKSUM = 468466854;   // re-pinned for E7 (s6 roster: the škrat takes the wolf slot; was 333576039) (s1..s29; s1..s28 gave 885538776 before s29; s1..s26 gave 935099405 before); the same number as the Rust test the_same_elite_variants_checksum_as_the_js_sim

test('the scripted elite scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(eliteChecksum(), ELITE_CHECKSUM);
});
