// Pickup glow: a soft warm halo behind gems and coins on gfx 'hd' only. Two flat layers (no blur filter),
// same method as actor-shadow.js, so the edge stays stepped. Radius follows the pickup sprite width, so it
// scales with the render scale. Reduced motion: static halo, no pulse. Pure logic: node can test it.
export const GLOW_HD = [[0.95, 0.10], [0.6, 0.14]];   // [radius / sprite width, alpha], outer first, max alpha 0.22
export const GLOW_RGB = '255,233,160';
export const GLOW_PERIOD = 1200;                       // ms, slow pulse
export const GLOW_AMP = 0.15;                          // pulse amplitude on the alpha (0..1)

// the halo layers for a gfx setting, or null for no glow (std and low)
export function glowLayers(gfx) { return gfx === 'hd' ? GLOW_HD : null; }

// alpha multiplier for the pulse: 1 when reduced motion is on, else 1 +/- GLOW_AMP
export function glowPulse(now, seed, reduce) {
  if (reduce) return 1;
  return 1 + GLOW_AMP * Math.sin(now / GLOW_PERIOD * Math.PI * 2 + seed);
}

// draw the halo centred on (x, y) for a sprite of width w; returns false if no glow is drawn
export function drawPickupGlow(ctx, gfx, reduce, x, y, w, now, seed = 0) {
  const layers = glowLayers(gfx);
  if (!layers || !(w > 0)) return false;
  const cx = Math.round(x), cy = Math.round(y), k = glowPulse(now, seed, reduce);
  for (const [r, a] of layers) {
    const rx = Math.max(2, Math.round(w * r));
    ctx.fillStyle = `rgba(${GLOW_RGB},${(a * k).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, rx, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return true;
}
