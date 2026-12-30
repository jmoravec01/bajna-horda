import test from 'node:test';
import assert from 'node:assert/strict';
import { achToastTexts } from '../public/js/resultstats.js';
import { ACHIEVEMENTS } from '../shared/data.js';

const name = (a) => a.cs;

test('one or two unlocks are named, unknown ids are dropped', () => {
  const [a, b] = ACHIEVEMENTS;
  assert.deepEqual(achToastTexts([a.id, 'nope', b.id], ACHIEVEMENTS, 'U', name), [`🏆 U: ${a.cs} · +${a.coins}`, `🏆 U: ${b.cs} · +${b.coins}`]);
  assert.deepEqual(achToastTexts([], ACHIEVEMENTS, 'U', name), []);
});

test('a first win that unlocks many shows one summary with the coin total', () => {
  const many = ACHIEVEMENTS.slice(0, 11);
  assert.deepEqual(achToastTexts(many.map((a) => a.id), ACHIEVEMENTS, 'U', name), [`🏆 U: 11× · +${many.reduce((s, a) => s + a.coins, 0)}`]);
});
