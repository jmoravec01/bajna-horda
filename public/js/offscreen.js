// Off-screen indicators: a small arrow chip on the screen edge for each chest, shrine and co-op partner that is out of view.
// Pure maths here (no DOM): the edge clamp and the distance fade. render.js draws the chips.

export const OFF_PAD = 24;         // CSS px kept clear between a chip and the screen edge
export const OFF_FADE_FROM = 900;  // world px: full strength up to here
export const OFF_FADE_TO = 1200;   // world px: gone from here on (linear in between)
export const OFF_COL = Object.freeze({ chest: '#ffd23f', shrine: '#9fd8ff', boss: '#ff2e63' });   // chest gold, shrine blue, the s29 summit red; a partner takes its own colour

// the screen rectangle a chip may sit in: ins = { l, t, r, b } insets from the edges, in the same units as W and H
const box = (W, H, ins) => {
  const l = ins?.l ?? 0, t = ins?.t ?? 0, r = ins?.r ?? 0, b = ins?.b ?? 0;
  return { x0: l, y0: t, x1: W - r, y1: H - b, cx: (l + W - r) / 2, cy: (t + H - b) / 2, hw: Math.max(0, (W - r - l) / 2), hh: Math.max(0, (H - b - t) / 2) };
};

// the edge clamp: px, py = the target on screen (same units as W, H). null when it is on screen (inside the view).
// otherwise the point where the ray from the centre of the safe box to the target meets the box's edge, plus the angle.
// Corners work by the same ray: a target far off to a corner gets a chip in that corner of the box.
export function edgeClamp(px, py, W, H, ins = { l: OFF_PAD, t: OFF_PAD, r: OFF_PAD, b: OFF_PAD }) {
  if (px >= 0 && px <= W && py >= 0 && py <= H) return null;
  const B = box(W, H, ins);
  const a = Math.atan2(py - B.cy, px - B.cx);
  const cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const k = Math.min(cs > 1e-6 ? B.hw / cs : Infinity, sn > 1e-6 ? B.hh / sn : Infinity);
  return { x: Math.round(B.cx + Math.cos(a) * k), y: Math.round(B.cy + Math.sin(a) * k), a };
}

// the chip's strength from the distance to the target in world px: 1 up to OFF_FADE_FROM, 0 from OFF_FADE_TO on
export function offAlpha(dist) {
  if (!(dist >= 0)) return 1;
  if (dist <= OFF_FADE_FROM) return 1;
  return Math.max(0, 1 - (dist - OFF_FADE_FROM) / (OFF_FADE_TO - OFF_FADE_FROM));
}

// one chip for a target: null when on screen or faded out. base = the chip's strength before the distance (shrines held: 0.5)
export function offChip(px, py, W, H, dist, ins, base = 1) {
  const c = edgeClamp(px, py, W, H, ins);
  if (!c) return null;
  const alpha = offAlpha(dist) * base;
  return alpha > 0 ? { x: c.x, y: c.y, a: c.a, alpha } : null;
}

// the arrow chip: a dark 12x12 square with a coloured triangle pointing outward along the angle a (no outline).
// The triangle is filled pixel by pixel with fillRect (crisp, and the same call the canvas stub records).
export function drawOffChip(ctx, chip, col) {
  const ux = Math.cos(chip.a), uy = Math.sin(chip.a), px = -uy, py = ux, x = Math.round(chip.x), y = Math.round(chip.y);
  const tip = [5 * ux, 5 * uy], b1 = [-3 * ux + 4 * px, -3 * uy + 4 * py], b2 = [-3 * ux - 4 * px, -3 * uy - 4 * py];
  // u is inside the triangle (tip, b1, b2) when it is on the same side of all three edges
  const inside = (u) => {
    const s = (p, q) => (q[0] - p[0]) * (u[1] - p[1]) - (q[1] - p[1]) * (u[0] - p[0]);
    const e = [s(tip, b1), s(b1, b2), s(b2, tip)];
    return e.every((v) => v >= 0) || e.every((v) => v <= 0);
  };
  ctx.save();
  ctx.globalAlpha = 0.55 * chip.alpha; ctx.fillStyle = '#000';
  ctx.fillRect(x - 6, y - 6, 12, 12);
  ctx.globalAlpha = 0.95 * chip.alpha; ctx.fillStyle = col;
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (inside([i + 0.5, j + 0.5])) ctx.fillRect(x + i, y + j, 1, 1);
  ctx.restore();
}
