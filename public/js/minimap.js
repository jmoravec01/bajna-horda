// Corner minimap (client only): a 96 px square centred on my hero, with foes, chests, shrines, partners and hazards as small dots.
// Pure helpers here (no DOM), so node can test them (test/minimap.test.js). render.js draws the dots with fillRect: no outlines.

export const MM_SIZE = 96;       // CSS px, the square
export const MM_RANGE = 1000;    // world px from the hero to the square's edge (the arena ring is 900 px around the centre)
export const MM_COL = Object.freeze({ foe: '#e5484d', boss: '#ff2e63', chest: '#ffd23f', shrine: '#9fd8ff', hazard: '#ff7a3d', spring: '#4ff0b0', circle: '#d8d4c0', ring: '#d070ff', me: '#ffffff', bg: 'rgba(0,0,0,0.45)' });
// partners take their ping colour (player id order), the same palette as the off-screen chips
export const MM_PARTNER = ['#ffd23f', '#5ab0ff', '#ff7ab8', '#7ee05a'];

// world offset (dx, dy) from the hero -> minimap px (the hero is the centre). null when the point is outside the square.
export function miniPoint(dx, dy, size = MM_SIZE, range = MM_RANGE) {
  const h = size / 2, k = size / (2 * range);
  const x = Math.round(h + dx * k), y = Math.round(h + dy * k);
  if (!(x >= 0 && y >= 0 && x < size && y < size)) return null;
  return { x, y };
}

// dots to draw for one frame: an array of { x, y, s, col, alpha } (s = square side in px)
// marks = the springs, stone circles and witch rings near the hero [[x, y, kind]] (terrain-view.js), under everything else
// c = the snapshot (cur), cx/cy = the camera centre (the hero), meId = my player id, low = graphics low (no hazards)
export function miniDots(c, cx, cy, meId, low = false, marks = []) {
  const out = [], add = (wx, wy, s, col, alpha = 1) => {
    const p = miniPoint(wx - cx, wy - cy);
    if (p) out.push({ x: p.x - (s >> 1), y: p.y - (s >> 1), s, col, alpha });
  };
  if (!c) return out;
  for (const [x, y, k] of marks) add(x, y, 3, MM_COL[k], 0.85);
  if (!low) for (const h of c.hz || []) add(h[1], h[2], 2, MM_COL.hazard, 0.6);
  for (const g of c.g || []) if (g[1] === 6 || g[1] === 7) add(g[2], g[3], 2, MM_COL.chest);
  for (const h of c.sh || []) add(h[0], h[1], 2, MM_COL.shrine);
  for (const e of c.e || []) add(e[2], e[3], e[1] >= 6 && e[1] < 10 ? 3 : 2, e[1] >= 6 && e[1] < 10 ? MM_COL.boss : MM_COL.foe);
  for (const p of c.p || []) if (p[0] !== meId) add(p[1], p[2], 3, MM_PARTNER[((p[0] - 1) % 4 + 4) % 4]);
  add(cx, cy, 3, MM_COL.me);
  return out;
}
