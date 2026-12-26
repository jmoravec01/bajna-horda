// The hint for a fallen hero is shown once per fall: a toast restarted on every snapshot never fades in and wipes the others.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the revive hint is toasted only when the hero falls', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  const lines = src.split('\n'), i = lines.findIndex((l) => l.includes("this.toast(t('revive'))"));
  const step = new Function('m', 'snap', 't', lines[i] + '\n' + lines[i + 1]);
  const seen = [], run = { toast: (s) => seen.push(s) };
  for (const dead of [false, true, true, true, false, true, true]) step.call(run, { dead }, { p: [1, 2] }, (k) => k);
  assert.deepEqual(seen, ['revive', 'revive']);
});

test('the boss arrival shows the banner only: a toast with the same words was drawn over it in landscape', () => {
  const src = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf("case 'B':"), src.indexOf("case 'P':"));
  assert.match(block, /introFx\(/);
  assert.doesNotMatch(block, /this\.toast\(/);
});
