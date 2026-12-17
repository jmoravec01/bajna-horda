// Ambient weather per dungeon, drawn on the play field's pixel canvas: a few procedural layers, no sheets. Each layer is
// stateless (every particle is a function of the time), costs one pass of fillRect a frame, stays at or under 25 % opacity
// and is off under reduced motion (the same gate as the pixel effects). It sits under the HUD, which is DOM.
import { fxAllowed } from './pixelfx.js';

export const MAX_ALPHA = 0.25;                       // the ceiling for any weather pixel in gameplay
// dungeon id -> weather; a dungeon not listed has none
export const WEATHER = {
  s4: 'fireflies',     // Černý les: fireflies in the dark forest
  s7: 'rain',          // Bouřná hora: the storm peak
  m5: 'rain',          // Rusalčí jezero: rain on the lake
  s9: 'snow',          // Šumavské hřebeny: light snow on the peaks
  m3: 'snow',          // Ledovec: the glacier
  s10: 'fog',          // Rašeliniště: the bog's mist
  s12: 'blizzard',     // Krakonošova vánice: the ice dungeon, the wind drives the snow
};
export const weatherFor = (dunId) => WEATHER[dunId] || null;
// how many particles each layer draws
const N = { snow: 46, blizzard: 80, rain: 56, fireflies: 12, godrays: 5, fog: 4, ash: 24, spores: 20, stars: 18, wind: 14, dust: 16, pebbles: 2, mist: 3, ripples: 6 };   // biome particles stay under the 60-rect cap per frame

const mod = (a, m) => ((a % m) + m) % m;

// draws one frame of weather `kind` (null: nothing) on the canvas of W x H pixels; gate: the reduced-motion/visibility check
export function drawWeather(ctx, kind, now, W, H, gate = fxAllowed) {
  if (!kind || !gate()) return;
  const t = now / 1000;
  ctx.save();
  ctx.globalAlpha = 1;
  if (kind === 'snow' || kind === 'blizzard') {
    const wind = kind === 'blizzard' ? 70 : 10, fall = kind === 'blizzard' ? 60 : 18;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < N[kind]; i++) {
      const x = mod(i * 97.3 - t * wind + Math.sin(t + i) * 3, W + 8) - 4, y = mod(i * 53.7 + t * fall, H + 8) - 4;
      const big = i % 3 === 0 ? 2 : 1;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.12 + ((i * 7) % 5) * 0.03);
      ctx.fillRect(Math.round(x), Math.round(y), big, big);
    }
  } else if (kind === 'rain') {
    ctx.fillStyle = '#bcd6ff';
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < N.rain; i++) {
      const x = mod(i * 61.3, W), y = mod(i * 83.1 + t * 240, H + 12) - 6;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 3);
    }
  } else if (kind === 'fireflies') {
    for (let i = 0; i < N.fireflies; i++) {
      const x = W * (0.5 + 0.42 * Math.sin(t * 0.13 + i * 2.1)), y = H * (0.5 + 0.36 * Math.sin(t * 0.11 + i * 1.7));
      const pulse = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.3);
      ctx.fillStyle = '#f4ff9a';
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.04 + 0.2 * pulse) * 0.5;
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);       // the glow
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.1 + 0.15 * pulse);
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  } else if (kind === 'ash') {                          // grey flakes sinking slowly over the lava
    ctx.fillStyle = '#b8b2aa';
    for (let i = 0; i < N.ash; i++) {
      const x = mod(i * 71.9 + Math.sin(t * 0.7 + i) * 4, W), y = mod(i * 47.3 + t * 9, H + 8) - 4;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.1 + ((i * 5) % 4) * 0.04);
      ctx.fillRect(Math.round(x), Math.round(y), i % 4 === 0 ? 2 : 1, 1);
    }
  } else if (kind === 'spores') {                       // pale green specks drifting up through the swamp and the cave
    ctx.fillStyle = '#d4f5b0';
    for (let i = 0; i < N.spores; i++) {
      const x = mod(i * 89.1 + Math.sin(t * 0.3 + i * 2) * 6, W), y = mod(H - i * 61.7 - t * 6, H + 8) - 4;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 0.9);
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.06 + 0.14 * pulse);
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  } else if (kind === 'stars') {                        // fixed pale points in the upper sky, each on its own slow twinkle
    ctx.fillStyle = '#dfe8ff';
    for (let i = 0; i < N.stars; i++) {
      const x = mod(i * 113.7, W), y = mod(i * 37.9, H * 0.6);
      const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + (i % 4) * 0.3) + i * 2.7);
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.05 + 0.2 * tw);
      ctx.fillRect(Math.round(x), Math.round(y), i % 5 === 0 ? 2 : 1, 1);
    }
  } else if (kind === 'wind') {                         // short pale streaks sweeping left across the peak
    ctx.fillStyle = '#e4e9f0';
    for (let i = 0; i < N.wind; i++) {
      const len = 3 + (i % 4), x = mod(i * 97.1 - t * (90 + (i % 3) * 25), W + 12) - 6, y = mod(i * 59.3 + t * 4, H);
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.1 + ((i * 3) % 4) * 0.04);
      ctx.fillRect(Math.round(x), Math.round(y), len, 1);
    }
  } else if (kind === 'dust') {                         // stone: dust motes sinking and swaying, a pebble falls now and then
    ctx.fillStyle = '#c9bfa8';
    for (let i = 0; i < N.dust; i++) {
      const x = mod(i * 67.1 + Math.sin(t * 0.4 + i) * 5, W), y = mod(i * 41.3 + t * 5, H + 8) - 4;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.08 + ((i * 3) % 4) * 0.04);
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.fillStyle = '#8a8478';
    for (let k = 0; k < N.pebbles; k++) {                // each slot: a 7-9 s cycle, falling in its first 40 %, then still
      const P = 7 + k * 2, s = t + k * 3.1, ph = mod(s, P) / P;
      if (ph >= 0.4) continue;
      const x = mod(Math.floor(s / P) * 83.7 + k * 40, W - 2), y = (ph / 0.4) * H * 0.85;
      ctx.globalAlpha = MAX_ALPHA * 0.8;
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  } else if (kind === 'mist') {                         // lake: slow pale wisps drifting across, ripples that widen and fade
    ctx.fillStyle = '#cfe9f5';
    for (let i = 0; i < N.mist; i++) {
      const w = 24 + (i % 2) * 16, x = mod(i * 131.7 + t * (4 + i), W + w) - w, y = H * (0.25 + 0.25 * i) + Math.sin(t * 0.2 + i) * 6;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.11 + 0.05 * Math.sin(t * 0.3 + i * 2.1));
      ctx.fillRect(Math.round(x), Math.round(y), w, 1 + (i % 2));
    }
    for (let i = 0; i < N.ripples; i++) {                // a fixed spot per ripple; its 1 px dash widens and fades on its own cycle
      const P = 4 + (i % 3) * 1.5, ph = mod(t + i * 1.7, P) / P;
      const cx = mod(i * 97.9, W - 8) + 4, cy = H * 0.3 + mod(i * 53.3, H * 0.6);
      const len = 1 + Math.round(ph * 5);
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.2 * (1 - ph));
      ctx.fillRect(Math.round(cx - len / 2), Math.round(cy), len, 1);
    }
  } else if (kind === 'godrays') {
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < N.godrays; i++) {
      const x = mod(W * (i + 0.5) / N.godrays + Math.sin(t * 0.1 + i) * 14, W), w = 6 + (i % 2) * 4;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.05 + 0.03 * Math.sin(t * 0.3 + i * 1.9));
      ctx.fillRect(Math.round(x), 0, w, H);
    }
  } else if (kind === 'fog') {
    ctx.fillStyle = '#d8dde6';
    for (let i = 0; i < N.fog; i++) {
      const y = mod(H * (i / N.fog) + Math.sin(t * 0.2 + i) * 12, H + 40) - 20;
      ctx.globalAlpha = Math.min(MAX_ALPHA, 0.1 + 0.04 * Math.sin(t * 0.25 + i * 2.3));
      ctx.fillRect(0, Math.round(y), W, 28);
    }
  }
  ctx.restore();
}
