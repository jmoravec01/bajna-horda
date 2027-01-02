// Hospodáříček, the 44th relic: each coin pile picked up heals 1 hp (no rnd).
// Rust twin: server-rs/src/sim.rs (hospodaricek_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { RELICS } from '../shared/data.js';
import { newChar } from '../shared/meta.js';

const fresh = (seed) => new Sim({ seed, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });

test('the relic is in the pool as the 44th', () => assert.equal(RELICS[43].id, 'hospodaricek'));

// one coin pile lies under the hero; how much hp one step gives him
const pick = (relic, hp) => {
  const sim = fresh(7), h = sim.players[0];
  if (relic) sim.gainRelic(h, relic);
  sim.enemies = []; sim.picks.length = 0;
  h.hp = hp(h); const was = h.hp, coins = h.coins;
  sim.drop(h.x, h.y, 3, 5);
  sim.step();
  assert.ok(h.coins > coins, 'the pile was picked up');
  return h.hp - was;
};

test('1 hp per coin pile, never over the maximum', () => {
  assert.ok(Math.abs(pick('hospodaricek', (h) => h.maxHp - 10) - pick(null, (h) => h.maxHp - 10) - 1) < 1e-9);
  assert.equal(pick('hospodaricek', (h) => h.maxHp), 0);
});
