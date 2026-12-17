// Hero ground light, gfx 'hd' only: a faint warm pool on the floor under the hero, drawn inside the existing
// light layer (render.js lightLayer) so it adds no draw call. Std and low keep the plain vignette.
// Pure logic: node can test it.
export const HERO_POOL_RGB = [255, 214, 150];   // warm lamp colour
export const HERO_POOL_A = 0.1;                 // alpha at the hero's feet, fades to 0 at the pool edge

// the warm centre colour for a gfx setting, or null for none
export function heroPoolTint(gfx) {
  return gfx === 'hd' ? { rgb: HERO_POOL_RGB, a: HERO_POOL_A } : null;
}
