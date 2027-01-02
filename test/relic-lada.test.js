// Lada, the 38th relic: +0.5 % damage per hero level, up to +15 % (no rnd).
// Rust twin: server-rs/src/sim.rs (lada_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 38th', () => assert.equal(RELICS[37].id, 'lada'));

test('+0.5 % damage per hero level, capped at +15 %', () => {
  const hit = (relic, level) => {
    const sim = fresh(7);
    const h = sim.players[0];
    if (relic) sim.gainRelic(h, 'lada');
    sim.rnd = () => 0.99;   // no crit
    sim.enemies = [];
    const e = sim.spawn([h], 0, false);
    e.hp = e.maxHp = 1e6;
    h.level = level;
    sim.hurtEnemy(e, 100, h, true);
    return 1e6 - e.hp;
  };
  for (const [level, mul] of [[1, 1.005], [10, 1.05], [30, 1.15], [60, 1.15]]) {
    const want = hit(false, level) * mul;
    assert.ok(Math.abs(hit(true, level) - want) < 1e-6, `level ${level}: ${hit(true, level)} != ${want}`);
  }
});

// no gainRelic: the sure relic of the first mini-boss (1:30) comes out of the pool by itself
test('seed 46: a run draws Lada from the pool on its own', () => {
  const sim = fresh(46);
  const h = sim.players[0];
  for (let i = 1; i <= 20 * 90; i++) {
    h.hp = h.maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, h);
  }
  assert.deepEqual(h.relics, ['lada']);
});
