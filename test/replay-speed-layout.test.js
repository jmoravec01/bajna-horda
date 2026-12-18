import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// the replay speed row (game.js mountSpeed) must leave the crowded phone top row: on widths up to 700 px it is
// absolutely placed under the top row, with its own buttons. Measured on prod at 360x640 (timer covered 1x).
const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

test('phone: replay speed row is placed out of the top row', () => {
  const m = css.match(/@media \(max-width: 700px\) \{([\s\S]*?)\n\}/);
  assert.ok(m, 'a max-width 700px block exists');
  assert.match(m[1], /\.spds \{[^}]*position: absolute/);
  assert.match(m[1], /\.spdbtn \{[^}]*min-width: \d+px/);
});

test('desktop: speed row keeps the flex layout in the top row', () => {
  assert.match(css, /\.spds \{ display: flex; gap: 4px; \}/);
});
