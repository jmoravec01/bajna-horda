// Bludný kořen, the 39th relic: +10 % damage while the hero is walking (no rnd).
// Rust twin: server-rs/src/sim.rs (koren_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 39th', () => assert.equal(RELICS[38].id, 'koren'));

test('+10 % damage while a direction is held, nothing while standing', () => {
  const hit = (relic, dx, dy) => {
    const sim = fresh(7);
    const h = sim.players[0];
    if (relic) sim.gainRelic(h, 'koren');
    sim.rnd = () => 0.99;   // no crit
    sim.enemies = [];
    const e = sim.spawn([h], 0, false);
    e.hp = e.maxHp = 1e6;
    sim.setInput(1, dx, dy);
    sim.hurtEnemy(e, 100, h, true);
    return 1e6 - e.hp;
  };
  for (const [dx, dy, mul] of [[1, 0, 1.1], [0, -1, 1.1], [0, 0, 1]]) {
    const want = hit(false, dx, dy) * mul;
    assert.ok(Math.abs(hit(true, dx, dy) - want) < 1e-6, `${dx},${dy}: ${hit(true, dx, dy)} != ${want}`);
  }
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 72: a run draws Bludný kořen from the pool on its own', () => {
  const sim = fresh(72);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['koren']);
});
