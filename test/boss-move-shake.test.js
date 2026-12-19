// boss move screen shake presets (client only): heavy moves shake, the rest stay calm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { bossMoveShake } = await import('../public/js/boss-warn.js');
const MOVES = [...new Set([...readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8').matchAll(/\bbm_(\w+):/g)].map((m) => m[1]))];

test('heavy moves shake with a size and a duration', () => {
  for (const m of ['slam', 'toll', 'leap', 'charge']) {
    const s = bossMoveShake(m);
    assert.ok(Array.isArray(s), m);
    assert.ok(s[0] > 0 && s[0] <= 7, `${m} px`);
    assert.ok(s[1] >= 200 && s[1] <= 1600, `${m} ms`);
  }
});

test('the other moves and empty input do not shake', () => {
  for (const m of MOVES.filter((x) => !['slam', 'toll', 'leap', 'charge'].includes(x))) assert.equal(bossMoveShake(m), null, m);
  assert.equal(bossMoveShake(''), null);
  assert.equal(bossMoveShake(undefined), null);
  assert.equal(bossMoveShake('constructor'), null);
});

test('every shaken move is a real telegraph key and returns a copy', () => {
  for (const m of ['slam', 'toll', 'leap', 'charge']) assert.ok(MOVES.includes(m), m);
  const a = bossMoveShake('slam'); a[0] = 99;
  assert.notEqual(bossMoveShake('slam')[0], 99);
});

test('game.js wires the shake to the telegraph start', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  assert.match(src, /bossMoveShake\(m\.bm\)/);
  assert.match(src, /if \(sub\) \{ const bs = bossMoveShake/);
});
