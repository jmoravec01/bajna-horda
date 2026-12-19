// D3 particle quality (client only): 'full' keeps today's count, 'less' halves it, 'off' draws no square particles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARTS, partCount, burst, prefs, loadPrefs } from '../public/js/fx.js';

test('partCount: full keeps the count, less halves it (at least 1), off is 0', () => {
  assert.deepEqual(PARTS, ['full', 'less', 'off']);
  assert.equal(partCount(8, 'full'), 8);
  assert.equal(partCount(8, 'less'), 4);
  assert.equal(partCount(28, 'less'), 14);
  assert.equal(partCount(3, 'less'), 2);
  assert.equal(partCount(1, 'less'), 1, 'never below one particle');
  assert.equal(partCount(8, 'off'), 0);
});

test('loadPrefs accepts only the three particle values, anything else keeps the default', () => {
  assert.equal(loadPrefs({ part: 'less' }).part, 'less');
  assert.equal(loadPrefs({ part: 'off' }).part, 'off');
  assert.equal(loadPrefs({ part: 'full' }).part, 'full');
  assert.equal('part' in loadPrefs({ part: 'loud' }), false);
  assert.equal('part' in loadPrefs({ part: 3 }), false);
  assert.equal('part' in loadPrefs({}), false);
  assert.equal(prefs.part, 'full', 'the default is today\'s behaviour');
});

test('burst pushes particles according to the setting and keeps the 200 cap', () => {
  const saved = prefs.part;
  try {
    const count = (list) => list.filter((f) => f.k === 'p').length;
    prefs.part = 'full';
    const a = []; burst(a, 0, 0, { n: 8 });
    assert.equal(count(a), 8);
    prefs.part = 'less';
    const b = []; burst(b, 0, 0, { n: 8 });
    assert.equal(count(b), 4);
    prefs.part = 'off';
    const c = []; burst(c, 0, 0, { n: 8 });
    assert.equal(count(c), 0);
    prefs.part = 'full';
    const d = []; for (let i = 0; i < 40; i++) burst(d, 0, 0, { n: 8 });
    assert.equal(count(d), 200, 'cap still holds at full');
  } finally {
    prefs.part = saved;
  }
});
