// Permonik, the 30th relic: every 20 s the xp gems and coins within 160 px fly to the hero (no rnd). Rust twin: permonik_* in server-rs/src/sim.rs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (relic = 'permonik') => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  if (relic) sim.gainRelic(sim.players[0], relic);
  sim.enemies = []; sim.picks = [];
  return sim;
};
const gem = (sim, dx, tier = 1) => { const p = sim.players[0]; const g = { id: 9000 + dx + tier, tier, x: p.x + dx, y: p.y, v: 1, mag: false }; sim.picks.push(g); return g; };
const run = (sim, n) => { let c = 0; for (let i = 0; i < n; i++) { sim.enemies = []; sim.players[0].hp = sim.players[0].maxHp; sim.step(); c += sim.ev.filter((v) => v[0] === 'r' && v[3] === 160).length; } return c; };

test('the relic is in the pool as the 30th', () => assert.equal(RELICS[29].id, 'permonik'));

test('after 20 s the gems and coins within 160 px are pulled; a heart and a far gem stay', () => {
  const sim = fresh(), near = gem(sim, 120), far = gem(sim, 220), heart = gem(sim, -100, 4);
  assert.equal(run(sim, 399), 0); assert.equal(near.mag, false);
  assert.equal(run(sim, 1), 1); assert.equal(near.mag, true);
  assert.equal(far.mag, false); assert.equal(heart.mag, false);
});

test('with nothing to pull he waits, then knocks at once and rests 20 s', () => {
  const sim = fresh();
  assert.equal(run(sim, 500), 0);
  gem(sim, 120); assert.equal(run(sim, 1), 1);
  gem(sim, -120); assert.equal(run(sim, 399), 0); assert.equal(run(sim, 1), 1);
});

test('without the relic nothing is pulled', () => {
  const sim = fresh(null), g = gem(sim, 120);
  assert.equal(run(sim, 500), 0); assert.equal(g.mag, false);
});
