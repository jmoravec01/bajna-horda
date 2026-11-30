import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCurses, curseMods, curseBonus, runReward } from '../shared/meta.js';

test('curses: unknown and duplicate ids are dropped, mods multiply, bonus adds', () => {
  assert.deepEqual(cleanCurses(['hp', 'hp', 'nope', 7, 'spawn']), ['hp', 'spawn']);
  assert.deepEqual(cleanCurses('hp'), []);
  assert.deepEqual(curseMods(['hp', 'spawn']), { hp: 1.5, dmg: 1, spd: 1, spawn: 1.5, endless: false });
  assert.ok(Math.abs(curseBonus(['hp', 'spawn']) - 0.45) < 1e-9);
});

test('curses raise the coins of a run but not the xp', () => {
  const r = { timeSec: 60, kills: 10, coinsPicked: 100, cleared: true, dungeonId: 's1' };
  const a = runReward(r), b = runReward({ ...r, curses: ['hp', 'dmg'] });
  assert.equal(b.xp, a.xp);
  assert.ok(b.coins > a.coins);
});
