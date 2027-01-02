// Jarovít, the 35th relic: +2 % damage for each living monster within 80 px of the hero, up to +20 % (no rnd).
// Rust twin: server-rs/src/sim.rs (jarovit_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
const hit = (relic, near, d, dead = false) => {
  const sim = fresh(7);
  const h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = [];
  for (let i = 0; i < near; i++) Object.assign(sim.spawn([h], 0, false), { x: h.x + d, y: h.y, dead });
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + 200, y: h.y, hp: 500, maxHp: 1000 });
  sim.hurtEnemy(e, 10, h, true);
  return 500 - e.hp;
};
const is = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('the relic is in the pool as the 35th', () => assert.equal(RELICS[34].id, 'jarovit'));
test('each monster within 80 px adds 2 %, ten and more 20 %', () => {
  const base = hit(null, 3, 79);
  is(hit('jarovit', 3, 79), base * 1.06);
  is(hit('jarovit', 14, 79), base * 1.2);
});
test('monsters at 80 px or dead do not count', () => {
  is(hit('jarovit', 3, 80), hit(null, 3, 80));
  is(hit('jarovit', 3, 10, true), hit(null, 3, 10, true));
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 175: a run draws Jarovít from the pool on its own', () => {
  const sim = fresh(175);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['jarovit']);
});
