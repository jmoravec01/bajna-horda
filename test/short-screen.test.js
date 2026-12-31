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


// measured in headless Chromium: 360x640 covered 65-76 % before, 26-28 % after the top dock
test('co-op on small phones: portrait docks the offer to the top, short landscape to the right of the hero, solo is untouched', () => {
  const css = read('style.css');
  const at = css.indexOf('/* co-op on small portrait phones');
  const block = css.slice(at, css.indexOf('/* pause:', at));
  assert.ok(at > css.indexOf('.lvlup.mp .lvpanel { max-width: clamp(540px'), 'must come after the landscape rule it overrides');
  const [portrait, land] = block.split('/* co-op on short landscape phones');
  assert.match(portrait, /@media \(max-width: 500px\) and \(orientation: portrait\) \{/);
  assert.match(portrait, /\.sheet\.lvlup\.mp \{ justify-content: flex-start;/);   // out of the hero's and the thumb's way
  assert.match(portrait, /\.lvlup\.mp \.lvpanel \{ flex-direction: row;/);
  // 568x320 and 780x437: a top or centred panel hid the HP bar; the column starts right of the hero and leaves the left thumb free
  assert.match(land, /@media \(max-height: 520px\) and \(orientation: landscape\) \{/);
  assert.match(land, /\.sheet\.lvlup\.mp \{ align-items: flex-end;/);
  assert.match(land, /\.lvlup\.mp \.lvpanel \{ flex-direction: column;[^}]*width: calc\(50vw - 32px\);/);
  // E217: the offer covered pause and ping (568x320, 360x640): they move aside only while a co-op offer is open
  const open = '\\.hud:has\\(~ \\.lvlup\\.mp:not\\(\\[hidden\\]\\)\\) ';
  assert.match(portrait, new RegExp(open + '\\.pbtn \\{ position: fixed;[^}]*top: calc\\(288px'));
  assert.match(portrait, new RegExp(open + '\\.pingbtn \\{ top: calc\\(340px'));
  // E218, measured: the tallest ru offer ends at 272 px (360x640) and 284 px (320x568), over a pause button at 280;
  // at 320x568 the faded hint also took the taps of 4 wheel buttons
  assert.match(portrait, new RegExp(open + '\\.pingwheel \\{ top: calc\\(374px[^}]*z-index: 1;'));
  assert.match(land, new RegExp(open + '\\.pingbtn \\{ position: fixed;[^}]*bottom:'));
  // E221, measured at 568x320 without an offer: the hint took the taps of 3 wheel buttons
  assert.match(css, /^\.pingwheel \{ position: absolute; z-index: 1;/m);
  // E221, measured: beside the column the open wheel covered 69 % (568x320) and 83 % (640x360) of the hero HP bar; the bar is 48 px wide at the centre
  assert.match(land, new RegExp(open + '\\.pingwheel \\{ position: fixed; right: calc\\(50vw \\+ 28px\\);'));
  assert.match(land, new RegExp('@media \\(max-height: 360px\\) and \\(orientation: landscape\\) \\{\\s*' + open + '\\.pbtn \\{ position: fixed;'));
  // E219, measured at 568x320: the hint (y 212-250, also when faded) took the taps of the top half of the moved pause button (228-272)
  assert.match(land, new RegExp(open + '\\.hint \\{ visibility: hidden; \\}'));
  // E222, measured at 667x375 (and 568x375, 736x414): the offer column lay over 1330-5460 px2 of the shrine hint, and the first offer often comes within its 10 s
  assert.match(land, new RegExp(open + '\\.hint \\{ position: fixed; left: 8px; right: calc\\(min\\(50vw - 32px, 300px\\)'));
  // E223, measured with a real second player: the 360x640 dock hid the whole team list and his ping toast; the landscape column cut the toast
  assert.match(portrait, new RegExp(open + '\\.team \\{ top: calc\\(288px'));
  assert.match(portrait, new RegExp(open + '\\.toast \\{ top: calc\\(414px'));
  assert.match(land, new RegExp(open + '\\.toast \\{ position: fixed; top: calc\\(86px[^}]*right: calc\\(min\\(50vw - 32px, 300px\\)'));
  // E223, measured: under prefers-reduced-motion the .01ms rule left every in-run toast at opacity 0
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.toast\.show \{[^}]*animation-duration: 2\.4s !important;/);
  // E224, measured: the 360x640 and 320x568 dock (ends at y 272-284) hid the boss move text (y 152-168) whole; the landscape column cut it by 64-502 px2
  assert.match(portrait, new RegExp(open + '\\.bsub \\{ top: calc\\(388px'));
  assert.match(land, new RegExp(open + '\\.bsub \\{ position: fixed; left: [^}]*right: calc\\(min\\(50vw - 32px, 300px\\)'));
  // E224, measured at 568x320: four wheel rows (y 116-272) lay 329 px2 over a teammate's name (y 138-148); three rows start at 156
  assert.match(land, new RegExp('@media \\(max-height: 360px\\)[^@]*' + open + '\\.pingwheel \\{ grid-template-columns: repeat\\(5, auto\\); \\}'));
  // E225, measured with six players: five team rows end at y 380 (offer open) and 230 (closed); the move text started at 374 and 152 across them
  assert.match(css, /@media \(max-width: 500px\) and \(orientation: portrait\) \{ \.hud:has\(\.team \.tm\):not\(:has\(~ \.lvlup:not\(\[hidden\]\)\)\) \.bsub \{ left: 150px; right: 8px; \} \}/);
  // E226, measured at 360x640, 320x568, 390x844, 412x915: the dock hid 100 % of the boss bar (y 82-102); below it the ping toast ends at y 437 on one line and the hero stands at 50 %
  assert.match(portrait, new RegExp(open + '\\.bossbar \\{ top: max\\(calc\\(462px[^}]*calc\\(50% \\+ 40px\\)\\); right: 24px;'));
  // E227, measured at 412x915: the ping toast (y 414-436) lay 1424 px2 and the move text (y 390-406) 347-945 px2 over the in-world names (y 386-440); 390x844: over the hero
  assert.match(portrait, new RegExp('and \\(min-height: 700px\\) \\{\\s*' + open + '\\.bsub \\{ top: max\\(calc\\(506px[^}]*calc\\(50% \\+ 84px\\)\\); \\}\\s*' + open + '\\.toast \\{ top: max\\(calc\\(530px[^}]*calc\\(50% \\+ 108px\\)\\); \\}'));
  // E228, measured at 768x1024: the 2x zoomed offer (y 45-975) hid the boss bar (22400 px2) and the ping toast (15488-21843 px2)
  assert.match(portrait, /\(min-width: 701px\) and \(orientation: portrait\) and \(pointer: coarse\) \{\s*\.sheet\.lvlup\.mp \{ zoom: 1 !important; justify-content: flex-end; \}/);
  // E229, measured at 780x437: the ping toast (y 86-104) lay 2304-4232 px2 over the boss bar and the move text (y 152-168) 435-1024 px2 over the in-world names
  assert.match(land, new RegExp('@media \\(min-height: 420px\\) and \\(max-height: 520px\\) and \\(orientation: landscape\\) \\{\\s*' + open + '\\.team \\{ top: calc\\(156px[^}]*\\}\\s*' + open + '\\.toast \\{ top: calc\\(117px[^}]*\\}\\s*' + open + '\\.bsub \\{ top: auto; bottom: calc\\(8px'));
  // E230, measured at 568x320, 640x360, 667x375: the toast (y 86-104) lay 2304-3936 px2 over the boss bar and, with the move text (y 152-168), over the in-world names
  assert.match(land, new RegExp('@media \\(max-height: 419px\\) and \\(orientation: landscape\\) \\{\\s*\\.lvlup\\.mp \\.lvpanel[^}]*\\}[^@{]*?' + open + '\\.hint \\{ bottom: calc\\(48px[^}]*\\}\\s*' + open + '\\.toast \\{ top: calc\\(234px[^}]*\\}\\s*' + open + '\\.bsub \\{ top: auto; bottom: calc\\(6px'));
  // E232, measured at 568x320, 640x360, 667x375: the column lay 126-180 px2 over a teammate's name
  assert.match(land, /@media \(max-height: 419px\) and \(orientation: landscape\) \{\s*\.lvlup\.mp \.lvpanel \{ width: calc\(50vw - 48px\); \}/);
  // E231, measured at 800x450-932x520: the centred offer hid the hero (2000 px2), names (3936) and team list; the column goes up to 520, the boss bar ends before it
  assert.match(land, new RegExp(open + '\\.bossbar \\{ right: calc\\(min\\(50vw - 32px, 300px\\)'));
  // every rule in both blocks is scoped to co-op
  const rules = block.replace(/\/\*.*?\*\//g, '').replace(/^.*?\*\//, '').replace(/@media[^{]*\{/g, '').match(/[^{}]+(?=\{)/g);
  for (const sel of rules.flatMap((r) => r.split(/,(?![^(]*\))/))) assert.match(sel, /\.lvlup\.mp\b/, sel.trim());
});

test('level-up cards: a number and its % stay on one line', async () => {
  const { nbPct } = await import('../public/js/i18n.js');
  assert.equal(nbPct('+5 % урона · −8 % перезарядка'), '+5\u00a0% урона · −8\u00a0% перезарядка');
  assert.equal(nbPct('DPS: 10 → 12 (+20%)'), 'DPS: 10 → 12 (+20%)');
  assert.match(read('js/game.js'), /class="fx">\$\{esc\(nbPct\(fx\)\)\}.*esc\(nbPct\(cd\)\)/);
});
