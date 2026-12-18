// Colour-blind palettes (client only; the sim never reads them). The toggle prefs.cb turns them on, prefs.cbt picks
// the deficiency they are tuned for: okabe (the general Okabe-Ito set, the old palette), protan, deutan, tritan.
// Every role that must stay apart (bullet ids, gem tiers, HUD bars) is checked under its deficiency in
// test/cb-palette.test.js with a CIELAB dE and the Machado 2009 (severity 1.0) simulation.

export const CB_MODES = ['okabe', 'protan', 'deutan', 'tritan'];

// roles: bullets by colour id (0 normal, 1 fire, 2 ice, 3 poison, 4 gold); hazard = aoe disc + ring;
// pick = the eight pickups in PICK_COLS order (0-3 gems, 4 heart, 5 silver, 6 coin/chest, 7 amulet);
// hud = the player's hp text and bar, the boss bar, the shield bar, an elite's enemy bar
export const CB_PAL = {
  okabe: {
    bullets: ['#e69f00', '#56b4e9', '#f0e442', '#cc79a7', '#ffffff'],
    hazard: '#d55e00',
    pick: ['#56b4e9', '#009e73', '#cc79a7', '#f0e442', '#d55e00', '#bbbbbb', '#e69f00', '#ffffff'],
    hud: { hp: '#d55e00', boss: '#0072b2', shield: '#56b4e9', elite: '#e69f00' },
  },
  // red-green deficiency (protan and deutan share one set, tuned against both simulations): blue, yellow, amber, pink
  protan: {
    bullets: ['#ffb000', '#2f7bff', '#f5f05a', '#ff5fb0', '#ffffff'],
    hazard: '#ff7a00',
    pick: ['#5ff0ff', '#2f6bff', '#d9a6ff', '#fff04a', '#ff9a1a', '#bbbbbb', '#a86a2a', '#ffffff'],
    hud: { hp: '#ff9a1a', boss: '#8a4dff', shield: '#2fa8ff', elite: '#fff04a' },
  },
  deutan: null,   // set below
  // blue-yellow deficiency: red, green, orange, magenta (no blue/yellow pairs)
  tritan: {
    bullets: ['#ff7a00', '#e8002d', '#ffd23f', '#00b070', '#ffffff'],
    hazard: '#e8002d',
    pick: ['#ff7fbf', '#00b070', '#c04dff', '#ffd23f', '#e8002d', '#bbbbbb', '#ff7a00', '#ffffff'],
    hud: { hp: '#e8002d', boss: '#c04dff', shield: '#00b070', elite: '#ff7a00' },
  },
};
CB_PAL.deutan = CB_PAL.protan;

// the palette in force, or null when the toggle is off (the normal colours then apply)
export function cbPalette(prefs) {
  if (!prefs || !prefs.cb) return null;
  return CB_PAL[CB_MODES.includes(prefs.cbt) ? prefs.cbt : 'okabe'];
}

// the CSS custom properties the DOM HUD bars read (style.css: var(--cb-hp, ...)); no palette = empty object
export function cbCssVars(pal) {
  if (!pal) return {};
  return { '--cb-hp': pal.hud.hp, '--cb-boss': pal.hud.boss, '--cb-shield': pal.hud.shield, '--cb-elite': pal.hud.elite };
}

// the pickup colour map for the sprite recolour: the base PICK_COLS value -> the palette's colour
export function pickMap(pal, base) {
  if (!pal) return null;
  const m = {};
  base.forEach((h, i) => { if (i < pal.pick.length) m[h] = pal.pick[i]; });
  return m;
}

// ---- simulation (Machado, Oliveira, Fernandes 2009, severity 1.0, linear RGB) for the tests ----
const MACHADO = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => { c = Math.min(1, Math.max(0, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// the colour a viewer with the deficiency sees: sRGB hex in, sRGB hex out
export function simulate(hex, type) {
  const m = MACHADO[type], c = rgb(hex).map(lin);
  const out = m.map((row) => gam(row[0] * c[0] + row[1] * c[1] + row[2] * c[2]));
  return '#' + out.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
}

const labOf = (hex) => {
  const [r, g, b] = rgb(hex).map(lin);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
};

// CIE76 colour difference between two sRGB hex colours
export function deltaE(a, b) {
  const p = labOf(a), q = labOf(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// sets (or clears) the --cb-* properties on the root element so the DOM HUD bars follow the palette
export function applyCb(prefs, doc = globalThis.document) {
  const st = doc?.documentElement?.style;
  if (!st) return;
  const v = cbCssVars(cbPalette(prefs));
  for (const k of ['--cb-hp', '--cb-boss', '--cb-shield', '--cb-elite']) v[k] ? st.setProperty(k, v[k]) : st.removeProperty(k);
}
