// co-op result card: each row shows the player's hero portrait; the team entries carry the class from the run's players.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

test('co-op end: team entries take the class from the run players (same id as the name)', () => {
  assert.match(main, /const p = run\?\.players\?\.find\(\(x\) => x\.id === q\.id\); return \{ \.\.\.q, name: p\?\.name \|\| '#' \+ q\.id, cls: p\?\.cls \|\| '', skin: /);
});

test('co-op result row: portrait before the name, only for a known class', () => {
  assert.ok(main.includes('<span class="who">${q.cls && CLASS[q.cls] ? heroCv(q.cls, 1, null, q.skin || \'\') : \'\'}'), 'portrait is the first child of the name cell');
});

test('co-op result: portrait sits inline with the name', () => {
  assert.match(css, /\.teamres \.tr \.who canvas\.hero \{ display: inline-block; margin: 0 4px 0 0; vertical-align: middle; \}/);
});
