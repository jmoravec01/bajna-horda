// The boss arena (shared/sim.js: bossArena): the closed ring round a stage boss, drawn from the snapshot field ar = [x, y, r, ramp].
// r grows from 0 to the full radius over the dungeon's `grow` seconds: that growth is the forming telegraph. ramp is my hp loss
// per second while outside (0 inside, or in the grace): a red veil on the screen edge shows it. Procedural only (no sheets, no
// pixelfx pool slots, so the 40-effect cap is not touched): a darker veil outside, a ring of flames on the edge, one pass a frame.
// Off while the tab is hidden; under reduced motion the ring is drawn still (no flicker, no veil pulse).
import { fxAllowed } from './pixelfx.js';

// the ring's colours per theme: [flame outer, flame core, the veil (a near-black tint of the theme, so it darkens any ground)]
export const THEME = {
  fire: ['#ff7a1a', '#ffd23f', '#140400'],
  frost: ['#bfefff', '#ffffff', '#040a14'],
  poison: ['#8fe04a', '#d8ff7a', '#081204'],
  lightning: ['#b9a8ff', '#f4f0ff', '#0a0818'],
  spirit: ['#7ff0ff', '#d8f8ff', '#050a10'],
  neutral: ['#ff5a5a', '#ffb0a0', '#0c0404'],
};
// dungeon deco -> theme (the same deco as the boss aura in pixelfx.js THEME_AURA; a deco not listed is neutral)
export const THEME_OF = {
  lava: 'fire', castle: 'fire',
  ice: 'frost', snow: 'frost',
  peat: 'poison', reeds: 'poison', forest: 'poison',
  storm: 'lightning',
  graves: 'spirit', bones: 'spirit', skulls: 'spirit', hunt: 'spirit',
};
export const themeFor = (deco) => (THEME_OF[deco] && THEME[THEME_OF[deco]] ? THEME_OF[deco] : 'neutral');

export const FADE = 1;          // seconds the ring takes to fade out after the boss dies (the snapshot stops carrying ar)
export const FLAMES = 48;        // flames round the edge
const MAX_VEIL = 0.4;            // the darkest the outside gets
const MAX_DANGER = 0.32;         // the reddest the screen edge gets (at the ramp cap)
export const WARN_PCT = 10;      // the stage boss below this share of its hp: the ring flashes (it is about to open)
export const CLOSE_FLASH = 0.4;  // seconds of the bright flash when the boss dies and the ring goes
export const HINT_NEAR = 40;     // world px: within this of the wall (or outside) the edge hint shows even with the ring on screen

// keeps the ring between snapshots: the last ar, when it was seen, and the fade
export class ArenaTrack {
  constructor() { this.cur = null; this.seen = 0; }
  // ar: the snapshot field (or undefined); returns the view to draw, or null when there is nothing to draw
  view(ar, now) {
    if (ar) { this.cur = { x: ar[0], y: ar[1], r: ar[2], ramp: ar[3] || 0 }; this.seen = now; return { ...this.cur, alpha: 1 }; }
    if (!this.cur) return null;
    const k = 1 - (now - this.seen) / 1000 / FADE;
    if (k <= 0) { this.cur = null; return null; }
    // the first CLOSE_FLASH s of the fade: the bright flash of the close (the boss is dead)
    const fl = Math.max(0, 1 - (now - this.seen) / 1000 / CLOSE_FLASH);
    return { ...this.cur, ramp: 0, alpha: k, flash: fl };
  }
}

// the stage boss's hp share (me.boss in the snapshot, 0 when none is alive) at or below the warning share
export const bossWarn = (pct) => pct > 0 && pct <= WARN_PCT;

// the edge hint: an arrow on the screen edge toward the ring's centre, shown when the centre is off screen or I am within
// HINT_NEAR of the wall (or outside). hero: my world position. null: no hint (the ring is on screen and I am well inside).
export function arenaHint(v, hero, sx, sy, W, H) {
  if (!v || !(v.alpha > 0) || !(v.r > 0)) return null;
  const cx = sx(v.x), cy = sy(v.y);
  const onScreen = cx >= 0 && cx <= W && cy >= 0 && cy <= H;
  const near = Math.hypot(hero.x - v.x, hero.y - v.y) > v.r - HINT_NEAR;
  if (onScreen && !near) return null;
  const a = Math.atan2(cy - H / 2, cx - W / 2);
  const k = Math.min((W / 2 - 12) / Math.max(1e-3, Math.abs(Math.cos(a))), (H / 2 - 12) / Math.max(1e-3, Math.abs(Math.sin(a))));
  return { ax: Math.round(W / 2 + Math.cos(a) * k), ay: Math.round(H / 2 + Math.sin(a) * k), a };
}

// the hint's arrow: a small triangle on the edge pointing toward the ring's centre (black frame, theme core colour, like the boss markers)
export function drawArenaHint(ctx, hint, deco) {
  if (!hint) return;
  const th = THEME[themeFor(deco)], ux = Math.cos(hint.a), uy = Math.sin(hint.a), px = -uy, py = ux;   // u: toward the centre, p: across
  const tri = (s, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(Math.round(hint.ax + ux * 7 * s), Math.round(hint.ay + uy * 7 * s));
    ctx.lineTo(Math.round(hint.ax - ux * 4 * s + px * 4 * s), Math.round(hint.ay - uy * 4 * s + py * 4 * s));
    ctx.lineTo(Math.round(hint.ax - ux * 4 * s - px * 4 * s), Math.round(hint.ay - uy * 4 * s - py * 4 * s));
    ctx.closePath(); ctx.fill();
  };
  ctx.save();
  ctx.globalAlpha = 0.95; tri(1.3, '#000'); tri(1, th[1]);
  ctx.restore();
}

// the frame's pixel work: a dark veil outside the ring (one even-odd path), the flames, the ring line, the forming dash,
// the red edge when I am outside and the ramp runs. gate: the same check as the pixel effects (hidden tab: no drawing)
// v.warn: the stage boss is nearly down, the ring line blinks (still under reduced motion: bright, no blink);
// v.flash (0..1): the close, a bright ring line that fades (not under reduced motion)
export function drawArena(ctx, now, v, sx, sy, W, H, deco, full = 0, gate = fxAllowed) {
  if (!v || v.alpha <= 0) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  const still = !gate();                                  // reduced motion: the same ring, standing still
  const t = still ? 0 : now / 1000;
  const cx = sx(v.x), cy = sy(v.y), r = Math.max(1, v.r), th = THEME[themeFor(deco)];
  ctx.save();
  ctx.globalAlpha = 1;
  // the outside: a veil (even-odd: the whole field minus the disc)
  ctx.globalAlpha = MAX_VEIL * v.alpha;
  ctx.fillStyle = th[2];
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill('evenodd');
  // the flames along the edge: a flame leans outward, its height breathes with time and angle
  for (let i = 0; i < FLAMES; i++) {
    const a = i / FLAMES * Math.PI * 2;
    const h = 5 + 2.5 * Math.sin(t * 9 + i * 1.7) + 1.5 * Math.sin(t * 5.3 + i * 0.7);
    const w = 0.11, ca = Math.cos(a), sa = Math.sin(a);
    const lean = a + 0.18 * Math.sin(t * 6 + i);
    ctx.globalAlpha = 0.85 * v.alpha;
    ctx.fillStyle = th[0];
    ctx.beginPath();
    ctx.moveTo(Math.round(cx + Math.cos(a - w) * r), Math.round(cy + Math.sin(a - w) * r));
    ctx.lineTo(Math.round(cx + Math.cos(lean) * (r + h)), Math.round(cy + Math.sin(lean) * (r + h)));
    ctx.lineTo(Math.round(cx + Math.cos(a + w) * r), Math.round(cy + Math.sin(a + w) * r));
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.9 * v.alpha;
    ctx.fillStyle = th[1];
    ctx.beginPath();
    ctx.moveTo(Math.round(cx + ca * (r - 1)), Math.round(cy + sa * (r - 1)));
    ctx.lineTo(Math.round(cx + Math.cos(lean) * (r + h * 0.5)), Math.round(cy + Math.sin(lean) * (r + h * 0.5)));
    ctx.lineTo(Math.round(cx + ca * (r + 1)), Math.round(cy + sa * (r + 1)));
    ctx.closePath(); ctx.fill();
  }
  // the edge line; while the ring is still forming, a dashed telegraph at its growing radius
  ctx.globalAlpha = 0.7 * v.alpha;
  ctx.strokeStyle = th[1]; ctx.lineWidth = 1;
  if (full && v.r < full - 0.5) ctx.setLineDash?.([4, 3]);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash?.([]);
  // the pre-close telegraph: the stage boss is nearly down (a blinking, brighter ring line; still under reduced motion), and the close flash
  if (v.warn) {
    ctx.globalAlpha = (still ? 0.9 : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 12))) * v.alpha;
    ctx.strokeStyle = th[1]; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }
  if (!still && v.flash > 0) {
    ctx.globalAlpha = 0.9 * v.flash * v.alpha; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }
  // me outside and the ramp runs: the screen edge turns red, stronger with the ramp (its cap is 12 % a second)
  if (v.ramp > 0) {
    ctx.globalAlpha = Math.min(MAX_DANGER, 0.05 + v.ramp / 12 * MAX_DANGER) * (still ? 1 : 0.8 + 0.2 * Math.sin(t * 8));
    ctx.fillStyle = '#ff2a1a';
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill('evenodd');
  }
  ctx.restore();
}

export const arenaTrack = new ArenaTrack();
