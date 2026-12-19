// HUD coin counter pop: the keyframes exist, the pop fires only when coins go up (not on the first paint),
// and the in-game reduce flag switches it off through the .still class on the top row. Source-level checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');

test('the bank-bump keyframes exist and are steps-based like the rest of the UI', () => {
  assert.match(css, /@keyframes bank-bump \{ 0% \{ transform: scale\(1\.35\); \} 100% \{ transform: none; \} \}/);
  assert.match(css, /\.toprow:not\(\.still\) \.bank\.bump \{ animation: bank-bump \.18s steps\(3\) both;/);
});

test('the pop fires only when coins rise, not on the first paint', () => {
  assert.match(game, /const coinsBefore = L\.bank;/);
  assert.match(game, /if \(coinsBefore !== undefined && m\.coins > coinsBefore\) \{/);
});

test('in-game reduce switches the pop off via the still class; the pop restarts on each gain', () => {
  assert.match(game, /row\?\.classList\.toggle\('still', !!prefs\.reduce\);/);
  assert.match(game, /bank\.classList\.remove\('bump'\); void bank\.offsetWidth; bank\.classList\.add\('bump'\);/);
});

test('the OS reduce rule still shortens every animation (global rule present)', () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ animation-duration: \.01ms/);
});
