// Buttons: one colour/pressed/focus block in style.css (the BUTTON CANON), so no later rule re-colours a variant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const canonAt = css.indexOf('BUTTON CANON');

test('button canon block exists once', () => {
  assert.ok(canonAt > 0, 'missing BUTTON CANON comment');
  assert.equal(css.split('BUTTON CANON').length - 1, 1);
});

test('primary is gold, secondary blue, danger red, go (play) is primary too', () => {
  const body = css.slice(canonAt);
  assert.match(body, /\.btn \{[^}]*--acc: var\(--gold\)/);
  assert.match(body, /\.btn\.alt \{ --acc: var\(--blue\); \}/);
  assert.match(body, /\.btn\.danger \{ --acc: var\(--red\); \}/);
  assert.match(body, /\.btn\.go, \.btn\.gold \{ --acc: var\(--gold\); \}/);
});

test('one pressed state and one focus ring, after every other .btn colour rule', () => {
  const pressed = [...css.matchAll(/\.btn:active[^{]*\{/g)].map((m) => m.index);
  assert.equal(pressed.length, 1, 'exactly one :active rule for .btn');
  assert.ok(pressed[0] > canonAt, 'pressed state lives in the canon block');
  const focus = [...css.matchAll(/\.btn:focus-visible[^{]*\{/g)].map((m) => m.index);
  assert.ok(focus.some((i) => i > canonAt), 'focus ring rule in canon');
});

test('no colour rule for a .btn variant outside the canon', () => {
  const before = css.slice(0, canonAt);
  assert.doesNotMatch(before, /\.btn(\.(alt|go|danger|ghost|gold|locked))?(:[a-z-]+)? \{[^}]*background: var\(--(green|red|blue)\)/);
});
