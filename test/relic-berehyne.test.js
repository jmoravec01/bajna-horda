// Berehyně, the 43rd relic: -20 % damage taken while the hero's hp is under 35 %, judged before the hit (no rnd).
// Rust twin: server-rs/src/sim.rs (berehyne_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 43rd', () => assert.equal(RELICS[42].id, 'berehyne'));

const hit = (relic, share) => {
  const sim = fresh(7), h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  h.inv = 0; h.hp = h.maxHp * share;
  const was = h.hp;
  sim.hurtPlayer(h, 5, h.x - 10, h.y);
  return was - h.hp;
};

test('a fifth less under 35 % hp, nothing at 35 % or above', () => {
  assert.ok(hit(null, 0.34) > 0);
  assert.ok(Math.abs(hit('berehyne', 0.34) - hit(null, 0.34) * 0.8) < 1e-9);
  assert.equal(hit('berehyne', 0.35), hit(null, 0.35));
  assert.equal(hit('berehyne', 1), hit(null, 1));
});
