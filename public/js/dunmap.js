// Single-player dungeon map (client only): the dungeon list becomes a serpentine path of nodes.
// Pure layout + unlock logic, no DOM, no imports, so node can test it (test/dunmap.test.js).

export const MAP_COLS = 5;        // nodes per row
export const MAP_ROW_H = 84;      // px per row (node + label)
export const MAP_NODE = 44;       // node square, px (fixed, so the map stays pixel-crisp)
export const MAP_DOTS = 4;        // trail squares between two neighbours

// index -> {row, col}; rows run left to right, then right to left (serpentine), so the path never jumps
export function mapCell(i, cols = MAP_COLS) {
  const row = Math.floor(i / cols), k = i % cols;
  return { row, col: row % 2 ? cols - 1 - k : k };
}

export const mapRows = (n, cols = MAP_COLS) => Math.ceil(n / cols);

// node state from the profile: 'cleared' (best time on record, or a later dungeon is open),
// 'open' (unlocked, not cleared yet), 'locked'. Same unlock rule as shared/meta.js unlocked(): index < progress.single (test checks it).
export function nodeStates(dungeons, profile) {
  return dungeons.map((d, i) => {
    const open = i < profile.progress.single;
    const cleared = !!profile.best?.[d.id] || (open && i + 1 < profile.progress.single);
    const state = cleared ? 'cleared' : open ? 'open' : 'locked';
    return { id: d.id, index: i, state, prev: i > 0 ? dungeons[i - 1].id : null };
  });
}

// node positions in the map box: x in % of the box width, y in px (node top-left corner)
export function mapPositions(n, cols = MAP_COLS) {
  return Array.from({ length: n }, (_, i) => {
    const { row, col } = mapCell(i, cols);
    return { index: i, row, col, x: (col + 0.5) / cols * 100, y: row * MAP_ROW_H + (MAP_ROW_H - MAP_NODE - 26) / 2 };
  });
}

// trail squares between each pair of neighbours (horizontal within a row, vertical at the row turn).
// A square is 'done' once the node it leaves from is cleared.
export function mapDots(states, cols = MAP_COLS) {
  const pos = mapPositions(states.length, cols), dots = [];
  const cy = (p) => p.y + MAP_NODE / 2;
  for (let i = 0; i + 1 < states.length; i++) {
    const a = pos[i], b = pos[i + 1], done = states[i].state === 'cleared';
    for (let k = 1; k <= MAP_DOTS; k++) {
      const f = k / (MAP_DOTS + 1);
      if (a.row === b.row) dots.push({ x: a.x + (b.x - a.x) * f, px: 0, y: cy(a), done });
      else {   // the row turn runs down the map edge beside the labels: left edge after col 0, right edge after the last col
        const edge = a.col === 0 ? { x: 0, px: 3 } : { x: 100, px: -3 };
        dots.push({ x: edge.x, px: edge.px, y: cy(a) + (cy(b) - cy(a)) * f, done, vertical: true });
      }
    }
  }
  return dots;
}

// unlock hint for a locked node: the dungeon to clear first (the previous one in the path)
export const unlockFrom = (states, i) => (i > 0 && states[i]?.state === 'locked' ? states[i].prev : null);
