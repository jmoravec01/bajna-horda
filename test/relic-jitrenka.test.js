// Jitřenka, the 40th relic: +15 % hero damage for 8 s after each level-up (no rnd).
// Rust twin: server-rs/src/sim.rs (jitrenka_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const DT = 1 / 20;   // shared/data.js
const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 40th', () => assert.equal(RELICS[39].id, 'jitrenka'));

const hit = (sim, h) => {
  sim.rnd = () => 0.99;   // no crit
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  e.hp = e.maxHp = 1e6;
  sim.setInput(1, 0, 0);
  sim.hurtEnemy(e, 100, h, true);
  return 1e6 - e.hp;
};

test('+15 % for 8 s after a level-up, nothing before it and nothing after', () => {
  const sim = fresh(7);
  const h = sim.players[0];
  sim.gainRelic(h, 'jitrenka');
  const s0 = fresh(7);
  const base = hit(s0, s0.players[0]);
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6, 'no bonus before a level-up');
  sim.addXp(h, 100);   // a level-up
  assert.ok(h.level > 1);
  assert.ok(Math.abs(hit(sim, h) - base * 1.15) < 1e-6, 'bonus just after a level-up');
  for (let i = 0; i < Math.round(7.5 / DT); i++) sim.step();
  assert.ok(Math.abs(hit(sim, h) - base * 1.15) < 1e-6, 'still on at 7.5 s');
  for (let i = 0; i < Math.round(1 / DT); i++) sim.step();
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6, 'off after 8 s');
});

test('without the relic a level-up gives nothing', () => {
  const sim = fresh(7);
  const h = sim.players[0];
  const base = hit(sim, h);
  sim.addXp(h, 1e6);
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 62: a run draws Jitřenka from the pool on its own', () => {
  const sim = fresh(62);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['jitrenka']);
});
