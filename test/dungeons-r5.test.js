// Raid r5 Dažbogův kruh (Dec 2026 plan, after r4): data facts, its legendary and the boss move 'beam' (a sun-ray sweep).
// The sun-ray is pinned as a scene in test/parity-r5.test.js and server-rs (r5_tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUNGEONS, DUNGEON, BOSS_LORE, BOSS_MOVES, ARM, ARMS, LEGEND_OF } from '../shared/data.js';

test('r5 is the last raid, after r4, a team dungeon with four shrines and no field mechanic', () => {
  assert.equal(DUNGEONS.multi.at(-1).id, 'r5');
  assert.equal(DUNGEONS.multi[DUNGEONS.multi.indexOf(DUNGEON.r4) + 1].id, 'r5');
  const d = DUNGEON.r5;
  assert.equal(d.mode, 'multi'); assert.equal(d.raid, true); assert.equal(d.shrines, 4);
  assert.equal(d.mech, undefined, 'the new thing is the boss move, not a field mechanic');
  assert.ok(d.cs && d.en, 'names');
  assert.ok(BOSS_LORE.r5.cs && BOSS_LORE.r5.en, 'lore');
});

test('r5 tune (balance, Dec 2026): diff 2.5, hit 1.7, spawn cap x0.5 (Rust test r5_tuned_numbers_match_js)', () => {
  assert.equal(DUNGEON.r5.diff, 2.5);
  assert.equal(DUNGEON.r5.hit, 1.7);
  assert.equal(DUNGEON.r5.cap, 0.5);
});

test('the spawn-cap knob: default 1 (no change) on every other dungeon', () => {
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) if (d.id !== 'r5') assert.equal(d.cap ?? 1, 1, d.id);
});

test('r5 bosses: three Slavic names (none reused), three stages, stage 2 has the beam', () => {
  const d = DUNGEON.r5;
  assert.deepEqual(d.boss.names, ['Světozar', 'Velimír', 'Bolemír']);
  assert.equal(d.boss.moves.length, 3);
  assert.ok(d.boss.moves[1].some(([id]) => id === 'beam'), 'stage 2 sweeps the sun-ray');
  assert.equal(BOSS_MOVES.beam.len, 260);
  assert.equal(BOSS_MOVES.beam.w, 12);
  assert.equal(BOSS_MOVES.beam.om, 0.9);
});

test('r5 legendary: a pick of the seventh slot, stronger than the r4 whip, and the only one with that id', () => {
  assert.equal(LEGEND_OF.r5, 'pick7');
  assert.equal(ARM.pick7.legend, 'r5');
  assert.ok(ARM.pick7.dmg > ARM.whip7.dmg, 'above the r4 whip');
  assert.equal(new Set(ARMS.map((w) => w.id)).size, ARMS.length);
  assert.equal(ARMS.filter((w) => w.legend).length, 34);
});
