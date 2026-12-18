// Relics: a rare passive from an elite (25 %) or a mini-boss (the first one of a run is sure); at most three per hero, no duplicates, each one a small passive.
// The scripted scene at the end is pinned in server-rs/src/sim.rs (`the_same_relic_checksum_as_the_js_sim`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { RELICS, MAX_RELICS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes elsewhere
const hero = (sim) => sim.players[0];
const fresh = (seed = 7) => new Sim({ seed, dungeonId: 's1', players: [scene()] });
const withRelic = (id, seed = 7) => { const sim = fresh(seed); sim.gainRelic(hero(sim), id); return sim; };
const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const elite = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 5, true); };          // the dungeon's elite (idx 5)
const mini = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 4, false, true); };    // the mini-boss (the last roster monster)
const plain = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 0, false); };

test('the pool: twenty-four relics, at most three held, none held at the start of a run', () => {
  assert.equal(RELICS.length, 24);
  assert.equal(MAX_RELICS, 3);
  assert.equal(new Set(RELICS.map((r) => r.id)).size, 24);
  assert.deepEqual(hero(fresh(7)).relics, []);
});

test('the first mini-boss of a run always drops a relic', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const sim = fresh(seed);
    sim.kill(mini(sim), hero(sim));
    assert.equal(hero(sim).relics.length, 1, `seed ${seed}`);
    assert.ok(RELICS.some((r) => r.id === hero(sim).relics[0]));
  }
});

test('an elite drops a relic on about a quarter of its kills, and the same seed drops the same one', () => {
  const drop = (seed) => { const sim = fresh(seed); sim.kill(elite(sim), hero(sim)); return hero(sim).relics.join(','); };
  let n = 0;
  for (let seed = 1; seed <= 400; seed++) { const r = drop(seed); if (r) n++; assert.equal(drop(seed), r, `seed ${seed}`); }
  assert.ok(n > 70 && n < 130, `${n} drops of 400`);   // 25 % of 400 = 100
});

test('a plain monster never drops a relic', () => {
  const sim = fresh(5);
  for (let i = 0; i < 200; i++) sim.kill(plain(sim), hero(sim));
  assert.deepEqual(hero(sim).relics, []);
});

test('never more than three held, never a duplicate: thirty elites in one run', () => {
  const sim = fresh(3);
  for (let i = 0; i < 30; i++) sim.kill(elite(sim), hero(sim));
  const r = hero(sim).relics;
  assert.equal(r.length, MAX_RELICS);
  assert.equal(new Set(r).size, r.length);
  assert.ok(r.every((id) => RELICS.some((x) => x.id === id)));
});

test('a held relic is in the snapshot (me.rl)', () => {
  const sim = withRelic('scholar');
  assert.deepEqual(sim.snapshot(1).me.rl, ['scholar']);
});

test('ember: +8 % hero damage', () => {
  const base = fresh(7), r = withRelic('ember');
  assert.ok(close(r.dmgMul(hero(r)) / base.dmgMul(hero(base)), 1.08));
});

test('swift: +10 % move speed', () => {
  const base = fresh(7), r = withRelic('swift');
  assert.ok(close(hero(r).spd / hero(base).spd, 1.1));
});

test('lodestone: the pickup radius +30 %, a gem at 30 units is pulled in only with it', () => {
  const pull = (sim) => { const h = hero(sim); const g = { id: 99999, tier: 0, x: h.x + 30, y: h.y, v: 1, mag: false }; sim.picks = [g]; sim.updatePicks([h]); return g.mag; };
  assert.equal(pull(fresh(7)), false, 'not without the relic');
  assert.equal(pull(withRelic('lodestone')), true, 'with the relic');
});

test('bulwark: one hit is absorbed, a new charge comes each 60 s while none is up', () => {
  const sim = withRelic('bulwark'), h = hero(sim);
  assert.equal(h.relShield, 1, 'a charge at the pick-up');
  const hp0 = h.hp;
  sim.hurtPlayer(h, 20, h.x - 30, h.y);
  assert.equal(h.hp, hp0, 'the charge takes the hit');
  assert.equal(h.relShield, 0);
  h.inv = 0; sim.hurtPlayer(h, 20, h.x - 30, h.y);
  assert.ok(h.hp < hp0, 'the next hit lands');
  // the charge comes back after 1200 ticks (60 s) with none up
  const t = withRelic('bulwark'); const th = hero(t); th.relShield = 0;
  for (let i = 1; i <= 1199; i++) { th.hp = th.maxHp; t.setInput(1, 0, 0); t.step(); }
  assert.equal(th.relShield, 0, 'not yet at 59.95 s');
  th.hp = th.maxHp; t.setInput(1, 0, 0); t.step();
  assert.equal(th.relShield, 1, 'back at 60 s');
});

test('keen: +8 % critical chance', () => {
  const base = fresh(7), r = withRelic('keen');
  assert.ok(close(r.critChance(hero(r)) - base.critChance(hero(base)), 0.08));
});

test('leech: 2 % of the damage dealt comes back as hp', () => {
  const sim = withRelic('leech'), h = hero(sim);
  h.hp = 50;
  const e = plain(sim); e.hp = 1000; e.maxHp = 1000;
  sim.hurtEnemy(e, 100, h, true);
  assert.ok(close(h.hp, 52), `hp ${h.hp}`);
});

test('quick: −8 % weapon cooldown', () => {
  const base = fresh(7), r = withRelic('quick');
  assert.ok(close(r.cdMul(hero(r)) / base.cdMul(hero(base)), 0.92));
});

test('scholar: +10 % xp', () => {
  const base = fresh(7), r = withRelic('scholar');
  base.addXp(hero(base), 1); r.addXp(hero(r), 1);
  assert.ok(close(hero(r).xp / hero(base).xp, 1.1));
});

test('domovoj: +10 % max hp', () => {
  const base = fresh(7), r = withRelic('domovoj');
  assert.equal(hero(r).maxHp, Math.round(hero(base).maxHp * 1.1));
});

test('zlatovlas: +20 % coins from a coin pickup', () => {
  const base = fresh(7), r = withRelic('zlatovlas');
  const coin = (sim) => { const h = hero(sim); const c0 = h.coins; sim.picks = [{ id: 99998, tier: 3, x: h.x, y: h.y, v: 10, mag: true }]; sim.updatePicks([h]); return h.coins - c0; };
  assert.ok(close(coin(r) / coin(base), 1.2), `${coin(r)} vs ${coin(base)}`);
});

test('perun: a critical hit deals 2.5x instead of 2x', () => {
  // the crit roll is the first rnd of the hit: find a seed whose first roll is a crit at the base chance
  const hit = (sim) => { const h = hero(sim); sim.enemies = []; sim.spawn([h], 0, false); const e = sim.enemies[sim.enemies.length - 1]; e.hp = 1e6; e.maxHp = 1e6; e.shield = 0; const before = e.hp; sim.hurtEnemy(e, 10, h, false); return { dealt: before - e.hp, crit: (sim.bf & 2) !== 0 }; };
  for (let seed = 1; seed <= 200; seed++) {
    const base = hit(fresh(seed));
    if (!base.crit) continue;
    const r = withRelic('perun', seed);
    const big = hit(r);
    assert.ok(big.crit, 'the same roll is a crit with the relic');
    assert.ok(close(big.dealt / base.dealt, 2.5 / 2), `ratio ${big.dealt / base.dealt}`);
    return;
  }
  assert.fail('no crit seed found');
});

test('kikimora: -8 % damage taken', () => {
  const dmgTaken = (sim) => { const h = hero(sim); h.inv = 0; const hp0 = h.hp; sim.hurtPlayer(h, 50, h.x - 30, h.y); return hp0 - h.hp; };
  const base = dmgTaken(fresh(7)), r = dmgTaken(withRelic('kikimora'));
  assert.ok(close(r / base, 0.92), `${r} vs ${base}`);
});

test('rusalka: +0.5 hp per second', () => {
  const sim = withRelic('rusalka'), h = hero(sim);
  h.hp = 10;
  for (let i = 0; i < 20; i++) { sim.setInput(0, 0, 0); sim.step(); }   // one second at 20 ticks
  assert.ok(close(h.hp, 10 + 0.5, 1e-6), `hp ${h.hp}`);
});

test('mora: +12 % damage against an elite, a mini-boss and a boss, not against a plain monster', () => {
  const dealt = (sim, make) => { const h = hero(sim); const e = make(sim); e.hp = 1e6; e.maxHp = 1e6; e.shield = 0; const before = e.hp; sim.hurtEnemy(e, 10, h, true); return before - e.hp; };
  const plainOf = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 0, false); };
  const eliteOf = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 5, true); };
  assert.ok(close(dealt(withRelic('mora'), eliteOf) / dealt(fresh(7), eliteOf), 1.12), 'elite');
  assert.ok(close(dealt(withRelic('mora'), mini) / dealt(fresh(7), mini), 1.12), 'mini-boss');
  assert.ok(close(dealt(withRelic('mora'), plainOf), dealt(fresh(7), plainOf)), 'plain monster');
});

test('vila: hearts drop 1.5x as often (the heart threshold grows with the hero luck)', () => {
  const sim = withRelic('vila'), h = hero(sim);
  assert.ok(close(sim.heartLuck(h), 1.5 * (h.cl.heartLuck || 1)));
  assert.ok(close(fresh(7).heartLuck(hero(fresh(7))), hero(fresh(7)).cl.heartLuck || 1));
});

test('bludicka: a hit of the hero slows the monster 15 % for 1 s, a quiet hit does not', () => {
  const sim = withRelic('bludicka'), h = hero(sim);
  sim.enemies = []; sim.spawn([h], 0, false); const e = sim.enemies[0];
  e.hp = 1e6; e.maxHp = 1e6;
  sim.hurtEnemy(e, 5, h, true);
  assert.equal(e.slowF || 0, 0, 'a quiet hit does not slow');
  sim.hurtEnemy(e, 5, h, false);
  assert.ok(close(e.slowF, 0.15), `slowF ${e.slowF}`);
  assert.ok(e.slowUntil > sim.tick * 0.05 && e.slowUntil <= sim.tick * 0.05 + 1 + 1e-9, 'for 1 s');
});

// the scripted scene: s1 for 90 s with seed 7, the hero standing still; every boss is cut down as it appears, and the mini-boss at 1:30 on its
// spawn tick, so its (sure) relic roll is the last thing in the scene. The scene ends there: a longer run is pinned in test/det-drift.test.js (the JS and Rust sims used to drift apart a few
// seconds after an elite or mini-boss death, from the one-ulp gap of Math.sin/cos; shared/det.js fixed it).
// The relics held at the end are folded in. The fold is the same as in test/mini-bosses.test.js (the Rust twin is fp_snapshot).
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

function relicScene() {
  let h = 0;
  const sim = fresh(7);
  for (let i = 1; i <= 20 * 90; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, hero(sim));
    if (i >= 1700 && i % 20 === 0) h = fold(h, sim.snapshot(1));
  }
  const relics = hero(sim).relics.join(',');
  for (const c of relics) h = (h * 31 + c.codePointAt(0)) % MOD;
  return { h, relics };
}
const RELIC_CHECKSUM = 406446726;   // re-pinned with the artifact chest (see RELIC_HELD)   // pinned below; the same number as the Rust test the_same_relic_checksum_as_the_js_sim
const RELIC_HELD = 'vrana';   // the mini-boss at 1:30 is sure to drop one (the pool is 24 now; re-pinned from 'quick' for the artifact chest of the s1 boss kill)

test('the scripted relic scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  const { h, relics } = relicScene();
  assert.equal(relics, RELIC_HELD);
  assert.equal(h, RELIC_CHECKSUM);
});
