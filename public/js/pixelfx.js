// Pixel effects from pixelfx (MIT, see public/fx/LICENSE-pixelfx.txt): pre-baked half-scale sprite sheets in public/fx/,
// drawn with drawImage at the game's own pixel scale. Everything here runs from data the client already gets in the
// snapshot and its events (no protocol change). Off when reduced motion is on or the tab is hidden; at most CAP at once.
import { WEAPONS } from '../shared/data.js';
import { prefs } from './fx.js';

export const CAP = 40;
const RM = '(prefers-reduced-motion: reduce)';
const FADE = 0.25;                                   // seconds a timed effect fades out over
// minimum gap between two spawns of the same effect (ms): many hits in one tick show as one spark
export const RATE = {
  hit: 90, poof: 90, chain: 120, gem: 60, coin: 120, club: 150, dodge: 200, 'noon-ring': 300, 'frost-ring': 300, bomb: 120,
  'cast-proj': 100, 'cast-orbit': 100, 'cast-homing': 100, 'cast-turret': 100, 'cast-boomerang': 100, 'cast-melee': 100, 'cast-sweep': 100, legend: 300,
  'boss-out': 400, 'boss-blast': 1000, 'boss-shatter': 1000,
};
const LOOP_LIFE = 2;                                 // seconds a looping effect runs when the event gives no life
// a cast flash is cut short: the first frames show the shot leaving the weapon
export const CAST = { proj: 'cast-proj', orbit: 'cast-orbit', homing: 'cast-homing', turret: 'cast-turret', boomerang: 'cast-boomerang', sweep: 'cast-sweep' };   // weapon kind -> effect

// the gate: no effects under reduced motion, and none while the tab is hidden (rAF stops there anyway)
export const fxAllowed = () => !prefs.reduce && !globalThis.matchMedia?.(RM).matches && !(typeof document !== 'undefined' && document.hidden);

// manifest entries -> the fields the pool reads; a broken entry throws, so a bad bake fails loudly
export function parseManifest(m) {
  if (!m || typeof m !== 'object' || !m.effects || typeof m.effects !== 'object') throw new Error('pixelfx: no effects in the manifest');
  const ok = (v) => Number.isInteger(v) && v > 0;
  const out = {};
  for (const [key, e] of Object.entries(m.effects)) {
    const good = typeof e.file === 'string' && Array.isArray(e.frame) && e.frame.length === 2 && e.frame.every(ok)
      && ok(e.frames) && ok(e.cols) && typeof e.fps === 'number' && e.fps > 0
      && Array.isArray(e.anchor) && e.anchor.length === 2 && e.anchor.every(Number.isFinite) && typeof e.loop === 'boolean';
    if (!good) throw new Error('pixelfx: bad manifest entry ' + key);
    out[key] = { file: e.file, w: e.frame[0], h: e.frame[1], frames: e.frames, cols: e.cols, fps: e.fps, ax: e.anchor[0], ay: e.anchor[1], loop: e.loop };
  }
  return out;
}

// the frame shown at `age` seconds: loops wrap, one-shots hold their last frame until they end
export function frameAt(d, age) {
  const i = Math.floor(age * d.fps);
  return d.loop ? ((i % d.frames) + d.frames) % d.frames : Math.min(i, d.frames - 1);
}
// a timed effect ends at its life; an untimed one-shot when its frames run out; an untimed loop never
export function finished(d, age, life) {
  if (life != null) return age >= life;
  return !d.loop && Math.floor(age * d.fps) >= d.frames;
}

// the auras under bosses and elites (keys 'aura-*') are the last to go when the pool is full
export const isAura = (key) => key.startsWith('aura-');

export class Pool {
  constructor({ cap = CAP, defs = {}, sheets = {}, gate = fxAllowed } = {}) {
    Object.assign(this, { cap, defs, sheets, gate, list: [], last: new Map(), byKey: new Map(), haz: new Map() });
  }
  // one new instance; at the cap the oldest non-aura goes (an aura only when nothing else is left)
  add(key, x, y, now, life, follow = null) {
    const d = this.defs[key];
    if (!d) return null;
    if (this.list.length >= this.cap) {
      let i = this.list.findIndex((x) => !isAura(x.key));
      if (i < 0) i = 0;
      const [old] = this.list.splice(i, 1);
      if (old.follow != null) this.byKey.delete(old.follow);
    }
    const inst = { key, x, y, t: now, life: life ?? (d.loop ? LOOP_LIFE : null), follow, seen: now };
    this.list.push(inst);
    if (follow != null) this.byKey.set(follow, inst);
    return inst;
  }
  // a one-off at (x, y); null when the gate is shut, the effect is unknown or it is inside its rate gap
  spawn(key, x, y, now, life) {
    if (!this.defs[key] || !this.gate()) return null;
    const gap = RATE[key] || 0;
    if (gap && now - (this.last.get(key) ?? -Infinity) < gap) return null;
    this.last.set(key, now);
    return this.add(key, x, y, now, life);
  }
  // the same as spawn, without the rate gap: one event that hits several points (a chain) shows all of them
  burst(key, x, y, now) {
    return this.defs[key] && this.gate() ? this.add(key, x, y, now, null) : null;
  }
  // an effect that stays on something: created once per key, moved to (x, y) each snapshot, pruned when it stops coming
  follow(k, key, x, y, now) {
    if (!this.defs[key] || !this.gate()) return null;
    let inst = this.byKey.get(k);
    if (!inst) inst = this.add(key, x, y, now, null, k);
    if (inst) { inst.x = x; inst.y = y; inst.seen = now; }
    return inst;
  }
  prune(now, ttl = 400) {
    this.list = this.list.filter((inst) => {
      if (inst.follow == null || now - inst.seen <= ttl) return true;
      this.byKey.delete(inst.follow);
      return false;
    });
  }
  // draws every live instance on the play field's pixel canvas; sx/sy map world to canvas, vis (optional) culls.
  // under: true draws only the auras (before the enemies), false everything else (after), undefined all of it
  draw(ctx, now, sx, sy, vis, under) {
    if (!this.list.length) return;
    this.list = this.list.filter((inst) => {
      const d = this.defs[inst.key], age = (now - inst.t) / 1000;
      if (age < 0) return true;
      if (finished(d, age, inst.life)) { if (inst.follow != null) this.byKey.delete(inst.follow); return false; }
      if (under !== undefined && isAura(inst.key) !== under) return true;
      const img = this.sheets[inst.key];
      if (!img || (vis && !vis(inst.x, inst.y, 60))) return true;
      const f = frameAt(d, age), left = inst.life == null ? 1 : inst.life - age;
      ctx.globalAlpha = (left < FADE ? Math.max(0, left / FADE) : 1) * (inst.alpha ?? 1);
      const X = Math.round(sx(inst.x)), Y = Math.round(sy(inst.y)), S = inst.sc ?? 1, sxy = [img, (f % d.cols) * d.w, Math.floor(f / d.cols) * d.h, d.w, d.h];
      if (inst.ang == null) ctx.drawImage(...sxy, X - d.ax * S, Y - d.ay * S, d.w * S, d.h * S);
      else { ctx.save(); ctx.translate(X, Y); ctx.rotate(inst.ang); ctx.drawImage(...sxy, -d.ax * S, -d.ay * S, d.w * S, d.h * S); ctx.restore(); }   // a cast flash turns to the shot's direction
      return true;
    });
    ctx.globalAlpha = 1;
  }
}

export const fxPool = new Pool();

// loads public/fx/manifest.json and the sheets; resolves once the sheets it could load are in the pool
let loading = null;
export const loadPixelFx = (base = 'fx/') => (loading ||= fetchPixelFx(base));
async function fetchPixelFx(base) {
  const res = await fetch(base + 'manifest.json');
  if (!res.ok) throw new Error('pixelfx: manifest ' + res.status);
  const defs = parseManifest(await res.json()), sheets = {};
  await Promise.all(Object.entries(defs).map(([k, d]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { sheets[k] = img; resolve(); };
    img.onerror = () => resolve();
    img.src = base + d.file;
  })));
  Object.assign(fxPool, { defs, sheets });
  return fxPool;
}

// ---------- events (snap.v) ----------
const WEAPON_RING = { kyj: 'club', pest: 'club', poledne: 'noon-ring', zvon: 'frost-ring' };   // pulse weapons that ring the ground
const MELEE_SWING = { kyj: 1, pest: 1 };                                                       // the club and the stone fist also get a swing flash
const ME_EVENTS = { L: 'level-up', g: 'gem', $: 'coin', M: 'magnet', v: 'revive' };
const LIFE = { shield: 0.6, heart: 0.9, magnet: 1.6, legend: 1.6, 'cast-proj': 0.35, 'cast-orbit': 0.35, 'cast-homing': 0.4, 'cast-turret': 0.3, 'cast-boomerang': 0.4, 'cast-melee': 0.45, 'cast-sweep': 0.5 };
export function fxEvents(pool, snap, meId, now) {
  const me = snap.p?.find((p) => p[0] === meId);
  for (const v of snap.v || []) {
    switch (v[0]) {
      case 'h': pool.spawn('hit', v[1], v[2], now); break;
      case 'k': pool.spawn('crit', v[1], v[2], now); break;
      // a boss dies: the blast at once, the shards a beat later (a future start: the pool draws nothing before it), the gold burst on top
      case 'd': if (v[3] === 2) { pool.spawn('boss-blast', v[1], v[2], now); pool.spawn('boss-shatter', v[1], v[2], now + 250); pool.spawn('boss-out', v[1], v[2], now); } else pool.spawn('poof', v[1], v[2], now); break;
      case 'b': pool.spawn('bomb', v[1], v[2], now); break;
      case 'c': for (let i = 0; i < Math.min(3, v[1].length >> 1); i++) pool.burst('chain', v[1][i * 2], v[1][i * 2 + 1], now); break;
      case 'r': {
        const w = WEAPONS[v[4]], key = w && WEAPON_RING[w.id];
        if (key && v.length <= 5) { pool.spawn(key, v[1], v[2], now); if (MELEE_SWING[w.id]) pool.spawn('cast-melee', v[1], v[2], now, LIFE['cast-melee']); }
        break;
      }
      // a shot: the flash of its weapon family, turned to the direction when the event carries one (v[4])
      case 'f': { const w = WEAPONS[v[3]], key = w && CAST[w.kind]; if (key) { const inst = pool.spawn(key, v[1], v[2], now, LIFE[key]); if (inst && v.length > 4) inst.ang = v[4]; } break; }
      case 'B': {
        const k = v[1], b = (snap.e || []).find((e) => e[1] === 5 + k), at = b ? [b[2], b[3]] : me ? [me[1], me[2]] : null;
        if (at) pool.spawn('boss-in', at[0], at[1], now);
        break;
      }
      case 'S': {
        const h = snap.sh?.[v[1]];
        if (h && v[2]) pool.spawn('shrine', h[0], h[1], now);
        break;
      }
      // my own feedback: a heart heals me (and the heart glow stays), a dodge puts a shield bubble over the parry, my death lets the soul rise
      case '+': if (v[1] === meId && me) { pool.spawn('heart', me[1], me[2], now, LIFE.heart); pool.spawn('heal', me[1], me[2], now); } break;
      case 'm': if (v[1] === meId && me) { pool.spawn('dodge', me[1], me[2], now); pool.spawn('shield', me[1], me[2], now, LIFE.shield); } break;
      case 'x': if (v[1] === meId && me) pool.spawn('soul', me[1], me[2], now); break;
      // the chest: an evolution chest (flag 1) gets the golden burst
      case 'C': if (v[1] === meId && me) pool.spawn(v[2] ? 'legend' : 'chest', me[1], me[2], now, v[2] ? LIFE.legend : undefined); break;
      default: {
        const key = ME_EVENTS[v[0]];
        if (key && v[1] === meId && me) pool.spawn(key, me[1], me[2], now, LIFE[key]);
      }
    }
  }
}

// ---------- per snapshot: zones and frozen bosses follow their objects; a telegraphed blast that vanishes goes off ----------
const ZONE = { 5: 'poison', 6: 'puddle' };        // jed (poison cloud), louze (puddle)
// a boss's aura follows its dungeon's theme (deco in shared/data.js: the dungeon has no element field); a theme with no
// glow of its own gets the neutral one
const THEME_AURA = {
  graves: 'aura-shadow', bones: 'aura-shadow', skulls: 'aura-shadow', hunt: 'aura-shadow',
  lava: 'aura-fire', castle: 'aura-fire',
  storm: 'aura-rage', ruins: 'aura-rage',
  ice: 'aura-frost', snow: 'aura-frost', peaks: 'aura-frost',
};
export const auraFor = (dun) => THEME_AURA[dun?.deco] || 'aura-neutral';
export function fxSnapshot(pool, snap, meId, now, dun = null) {
  for (const o of snap.o || []) if (o[6] > 0 && ZONE[o[1]]) pool.follow('z' + o[0], ZONE[o[1]], o[2], o[3], now);
  for (const e of snap.e || []) if (e[1] >= 6 && e[1] < 10 && (e[5] & 2)) pool.follow('f' + e[0], 'frost-boss', e[2], e[3], now);
  // auras: every boss gets one (they go first); an elite gets one only while the pool has room under the cap
  for (const e of snap.e || []) if (e[1] >= 6 && e[1] < 10) { const a = pool.follow('a' + e[0], auraFor(dun), e[2], e[3], now); if (a) Object.assign(a, { alpha: 0.6, sc: 2 }); }   // twice the sheet: it shows round the boss, not only under it
  for (const e of snap.e || []) {
    if (e[1] !== 5) continue;
    const k = 'a' + e[0];
    if (!pool.byKey.has(k) && pool.list.length >= pool.cap) continue;
    const a = pool.follow(k, 'aura-elite', e[2], e[3], now); if (a) Object.assign(a, { alpha: 0.6, sc: 1.5 });
  }
  const me = snap.p?.find((p) => p[0] === meId);
  // the new dungeons' hazards, each on the object the snapshot carries: the gust swirls round me while it blows (wd), the
  // two gates glow (gt), the marked player wears the glyph (mk), the tide's edge near me surges (tr, the arena is a disc at 0,0),
  // the peat pools bubble (hz kind 2)
  if (snap.wd && me) pool.follow('wind', 'wind', me[1], me[2], now);
  (snap.gt || []).forEach((g, i) => pool.follow('gate' + i, 'gate', g[0], g[1], now));
  if (snap.mk) { const m = snap.p?.find((p) => p[0] === snap.mk); if (m) pool.follow('mark', 'mark', m[1], m[2], now); }
  if (snap.tr && me) { const d = Math.hypot(me[1], me[2]); if (d > snap.tr - 160) { const a = Math.atan2(me[2], me[1]); pool.follow('surge', 'surge', Math.cos(a) * snap.tr, Math.sin(a) * snap.tr, now); } }
  for (const h of snap.hz || []) if (h[5] === 2) pool.follow('bog' + h[0], 'bog', h[1], h[2], now);
  const seen = new Map();
  for (const h of snap.hz || []) if (h[5] === 0) seen.set(h[0], { x: h[1], y: h[2], fuse: h[4] });
  for (const [id, last] of pool.haz) {
    // gone from the snapshot while its fuse was out and it was near me (the server only sends what is near): it went off
    if (!seen.has(id) && last.fuse <= 0.2 && me && (last.x - me[1]) ** 2 + (last.y - me[2]) ** 2 < 250 * 250) pool.spawn('bomb', last.x, last.y, now);
  }
  pool.haz = seen;
  pool.prune(now);
}
