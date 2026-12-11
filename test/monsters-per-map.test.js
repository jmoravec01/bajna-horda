// The three new monsters (mole = burrow, brood = split, bomber = bomb): their behaviour, their place in the
// single-dungeon rosters, the bestiary and the two sprite frames. The scripted scene at the end is pinned in
// server-rs/src/sim.rs (`the_same_new_monsters_checksum_as_the_js_sim`): a change here has to change there too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS, ARCH, BESTIARY, DT } from '../shared/data.js';

installCanvasStub();
const { enemySprite, enemyFor } = await import('../public/js/sprites.js');

const NEW = ['mole', 'brood', 'bomb'];
const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes in sim.test.js
const rosterIdx = (dun, arch) => DUNGEONS.single.find((d) => d.id === dun).roster.findIndex((r) => r[0] === arch);
const hero = (sim) => sim.players[0];
const kids = (sim) => sim.enemies.filter((e) => e.child && !e.dead);

test('the three new archetypes: distinct behaviours, a bestiary entry, two sprite frames each', () => {
  assert.deepEqual(NEW.map((a) => ARCH[a].beh), ['burrow', 'split', 'bomb']);
  for (const a of NEW) {
    assert.ok(BESTIARY[a].cs && BESTIARY[a].en && BESTIARY[a].lore.cs && BESTIARY[a].lore.en, a);
    const frames = enemySprite(a, ['#888888', '#444444', '#ff3333']);
    assert.equal(frames.length, 2, `${a} has two frames`);
    assert.ok(frames[0].width > 0 && frames[0].height > 0 && frames[1].width > 0, `${a} frames are drawn`);
  }
});

test('every single dungeon s1..s7 has a new monster in its roster, and the roster weight is kept', () => {
  const before = { s1: 3, s2: 2, s3: 3, s4: 3, s5: 3, s6: 2.5, s7: 2.5 };     // the weights of the slots that were swapped
  for (const [id, w] of Object.entries(before)) {
    const d = DUNGEONS.single.find((x) => x.id === id);
    const news = d.roster.filter((r) => NEW.includes(r[0]));
    assert.equal(news.length, 1, `${id} has one new monster`);
    assert.equal(news[0][3], w, `${id} keeps the slot weight`);
    assert.equal(d.roster.length, 5, `${id} keeps five roster slots`);
  }
});

test('a mole cannot be hit under the ground, and it bites only once it has popped up beside the hero', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const m = sim.spawn([p], rosterIdx('s1', 'mole'), false);
  assert.equal(m.beh, 'burrow');
  let surfaced = null, wentUnder = false;
  for (let i = 0; i < 20 * 8 && !surfaced; i++) {
    sim.step();
    if (m.under) {
      const hp = m.hp;
      sim.hurtEnemy(m, 1e6, p);                       // a sure kill, but nothing happens underground
      assert.equal(m.hp, hp, 'no damage underground');
      assert.equal(m.dead, false);
      wentUnder = true;
    } else if (wentUnder) surfaced = m;
  }
  assert.ok(wentUnder, 'the mole went under the ground');
  assert.ok(surfaced, 'and popped up again');
  assert.ok(Math.hypot(surfaced.x - p.x, surfaced.y - p.y) < 20, 'beside the hero');
  const hp = surfaced.hp;
  sim.hurtEnemy(surfaced, 1, p, true);
  assert.equal(surfaced.hp, hp - 1, 'hittable above the ground');
});

test('a mole under the ground shows as dimmed with an earth heap (snapshot flag 32)', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('bohatyr')] });
  sim.enemies = [];
  const m = sim.spawn([hero(sim)], rosterIdx('s1', 'mole'), false);
  m.under = true; m.st = 2;
  const row = sim.snapshot(1).e.find((r) => r[0] === m.id);
  assert.ok(row && (row[5] & 32), 'flag 32 set underground');
  m.under = false;
  const row2 = sim.snapshot(1).e.find((r) => r[0] === m.id);
  assert.equal(row2[5] & 32, 0, 'flag 32 clear above the ground');
});

test('a brood splits on death into two swarmlings with 30 % of its hp; a swarmling does not split again', () => {
  const sim = new Sim({ seed: 9, dungeonId: 's2', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const b = sim.spawn([p], rosterIdx('s2', 'brood'), false);
  assert.equal(b.beh, 'split');
  sim.hurtEnemy(b, 1e6, p, true);
  assert.equal(b.dead, true);
  const ks = kids(sim);
  assert.equal(ks.length, 2, 'two swarmlings');
  for (const k of ks) {
    assert.equal(k.beh, 'split');
    assert.equal(k.type, b.type);
    assert.ok(Math.abs(k.maxHp - b.maxHp * 0.3) < 1e-9, '30 % of the max hp');
    assert.ok(k.r < b.r, 'smaller');
    const row = sim.snapshot(1).e.find((r) => r[0] === k.id);
    assert.ok(row && (row[5] & 64), 'flag 64 marks a swarmling');
  }
  sim.hurtEnemy(ks[0], 1e6, p, true);
  assert.equal(kids(sim).length, 1, 'a swarmling dies without a split');
});

test('a bomber explodes beside the hero: an aoe hazard of 1.5x its damage, no kill, no drop', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's3', players: [ch('bohatyr')] });
  const p = hero(sim);
  sim.enemies = [];
  const bo = sim.spawn([p], rosterIdx('s3', 'bomb'), false);
  bo.x = p.x + 10; bo.y = p.y;
  const kills = p.kills, picks = sim.picks.length;
  sim.step();
  assert.equal(bo.dead, true, 'the bomber is gone');
  assert.equal(p.kills, kills, 'no kill');
  assert.equal(sim.picks.length, picks, 'no drop');
  const hz = sim.hazards.find((h) => h.x === bo.x && h.y === bo.y);
  assert.ok(hz, 'an aoe hazard where it stood');
  assert.equal(hz.kind, 'aoe');
  assert.equal(hz.r, 38);
  assert.ok(Math.abs(hz.dmg - bo.dmg * 1.5) < 1e-9, '1.5x its damage');
});

test('the bomber does not explode from afar: it walks until it is within 26 px', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's3', players: [ch('bohatyr')] });
  sim.enemies = [];
  const bo = sim.spawn([hero(sim)], rosterIdx('s3', 'bomb'), false);
  const d0 = Math.hypot(bo.x - hero(sim).x, bo.y - hero(sim).y);
  sim.step();
  assert.equal(bo.dead, false);
  assert.ok(Math.hypot(bo.x - hero(sim).x, bo.y - hero(sim).y) < d0, 'it came closer');
});

// the scripted scene: one hero stands still, a mole in s1 (60 s of snapshots), a brood killed in s4, a bomber in s3.
// The fold is the same as foldSnapshot in test/sim.test.js (the Rust twin is fp_snapshot).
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
function newMonstersChecksum() {
  let h = 0;
  const mole = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  mole.enemies = [];
  mole.spawn([hero(mole)], rosterIdx('s1', 'mole'), false);
  for (let i = 1; i <= 20 * 60; i++) { hero(mole).hp = hero(mole).maxHp; mole.setInput(1, 0, 0); mole.step(); if (i % 40 === 0) h = fold(h, mole.snapshot(1)); }
  const brood = new Sim({ seed: 7, dungeonId: 's4', players: [scene()] });
  brood.enemies = [];
  const b = brood.spawn([hero(brood)], rosterIdx('s4', 'brood'), false);
  for (let i = 1; i <= 20 * 20; i++) { hero(brood).hp = hero(brood).maxHp; brood.setInput(1, 0, 0); brood.step(); if (i === 10) brood.hurtEnemy(b, 1e6, hero(brood)); if (i % 40 === 0) h = fold(h, brood.snapshot(1)); }
  const bomb = new Sim({ seed: 7, dungeonId: 's3', players: [scene()] });
  bomb.enemies = [];
  const bo = bomb.spawn([hero(bomb)], rosterIdx('s3', 'bomb'), false);
  bo.x = hero(bomb).x + 10;
  for (let i = 1; i <= 20 * 3; i++) { hero(bomb).hp = hero(bomb).maxHp; bomb.setInput(1, 0, 0); bomb.step(); if (i % 10 === 0) h = fold(h, bomb.snapshot(1)); }
  return h;
}
const NEW_MONSTERS_CHECKSUM = 753433701;   // pinned below; the same number as the Rust test the_same_new_monsters_checksum_as_the_js_sim

test('the scripted scene of the three new monsters: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(newMonstersChecksum(), NEW_MONSTERS_CHECKSUM);
});
