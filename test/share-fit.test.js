import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// on a landscape phone (780x437) the preview pushed Save and Close off the screen: the card is capped and only the image shrinks
test('share popup fits a short screen', () => {
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.sharebox \.card \{[^}]*max-height: 100%/);
  assert.match(css, /\.shareimg \{[^}]*min-height: 0;[^}]*object-fit: contain/);
});
