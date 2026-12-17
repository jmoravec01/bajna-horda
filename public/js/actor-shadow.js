// Actor ground shadow. Std and low keep the old 2 px hard bar; HD (gfx 'hd') gets a soft two-step ellipse
// under the feet. Two flat layers (no blur filter), so the edge stays stepped, not smeared. Pure logic: node can test it.
export const SHADOW_HD = [[1, 0.42, 0.13], [0.68, 0.3, 0.2]];   // [rx / half width, ry / rx, alpha], outer first

// the shadow layers for a gfx setting, or null for the old bar
export function shadowLayers(gfx) { return gfx === 'hd' ? SHADOW_HD : null; }

// draw the shadow centred on (x, y) with half width rw; returns false if the old bar should be drawn instead
export function drawActorShadow(ctx, gfx, x, y, rw) {
  const layers = shadowLayers(gfx);
  if (!layers) return false;
  const cx = Math.round(x), cy = Math.round(y), ink = '0,0,0';
  for (const [k, ratio, a] of layers) {
    const rx = Math.max(2, rw * k);
    ctx.fillStyle = `rgba(${ink},${a})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, Math.max(1, rx * ratio), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return true;
}
