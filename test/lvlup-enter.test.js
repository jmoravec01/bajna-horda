// level-up sheet entrance: the CSS keyframes exist, every card gets its --i index, and the in-game reduce flag
// and the OS reduced-motion rule both switch the entrance off. Source-level checks (no browser in node).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const game = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');

test('keyframes for the panel step-up and the card flip-in exist', () => {
  assert.match(css, /@keyframes lvpanel-in \{/);
  assert.match(css, /@keyframes lvcard-in \{/);
});

test('the card entrance is delayed by the card index (--i), 60 ms apart', () => {
  assert.match(css, /animation-delay: calc\(var\(--i, 0\) \* 60ms \+ 120ms\)/);
  assert.match(game, /style="--i:\$\{i\}/, 'each level-up card carries its index as --i');
});

test('the entrance is off for in-game reduce (class still) and for the OS reduce rule', () => {
  assert.match(css, /\.lvlup:not\(\[hidden\]\):not\(\.still\) button\.card \{ animation: lvcard-in/);
  assert.match(game, /box\.classList\.toggle\('still', !!prefs\.reduce\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ animation-duration: \.01ms/);
});

test('evolution tint still reaches the card when present', () => {
  assert.match(game, /--evo-tint:\$\{evoTint\}/);
});
