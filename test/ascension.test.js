import test from 'node:test';
import assert from 'node:assert/strict';
import { newChar, newProfile, charStats, talentFx, ascPoints, ascendError, ascError, applyRun } from '../shared/meta.js';
import { ASCENSION, ASC, TALENTS, MAX_LEVEL, TALENT } from '../shared/data.js';

// the same numbers as the ascension tests in server-rs/src/meta.rs (parity)
const prof = (asc = 0, talents = {}) => ({ ...newProfile(), asc, talents, chars: [newChar(1, 'Kuba', 'perun')] });

test('ascension: only a hero at the max level can ascend; it drops to level 1 and the account gets one point', () => {
  const p = prof();
  assert.equal(ascendError(p, 1), 'locked');
  assert.equal(ascendError(p, 99), 'bad');
  p.chars[0].level = MAX_LEVEL - 1;
  assert.equal(ascendError(p, 1), 'locked');
  p.chars[0].level = MAX_LEVEL; p.chars[0].xp = 42;
  assert.equal(ascendError(p, 1), null);
  assert.equal(p.chars[0].level, 1); assert.equal(p.chars[0].xp, 0);
  assert.equal(p.asc, 1); assert.equal(ascPoints(p), 1);
});

test('ascension: keeps the name, the class, the weapons and the equipment', () => {
  const p = prof(0);
  p.chars[0].level = MAX_LEVEL; p.chars[0].equip = { armor: 4, ring: 3, boots: 2 }; p.chars[0].arms = { perun1: 5 }; p.chars[0].held = 'perun1';
  ascendError(p, 1);
  assert.equal(p.chars[0].name, 'Kuba'); assert.equal(p.chars[0].cls, 'perun');
  assert.deepEqual(p.chars[0].equip, { armor: 4, ring: 3, boots: 2 }); assert.deepEqual(p.chars[0].arms, { perun1: 5 });
});

test('ascension: a node costs one point per level, max 3, and is never bought with coins', () => {
  const p = prof(0); p.coins = 1000000;
  assert.equal(ascError(p, 'a_dmg'), 'nopts');
  assert.equal(ascError(p, 'p1'), 'bad');                      // a shrine node is not an ascension node
  assert.equal(ascError(p, '__proto__'), 'bad');
  p.asc = 4;
  for (let i = 0; i < 3; i++) assert.equal(ascError(p, 'a_dmg'), null);
  assert.equal(ascError(p, 'a_dmg'), 'max');
  assert.equal(ascPoints(p), 1);
  assert.equal(p.coins, 1000000);
  assert.equal(ascError(p, 'a_hp'), null); assert.equal(ascPoints(p), 0);
  assert.equal(ascError(p, 'a_xp'), 'nopts');
});

test('ascension: the six nodes, their effect and their caps', () => {
  assert.deepEqual(ASCENSION.map((n) => n.id), ['a_dmg', 'a_hp', 'a_spd', 'a_magnet', 'a_coin', 'a_xp']);
  assert.deepEqual(ASCENSION.map((n) => n.fx), ['dmg', 'hp', 'spd', 'magnet', 'coin', 'xp']);
  assert.ok(ASCENSION.every((n) => n.max === 3));
  assert.equal(TALENTS.length, 12);                            // the shrine list is unchanged
  assert.ok(!TALENTS.some((n) => ASC[n.id]));
  const f = talentFx({ a_dmg: 9, a_magnet: 2, a_xp: 1, p1: 1 });
  assert.ok(Math.abs(f.dmg - (0.09 + 0.03)) < 1e-9);          // a_dmg capped at 3 levels, p1 adds its own 3 %
  assert.ok(Math.abs(f.magnet - 0.20) < 1e-9);
  assert.ok(Math.abs(f.xp - 0.05) < 1e-9);
  assert.equal(talentFx({}).xp, 0);
});

test('ascension: the hp/dmg/speed/magnet/gold nodes reach the hero stats like shrine talents', () => {
  const base = charStats(newChar(1, 'Kuba', 'perun'), {}, '');
  const asc = charStats(newChar(1, 'Kuba', 'perun'), { a_hp: 3, a_spd: 3, a_coin: 3 }, '');
  assert.ok(Math.abs(asc.hp / base.hp - 1.09) < 1e-9);
  assert.ok(Math.abs(asc.spd / base.spd - 1.045) < 1e-9);
  assert.ok(Math.abs(asc.coin - 1.15) < 1e-9);
  assert.equal(asc.dmg, base.dmg);
  assert.equal(TALENT.p1.fx, 'dmg');
});

test('ascension: the xp node multiplies the hero xp of a finished run, nothing else', () => {
  const run = { dungeonId: 's1', timeSec: 200, kills: 50, coinsPicked: 40, cleared: true };
  const a = prof(), b = prof(3, { a_xp: 3 });
  const ra = applyRun(a, 1, run), rb = applyRun(b, 1, run);
  assert.equal(rb.xp, Math.floor(ra.xp * 1.15));
  assert.equal(rb.coins, ra.coins);
});

test('ascension: an old save without asc counts zero points', () => {
  const p = prof(); delete p.asc;
  assert.equal(ascPoints(p), 0);
  assert.equal(ascError(p, 'a_dmg'), 'nopts');
  assert.equal(newProfile().asc, 0);
});
