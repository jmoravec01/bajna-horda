import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

test('short screens: tall sheets scroll from the top, landscape lays cards, pause and share sideways', () => {
  const css = read('style.css');
  assert.match(css, /\.sheet\.lvlup, \.sheet\.pausebox \{ justify-content: safe center; overflow-y: auto; touch-action: pan-y; \}/);
  assert.match(css, /@media \(max-height: 420px\) and \(orientation: landscape\) \{\s*\.lvlup \.lvpanel \{ flex-direction: row;/);
  assert.match(css, /\.sharebox \.shareimg \{ grid-column: 1;/);
  assert.match(read('js/main.js'), /#app \.screen > \.top'\)/);   // toasts go under the top bar
  assert.doesNotMatch(read('js/game.js'), /vs current/);   // translated through vs_cur
});
