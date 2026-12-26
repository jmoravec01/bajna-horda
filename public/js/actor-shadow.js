// Actor ground shadow. Std and low keep the old 2 px hard bar; HD (gfx 'hd') gets a soft two-step ellipse
// under the feet. Two flat layers (no blur filter), so the edge stays stepped, not smeared. Pure logic: node can test it.
export const SHADOW_HD = [[1, 0.42, 0.13], [0.68, 0.3, 0.2]];   // [rx / half width, ry / rx, alpha], outer first

// the shadow layers for a gfx setting, or null for the old bar
export function shadowLayers(gfx) { return gfx === 'hd' ? SHADOW_HD : null; }

// the same ellipses painted once per half width and render scale, for crowded frames (a copy is far cheaper than two path fills)
const stamps = new Map();
function stamp(gfx, rw, res) {
  const key = `${rw}:${res}`;
  let s = stamps.get(key);
  if (s) return s;
  const hw = Math.ceil(Math.max(2, rw)) + 1, hh = Math.ceil(Math.max(2, rw) * SHADOW_HD[0][1]) + 2, cv = document.createElement('canvas');
  cv.width = hw * 2 * res; cv.height = hh * 2 * res;
  const x = cv.getContext('2d');
  x.scale(res, res);
  drawActorShadow(x, gfx, hw, hh, rw);
  stamps.set(key, s = { cv, hw, hh });
  return s;
}

// draw the shadow centred on (x, y) with half width rw; returns false if the old bar should be drawn instead.
// res (the render scale) set: copy the stamp; 0: fill the ellipses
export function drawActorShadow(ctx, gfx, x, y, rw, res = 0) {
  const layers = shadowLayers(gfx);
  if (!layers) return false;
  const cx = Math.round(x), cy = Math.round(y), ink = '0,0,0';
  if (res) { const s = stamp(gfx, rw, res); ctx.drawImage(s.cv, cx - s.hw, cy - s.hh, s.hw * 2, s.hh * 2); return true; }
  for (const [k, ratio, a] of layers) {
    const rx = Math.max(2, rw * k);
    ctx.fillStyle = `rgba(${ink},${a})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, Math.max(1, rx * ratio), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return true;
}
