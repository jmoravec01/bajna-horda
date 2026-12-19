// Boss-death hitstop (public/js/hitstop.js, wired in game.js): the picture holds for HITSTOP_MS after a boss dies.
// Client only; the sim is not touched. Reduced motion turns it off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { HITSTOP_MS, hitStopHeld } = await import('../public/js/hitstop.js');

test('hold window is HITSTOP_MS long from the boss death', () => {
  const at = 1000;
  assert.equal(HITSTOP_MS, 90);
  assert.equal(hitStopHeld(at + 1, at), true);
  assert.equal(hitStopHeld(at + HITSTOP_MS - 1, at), true);
  assert.equal(hitStopHeld(at + HITSTOP_MS, at), false);
  assert.equal(hitStopHeld(at + 500, at), false);
});

test('the death frame itself is drawn: a frame stamped before the death is not held', () => {
  assert.equal(hitStopHeld(999.5, 1000), false);
  assert.equal(hitStopHeld(1000, 1000), true);
});

test('no death yet, or reduced motion: never held', () => {
  assert.equal(hitStopHeld(50, undefined), false);
  assert.equal(hitStopHeld(50, 0), false);
  assert.equal(hitStopHeld(1001, 1000, true), false);
});

test('wiring: game.js stamps the boss death and gates the redraw', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ hitStopHeld \} from '\.\/hitstop\.js'/);
  assert.match(src, /this\.hitStopAt = performance\.now\(\)/);
  const death = src.indexOf('this.hitStopAt = performance.now()');
  assert.ok(death > src.indexOf("case 'd'") && death < src.indexOf("case 'B'"), 'stamp sits in the boss-death case');
  assert.match(src, /if \(!hitStopHeld\(now, this\.hitStopAt, prefs\.reduce\)\) render\(this\.ctx/);
});
