import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProfile, createChar, applyRun } from '../shared/meta.js';

test('the profile keeps the fastest clear per dungeon, failed runs do not count, old saves without `best` work', () => {
  const p = newProfile(); createChar(p, 'Kuba', 'perun', 1);
  const run = (timeSec, cleared) => applyRun(p, 1, { dungeonId: 's1', kills: 10, coinsPicked: 0, timeSec, cleared });
  run(250, true); run(280, true); run(100, false);
  assert.equal(p.best.s1, 250);
  run(240.5, true);
  assert.equal(p.best.s1, 240);
  delete p.best;
  run(200, true);
  assert.equal(p.best.s1, 200);
});
