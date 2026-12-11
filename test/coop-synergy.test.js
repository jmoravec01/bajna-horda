// Co-op synergy (shared/sim.js tankSynergy): a tank (armor below 1) with a healer (regen or healAura) alive within 80 px takes 90 % of the damage.
// The Rust twin is the test a_tank_with_a_healer_near_takes_ten_percent_less in server-rs/src/sim.rs (same numbers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { helpDue, HELP_HP, HELP_GAP_MS } from '../public/js/autohelp.js';

const hero = (id, cls) => ({ ...newChar(id, 'p' + id, cls), level: 30, equip: { armor: 7, ring: 7, boots: 7 }, arms: { sword4: 8 }, held: 'sword4' });

// the loss from one 10-damage hit on player 0, with the invulnerability window cleared first
function loss(sim) {
  const p = sim.players[0]; p.inv = 0; const hp = p.hp;
  sim.hurtPlayer(p, 10, p.x, p.y);
  return hp - p.hp;
}

test('synergy: a krakonos (tank) with a vědma (healer) within 80 px takes 10 % less on top of its armor', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's1', players: [hero(1, 'krakonos'), hero(2, 'vedma')] });
  const [tank, healer] = sim.players;
  tank.x = 0; tank.y = 0; healer.x = 50; healer.y = 0;
  assert.ok(Math.abs(loss(sim) - 10 * 0.85 * 0.9) < 1e-9, '10 * 0.85 * 0.9 with the healer at 50 px');
  assert.equal(sim.tankSynergy(tank), 0.9);
  healer.x = 90;                                                  // 90 px: out of range
  assert.ok(Math.abs(loss(sim) - 10 * 0.85) < 1e-9, 'out of range: armor only');
  assert.equal(sim.tankSynergy(tank), 1);
  healer.x = 50; healer.dead = true;                              // a dead healer gives nothing
  assert.ok(Math.abs(loss(sim) - 10 * 0.85) < 1e-9, 'a dead healer gives nothing');
});

test('synergy: only a tank gets it; a healer with no armor trait takes full damage next to another healer', () => {
  const sim = new Sim({ seed: 4, dungeonId: 's1', players: [hero(1, 'bohatyr'), hero(2, 'vedma')] });
  sim.players[0].x = 0; sim.players[0].y = 0; sim.players[1].x = 10; sim.players[1].y = 0;
  assert.equal(sim.tankSynergy(sim.players[0]), 1, 'bohatyr has no armor trait');
  assert.ok(Math.abs(loss(sim) - 10) < 1e-9);
});

test('auto help: below 25 % HP, at most once per 10 s, never when dead', () => {
  assert.equal(HELP_HP, 0.25); assert.equal(HELP_GAP_MS, 10000);
  assert.equal(helpDue(24, 100, 0, null, 0), true, 'first time under 25 %');
  assert.equal(helpDue(25, 100, 0, null, 0), false, 'exactly 25 % is not under');
  assert.equal(helpDue(10, 100, 1, null, 0), false, 'a dead player does not ping');
  assert.equal(helpDue(10, 100, 0, 1000, 10999), false, 'still inside the 10 s gap');
  assert.equal(helpDue(10, 100, 0, 1000, 11000), true, 'the gap is over');
  assert.equal(helpDue(10, 0, 0, null, 0), false, 'no max HP, no ping');
});
