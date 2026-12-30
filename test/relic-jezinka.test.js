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

// loss of hp + shield per hit; hitters[i] says which hero lands hit i
const coop = (relic, shield, hitters) => {
  const hero = (id) => ({ ...newChar(id, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero(1), hero(2)] });
  if (relic) for (const h of sim.players) sim.gainRelic(h, relic);
  sim.enemies = [];
  const e = sim.spawn(sim.players, 0, false);
  Object.assign(e, { x: sim.players[0].x + 30, y: sim.players[0].y, hp: 1e6, maxHp: 1e6, shield, spd: 0 });
  return hitters.map((i) => { const was = e.hp + e.shield; sim.hurtEnemy(e, 10, sim.players[i], false); return was - e.hp - e.shield; });
};
const factors = (shield, hitters, want) => {
  const plain = coop(null, shield, hitters), with_ = coop('jezinka', shield, hitters);
  plain.forEach((d, i) => assert.ok(Math.abs(with_[i] - d * want[i]) < 1e-9, `shield ${shield}, hit ${i + 1}: ${with_[i]} vs ${d}`));
  return plain;
};

test('both heroes holding it: one bonus per unhurt monster, it does not stack', () => {
  factors(0, [0, 1, 0, 1], [1.25, 1, 1, 1]);
  factors(0, [1, 0, 1, 0], [1.25, 1, 1, 1]);
});

test('an elite shield keeps the monster unhurt: the bonus applies until hp drops', () => {
  const [a, b] = factors(1000, [0, 1, 0, 1], [1.25, 1.25, 1.25, 1.25]);   // the shield holds all four
  factors(1.25 * a + 0.5 * b, [0, 1, 0, 1], [1.25, 1.25, 1, 1]);        // the second hit breaks it and reaches hp
});
