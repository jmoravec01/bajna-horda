// Zora, the 32nd relic: +20 % damage to a monster farther than 80 px from the hero (no rnd).
// Rust twin: server-rs/src/sim.rs (zora_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const hit = (relic, dist) => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  const h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + dist, y: h.y, hp: 1e6, maxHp: 1e6 });
  sim.hurtEnemy(e, 10, h, true);
  return 1e6 - e.hp;
};

test('the relic is in the pool as the 32nd', () => assert.equal(RELICS[31].id, 'zora'));
test('a far monster takes a fifth more, a near one the same', () => {
  assert.ok(Math.abs(hit('zora', 100) - hit(null, 100) * 1.2) < 1e-6);
  assert.ok(Math.abs(hit('zora', 60) - hit(null, 60)) < 1e-6);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 28: a run draws Zora from the pool on its own', () => {
  const sim = new Sim({ seed: 28, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['zora']);
});
