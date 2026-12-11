import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar, newProfile, charStats, talentCost, talentFx, talentError } from '../shared/meta.js';
import { TALENT, TALENTS } from '../shared/data.js';

// the same numbers as the talent tests in server-rs/src/meta.rs (parity)
const prof = (coins = 0, talents) => ({ ...newProfile(), coins, ...(talents ? { talents } : {}), chars: [newChar(1, 'Kuba', 'perun')] });

test('talents: cost is 150 * tier * level^2, 3 branches of 4 nodes', () => {
  assert.equal(talentCost(TALENT.p1, 1), 150);
  assert.equal(talentCost(TALENT.p2, 1), 300);
  assert.equal(talentCost(TALENT.s3, 3), 150 * 3 * 9);
  assert.equal(TALENTS.length, 12);
  for (const br of ['power', 'utility', 'survival']) assert.deepEqual(TALENTS.filter((n) => n.br === br).map((n) => n.tier), [1, 2, 3, 4]);
});

test('talents: a node needs the node before it in its branch, levels stop at max, poor is refused', () => {
  const p = prof(1000000);
  assert.equal(talentError(p, 'p2'), 'locked');
  assert.equal(talentError(p, 'nope'), 'bad');
  assert.equal(talentError(p, '__proto__'), 'bad');
  assert.equal(talentError(p, 'p1'), null); assert.equal(p.coins, 1000000 - 150);
  assert.equal(talentError(p, 'p1'), null); assert.equal(p.coins, 1000000 - 150 - 600);
  assert.equal(talentError(p, 'p1'), null);
  assert.equal(talentError(p, 'p1'), 'max'); assert.equal(p.talents.p1, 3);
  assert.equal(talentError(p, 'p2'), null);
  p.coins = 449;
  assert.equal(talentError(p, 'p2'), 'poor');             // level 2 costs 600
  assert.equal(talentError(p, 'p3'), 'poor');             // level 1 costs 450
  assert.equal(talentError(p, 'u2'), 'locked');           // utility starts with u1
  assert.equal(p.coins, 449); assert.equal(p.talents.p2, 1);
});

test('talents: effects are multipliers on the character stats (same numbers as Rust)', () => {
  const f = talentFx({ p1: 2, u1: 1, s2: 3, zz: 9 });
  assert.ok(Math.abs(f.dmg - 0.06) < 1e-12 && Math.abs(f.magnet - 0.15) < 1e-12 && Math.abs(f.hp - 0.12) < 1e-12);
  assert.deepEqual([f.cd, f.spd, f.reroll], [0, 0, 0]);
  assert.equal(talentFx({ u2: 2 }).reroll, 2);
  assert.equal(talentFx({ p1: 99 }).dmg, talentFx({ p1: 3 }).dmg, 'levels above max count as max');
  const c = newChar(1, 'Kuba', 'perun'), base = charStats(c, {}), t = charStats(c, { p1: 2, u1: 1, s2: 3 });
  assert.ok(Math.abs(t.dmg / base.dmg - 1.06) < 1e-9 && Math.abs(t.magnet / base.magnet - 1.15) < 1e-9 && Math.abs(t.hp / base.hp - 1.12) < 1e-9);
  assert.ok(Math.abs(charStats(c, { p2: 1 }).cd / base.cd - 0.98) < 1e-9);
  assert.deepEqual(charStats(c), base, 'no talents argument = no talents');
});

test('talents: an old profile without talents loads, and the first purchase creates the field', () => {
  const old = { coins: 500, chars: [newChar(1, 'Kuba', 'perun')], progress: { single: 1, multi: 1 }, best: {} };
  assert.deepEqual(talentFx(old.talents), talentFx({}));
  assert.equal(talentError(old, 'p1'), null);
  assert.deepEqual(old.talents, { p1: 1 }); assert.equal(old.coins, 350);
});

test('talents: a bought talent raises the run (a reroll talent gives an extra reroll)', () => {
  const c = { ...newChar(1, 'Kuba', 'perun'), talents: { u2: 1 } };
  assert.equal(new Sim({ seed: 3, dungeonId: 's1', players: [c] }).players[0].rr, 3);
  assert.equal(new Sim({ seed: 3, dungeonId: 's1', players: [newChar(1, 'Kuba', 'perun')] }).players[0].rr, 2);
});
