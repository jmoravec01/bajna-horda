// Jezinka, the 29th relic: +25 % damage to a monster at full hp (no rnd). Rust twin: jezinka_* in server-rs/src/sim.rs.
// The same seed with and without the relic draws the same crit rolls, so the hits are compared one by one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const run = (relic) => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  const h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = [];
  const e = sim.spawn([h], 0, false);
  Object.assign(e, { x: h.x + 30, y: h.y, hp: 1e6, maxHp: 1e6, spd: 0 });
  return [0, 1, 2, 3].map(() => { const was = e.hp; sim.hurtEnemy(e, 10, h, false); return was - e.hp; });
};

test('the relic is in the pool as the 29th', () => {
  assert.equal(RELICS[28].id, 'jezinka');
  assert.equal(RELICS[28].g, '◑');
});

test('only the hit on an unhurt monster is a quarter stronger', () => {
  const plain = run(null), with_ = run('jezinka');
  plain.forEach((d, i) => assert.ok(Math.abs(with_[i] - (i ? d : d * 1.25)) < 1e-9, `hit ${i + 1}: ${with_[i]} vs ${d}`));
});
