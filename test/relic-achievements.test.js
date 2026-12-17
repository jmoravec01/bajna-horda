import test from 'node:test';
import assert from 'node:assert/strict';

import { ACHIEVEMENTS, RELICS } from '../shared/data.js';
import { newProfile } from '../shared/meta.js';
import { achStats, checkAchievements, recordRelics } from '../shared/achievements.js';

const RELIC_IDS = ['relic_1', 'relic_5', 'relic_all', 'relic_wear3', 'relic_clear3'];

test('five relic achievements, each with cs and en text, and the full pool of 16 relics', () => {
  assert.equal(RELICS.length, 16);
  for (const id of RELIC_IDS) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, id);
    assert.ok(a.cs && a.en && a.cs_d && a.en_d, id);
    assert.ok(a.coins > 0, id);
  }
  assert.equal(ACHIEVEMENTS.find((x) => x.id === 'relic_all').need.relics, RELICS.length);
});

// the same sequence as the Rust test relic_counters_and_achievements_match_the_js_recordrelics (parity)
test('relic counters: distinct finds, 3 worn at the end, 3 worn on a clear; achievements granted from them', () => {
  const p = newProfile();
  recordRelics(p, ['ember'], false);
  recordRelics(p, ['ember', 'swift', 'bulwark'], true);
  recordRelics(p, ['swift'], true);
  assert.equal(p.stats.relics.length, 3);
  assert.equal(p.stats.relic3, 1);
  assert.equal(p.stats.relic3clear, 1);
  const st = achStats(p);
  assert.equal(st.relics, 3); assert.equal(st.relic3, 1); assert.equal(st.relic3clear, 1);
  const got = checkAchievements(p);
  assert.ok(got.includes('relic_1') && got.includes('relic_wear3') && got.includes('relic_clear3'));
  assert.ok(!got.includes('relic_5') && !got.includes('relic_all'));
  assert.equal(p.coins, 30 + 150 + 200);
});

test('a run with fewer than 3 relics, or a loss while wearing 3, does not count as relic3clear', () => {
  const p = newProfile();
  recordRelics(p, ['ember', 'swift'], true);
  recordRelics(p, ['ember', 'swift', 'bulwark'], false);
  assert.equal(p.stats.relic3, 1);
  assert.equal(p.stats.relic3clear, 0);
  assert.equal(p.stats.relics.length, 3);
});
