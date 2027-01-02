// Radegast, the 34th relic: +20 % damage to a monster closer than 40 px (no rnd).
// Rust twin: server-rs/src/sim.rs (radegast_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
const hit = (relic, d) => {
  const sim = fresh(7);
  const h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + d, y: h.y, hp: 500, maxHp: 1000 });
  sim.hurtEnemy(e, 10, h, true);
  return 500 - e.hp;
};

test('the relic is in the pool as the 34th', () => assert.equal(RELICS[33].id, 'radegast'));
test('a near monster takes a fifth more, one at 40 px the same', () => {
  assert.ok(Math.abs(hit('radegast', 39) - hit(null, 39) * 1.2) < 1e-6);
  assert.ok(Math.abs(hit('radegast', 40) - hit(null, 40)) < 1e-6);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 28: a run draws Radegast from the pool on its own', () => {
  const sim = fresh(28);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['radegast']);
});
