// The artifact slot: one artifact per hero per run, from the boss chest (pickup tier 7, v 5..7).
// zivy_kmen: the first fall is survived at half hp (2 s invulnerable); kohout: +25 % xp and +1 reroll;
// perunuv_hrom: a bolt on the nearest three monsters within 220 px every 8 s.
// The same chest, effects and numbers are in server-rs/src/sim.rs (the artifact_* tests and the pinned scene).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { ARTIFACTS, AMULETS, RELICS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });
const hero = (sim) => sim.players[0];
const fresh = (seed = 7) => new Sim({ seed, dungeonId: 's1', players: [scene()] });
const pick = (v, tier = 7) => ({ tier, x: 0, y: 0, v, id: 1, mag: false });
const MOD = 1000000007;
// the same fold as test/boss-phases.test.js (fold) and the Rust fp_snapshot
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

test('the artifact list: three ids, none of them a relic or an amulet', () => {
  assert.equal(ARTIFACTS.length, 3);
  assert.equal(new Set(ARTIFACTS).size, 3);
  for (const id of ARTIFACTS) { assert.ok(!RELICS.some((r) => r.id === id), id); assert.ok(!AMULETS.includes(id), id); }
});

test('a hero starts with no artifact and the snapshot says so (me.ar = null)', () => {
  const sim = fresh(7);
  assert.equal(hero(sim).art, null);
  assert.equal(sim.snapshot(1).me.ar, null);
});

test('a boss kill drops the artifact chest (tier 7, v 5..7); a plain monster does not', () => {
  const sim = fresh(3);
  sim.enemies = []; sim.spawn([hero(sim)], 6, true);
  const boss = sim.enemies.find((e) => e.boss);
  sim.kill(boss, hero(sim));
  const chests = sim.picks.filter((g) => g.tier === 7 && g.v >= 5);
  assert.equal(chests.length, 1);
  assert.ok(chests[0].v >= 5 && chests[0].v <= 7);
  const plain = fresh(3); plain.enemies = []; plain.spawn([hero(plain)], 0, false);
  plain.kill(plain.enemies[0], hero(plain));
  assert.equal(plain.picks.filter((g) => g.tier === 7 && g.v >= 5).length, 0);
});

test('the artifact chest gives one artifact, a second one is lost, and it does not block the amulet chest', () => {
  const sim = fresh(7);
  sim.take(hero(sim), pick(6), [hero(sim)]);
  assert.equal(hero(sim).art, ARTIFACTS[1]);
  sim.take(hero(sim), pick(5), [hero(sim)]);
  assert.equal(hero(sim).art, ARTIFACTS[1]);
  sim.take(hero(sim), pick(2), [hero(sim)]);
  assert.equal(hero(sim).amulet, AMULETS[2]);
  assert.equal(hero(sim).art, ARTIFACTS[1]);
  assert.equal(sim.snapshot(1).me.ar, ARTIFACTS[1]);
});

test('zivy_kmen: the first fall gets the hero up at half hp with 2 s of invulnerability, once per run', () => {
  const sim = fresh(7);
  const h = hero(sim); h.art = 'zivy_kmen'; h.inv = 0; h.hp = 5; h.pending = [];
  sim.hurtPlayer(h, 10, h.x, h.y);
  assert.equal(h.dead, false);
  assert.ok(Math.abs(h.hp - h.maxHp * 0.5) < 1e-9, `hp ${h.hp}`);
  assert.equal(h.inv, 2);
  assert.equal(h.artSpent, true);
  h.inv = 0; h.hp = 5;
  sim.hurtPlayer(h, 10, h.x, h.y);
  assert.equal(h.dead, true, 'the second fall is a real death');
});

test('without zivy_kmen a fatal hit is a death', () => {
  const sim = fresh(7);
  const h = hero(sim); h.inv = 0; h.hp = 5;
  sim.hurtPlayer(h, 10, h.x, h.y);
  assert.equal(h.dead, true);
});

test('kohout: +25 % xp, and +1 reroll when taken (chest v 6 = ARTIFACTS[1])', () => {
  const plain = fresh(7), a = fresh(7);
  hero(a).art = 'kohout';
  const xp0 = hero(plain).xp, xp1 = hero(a).xp;
  plain.addXp(hero(plain), 0.5); a.addXp(hero(a), 0.5);
  assert.ok(Math.abs((hero(a).xp - xp1) / (hero(plain).xp - xp0) - 1.25) < 1e-9, 'xp x1.25');
  const k = fresh(7); const r0 = hero(k).rr;
  k.take(hero(k), pick(6), [hero(k)]);
  assert.equal(hero(k).art, 'kohout');
  assert.equal(hero(k).rr, r0 + 1);
});

test('perunuv_hrom: every 480 ticks a 30-damage bolt hits the monster within 220 px', () => {
  const run = (art) => {
    const sim = fresh(7);
    const h = hero(sim); h.art = art; h.artCd = 479; h.pending = [];
    sim.enemies = []; sim.spawn([h], 0, false);
    const e = sim.enemies[0];
    e.x = h.x + 40; e.y = h.y; e.hp = e.maxHp = 500; e.spd = 0;
    sim.step();
    return { hp: e.hp, cd: h.artCd };
  };
  const plain = run(null), bolt = run('perunuv_hrom');
  assert.ok(Math.abs((plain.hp - bolt.hp) - 30) < 1e-9, `diff ${plain.hp - bolt.hp}`);
  assert.equal(bolt.cd, 0);
});

test('the pinned artifact scene: the same checksum as the Rust test the_same_artifact_checksum_as_the_js_sim', () => {
  let h = 0;
  const sim = fresh(7);
  hero(sim).pending = [];
  sim.take(hero(sim), pick(7), [hero(sim)]);   // perunuv_hrom from the start, so the bolts fire through the scene
  for (let i = 1; i <= 20 * 120; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i >= 40 && i % 40 === 0) h = fold(h, sim.snapshot(1));
  }
  assert.equal(h, ARTIFACT_CHECKSUM);
});
const ARTIFACT_CHECKSUM = 554189118;   // the same number as the Rust test the_same_artifact_checksum_as_the_js_sim
