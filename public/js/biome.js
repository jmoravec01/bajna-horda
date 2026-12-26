// Biomes: a client-only grouping of the dungeons (shared/data.js is not touched). A biome gives a dungeon its ground
// speck tint (sprites.js ground()) and, when the dungeon has no weather layer (weather.js), its ambient particle kind.
// Pure data and functions, no imports, so node can test every dungeon id.

// dungeon id -> biome. Every dungeon of shared/data.js must be listed (test/biome.test.js checks it).
export const BIOME_OF = {
  s1: 'meadow', s6: 'meadow', s19: 'meadow',
  s2: 'crypt', s8: 'crypt', s11: 'crypt', r1: 'crypt', r4: 'crypt',   // r4 Morana's shackles
  s5: 'stone', s15: 'stone', r3: 'stone', r5: 'stone',   // r5 Dažbogův kruh
  s3: 'volcanic', s13: 'volcanic', s18: 'volcanic',
  s4: 'forest', s17: 'forest',
  s7: 'peak', s16: 'peak',
  s9: 'frozen', s12: 'frozen', m3: 'frozen',
  s10: 'swamp', s14: 'swamp', m2: 'swamp',
  m1: 'cave', m4: 'cave',
  m5: 'lake',
  s20: 'night', r2: 'night',
  s21: 'cave', s22: 'lake',
  s23: 'peak', s24: 'stone',   // s23 storm on the peak biome, s24 gravity among the stones
  s25: 'volcanic', s26: 'forest',   // s25 geysers in the hot valley, s26 thicket in the grove
  s27: 'frozen', s28: 'stone',   // s27 the sun-wheel on the ice, s28 fissures in the rock
  s29: 'meadow',   // s29 the fields below Říp
};

// biome -> the speck colour scattered over its ground tile (a pattern on top of the dungeon's own palette)
export const BIOME_SPECK = {
  meadow: '#8ccf6a', crypt: '#9a94a8', stone: '#8a8478', volcanic: '#2a1208', forest: '#0c2410',
  peak: '#c8d4e0', frozen: '#f0f8ff', swamp: '#6a7a3a', cave: '#5a5048', lake: '#7ac0d8', night: '#4a5a86',
};

// biome -> the ambient particle layer (a weather.js kind); biomes not listed have none
export const PARTICLE_OF = { forest: 'fireflies', volcanic: 'ash', swamp: 'spores', cave: 'spores', frozen: 'snow', night: 'stars', peak: 'wind', stone: 'dust', lake: 'mist' };

// biome -> ambient loop (audio.js builds it from noise, drones and random blips). wind: filtered noise swelling slowly;
// drone: two detuned sines; blip: random tones (drop = falling pitch, e.g. drips) at `rate` per second; crackle: noise bursts.
export const AMBIENT_OF = {
  meadow: { wind: { f: 900, q: 0.5, g: 0.05 }, blip: { lo: 3200, hi: 4200, rate: 0.8, dur: 0.05, g: 0.02 } },
  forest: { wind: { f: 500, q: 0.5, g: 0.06 }, blip: { lo: 4200, hi: 5200, rate: 5, dur: 0.04, g: 0.012 } },
  crypt: { drone: { f: 55, g: 0.06 }, blip: { lo: 1200, hi: 2000, rate: 0.25, dur: 0.3, g: 0.05, drop: true } },
  cave: { drone: { f: 40, g: 0.05 }, blip: { lo: 900, hi: 1800, rate: 0.4, dur: 0.25, g: 0.04, drop: true } },
  stone: { wind: { f: 250, q: 0.5, g: 0.05 }, drone: { f: 70, g: 0.03 } },
  volcanic: { drone: { f: 60, g: 0.03 }, crackle: { rate: 8, dur: 0.02, g: 0.05 } },
  peak: { wind: { f: 700, q: 4, g: 0.05 } },
  frozen: { wind: { f: 1200, q: 6, g: 0.04 } },
  swamp: { drone: { f: 90, g: 0.03 }, blip: { lo: 300, hi: 500, rate: 0.3, dur: 0.2, g: 0.03, drop: true } },
  lake: { wind: { f: 400, q: 0.5, g: 0.03 }, blip: { lo: 1500, hi: 2500, rate: 0.3, dur: 0.2, g: 0.04, drop: true } },
  night: { wind: { f: 300, q: 0.5, g: 0.03 }, blip: { lo: 4000, hi: 5000, rate: 2, dur: 0.05, g: 0.012 } },
};

// Dark biomes: the vignette round the hero (render.js lightLayer) takes this colour instead of the ground's own tint.
// rgb: the grade colour at the screen edge; edge: its alpha there. Every edge is capped at DARK_EDGE_MAX so the
// enemies and bullets at the edge stay readable (test/biome-tint.test.js). Houska (s13) is volcanic.
export const DARK_EDGE_MAX = 0.45;
export const DARK_TINT_OF = {
  crypt: { rgb: [28, 24, 48], edge: 0.45 },      // cold violet
  volcanic: { rgb: [48, 14, 8], edge: 0.4 },     // ember red-brown
  cave: { rgb: [30, 26, 20], edge: 0.42 },       // damp umber
  swamp: { rgb: [24, 34, 14], edge: 0.4 },       // murky green
  night: { rgb: [8, 10, 24], edge: 0.45 },       // deep blue night
};

// the grade for a dungeon id: {rgb, edge} for a dark biome, else null. Graphics low gets none (the plain vignette stays).
export const darkTintOf = (dunId, gfx) => (gfx === 'low' ? null : DARK_TINT_OF[BIOME_OF[dunId]] || null);

export const biomeOf = (dunId) => BIOME_OF[dunId] || null;
// the ambient preset for a dungeon id (or null: no loop; the menu and dungeons outside the biome table have none)
export const ambientOf = (dunId) => AMBIENT_OF[BIOME_OF[dunId]] || null;
export const specksOf = (dunId) => BIOME_SPECK[BIOME_OF[dunId]] || null;

// Colour pass: the floor is pushed to more saturation and dimmed a little, so the heroes, enemies and
// pickups (drawn as before) stand out from it. Applied to the ground tile only (sprites.js ground()).
export const GROUND_TUNE = Object.freeze({ sat: 1.35, light: 0.9 });
// one #rrggbb colour through HSL: saturation x sat, lightness x light (both capped to 0..1); hue and greys kept
export function tuneHex(hex, sat = GROUND_TUNE.sat, light = GROUND_TUNE.light) {
  const [r, g, b] = [1, 3, 5].map((o) => parseInt(hex.substr(o, 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l0 = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l0 > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  s = Math.min(1, s * sat);
  const L = Math.min(1, l0 * light);
  const q = L < 0.5 ? L * (1 + s) : L + s - L * s, p = 2 * L - q;
  const hue = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return '#' + [hue(h + 1 / 3), hue(h), hue(h - 1 / 3)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}
// the particle kind for a dungeon id, or null (a dungeon with weather already keeps its weather; see render.js)
export const particleKindOf = (dunId) => PARTICLE_OF[BIOME_OF[dunId]] || null;
