// Rarášek, the 28th relic: every fifth hit the hero lands deals double damage (a counter, no rnd, quiet hits do not count).
// Rust twins: server-rs/src/sim.rs (rarasek_*). The same seed with and without the relic draws the same crit rolls,
// so the hits are compared one by one: only the fifth, tenth, ... hit differs, and only by the doubling.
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
  return { out, counter: h.relHits };
};

test('the relic is in the pool as the 28th, with its glyph and colour', () => {
  assert.equal(RELICS[27].id, 'rarasek');
  assert.equal(RELICS[27].g, '✦');
});

test('every fifth hit the hero lands deals double, the others the same as without the relic', () => {
  const plain = run(null, 12).out;
  const with_ = run('rarasek', 12);
  for (let i = 0; i < 12; i++) {
    const want = (i + 1) % 5 === 0 ? plain[i] * 2 : plain[i];
    assert.ok(Math.abs(with_.out[i] - want) < 1e-9, `hit ${i + 1}: ${with_.out[i]} vs ${want}`);
  }
  assert.equal(with_.counter, 12);
});

test('quiet hits (a team mate, a passing effect) do not count towards the fifth', () => {
  const plain = run(null, 9, 4).out;
  const with_ = run('rarasek', 9, 4);   // four quiet hits, then loud ones: the fifth loud hit (index 8) is the doubled one
  for (let i = 0; i < 9; i++) {
    const want = i === 8 ? plain[i] * 2 : plain[i];
    assert.ok(Math.abs(with_.out[i] - want) < 1e-9, `hit ${i + 1}: ${with_.out[i]} vs ${want}`);
  }
  assert.equal(with_.counter, 5);
});

test('without the relic no counter moves', () => {
  assert.equal(run(null, 10).counter, 0);
});
