// Subtle tile variation on the floor, gfx 'hd' only. A second, sparse layer of 2x2 and 3x2 pixel patches
// (a few lighter, a few darker) over the existing ground pattern, so the floor does not read as one flat
// repeat. Pixel-crisp rectangles, no outlines, no blur. Deterministic per dungeon (same floor every run).
// Pure logic: node can test it. Std and low draw no variation.
export const VAR_TILE = 128;                                  // same tile size as the ground pattern (sprites.js)
export const VAR_COUNT = 34;                                  // patches per tile
export const VAR_LIGHT = 'rgba(255,255,255,0.045)';
export const VAR_DARK = 'rgba(0,0,0,0.075)';

const hashStr = (s) => [...String(s)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;

// the patches of one tile: [x, y, w, h, light?]; every patch sits fully inside the tile (no seam wrap)
export function varSpecks(dunId) {
  let seed = hashStr('var:' + dunId) || 1;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out = [];
  for (let i = 0; i < VAR_COUNT; i++) {
    const wide = rnd() < 0.5;
    const w = wide ? 3 : 2, h = 2;
    out.push([Math.floor(rnd() * (VAR_TILE - w)), Math.floor(rnd() * (VAR_TILE - h)), w, h, rnd() < 0.4]);
  }
  return out;
}

// the variation tile as a canvas (document in the browser; the test stub has one too)
export function varCanvas(dunId) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = VAR_TILE;
  const x = cv.getContext('2d');
  for (const [px, py, w, h, light] of varSpecks(dunId)) { x.fillStyle = light ? VAR_LIGHT : VAR_DARK; x.fillRect(px, py, w, h); }
  return cv;
}

const varCache = new Map();
// the repeat pattern for a dungeon, cached; null for gfx other than hd
export function groundVarPattern(ctx, dunId, gfx) {
  if (gfx !== 'hd' || !ctx.createPattern) return null;
  let p = varCache.get(dunId);
  if (!p) { const cv = varCanvas(dunId); p = ctx.createPattern(cv, 'repeat'); varCache.set(dunId, p); }
  return p;
}
