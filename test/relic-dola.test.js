// Dola, the 37th relic: +15 % damage while the hero's hp is full (no rnd).
// Rust twin: server-rs/src/sim.rs (dola_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 37th', () => assert.equal(RELICS[36].id, 'dola'));

test('+15 % damage at full hp, nothing below it', () => {
  const hit = (relic, hp) => {
    const sim = fresh(7);
    const h = sim.players[0];
    if (relic) sim.gainRelic(h, 'dola');
    sim.rnd = () => 0.99;   // no crit
    sim.enemies = [];
    const e = sim.spawn([h], 0, false);
    e.hp = e.maxHp = 1e6;
    h.hp = hp === undefined ? h.maxHp : hp;
    sim.hurtEnemy(e, 100, h, true);
    return 1e6 - e.hp;
  };
  const base = hit(false);
  assert.ok(Math.abs(hit(true) - base * 1.15) < 1e-6, `${hit(true)} != ${base * 1.15}`);
  assert.equal(hit(true, 5), base);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 72: a run draws Dola from the pool on its own', () => {
  const sim = fresh(72);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['dola']);
});
