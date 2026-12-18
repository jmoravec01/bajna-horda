import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shotName } from '../public/js/shot.js';

test('shot name: horda-<dun>-YYYYMMDD-HHMMSS.png in local time', () => {
  assert.equal(shotName('s1', new Date(2026, 11, 18, 9, 5, 7)), 'horda-s1-20261218-090507.png');
  assert.equal(shotName('r4', new Date(2027, 0, 1, 23, 59, 59)), 'horda-r4-20270101-235959.png');
});

test('shot name: the dungeon id is cut to letters, digits, _ and -', () => {
  const d = new Date(2026, 11, 18, 9, 5, 7);
  assert.equal(shotName('../../etc/s1', d), 'horda-etcs1-20261218-090507.png');
  assert.equal(shotName('a b;c', d), 'horda-abc-20261218-090507.png');
  assert.equal(shotName('', d), 'horda-run-20261218-090507.png');
  assert.equal(shotName(undefined, d), 'horda-run-20261218-090507.png');
});
