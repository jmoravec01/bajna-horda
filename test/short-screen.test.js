import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

test('short screens: tall sheets scroll from the top, landscape lays cards, pause and share sideways', () => {
  const css = read('style.css');
  assert.match(css, /\.sheet\.lvlup, \.sheet\.pausebox \{ justify-content: safe center; overflow-y: auto; touch-action: pan-y; \}/);
  assert.match(css, /@media \(max-height: 520px\) and \(orientation: landscape\) \{\s*\.lvlup \.lvpanel \{ flex-direction: row;/);
  assert.match(css, /\.lvlup\.mp \.lvpanel \{ max-width: clamp\(540px/);   // co-op: thumb room beside the sheet
  assert.match(css, /\.sharebox \.shareimg \{ grid-column: 1;/);
  assert.match(read('js/main.js'), /#app \.screen > \.top'\)/);   // toasts go under the top bar
  assert.doesNotMatch(read('js/game.js'), /vs current/);   // translated through vs_cur
});

test('short landscape: names whole, pause list keeps its row, result buttons and chest stay compact', () => {
  const css = read('style.css');
  assert.match(css, /\.lvlup button\.card \.ct b \{ overflow-wrap: anywhere; \}/);
  assert.match(css, /\.sheet\.pausebox:not\(\[hidden\]\) \{ grid-auto-rows: max-content;/);
  assert.match(css, /\.screen\.result \.acts \.btn\[data-act=next\] \{ flex: 1 1 140px;/);
  assert.match(css, /\.screen\.result \.card\.chest \{ flex-direction: row;/);
});

test('result tiles: the label style stays off the counted number; replay speed row sits under the pause button', () => {
  const css = read('style.css');
  assert.doesNotMatch(css, /\.rt span\b/);   // kills and coins are a span inside the <b>: a descendant rule shrank and greyed them
  assert.match(css, /\.rt > span \{ color: var\(--dim\)/);
  assert.match(css, /\.spds \{ position: absolute; top: 44px;/);   // pause ends 44px below the row top
});

test('level-up card names wrap on every screen, never cut with an ellipsis', () => {
  const css = read('style.css');
  const b = css.match(/^\.lvlup button\.card \.ct b \{[^}]*\}/m)[0];
  assert.doesNotMatch(b, /nowrap|ellipsis/);
  assert.match(css, /^\.lvlup button\.card \.ct \{ display: flex; flex-wrap: wrap;/m);
});
