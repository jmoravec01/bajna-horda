import test from 'node:test';
import assert from 'node:assert/strict';

import { dailySeed } from '../shared/meta.js';
test('the daily seed is the same as in the Rust server and differs per day and dungeon', () => {
  assert.equal(dailySeed('s1', 20000), 812280617);
  assert.equal(dailySeed('m5', 20432), 1510406567);
  assert.notEqual(dailySeed('s1', 20000), dailySeed('s1', 20001));
  assert.notEqual(dailySeed('s1', 20000), dailySeed('s2', 20000));
});
