// A5 passive batch 2: Plášť (+3 % dodge chance per level) and Jitr (+4 % crit chance per level).
// The Rust twin is `plast_and_jitr_match_js` in server-rs/src/sim.rs. The dodge count is pinned in both:
// same seed, same draw order (one rnd per hit only when the dodge chance is non-zero), same count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { PASSIVES, PASSIVE } from '../shared/data.js';

const mk = (seed = 3) => new Sim({ seed, dungeonId: 's1', players: [{ name: 'a', cls: 'bohatyr', level: 1, equip: { armor: 1, ring: 1, boots: 1 }, arms: {}, held: 'club1' }] });

// hits 500 times on a fresh hero, resetting the invulnerability each time; a dodged hit leaves dmgTaken unchanged
const dodgesOf = (lvl) => {
  const s = mk(), p = s.players[0];
  if (lvl) p.passives.plast = lvl;
  let n = 0;
  for (let i = 0; i < 500; i++) {
    p.inv = 0; p.hp = p.maxHp;
    const before = p.dmgTaken;
    s.hurtPlayer(p, 1, p.x, p.y);
    if (p.dmgTaken === before) n++;
  }
  return n;
};

test('plast and jitr are in the pool with cs and en names', () => {
  for (const id of ['plast', 'jitr']) {
    const p = PASSIVE[id];
    assert.ok(p, `${id} exists`);
    assert.ok(p.cs && p.en && p.d_cs && p.d_en, `${id} has names and descriptions`);
  }
  assert.equal(PASSIVES.length, 10);
});

test('plast: no levels, no dodge rolls; each level adds 3 % dodge, and a dodged hit deals no damage', () => {
  assert.equal(dodgesOf(0), 0, 'bohatyr has no dodge of its own');
  assert.equal(dodgesOf(3), 47, 'seed 3, 3 levels: 47 of 500 hits dodged (pinned, Rust twin pins the same)');
});

test('jitr: each level adds 4 % to the crit chance of a hero', () => {
  const s = mk(), p = s.players[0];
  assert.ok(Math.abs(s.critChance(p) - 0.05) < 1e-12, 'base 5 %');
  p.passives.jitr = 2;
  assert.ok(Math.abs(s.critChance(p) - 0.13) < 1e-12, '2 levels: 13 %');
});
