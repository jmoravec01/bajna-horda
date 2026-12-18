// Corner minimap on a wide window: it must sit below the top row (pause button, replay speed row),
// not over its bottom edge. The top row runs from top 14 px, 44 px tall, so the minimap starts at 66 px at the earliest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

test('minimap: on a wide window it starts below the top row (pause button bottom is at 58 px)', () => {
  const desk = css.slice(css.indexOf('@media (min-width: 701px) and (not (pointer: coarse))'));
  const m = desk.match(/\.mm \{ top: (\d+)px; right: 14px; \}/);
  assert.ok(m, 'desktop minimap rule exists');
  assert.ok(Number(m[1]) >= 66, `minimap top ${m[1]} px overlaps the top row (14 + 44 = 58 px)`);
});
