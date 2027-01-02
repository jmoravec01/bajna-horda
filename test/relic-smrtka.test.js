// Smrtka, the 33rd relic: +30 % damage to a monster below a quarter of its hp (no rnd).
// Rust twin: server-rs/src/sim.rs (smrtka_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
const hit = (relic, hp) => {
  const sim = fresh(7);
  const h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + 30, y: h.y, hp, maxHp: 1000 });
  sim.hurtEnemy(e, 10, h, true);
  return hp - e.hp;
};

test('the relic is in the pool as the 33rd', () => assert.equal(RELICS[32].id, 'smrtka'));
test('a monster under a quarter takes 30 % more, one at a quarter the same', () => {
  assert.ok(Math.abs(hit('smrtka', 249) - hit(null, 249) * 1.3) < 1e-6);
  assert.ok(Math.abs(hit('smrtka', 250) - hit(null, 250)) < 1e-6);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 158: a run draws Smrtka from the pool on its own', () => {
  const sim = new Sim({ seed: 158, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['smrtka']);
});
