// Biomes: a client-only grouping of the dungeons (shared/data.js is not touched). A biome gives a dungeon its ground
// speck tint (sprites.js ground()) and, when the dungeon has no weather layer (weather.js), its ambient particle kind.
// Pure data and functions, no imports, so node can test every dungeon id.

// dungeon id -> biome. Every dungeon of shared/data.js must be listed (test/biome.test.js checks it).
export const BIOME_OF = {
  s1: 'meadow', s6: 'meadow', s19: 'meadow',
  s2: 'crypt', s8: 'crypt', s11: 'crypt', r1: 'crypt',
  s5: 'stone', s15: 'stone', r3: 'stone',
  s3: 'volcanic', s13: 'volcanic', s18: 'volcanic',
  s4: 'forest', s17: 'forest',
  s7: 'peak', s16: 'peak',
  s9: 'frozen', s12: 'frozen', m3: 'frozen',
  s10: 'swamp', s14: 'swamp', m2: 'swamp',
  m1: 'cave', m4: 'cave',
  m5: 'lake',
  s20: 'night', r2: 'night',
};

// biome -> the speck colour scattered over its ground tile (a pattern on top of the dungeon's own palette)
export const BIOME_SPECK = {
  meadow: '#8ccf6a', crypt: '#9a94a8', stone: '#8a8478', volcanic: '#2a1208', forest: '#0c2410',
  peak: '#c8d4e0', frozen: '#f0f8ff', swamp: '#6a7a3a', cave: '#5a5048', lake: '#7ac0d8', night: '#4a5a86',
};

// biome -> the ambient particle layer (a weather.js kind); biomes not listed have none
export const PARTICLE_OF = { forest: 'fireflies', volcanic: 'ash', swamp: 'spores', cave: 'spores', frozen: 'snow' };

export const biomeOf = (dunId) => BIOME_OF[dunId] || null;
export const specksOf = (dunId) => BIOME_SPECK[BIOME_OF[dunId]] || null;
// the particle kind for a dungeon id, or null (a dungeon with weather already keeps its weather; see render.js)
export const particleKindOf = (dunId) => PARTICLE_OF[BIOME_OF[dunId]] || null;
