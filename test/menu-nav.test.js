// menu focus (client only): arrow/d-pad neighbours, stick direction, and every menu control has an accessible name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { pickNeighbour, newlyDown, axisDir, DPAD, FOCUSABLE } = await import('../public/js/menu-nav.js');
const { mapPositions, MAP_NODE } = await import('../public/js/dunmap.js');

// a rect at (x, y) with size w x h; x/y are the top-left corner
const R = (x, y, w = 40, h = 40) => ({ x, y, w, h });

test('pickNeighbour: moves to the nearest control in the grid, in the pressed direction', () => {
  // 3 columns x 2 rows, 60 px apart
  const g = [R(0, 0), R(60, 0), R(120, 0), R(0, 60), R(60, 60), R(120, 60)];
  assert.equal(pickNeighbour(g, 0, 'right'), 1);
  assert.equal(pickNeighbour(g, 1, 'right'), 2);
  assert.equal(pickNeighbour(g, 0, 'down'), 3);
  assert.equal(pickNeighbour(g, 4, 'up'), 1);
  assert.equal(pickNeighbour(g, 4, 'left'), 3);
});

test('pickNeighbour: -1 at an edge, and for an unknown direction or index', () => {
  const g = [R(0, 0), R(60, 0)];
  assert.equal(pickNeighbour(g, 0, 'left'), -1, 'nothing to the left of the first control');
  assert.equal(pickNeighbour(g, 1, 'right'), -1, 'nothing to the right of the last one');
  assert.equal(pickNeighbour(g, 0, 'up'), -1);
  assert.equal(pickNeighbour(g, 0, 'diagonal'), -1);
  assert.equal(pickNeighbour(g, 5, 'right'), -1);
});

test('pickNeighbour: stays in its row/column (across distance counts double)', () => {
  // from A at the left of row 0: B is one step right but 40 px lower, C is two steps right in the same row
  const rects = [R(0, 0), R(60, 40), R(120, 0)];
  assert.equal(pickNeighbour(rects, 0, 'right'), 2, 'the same-row control wins over the near one off the row');
});

test('dungeon map: every node is reachable by arrows from node 0 (serpentine path, 5 per row)', () => {
  const n = 12, box = 500;   // a 500 px wide map: node x is a % of the box
  const pos = mapPositions(n);
  const rects = pos.map((p) => R(p.x / 100 * box - MAP_NODE / 2, p.y, MAP_NODE, MAP_NODE));
  // breadth-first walk over the four arrows: all nodes must be reached
  const seen = new Set([0]), queue = [0];
  while (queue.length) {
    const i = queue.shift();
    for (const dir of ['up', 'down', 'left', 'right']) {
      const j = pickNeighbour(rects, i, dir);
      if (j >= 0 && !seen.has(j)) { seen.add(j); queue.push(j); }
    }
  }
  assert.equal(seen.size, n, `unreached: ${[...Array(n).keys()].filter((i) => !seen.has(i))}`);
  // the row turn: node 4 (end of row 0) goes down to node 5 (start of row 1, the right edge)
  assert.equal(pickNeighbour(rects, 4, 'down'), 5);
});

test('axisDir: dead zone, dominant axis, y up is negative', () => {
  assert.equal(axisDir(0.1, 0.1), '', 'inside the threshold');
  assert.equal(axisDir(0.9, 0.1), 'right');
  assert.equal(axisDir(-0.9, 0.1), 'left');
  assert.equal(axisDir(0.1, -0.9), 'up');
  assert.equal(axisDir(0.1, 0.9), 'down');
  assert.equal(axisDir(NaN, 0.9), '', 'a broken axis reads as no push');
});

test('newlyDown: only buttons that were not down last frame', () => {
  assert.deepEqual(newlyDown(new Set([0]), new Set([0, 12])), [12]);
  assert.deepEqual(newlyDown(new Set(), new Set()), []);
});

test('d-pad indices are the standard mapping (12 up, 13 down, 14 left, 15 right)', () => {
  assert.deepEqual(DPAD, { 12: 'up', 13: 'down', 14: 'left', 15: 'right' });
  assert.ok(FOCUSABLE.includes('button'));
});

// ---- accessible names: a static check of the menu markup in the DOM builders ----
// Every <button>, <input>, <select> and <a href> written in a menu template needs a name: aria-label, title,
// aria-labelledby, literal text, or a t()/nm()/esc(nm()) text interpolation. Inputs need aria-label (hidden ones excepted).
// Heuristic: it reads the source, it does not run the DOM. A control built from a helper variable (e.g. ${lockText})
// does not count, so give such controls an aria-label.
const FILES = ['main.js', 'ui-polish.js', 'onboard.js', 'debug-panel.js'];
const stripInterp = (s) => { let prev; do { prev = s; s = s.replace(/\$\{[^{}]*\}/g, ''); } while (s !== prev); return s; };
const TEXT_INTERP = /\$\{[^{}]*\b(?:t|nm|esc|ds|mmss)\(/;   // also inside a ternary: ${ok ? t('a') : t('b')}
const NAMED = /\s(?:aria-label|title|aria-labelledby)=/;
const ATTRS = '((?:\\$\\{[^{}]*\\}|[^>])*)';

function unnamed(src, file) {
  const bad = [];
  const at = (idx) => src.slice(0, idx).split('\n').length;
  const tag = (name) => new RegExp(`<${name}\\b${ATTRS}>`, 'g');
  for (const m of src.matchAll(new RegExp(`<button\\b${ATTRS}>([\\s\\S]*?)</button>`, 'g'))) {
    const [, attrs, inner] = m;
    if (NAMED.test(' ' + attrs)) continue;
    const literal = stripInterp(inner).replace(/<[^>]*>/g, '').trim();
    if (literal || TEXT_INTERP.test(inner)) continue;
    bad.push(`${file}:${at(m.index)} button ${attrs.trim().slice(0, 60)}`);
  }
  for (const m of src.matchAll(tag('input'))) {
    const attrs = m[1];
    if (/\btype=["']?hidden/.test(attrs) || /\shidden(\s|$)/.test(' ' + attrs) || NAMED.test(' ' + attrs)) continue;   // hidden fields are not focusable
    // strict: a wrapping <label> alone does not name a field (its text can sit outside the label), so aria-label is required
    bad.push(`${file}:${at(m.index)} input ${attrs.trim().slice(0, 60)}`);
  }
  for (const m of src.matchAll(tag('select'))) {
    if (!NAMED.test(' ' + m[1])) bad.push(`${file}:${at(m.index)} select ${m[1].trim().slice(0, 60)}`);
  }
  for (const m of src.matchAll(new RegExp(`<a\\b${ATTRS}>([\\s\\S]*?)</a>`, 'g'))) {
    if (!/\bhref=/.test(m[1]) || NAMED.test(' ' + m[1])) continue;
    if (!stripInterp(m[2]).replace(/<[^>]*>/g, '').trim() && !TEXT_INTERP.test(m[2])) bad.push(`${file}:${at(m.index)} link`);
  }
  return bad;
}

test('every menu control in the markup builders has an accessible name', () => {
  const bad = FILES.flatMap((f) => unnamed(readFileSync(new URL(`../public/js/${f}`, import.meta.url), 'utf8'), f));
  assert.deepEqual(bad, [], `unnamed controls:\n${bad.join('\n')}`);
});
