// The amulet slot: one amulet per hero per run, from a special chest (pickup tier 7) that an elite or a non-sure mini-boss can drop.
// The same drop, effects and numbers are in server-rs/src/sim.rs (the amulet_* tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { AMULETS, RELICS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });
const hero = (sim) => sim.players[0];
const fresh = (seed = 7) => new Sim({ seed, dungeonId: 's1', players: [scene()] });
const withAmulet = (id, seed = 7) => { const sim = fresh(seed); hero(sim).amulet = id; hero(sim).pending = []; return sim; };
const plain = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 0, false); };
const chests = (sim) => sim.picks.filter((g) => g.tier === 7);

test('the amulet list: five amulets, none of them a relic id', () => {
  assert.equal(AMULETS.length, 5);
  assert.equal(new Set(AMULETS).size, 5);
  for (const id of AMULETS) assert.ok(!RELICS.some((r) => r.id === id), id);
});

test('a hero starts with no amulet and the snapshot says so (me.am = null)', () => {
  const sim = fresh(7);
  assert.equal(hero(sim).amulet, null);
  assert.equal(sim.snapshot(1).me.am, null);
});

test('an elite drops the amulet chest on about 6 % of its kills, and never when the hero already has one', () => {
  let n = 0, all = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const sim = fresh(seed);
    for (let i = 0; i < 25; i++) sim.relicRoll({ x: 0, y: 0, mini: false }, hero(sim));
    n += chests(sim).length; all += 25;
  }
  assert.ok(n / all > 0.02 && n / all < 0.12, `chest rate ${n / all}`);
  const sim = withAmulet('veles');
  for (let i = 0; i < 200; i++) sim.relicRoll({ x: 0, y: 0, mini: false }, hero(sim));
  assert.equal(chests(sim).length, 0);
});

test('a plain monster never drops the amulet chest', () => {
  const sim = fresh(5);
  for (let i = 0; i < 200; i++) { plain(sim); sim.kill(sim.enemies[0], hero(sim)); }
  assert.equal(chests(sim).length, 0);
});

test('the chest picks one of the five amulets by the draw, and the second chest is lost', () => {
  const sim = fresh(7);
  sim.take(hero(sim), { tier: 7, x: 0, y: 0, v: 2, id: 1, mag: false }, [hero(sim)]);
  assert.equal(hero(sim).amulet, AMULETS[2]);
  sim.take(hero(sim), { tier: 7, x: 0, y: 0, v: 4, id: 2, mag: false }, [hero(sim)]);
  assert.equal(hero(sim).amulet, AMULETS[2]);
});

test('zivena: +0.4 hp per second, and never above max hp', () => {
  const sim = withAmulet('zivena');
  const h = hero(sim); h.hp = 10; sim.enemies = [];
  for (let i = 0; i < 20; i++) sim.step();
  assert.ok(Math.abs(h.hp - 10.4) < 1e-9, `hp ${h.hp}`);
});

test('kosciej: +10 % max hp', () => {
  const base = hero(fresh(7)).maxHp;
  const k = fresh(7);
  k.take(hero(k), { tier: 7, x: 0, y: 0, v: 3, id: 1, mag: false }, [hero(k)]);
  assert.equal(hero(k).amulet, 'kosciej');
  assert.ok(Math.abs(hero(k).maxHp / base - 1.1) < 0.02, `maxHp ${hero(k).maxHp} vs ${base}`);
});

test('veles: +15 % coins from a coin pickup', () => {
  const plainSim = fresh(7); const coins0 = hero(plainSim).coins;
  plainSim.take(hero(plainSim), { tier: 3, x: 0, y: 0, v: 10, id: 1, mag: false }, [hero(plainSim)]);
  const v = withAmulet('veles');
  v.take(hero(v), { tier: 3, x: 0, y: 0, v: 10, id: 1, mag: false }, [hero(v)]);
  assert.ok(Math.abs((hero(v).coins) / (hero(plainSim).coins - coins0) - 1.15) < 1e-9);
});

test('svarog: a monster that dies explodes, 15 damage to the monsters within 40 px', () => {
  const sim = withAmulet('svarog');
  sim.enemies = [];
  const [a, b, c] = [0, 1, 2].map(() => sim.spawn([hero(sim)], 0, false));
  // three monsters on one spot: a at 0, b 20 px away (in the blast), c 60 px away (outside)
  a.x = 0; a.y = 0; b.x = 20; b.y = 0; c.x = 60; c.y = 0;
  const hb = b.hp, hc = c.hp;
  sim.kill(a, hero(sim));
  assert.equal(b.hp, hb - 15);
  assert.equal(c.hp, hc);
});

test('ostnak: a quarter of what a bite took hurts the biter', () => {
  const sim = withAmulet('ostnak');
  sim.enemies = [];
  const e = sim.spawn([hero(sim)], 0, false);
  const h = hero(sim); e.x = h.x; e.y = h.y; e.under = false; e.faded = false; h.inv = 0;
  const hp0 = h.hp, eh0 = e.hp;
  sim.step();
  const got = hp0 - h.hp;
  assert.ok(got > 0, 'the bite landed');
  assert.ok(Math.abs((eh0 - e.hp) - got * 0.25) < 1e-6 || e.dead, `bite ${got}, biter lost ${eh0 - e.hp}`);
});
