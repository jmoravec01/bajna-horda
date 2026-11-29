// The UI section of VOXEL-PLAN.md: the whole blocky look lives under body.voxel (main.js adds
// the class when STYLE === 'voxel'), so the classic CSS above stays exactly as it was. This
// test parses style.css and checks that every body.voxel rule only refers to class names that
// really exist in index.html / main.js / game.js, that no rule rounds a corner over 2px or
// blurs, and that the plan's pieces (edge variables, segmented HUD bars, scrolling menu tile)
// are actually there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const css = read('public/style.css');
const html = read('public/index.html');
const js = read('public/js/main.js') + read('public/js/game.js');

// flatten @media / @keyframes wrappers into plain { sel, body } rules
function parseRules(text) {
  const out = []; let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i); if (open < 0) break;
    const sel = text.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < text.length && depth) { const ch = text[j]; if (ch === '{') depth++; else if (ch === '}') depth--; j++; }
    const body = text.slice(open + 1, j - 1);
    if (sel.startsWith('@')) out.push(...parseRules(body)); else if (sel) out.push({ sel, body });
    i = j;
  }
  return out;
}
const rules = parseRules(css);
const voxel = rules.filter((r) => r.sel.includes('body.voxel'));

test('the voxel UI is scoped under body.voxel, which main.js sets from STYLE', () => {
  assert.ok(voxel.length >= 12, `a full set of body.voxel rules, got ${voxel.length}`);
  assert.match(js, /STYLE === 'voxel'/, 'main.js checks STYLE');
  assert.match(js, /classList\.add\('voxel'\)/, 'main.js adds the voxel class to the body');
});

test('every body.voxel rule only uses class names that exist in index.html/main.js/game.js', () => {
  for (const r of voxel) {
    const classes = r.sel.match(/\.[A-Za-z][\w-]*/g) || [];
    assert.ok(classes.length > 0, `${r.sel} refers to no class at all`);
    for (const c of classes) {
      const name = c.slice(1);
      assert.ok(js.includes(name) || html.includes(name),
        `${r.sel} uses .${name}, which no app file (index.html/main.js/game.js) has`);
    }
  }
});

test('no body.voxel rule rounds a corner over 2px or blurs', () => {
  for (const r of voxel) {
    assert.ok(!r.body.includes('blur('), `${r.sel} uses blur(`);
    for (const m of r.body.matchAll(/border-radius\s*:\s*([^;}]+)/g)) {
      const v = m[1].trim(), n = parseFloat(v);
      assert.ok(!v.includes('%') && Number.isFinite(n) && n <= 2, `${r.sel} rounds corners by ${v}`);
    }
  }
});

test('the palette only adds --edge-light and --edge-dark, with the blocky frames', () => {
  assert.match(css, /--edge-light\s*:/, '--edge-light defined');
  assert.match(css, /--edge-dark\s*:/, '--edge-dark defined');
  const frame = voxel.filter((r) => /\.btn|\.card/.test(r.sel) && r.body.includes('var(--edge-light)'));
  assert.ok(frame.length >= 2, 'panels/buttons get the light edge and the dark drop');
  const pressed = voxel.find((r) => r.sel.includes(':active') && r.body.includes('translateY(2px)'));
  assert.ok(pressed, 'the pressed state shifts 2px down and drops the shadow');
});

test('HUD hp/xp bars are drawn as segmented blocks and the menu tile scrolls', () => {
  const bars = voxel.filter((r) => /\.(xpbar|hpbar)/.test(r.sel));
  assert.ok(bars.length >= 3, 'xp and hp bars are segmented in voxel');
  for (const r of bars) assert.match(r.body, /repeating-linear-gradient/, `${r.sel} is not segmented`);
  assert.ok(bars.some((r) => r.sel.includes('i') && /0 4px/.test(r.body)), 'the fill is made of 4px blocks');
  assert.match(css, /@keyframes\s+menubg\b/, 'the menu background has a scroll animation');
  assert.match(css, /body\.voxel:has\(\.play\)\s+#menubg/, 'the menu tile hides during a run');
  assert.match(html, /id="menubg"/, 'index.html carries the menu background element');
});