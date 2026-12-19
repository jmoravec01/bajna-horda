// Replay/spectate speed buttons carry an accessible name (screen readers), and the key exists in every language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');

test('speed buttons have an aria-label built from spd_label', () => {
  const m = src.match(/<button class=\\?"icon-btn spdbtn[^`]*`/);
  assert.ok(m, 'speed button template not found');
  assert.match(m[0], /aria-label="\$\{t\('spd_label'\)\} \$\{s\}×"/, m[0]);
});

// t() falls back to cs, so check the dictionary source: one spd_label per language block
test('spd_label exists in all six language dictionaries', () => {
  const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  const blocks = i18n.split(/\n  (?=[a-z]{2}: \{\n)/).slice(1);
  assert.equal(blocks.length, 6, `expected 6 language blocks, found ${blocks.length}`);
  for (const b of blocks) assert.match(b, /\n    spd_label: '[^']+',/, b.slice(0, 10));
});
