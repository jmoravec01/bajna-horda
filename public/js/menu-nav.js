// Menu focus for keyboard and gamepad (client only). Pure: no DOM and no imports, so node can test it.
// main.js does the DOM part: it collects the focusable controls, passes their rects here, and moves the focus.

// what the menus can focus: buttons, links, fields, summaries, and anything with a tabindex (not -1)
export const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

const DIRS = Object.freeze({ up: ['y', -1], down: ['y', 1], left: ['x', -1], right: ['x', 1] });

// the index of the control to focus next when moving in dir from rects[from] (rect = {x, y, w, h}); -1 = none that way.
// A candidate must lie ahead of the current one (by centre). Distance along the move counts once, distance across
// counts twice, so the cursor stays in its row or column (grids and the dungeon map) and does not jump diagonally.
export function pickNeighbour(rects, from, dir) {
  const cur = rects[from], d = DIRS[dir];
  if (!cur || !d) return -1;
  const [axis, sign] = d, across = axis === 'x' ? 'y' : 'x';
  const c = (r, a) => r[a] + r[a === 'x' ? 'w' : 'h'] / 2;
  let best = -1, bestScore = Infinity;
  rects.forEach((r, i) => {
    if (i === from) return;
    const along = (c(r, axis) - c(cur, axis)) * sign;
    if (along <= 0) return;
    const score = along + 2 * Math.abs(c(r, across) - c(cur, across));
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

// the buttons that went down since last frame (prev, now: Sets of button indices)
export const newlyDown = (prev, now) => [...now].filter((b) => !prev.has(b));

// a stick reading as a direction: '' inside the threshold, else the dominant axis ('up' = y < 0, the usual pad sign)
export function axisDir(x, y, thr = 0.5) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) < thr) return '';
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

// standard gamepad d-pad indices (12 up, 13 down, 14 left, 15 right)
export const DPAD = Object.freeze({ 12: 'up', 13: 'down', 14: 'left', 15: 'right' });
