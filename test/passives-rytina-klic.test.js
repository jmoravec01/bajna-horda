// A5 passive batch 1: Rytina (-6 % damage taken per level) and Klíč (+8 % gold per level).
// The Rust twin is `rytina_and_klic_match_js` in server-rs/src/sim.rs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { PASSIVES, PASSIVE } from '../shared/data.js';

const mk = () => new Sim({ seed: 3, dungeonId: 's1', players: [{ name: 'a', cls: 'bohatyr', level: 1, equip: { armor: 1, ring: 1, boots: 1 }, arms: {}, held: 'club1' }] });

test('the two new passives are in the pool with cs and en names', () => {
  for (const id of ['rytina', 'klic']) {
    const p = PASSIVE[id];
    assert.ok(p, `${id} exists`);
    assert.ok(p.cs && p.en && p.d_cs && p.d_en, `${id} has names and descriptions`);
  }
  assert.ok(PASSIVES.length >= 8, 'the pool keeps the eight passives of the first two batches');
});

test('rytina: each level takes 6 % off the damage a hero takes', () => {
  const base = mk(), p0 = base.players[0];
  p0.inv = 0; p0.hp = p0.maxHp; base.hurtPlayer(p0, 10, p0.x, p0.y);
  const taken0 = p0.dmgTaken;
  const s = mk(), p = s.players[0];
  p.passives.rytina = 3;
  p.inv = 0; p.hp = p.maxHp; s.hurtPlayer(p, 10, p.x, p.y);
  assert.ok(Math.abs(p.dmgTaken - taken0 * (1 - 0.18)) < 1e-9, `3 levels: ${p.dmgTaken} vs ${taken0 * 0.82}`);
});

test('klic: each level adds 8 % gold from a coin pickup', () => {
  const coin = { id: 7, tier: 3, x: 0, y: 0, v: 10, mag: false };
  const a = mk(), pa = a.players[0];
  a.take(pa, { ...coin, x: pa.x, y: pa.y }, [pa]);
  const gold0 = pa.coins;
  const b = mk(), pb = b.players[0];
  pb.passives.klic = 2;
  b.take(pb, { ...coin, x: pb.x, y: pb.y }, [pb]);
  assert.ok(gold0 > 0, 'a coin gives gold');
  assert.ok(Math.abs(pb.coins - gold0 * 1.16) < 1e-9, `2 levels: ${pb.coins} vs ${gold0 * 1.16}`);
});
