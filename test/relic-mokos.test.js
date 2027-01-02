// Mokoš, the 41st relic: +1 % hero damage per kill in the last 10 s, up to +10 % (no rnd).
// Rust twin: server-rs/src/sim.rs (mokos_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 41st', () => assert.equal(RELICS[40].id, 'mokos'));

const hit = (sim, h) => {
  sim.rnd = () => 0.99;   // no crit
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  e.hp = e.maxHp = 1e6;
  sim.setInput(1, 0, 0);
  sim.hurtEnemy(e, 100, h, true);
  return 1e6 - e.hp;
};

const kill = (sim, h, n) => {
  for (let i = 0; i < n; i++) {
    const e = sim.spawn([h], 0, false);
    e.hp = 1;
    sim.kill(e, h);
  }
};

test('+1 % per kill in the last 10 s, capped at +10 %, nothing without kills', () => {
  const sim = fresh(74);
  const h = sim.players[0];
  sim.gainRelic(h, 'mokos');
  const s0 = fresh(74);
  const base = hit(s0, s0.players[0]);
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6, 'no bonus before a kill');
  kill(sim, h, 3);
  assert.ok(Math.abs(hit(sim, h) - base * 1.03) < 1e-6, 'three kills: +3 %');
  kill(sim, h, 9);
  assert.ok(Math.abs(hit(sim, h) - base * 1.10) < 1e-6, 'twelve kills: the cap, +10 %');
  kill(sim, h, 5);
  assert.ok(Math.abs(hit(sim, h) - base * 1.10) < 1e-6, 'seventeen kills: still +10 %');
});

test('a kill counts for 10 s (200 ticks) and no longer', () => {
  const sim = fresh(74);
  const h = sim.players[0];
  sim.gainRelic(h, 'mokos');
  const s0 = fresh(74);
  const base = hit(s0, s0.players[0]);
  kill(sim, h, 1);
  for (let i = 0; i < 199; i++) { sim.enemies = []; sim.step(); }   // no monster in reach: the hero's own kills would count too
  assert.ok(Math.abs(hit(sim, h) - base * 1.01) < 1e-6, 'still on at 9.95 s');
  sim.enemies = []; sim.step();
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6, 'off after 10 s');
});

test('without the relic kills give nothing', () => {
  const sim = fresh(74);
  const h = sim.players[0];
  const base = hit(sim, h);
  kill(sim, h, 10);
  assert.ok(Math.abs(hit(sim, h) - base) < 1e-6);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 74: a run draws Mokoš from the pool on its own', () => {
  const sim = fresh(74);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['mokos']);
});
