// Triglav, the 42nd relic: +2 % hero damage per weapon carried, the main hand not counted (no rnd).
// Rust twin: server-rs/src/sim.rs (triglav_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS, WEAPON } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 42nd', () => assert.equal(RELICS[41].id, 'triglav'));

const hit = (sim, h) => {
  sim.rnd = () => 0.99;   // no crit
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  e.hp = e.maxHp = 1e6;
  sim.setInput(1, 0, 0);
  sim.hurtEnemy(e, 100, h, true);
  return 1e6 - e.hp;
};

const carry = (h, n) => {
  const main = h.weapons.filter((w) => WEAPON[w.id].held);
  const ids = Object.values(WEAPON).filter((w) => !w.held).slice(0, n).map((w) => w.id);
  h.weapons = [...ids.map((id) => ({ id, lvl: 1, cd: 9, ang: 0 })), ...main];
};

test('+2 % per carried weapon; the main hand does not count', () => {
  for (const n of [0, 1, 3, 6]) {
    const sim = fresh(7), s0 = fresh(7);
    const h = sim.players[0], h0 = s0.players[0];
    assert.equal(h.weapons.filter((w) => WEAPON[w.id].held).length, 1);
    sim.gainRelic(h, 'triglav');
    carry(h, n); carry(h0, n);
    const base = hit(s0, h0);
    assert.ok(Math.abs(hit(sim, h) - base * (1 + 0.02 * n)) < 1e-6, `${n} weapons`);
  }
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 74: a run draws Triglav from the pool on its own', () => {
  const sim = fresh(74);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['triglav']);
});
