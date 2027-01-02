// Kupala, the 36th relic: +0.4 hp per second while no living monster is within 120 px of the hero (no rnd).
// Rust twin: server-rs/src/sim.rs (kupala_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
const is = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('the relic is in the pool as the 36th', () => assert.equal(RELICS[35].id, 'kupala'));

test('no monster near: +0.4 hp per second', () => {
  const sim = fresh(7);
  const h = sim.players[0];
  sim.gainRelic(h, 'kupala');
  sim.enemies = [];
  h.hp = 10;
  for (let i = 0; i < 20; i++) { sim.setInput(1, 0, 0); sim.step(); }
  is(h.hp, 10.4);
});

test('a living monster within 120 px stops it, one at 120 px or dead does not', () => {
  const at = (d, dead = false) => {
    const sim = fresh(7);
    const h = sim.players[0];
    sim.gainRelic(h, 'kupala');
    sim.enemies = [];
    const e = sim.spawn([h], 0, false);
    Object.assign(e, { x: h.x + d, y: h.y, dead, freezeUntil: 1e9 });
    h.hp = 10;
    sim.setInput(1, 0, 0); sim.step();
    return h.hp;
  };
  is(at(100), 10);
  is(at(121), 10 + 0.4 / 20);
  is(at(50, true), 10 + 0.4 / 20);
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 175: a run draws Kupala from the pool on its own', () => {
  const sim = fresh(175);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['kupala']);
});
