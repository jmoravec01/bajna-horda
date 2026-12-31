// Vesna, the 31st relic: every tenth hit the hero lands deals triple damage (a counter, no rnd, quiet hits do not count).
// Rust twins: server-rs/src/sim.rs (vesna_*). The same seed with and without the relic draws the same crit rolls,
// so the hits are compared one by one: only the tenth, twentieth, ... hit differs, and only by the tripling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const hero = (sim) => sim.players[0];
const fresh = (relic) => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  if (relic) sim.gainRelic(hero(sim), relic);
  return sim;
};
// `hits` hits of 10 on one tough plain monster; quietFirst hits are quiet (no crit roll, no counter); returns the hp each hit took
const run = (relic, hits, quietFirst = 0) => {
  const sim = fresh(relic);
  const h = hero(sim);
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + 30, y: h.y, hp: 1e6, maxHp: 1e6, spd: 0 });
  const out = [];
  for (let i = 0; i < hits; i++) {
    const was = e.hp;
    sim.hurtEnemy(e, 10, h, i < quietFirst);
    out.push(was - e.hp);
  }
  return { out, counter: h.vesHits };
};

test('the relic is in the pool as the 31st, with its glyph and colour', () => {
  assert.equal(RELICS[30].id, 'vesna');
  assert.equal(RELICS[30].g, '✺');
});

test('every tenth hit deals triple, the others the same as without the relic', () => {
  const plain = run(null, 20).out;
  const with_ = run('vesna', 20);
  for (let i = 0; i < 20; i++) {
    const want = (i + 1) % 10 === 0 ? plain[i] * 3 : plain[i];
    assert.ok(Math.abs(with_.out[i] - want) < 1e-9, `hit ${i + 1}: ${with_.out[i]} vs ${want}`);
  }
  assert.equal(with_.counter, 20);
});

test('quiet hits do not count towards the tenth', () => {
  const plain = run(null, 15, 5).out;
  const with_ = run('vesna', 15, 5);   // five quiet hits, then loud ones: the tenth loud hit (index 14) is the tripled one
  for (let i = 0; i < 15; i++) {
    const want = i === 14 ? plain[i] * 3 : plain[i];
    assert.ok(Math.abs(with_.out[i] - want) < 1e-9, `hit ${i + 1}: ${with_.out[i]} vs ${want}`);
  }
  assert.equal(with_.counter, 10);
});

test('without the relic no counter moves', () => {
  assert.equal(run(null, 10).counter, 0);
});
