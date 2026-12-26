// Scene: interpolates between two snapshots. Renderer: draws one frame onto the small pixel canvas.
import { DUNGEON, ARCH, CLASS, ARM, WEAPONS } from '../shared/data.js';
import { SWEEP_ARC, weaponStats, applyEvolution, THORNS, THORN_R, THORN_HURT, FOG_R } from '../shared/sim.js';
import { bossSprite } from './bosses.js';
import { companionSprite, armSprite, armGlow, heroSkin, heroSprite, wornSkin, enemySprite, enemyRadius, enemyFor, objSprite, pickSprite, bulletSprite, ground, text, textWidth, contrasted } from './sprites.js';
import { shakeOffset, drawParticle, drawCrack, prefs } from './fx.js';
import { fxPool } from './pixelfx.js';
import { still, fireOn, fxOn, drawFire, drawBurnFlame, drawTorches, trailAngle, bulletSheet, shotSheet } from './fire.js';
import { bossTrailStep, drawBossTrail } from './boss-trail.js';
import { drawDecals, drawJuice, pruneJuice, getWhiteSilhouette, hitFlashState, drawHitSparks, drawHitFeedback, drawBossIntro } from './juice.js';
import { weatherFor, drawWeather } from './weather.js';
import { particleKindOf, darkTintOf, DARK_EDGE_MAX } from './biome.js';
import { cbPalette, CB_PAL } from './cb.js';
import { drawActorShadow } from './actor-shadow.js';
import { drawPickupGlow } from './pickup-glow.js';
import { groundVarPattern } from './ground-var.js';
import { TerrainView, FOOT } from './terrain-view.js';
import { EventView } from './events-view.js';
import { heroPoolTint } from './hero-light.js';
import { offChip, drawOffChip, OFF_COL } from './offscreen.js';
import { miniDots, MM_COL, MM_SIZE } from './minimap.js';
const PARTNER_COL = ['#ffd23f', '#5ab0ff', '#ff7ab8', '#7ee05a'];   // a partner's chip takes the colour of his ping (player id order)
export const view = { res: 1, low: false };     // res 2 = HD: a 2x canvas, camera and sprites move in half-pixel steps; low = no weather layer (set from the graphics setting)
import { drawArena, arenaTrack, arenaHint, drawArenaHint, bossWarn } from './arena.js';
import { t, nm, t as tr, EMO } from './i18n.js';
const emo = (ctx, s, x, y, px = 14) => { ctx.shadowColor = '#000'; ctx.shadowBlur = 3; ctx.font = px + 'px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(s, x, y); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; };

export class Scene {
  constructor(dun, meId, players) {
    this.dun = dun; this.meId = meId; this.players = players;     // players: [{id, name, cls}]
    this.cur = null; this.prev = null; this.pm = { e: new Map(), o: new Map(), p: new Map(), g: new Map() };
    this.tCur = 0; this.interval = 100; this.fx = []; this.atk = new Map(); this.cam = [0, 0];
    this.ev = new EventView(dun);                               // the map events (events-view.js)
    this.hzFuse = new Map();                                    // hazard id -> the largest fuse seen (the telegraph f0)
  }
  get land() { return (this.terrain ||= new TerrainView(this.dun)); }   // the ground of this run (terrain-view.js); land.t is its Terrain
  push(snap, now) {
    if (snap.tb) this.land.fallen(snap.tb, now, !this.cur);
    if (snap.fl || this.terrain) this.land.pour(snap.fl);   // the pools of Vodník and Čert
    if (this.cur) {
      this.interval = Math.min(250, Math.max(40, this.interval * 0.8 + (now - this.tCur) * 0.2));
      this.pm.e = new Map(this.cur.e.map((a) => [a[0], a])); this.pm.o = new Map(this.cur.o.map((a) => [a[0], a])); this.pm.p = new Map(this.cur.p.map((a) => [a[0], a])); this.pm.g = new Map(this.cur.g.map((a) => [a[0], a]));
    }
    this.prev = this.cur; this.cur = snap; this.tCur = now; this.evNew = this.ev.push(snap, this.meId);
    for (const v of snap.v) { this.addFx(v, now); if (v[0] === 'r' && v.length < 6) (this.ringAt ||= new Map()).set(v[4], now); }
    this.idleRings(snap, now);
  }
  // the sim only fires a pulse weapon (noon ring, bell) while something is in reach; draw the ring on its cooldown anyway so it never looks dead (visual only: with nothing near it hurts nothing)
  idleRings(snap, now) {
    const me = snap.p.find((p) => p[0] === this.meId) || snap.p[0];
    if (!me || !snap.me?.w || me[5]) return;
    for (const [wix, lvl] of snap.me.w) {
      const d = WEAPONS[wix];
      if (d?.kind !== 'pulse') continue;
      const st = weaponStats(d.id, lvl), last = (this.ringAt ||= new Map()).get(wix);
      if (last === undefined) { this.ringAt.set(wix, now); continue; }
      if (now - last < st.cd * 1000) continue;
      this.ringAt.set(wix, now);
      this.addFx(['r', me[1], me[2], st.area, wix], now);
    }
  }
  alpha(now) { return this.fa ?? Math.min(1.1, Math.max(0, (now - this.tCur) / this.interval)); }   // fa: offline run, progress inside the current sim step (not wall-clock, which beats against the display refresh rate)
  addFx(v, now) {
    const k = v[0];
    if (k === 'h') this.fx.push({ k, x: v[1], y: v[2], t: now, d: 110 });
    else if (k === 'k') this.fx.push({ k, x: v[1], y: v[2], t: now, d: 260 });
    else if (k === 'd') this.fx.push({ k, x: v[1], y: v[2], t: now, d: v[3] ? 600 : 300, big: v[3] });
    else if (k === 'r') { const arc = v.length > 5; const e = { k, x: v[1], y: v[2], r: v[3], w: v[4], t: now, d: arc ? 200 : v[4] === 7 ? 480 : 260 }; if (arc) e.ang = v[5]; this.fx.push(e); }
    else if (k === 'b') this.fx.push({ k, x: v[1], y: v[2], r: v[3], t: now, d: 320 });
    else if (k === 'c') this.fx.push({ k, pts: v[1], t: now, d: 160 });
    else if (k === 'a') this.atk.set(v[3], { t: now, w: v[4] });
  }
}

const lerp = (a, b, t) => a + (b - a) * t;
const dunAvg = new Map();     // dungeon id -> ground average, computed once per dungeon (the A4 outline metric)
const groundAvg = (d, gp) => {
  let a = dunAvg.get(d.id);
  if (!a) {
    const cv = gp.img, px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, n = cv.width * cv.height * 255; let r = 0, g = 0, b = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
    dunAvg.set(d.id, a = [r / n, g / n, b / n]);
  }
  return a;
};
const tintCache = new Map();
function tinted(c, col) {
  let m = tintCache.get(c); if (!m) tintCache.set(c, m = new Map());
  let t = m.get(col);
  if (!t) {
    t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
    const x = t.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    m.set(col, t);
  }
  return t;
}
// a sprite mirrored once, so a left-facing enemy is a plain copy (no save/scale/restore per enemy)
const mirrorCache = new WeakMap();
function mirrored(img) {
  let c = mirrorCache.get(img);
  if (!c) {
    c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.translate(img.width, 0); x.scale(-1, 1); x.drawImage(img, 0, 0); mirrorCache.set(img, c);
  }
  return c;
}
function disc(x, cx, cy, r, col, alpha = 1) {
  x.fillStyle = col; x.globalAlpha = alpha;
  for (let j = -r; j <= r; j++) { const hw = Math.floor(Math.sqrt(r * r - j * j)); x.fillRect(cx - hw, cy + j, hw * 2 + 1, 1); }
  x.globalAlpha = 1;
}
// the revive ring round a downed hero: 24 pixels, the green ones fill as the friend's 3 s run out (frac 0..1)
function reviveRing(x, cx, cy, frac) {
  const n = 24, on = Math.round(Math.min(1, frac) * n);
  x.globalAlpha = 0.9;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i / n * 6.2832; x.fillStyle = i < on ? '#7f7' : '#000'; x.fillRect(Math.round(cx + Math.cos(a) * 11), Math.round(cy + Math.sin(a) * 11), 2, 2); }
  x.globalAlpha = 1;
}
function ring(x, cx, cy, r, col, alpha = 1) {
  x.fillStyle = col; x.globalAlpha = alpha;
  const n = Math.max(12, Math.round(r * 5));
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832; x.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1); }
  x.globalAlpha = 1;
}
// a translucent crescent: a band of pixels along an arc (the kosa sweep)
function crescent(x, cx, cy, r, col, alpha, a0, a1, thick = 1) {
  x.fillStyle = col; x.globalAlpha = alpha;
  const n = Math.max(10, Math.round(Math.abs(a1 - a0) * r * 1.6));
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n;
    for (let k = 0; k < thick; k++) x.fillRect(Math.round(cx + Math.cos(a) * (r - k)), Math.round(cy + Math.sin(a) * (r - k)), 1, 1); }
  x.globalAlpha = 1;
}
function line(x, x0, y0, x1, y1, col) {
  x.fillStyle = col; x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (let n = 0; n < 400; n++) { x.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
// the held weapon, blade up at ang = 0, gripped at (gx, gy); +3 and more upgrade levels sparkle
export function drawHeld(x, held, gx, gy, ang, now) {
  const s = held.s, col = armGlow(held.plus);
  x.save(); x.translate(Math.round(gx), Math.round(gy)); x.rotate(ang); x.drawImage(s, -Math.round(s.px), -Math.round(s.py)); x.restore();
  if (!col) return;
  const len = s.py - 1, n = held.plus >= 9 ? 3 : held.plus >= 6 ? 2 : 1;
  x.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const u = (now / 420 + i / n) % 1, along = len * (0.25 + 0.75 * u), off = Math.sin(now / 90 + i * 2) * 2;
    x.globalAlpha = 1 - u * 0.6;
    x.fillRect(Math.round(gx + Math.sin(ang) * along + Math.cos(ang) * off), Math.round(gy - Math.cos(ang) * along + Math.sin(ang) * off), 1, 1);
  }
  x.globalAlpha = 1;
}
// ---------- attack animation: the hero swings / throws / casts when a weapon fires ----------
const ATK_MS = 300;
function atkFx(x, kind, wix, hx, hy, ang, t, skin, sleeve, held, now, weaponLevel = 1) {
  const ca = Math.cos(ang), sa = Math.sin(ang), e = Math.sin(Math.PI * t), R = Math.round;
  const hand = (ex, ey, hold) => { line(x, hx, hy, ex, ey, sleeve); if (hold && held) drawHeld(x, held, ex, ey, Math.atan2(ey - hy, ex - hx) + Math.PI / 2, now); x.fillStyle = skin; x.fillRect(R(ex) - 1, R(ey) - 1, 2, 2); };
  const obj = (ex, ey, a) => { const s = objSprite(wix); if (!s) return; x.save(); x.translate(R(ex), R(ey)); x.rotate(a + Math.PI / 2); x.drawImage(s, -(s.width >> 1), -(s.height >> 1)); if (weaponLevel > 1) { const evo = applyEvolution(WEAPONS[wix].id, weaponLevel); if (evo) { x.globalAlpha = 0.35; x.drawImage(tinted(s, evo.tint), -(s.width >> 1), -(s.height >> 1)); x.globalAlpha = 1; } } x.restore(); };
  const spark = (cx, cy, cols, n, spread) => { const f = (t * 24) | 0; for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(R(cx) + ((i * 5 + f * 3) % (spread * 2 + 1)) - spread, R(cy) + ((i * 3 + f * 5) % (spread * 2 + 1)) - spread, 1, 1); } };
  switch (kind) {
    case 'pulse':
      if (wix === 7) {                                                    // noon ring: both arms up, the sun flares
        hand(hx - 4, hy - 3 - 5 * e); hand(hx + 4, hy - 3 - 5 * e, true); disc(x, hx, R(hy - 10 - 2 * e), 2, '#ffe060', 1 - t);
      } else if (wix === 16) {                                           // zvon: the bell is lifted and rings, a golden pulse runs out
        hand(hx - 4, hy - 3 - 4 * e); hand(hx + 4, hy - 3 - 4 * e, true);
        if (!held) obj(hx + 4, hy - 10 - 4 * e, -Math.PI / 2);        // the bell in the raised hand, upright (-PI/2 cancels the flight rotation)
        ring(x, hx, hy, 3 + 13 * t, '#ffd23f', 1 - t);
        spark(hx, hy - 6, ['#ffe060', '#fff'], 4, 4);
      } else {                                                            // club / fist: a wide overhead swing with a trail
        const a = ang - 1.4 + 2.8 * Math.min(1, t * 1.5), r = 8, ex = hx + Math.cos(a) * r, ey = hy + Math.sin(a) * r;
        hand(ex, ey, true); if (!held) obj(ex + Math.cos(a) * 4, ey + Math.sin(a) * 4, a);
        if (t < 0.8 && prefs.wtrail !== false) for (let i = 1; i <= 5; i++) { const b = a - i * 0.3; x.globalAlpha = (1 - i / 6) * (1 - t); x.fillStyle = '#fff'; x.fillRect(R(hx + Math.cos(b) * 13), R(hy + Math.sin(b) * 13), 1, 1); x.globalAlpha = 1; }
      }
      break;
    case 'sweep': {                                                       // kosa: the blade swings across the same arc the sim hits
      const u = Math.min(1, t * 1.4), a = ang - SWEEP_ARC / 2 + SWEEP_ARC * u, r = 9, ex = hx + Math.cos(a) * r, ey = hy + Math.sin(a) * r;
      hand(ex, ey, true);
      if (t < 0.7) obj(ex + Math.cos(a) * 4, ey + Math.sin(a) * 4, a);
      break;
    }
    case 'homing': {                                                      // duch: both hands rise and the orbs leave
      const ex = hx + ca * 3, ey = hy - 5 - 3 * e, n = Math.min(4, WEAPONS[wix].count || 1);
      hand(ex, ey, true); hand(hx - 4, hy - 4 - 3 * e);
      for (let i = 0; i < n; i++) { const a = ang + (i - (n - 1) / 2) * 0.3, d = 3 + t * 15; x.globalAlpha = Math.max(0, 1 - t); x.fillStyle = i % 2 ? '#aee8ff' : '#eaf6ff'; x.fillRect(R(ex + Math.cos(a) * d), R(ey + Math.sin(a) * d), 2, 2); }
      x.globalAlpha = 1;
      break;
    }
    case 'proj': case 'boomerang': {                                      // wind up, then throw
      const d = t < 0.25 ? -3 * (t / 0.25) : -3 + 11 * Math.min(1, (t - 0.25) / 0.3), ex = hx + ca * (4 + d), ey = hy + sa * (4 + d) - (t < 0.25 ? 2 : 0);
      hand(ex, ey); if (t < 0.55) obj(ex + ca * 3, ey + sa * 3, ang);
      break;
    }
    case 'chain': {                                                       // one arm points at the target, sparks crackle
      const ex = hx + ca * 7, ey = hy + sa * 7; hand(ex, ey, true); hand(hx - 4, hy - 5); spark(ex, ey, ['#fff6a0', '#8ad0ff'], 5, 3); break;
    }
    case 'bomb': {                                                        // lob over the shoulder
      const u = Math.min(1, t / 0.6), ex = hx + ca * (-4 + 10 * u), ey = hy + sa * (-4 + 10 * u) - 8 * Math.sin(Math.PI * u);
      hand(ex, ey); if (u < 0.7) obj(ex, ey - 3, 0); break;
    }
    case 'zone': {                                                        // palm out, a puff of magic
      const ex = hx + ca * 6, ey = hy + sa * 6 + 1; hand(ex, ey, true);
      x.fillStyle = wix === 5 ? '#7ee05a' : '#6cf'; x.globalAlpha = 1 - t;
      for (let i = 0; i < 5; i++) { const an = i * 1.26 + t * 3, r = 2 + t * 8; x.fillRect(R(ex + Math.cos(an) * r), R(ey + Math.sin(an) * r * 0.7), 2, 2); }
      x.globalAlpha = 1; break;
    }
    case 'turret': hand(hx - 4, hy - 1 - 8 * e); hand(hx + 4, hy - 1 - 8 * e, true); spark(hx, hy - 6, ['#ffe060', '#fff'], 4, 5); break;
    case 'orbit': hand(hx - 5, hy - 4 - 2 * e); hand(hx + 5, hy - 4 - 2 * e, true); ring(x, hx, hy + 1, 9, '#c9a05a', 0.8 * (1 - t)); break;
  }
}
const ARM_IN_HAND = new Set(['pulse', 'chain', 'zone', 'turret', 'orbit', 'sweep', 'homing']);   // attacks where the hand (and the weapon in it) moves
const RING_COL = { 4: '#f5a142', 7: '#ffe060', 8: '#cfcfcf', 5: '#f0a', 6: '#aee', 12: '#b8c4d0', 16: '#ffd23f' };   // 12 kosa, 16 zvon
// bullet colours: 0 normal, 1 fire orange, 2 ice cyan, 3 poison green, 4 gold
// colour pass: enemy bullets and the aoe hazard are warm (orange-red, a light core); the hero's shots use weapon colours, never these
export const BULLET_COL = ['#ff6a1a', '#ffa030', '#4aa8e8', '#6ad04a', '#ffd23f'];
export const HAZARD_COL = '#ff4f1f';                      // the aoe hazard disc + ring (normal palette)
export const HAZARD_CB = CB_PAL.okabe.hazard;             // the same hazard in the colour-blind palette (Okabe-Ito vermillion)
export const BULLET_CB = CB_PAL.okabe.bullets;   // Okabe-Ito based, for colour-blind players (cb.js has the other types)

const CROWD = 120;

export function render(ctx, W, H, sc, now, lastDir) {
  const c = sc.cur;
  const cbp = cbPalette(prefs);   // colour-blind palette or null (the normal colours)
  if (!c) { ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H); return; }
  const a = Math.min(1, sc.alpha(now)), d = sc.dun;
  const me = c.p.find((p) => p[0] === sc.meId) || c.p[0];
  const pme = sc.pm.p.get(me[0]) || me;
  const cx = sc.camOverride ? sc.camOverride[0] : lerp(pme[1], me[1], a), cy = sc.camOverride ? sc.camOverride[1] : lerp(pme[2], me[2], a);
  const [shx, shy] = shakeOffset(now);                    // the world shakes, the HUD is DOM and does not
  sc.dbgCam = [cx, cy];
  const R = view.res, camX = Math.round((cx - W / 2) * R) / R + shx, camY = Math.round((cy - H / 2) * R) / R + shy;
  const calm = still();                                  // once a frame, not once per enemy
  const gp = ground(ctx, d);
  const vp = groundVarPattern(ctx, d?.id, prefs.gfx);   // HD only: sparse light and dark patches over the floor
  const floor = vp ? [gp, vp] : [gp];
  const sx = (x) => Math.round((x - camX) * R) / R, sy = (y) => Math.round((y - camY) * R) / R;
  const tv = d.terrain && sc.land;   // hills, hollows and pools (terrain-view.js)
  if (tv) tv.draw(ctx, camX, camY, W, H, sx, sy, now, { low: view.low, still: calm, cold: !!c.ar, floor });   // the floor is baked into its chunks
  else for (const p of floor) { ctx.save(); ctx.fillStyle = p; ctx.translate(-((camX % gp.size) + gp.size) % gp.size, -((camY % gp.size) + gp.size) % gp.size); ctx.fillRect(0, 0, W + gp.size, H + gp.size); ctx.restore(); }
  drawDecals(ctx, camX, camY, W, H, d?.deco, now);
  const evt = sc.ev.at(sc.prev ? lerp(sc.prev.k, c.k, a) : c.k), evv = evt && { camX, camY, W, H, sx, sy, now, still: calm, low: view.low, bright: groundAvg(d, gp).reduce((s, q) => s + q, 0) > 1.35 };
  if (evt) sc.ev.ground(ctx, evt, evv);                 // map events: the air and the marks on the ground, under everything that stands on it
  const vis = (x, y, m = 20) => x > camX - m && x < camX + W + m && y > camY - m && y < camY + H + m;
  const crowd = c.e.reduce((n, e) => n + vis(e[2], e[3], 0), 0) > CROWD;   // enemies on screen: cheaper HD shadows, same look
  // off-screen chips (chests, shrines, partners): the distance is from my hero (lerped), the clamp box is sc.offIns (set by game.js)
  const hwx = lerp(pme[1], me[1], a), hwy = lerp(pme[2], me[2], a), offIns = sc.offIns;
  // torches and braziers on the floor of the dark biomes (fire.js): under the sprites, off on graphics low
  drawTorches(ctx, d?.id, camX, camY, W, H, sx, sy, now, prefs.gfx === 'hd', (x, y) => !!tv && (!!tv.t.lies(x, y - FOOT) || tv.t.road(x, y - FOOT)));   // none stands in a pool, on a site or a road

  // m5 tide: the water outside the shore is a flat blue wash, the shore a pale ring (tr = shore radius)
  if (c.tr) {
    const cx0 = sx(0), cy0 = sy(0);
    ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#1f5a7a'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx0, cy0, c.tr, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore();
    ring(ctx, cx0, cy0, c.tr, '#bfeaff', 0.8);
  }
  // s27 kolovrat track: four arms turn round the centre (sp = the angle in thousandths of a radian; the sim hurts a hero an arm touches)
  if (c.sp !== undefined) {
    const cx0 = sx(0), cy0 = sy(0);
    ctx.save(); ctx.strokeStyle = '#f0d080'; ctx.globalAlpha = 0.55; ctx.lineWidth = 20 * R; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const a = c.sp / 1000 + k * Math.PI / 2; ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx0 + Math.cos(a) * 240 * R, cy0 + Math.sin(a) * 240 * R); ctx.stroke(); }
    ctx.restore();
  }
  // zones under everything
  for (const o of c.o) if (o[1] === 5 || o[1] === 6) {
    const p0 = sc.pm.o.get(o[0]) || o, x = lerp(p0[2], o[2], a), y = lerp(p0[3], o[3], a);
    if (!vis(x, y, o[5])) continue;
    const col = o[1] === 5 ? '#6ad04a' : '#4aa8e8', px = sx(x), py = sy(y), r = Math.round(o[5]);
    disc(ctx, px, py, r, col, 0.28); ring(ctx, px, py, r, col, 0.7);
    for (let i = 0; i < 5; i++) { const t = (now / 700 + i * 0.37 + o[0]) % 1, bx = px + Math.round(Math.sin(i * 2.4 + o[0]) * r * 0.6), by = py + Math.round(Math.cos(i * 1.7) * r * 0.5 - t * 8); ctx.fillStyle = col; ctx.globalAlpha = 1 - t; ctx.fillRect(bx, by, 2, 2); ctx.globalAlpha = 1; }
  }
  // shrines (team dungeons): a ring on the ground, a flag, a capture bar; an arrow at the screen edge points to the ones that are off screen
  for (const h of c.sh || []) {
    const held = h[3], col = held ? '#ffd23f' : '#9fd8ff', px = sx(h[0]), py = sy(h[1]);
    if (!vis(h[0], h[1], 30)) {
      const ch = prefs.offscreen ? offChip(px, py, W, H, Math.hypot(h[0] - hwx, h[1] - hwy), offIns, held ? 0.5 : 1) : null;
      if (ch) drawOffChip(ctx, ch, OFF_COL.shrine);
      continue;
    }
    disc(ctx, px, py, 26, col, held ? 0.2 : 0.1); ring(ctx, px, py, 26, col, held ? 0.9 : 0.55);
    ctx.fillStyle = '#000'; ctx.fillRect(px - 1, py - 15, 3, 18); ctx.fillStyle = '#6b4a2a'; ctx.fillRect(px, py - 14, 1, 16);
    ctx.fillStyle = '#000'; for (let i = 0; i < 7; i++) ctx.fillRect(px + 1, py - 15 + i, 10 - i, 1);
    ctx.fillStyle = col; for (let i = 0; i < 6; i++) ctx.fillRect(px + 1, py - 14 + i, 8 - i, 1);
    if (!held && h[2] > 0) { ctx.fillStyle = '#000'; ctx.fillRect(px - 10, py + 5, 20, 4); ctx.fillStyle = col; ctx.fillRect(px - 9, py + 6, Math.round(18 * h[2] / 100), 2); }
  }
  // s29: the way to the top of the mountain (sc.goal, set by game.js), at any distance
  if (sc.goal) {
    const ch = offChip(sx(sc.goal.x), sy(sc.goal.y), W, H, 0, { ...offIns, t: (offIns?.t || 0) + 16 });   // 16 px lower: in landscape the clock hangs there
    if (ch) { drawOffChip(ctx, ch, MM_COL.boss); const y0 = ch.y < H / 2 ? ch.y + 8 : ch.y - 15; for (let i = 0; i < 7; i++) { ctx.fillStyle = i < 2 ? '#f4f0e0' : '#9aa08a'; ctx.fillRect(ch.x - i, y0 + i, 2 * i + 1, 1); } }   // a small mountain says what the arrow leads to
  }
  // chests out of view (tiers 6 and 7): a gold chip at the edge; the sim sends the pickups within 290 px of the hero only
  if (prefs.offscreen) for (const g of c.g) if ((g[1] === 6 || g[1] === 7) && !vis(g[2], g[3], 30)) {
    const ch = offChip(sx(g[2]), sy(g[3]), W, H, Math.hypot(g[2] - hwx, g[3] - hwy), offIns);
    if (ch) drawOffChip(ctx, ch, OFF_COL.chest);
  }
  // pickups
  for (const g of c.g) {
    if (!vis(g[2], g[3])) continue;
    const s = pickSprite(g[1], cbp), bob = Math.round(Math.sin(now / 250 + g[0]) * 1), q = sc.pm.g.get(g[0]);
    const gx = sx(q ? lerp(q[2], g[2], a) : g[2]), gy = sy(q ? lerp(q[3], g[3], a) : g[3]);
    drawPickupGlow(ctx, prefs.gfx, prefs.reduce, gx, gy + bob, s.width, now, g[0]);   // HD only: soft warm halo behind the pickup
    ctx.drawImage(s, gx - (s.width >> 1), gy - (s.height >> 1) + bob);
  }

  // s11 piles: bones on the ground, the red ring shrinks as the 5 s run out (then a skel rises)
  for (const pl of c.pl || []) if (vis(pl[0], pl[1], 10)) {
    const px = sx(pl[0]), py = sy(pl[1]);
    disc(ctx, px, py, 6, '#d8d2c0', 0.6); ring(ctx, px, py, 6, '#e33', 0.3 + 0.7 * pl[2] / 5);
    ctx.fillStyle = '#2a2418'; ctx.fillRect(px - 2, py - 1, 1, 1); ctx.fillRect(px + 1, py - 1, 1, 1);
  }
  // s13 hell gates: two dark portals with a glowing rim
  for (const g of c.gt || []) if (vis(g[0], g[1], 20)) {
    const px = sx(g[0]), py = sy(g[1]);
    disc(ctx, px, py, 14, '#1a0404', 0.9); ring(ctx, px, py, 14, '#ff7a20', 0.9); ring(ctx, px, py, 9, '#ffe040', 0.5 + 0.3 * Math.sin(now / 200));
  }
  // s24 gravity wells (gw): two dark funnels with a violet rim; the pull reaches 150 px, drawn as a faint ring
  for (const w of c.gw || []) if (vis(w[0], w[1], 160)) {
    const px = sx(w[0]), py = sy(w[1]);
    ring(ctx, px, py, 150, '#9a6aff', 0.12); disc(ctx, px, py, 16, '#1a0a2a', 0.9); ring(ctx, px, py, 16, '#b08aff', 0.9); ring(ctx, px, py, 8, '#e0d0ff', 0.4 + 0.3 * Math.sin(now / 160));
  }
  // r4 chain (cn = the two linked heroes, ax ay bx by): a dotted grey line between them while the chain holds
  if (c.cn) {
    const [ax, ay, bx, by] = c.cn;
    for (let i = 0; i <= 16; i += 2) { const f = i / 16; ctx.fillStyle = '#c8d0e0'; ctx.fillRect(Math.round(sx(ax + (bx - ax) * f)), Math.round(sy(ay + (by - ay) * f)), 1, 1); }
  }
  // r5 sun-ray (bw = x, y, angle, len): a pale gold line from the boss through the sweep, drawn on top of the arena
  if (c.bw) {
    const [bx, by, ba, bl] = c.bw;
    ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffe27a';
    for (let i = 0; i <= bl; i += 4) { const x = bx + Math.cos(ba) * i, y = by + Math.sin(ba) * i; ctx.fillRect(Math.round(sx(x)) - 2, Math.round(sy(y)) - 2, 5, 5); }
    ctx.globalAlpha = 1;
  }
  // s12 gust: white streaks drift with the wind across the screen while it blows (wd = [vx, vy, left])
  if (c.wd) {
    const [wx, wy] = c.wd;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 18; i++) {
      const bx = (((i * 97 + (now * wx) / 40) % W) + W) % W, by = (((i * 53 + (now * wy) / 40) % H) + H) % H;
      line(ctx, Math.round(bx), Math.round(by), Math.round(bx + (wx / 46) * 14), Math.round(by + (wy / 46) * 14), '#e8f4ff');
    }
    ctx.globalAlpha = 1;
  }
  // boss and elite auras (pixelfx) lie under the enemies they belong to
  fxPool.draw(ctx, now, sx, sy, vis, true);
  // boss fire trails: small flames behind a dashing boss and its shots (client only, gfx low off, reduced motion frame 0 and fewer)
  bossTrailStep(c, now); drawBossTrail(ctx, now, sx, sy);
  // sortable things: enemies + players
  const list = [];
  for (const e of c.e) {
    const p0 = sc.pm.e.get(e[0]) || e, x = lerp(p0[2], e[2], a), y = lerp(p0[3], e[3], a);
    if (vis(x, y, 30)) list.push([y, 0, e, x, y, e[2] - p0[2]]);
  }
  for (const p of c.p) {
    const p0 = sc.pm.p.get(p[0]) || p;
    let x = lerp(p0[1], p[1], a), y = lerp(p0[2], p[2], a);
    if (p[0] === sc.meId && sc.predicted) { x = sc.predicted[0]; y = sc.predicted[1]; }
    list.push([y, 1, p, x, y, 0]);
  }
  list.sort((u, v) => u[0] - v[0]);
  for (const [, kind, e, x, y, dxm] of list) {
    if (kind === 0) {
      const boss = e[1] >= 6 && e[1] < 10, [arch, pal] = enemyFor(d, e[1]), fr = boss ? bossSprite(d.boss.designs[e[1] - 6]) : enemySprite(arch, pal), spr = arch === 'rakev' ? fr[(e[5] & 512) ? 1 : 0] : fr[(Math.floor(now / 220) + e[0]) & 1], r = enemyRadius(d, e[1]);   // a rakev keeps its lid shut (frame 1) until it opens (flag 512)
      const k = (boss ? r * 2.1 / spr.width : r / ARCH[arch].r) * (e[5] & 64 ? 0.6 : 1) * (e[5] & 256 ? 1.5 : 1), w = Math.round(spr.width * k), h = Math.round(spr.height * k);   // a swarmling is 60 % of its brood's size
      if (boss && e[1] === 5 + d.stages.length) { const cy = sy(y), rr = Math.round(r * 1.15); disc(ctx, sx(x), cy, rr, '#ff3030', 0.14 + 0.06 * Math.sin(now / 250)); ring(ctx, sx(x), cy, rr, '#ff6a4a', 0.8); }       // the last boss of a dungeon wears an aura
      const px = sx(x), py = sy(y);
      if (!drawActorShadow(ctx, prefs.gfx, px, py + (h >> 1) - 1, (w >> 1) - 1, crowd ? R : 0)) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(px - (w >> 1) + 1, py + (h >> 1) - 1, w - 2, 2); }   // HD: soft ellipse under the feet
      if (arch === 'mara') { disc(ctx, px, py, 60, '#9aa0c8', 0.08); ring(ctx, px, py, 60, '#9aa0c8', 0.35 + 0.15 * Math.sin(now / 300)); }   // mara: her 60 px drain circle is visible on the ground (the sim drains heroes within 60 px)
      if (e[1] === 5) { const rr = (Math.max(w, h) >> 1) + 3, cy = py - (h >> 1); disc(ctx, px, cy, rr, '#ffd23f', 0.12); ring(ctx, px, cy, rr, '#ffd23f', 0.5 + 0.4 * Math.sin(now / 220)); }   // an elite wears a pulsing golden ring, under the sprite
      if (e[5] & 256) { const rr = (Math.max(w, h) >> 1) + 3, cy = py - (h >> 1); disc(ctx, px, cy, rr, '#ff9f40', 0.14); ring(ctx, px, cy, rr, '#ff9f40', 0.5 + 0.3 * Math.sin(now / 220)); }   // a mini-boss: an orange ring
      // a low-contrast enemy gets the readability outline; bosses keep their red aura instead
      let img = boss ? spr : contrasted(spr, groundAvg(d, gp)); const fl = e[5];
      const hf = hitFlashState(e[0], fl & 1, boss ? 3 : e[1] === 5 ? 2 : 1, now, prefs.reduce);   // white hit-flash for 80 ms, stronger sparks on elite and boss
      const fire = fireOn();                       // graphics low keeps the old orange blink; std/hd show the flame sheet instead
      if (hf) img = getWhiteSilhouette(spr); else if (fl & 2) img = tinted(spr, '#9fe8ff'); else if (!fire && (fl & 4) && (now / 120 | 0) % 2) img = tinted(spr, '#ff8a30');
      if (fl & 32) disc(ctx, px, py + (h >> 1) - 1, Math.max(3, (w >> 1) + 2), '#5a3a1e', 0.85);   // a mole under the ground: a heap of earth, the sprite dimmed below it
      const ga = hf ? hf.a : arch === 'ghost' ? 0.75 : fl & 32 ? 0.35 : fl & 1024 ? 0.3 : fl & 2048 ? 0.5 : 1;   // 1024: bubak faded; 2048: s21 echo, a half-seen double of its monster
      const flip = dxm < -0.05, oy = py - (boss ? 0 : h >> 1);     // a boss is drawn around its hit circle, the small ones stand on it
      // opaque and unscaled (almost the whole crowd): copy straight; a scaled one keeps the transform, its nearest-pixel ties depend on where it stands
      if (ga === 1 && w === img.width && h === img.height) ctx.drawImage(flip ? mirrored(img) : img, px - (flip ? w - (w >> 1) : w >> 1), oy - (h >> 1));
      else {
        ctx.save();
        ctx.translate(px, oy);
        if (flip) ctx.scale(-1, 1);
        ctx.globalAlpha = ga;
        ctx.drawImage(img, -(w >> 1), -(h >> 1), w, h);
        ctx.restore();
      }
      if (tv && !boss && !ARCH[arch].fly && !(fl & 32)) tv.feet(ctx, x, y, px, py + (h >> 1), now, calm);
      if (hf && hf.kind > 1) drawHitSparks(ctx, px, py - (boss ? 0 : h >> 1), w, h, hf.kind, hf.age, hf.a);
      if ((fl & 4) && fire) drawBurnFlame(ctx, px, py - (boss ? 0 : h >> 1) - (h >> 1) + 2, now);   // burning: a small flame stands on the sprite's top edge (drawn from the sheet, reduced motion: frame 0)
      if (fl & 16) { const rr = (Math.max(w, h) >> 1) + 3, cy = py - (boss ? 0 : h >> 1); disc(ctx, px, cy, rr, '#7ad8ff', 0.18); ring(ctx, px, cy, rr, '#bfeaff', 0.5 + 0.3 * Math.sin(now / 200)); }       // a shielded boss
      if (fl & 128) { const rr = (Math.max(w, h) >> 1) + 5, cy = py - (h >> 1); ring(ctx, px, cy, rr, '#7ad8ff', 0.7); }   // an elite with its shield up
      if (e[1] >= 5 || (e[5] & 256)) { const bw = Math.max(14, w), hb = boss ? (h >> 1) + 3 : h; ctx.fillStyle = '#000'; ctx.fillRect(px - (bw >> 1) - 1, py - hb - 4, bw + 2, 4); ctx.fillStyle = cbp ? (boss ? cbp.hud.boss : cbp.hud.elite) : (boss ? '#e33' : '#f90'); ctx.fillRect(px - (bw >> 1), py - hb - 3, Math.round(bw * e[4] / 100), 2); }
      // the name label stays inside the canvas: an elite or mini-boss near an edge is clamped, not cut off
      if (e[1] === 5 && d.em) { const lbl = t('elite_' + d.em), lw = textWidth(lbl); text(ctx, lbl, Math.min(W - lw - 2, Math.max(2, Math.round(px - (lw >> 1)))), Math.max(2, py - h - 13), '#ffd23f'); }   // the elite's name: its modifier, above the health bar
      if (e[5] & 256) { const lbl = t('mini_boss'), lw = textWidth(lbl); text(ctx, lbl, Math.min(W - lw - 2, Math.max(2, Math.round(px - (lw >> 1)))), Math.max(2, py - h - 13), '#ffb060'); }   // a mini-boss's name, above the health bar
    } else {
      const pl = sc.players.find((q) => q.id === e[0]) || { cls: 'bohatyr', name: '?' };
      const arm = pl.arm && armSprite(pl.arm) ? { s: armSprite(pl.arm), plus: pl.plus || 0 } : null, moving = e[0] === sc.meId ? lastDir : 1, fr = (moving && !e[5]) ? (Math.floor(now / 140) & 1) : 0, spr = heroSprite(pl.cls, fr, e[0] === sc.meId ? sc.skin : wornSkin(pl.skin));   // team mates wear the skin the server sent (missing = default)
      const bx = sx(x), by = sy(y);                                            // the HP bar stays put while the hero lunges
      let px = sx(x), py = sy(y), face = e[6] < 0 ? -1 : 1, atk = null;
      const at = sc.atk.get(e[0]), t = at ? (now - at.t) / ATK_MS : 1;
      if (at && t < 1 && !e[5]) {                                          // aim at the nearest enemy, lunge a little, then draw the arm/weapon on top
        let best = 160 * 160, ang = face < 0 ? Math.PI : 0;
        for (const q of c.e) { const dx = q[2] - x, dy = q[3] - y, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; ang = Math.atan2(dy, dx); } }
        const kind = WEAPONS[at.w].kind, lung = kind === 'pulse' ? Math.sin(Math.PI * t) * 2 : 0, crouch = (kind === 'zone' || kind === 'turret') && t > 0.15 && t < 0.7 ? 1 : 0;
        face = Math.cos(ang) < 0 ? -1 : 1;
        px += Math.round(Math.cos(ang) * lung); py += Math.round(Math.sin(ang) * lung) + crouch;
        atk = [kind, at.w, ang, t];
      }
      if (e[7] && (now / 90 | 0) % 3 === 0) continue;                  // invulnerability flicker
      if (!drawActorShadow(ctx, prefs.gfx, px, py + 8, 5, crowd ? R : 0)) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(px - 5, py + 7, 10, 2); }   // HD: soft ellipse under the feet
      ctx.save(); ctx.translate(px, py - 1);
      if (face < 0) ctx.scale(-1, 1);
      if (e[5]) { ctx.globalAlpha = 0.45; ctx.rotate(Math.PI / 2); ctx.drawImage(spr, -(spr.width >> 1), -(spr.height >> 1) + 2); }
      else {
        ctx.drawImage(spr, -(spr.width >> 1), -(spr.height >> 1));
        if (arm && !(atk && ARM_IN_HAND.has(atk[0]))) drawHeld(ctx, arm, pl.cls === 'golem' ? 7 : 5, 2 + fr, 0.45, now);     // idle: in the right hand
      }
      ctx.restore();
      if (tv && !e[5]) tv.feet(ctx, x, y, px, py + 9, now, calm);
      if (atk) {
        const meWeapon = c.me?.w?.find(([wi]) => wi === atk[1]);
        const weaponLevel = meWeapon ? meWeapon[1] : 1;
        atkFx(ctx, atk[0], atk[1], px, py - 3, atk[2], atk[3], heroSkin(pl.cls), CLASS[pl.cls].col, arm, now, weaponLevel);
      }
      if (c.mk === e[0]) ring(ctx, px, py, 12, '#ff3030', 0.5 + 0.5 * Math.sin(now / 150));   // r2: the horn's mark
      if (e[5] && e[8] > 0) reviveRing(ctx, px, py, e[8] / 3);     // a downed hero: a pixel ring fills while a friend stands next to him (3 s)
      if (e[0] === sc.meId && sc.comp && !e[5]) {        // my companion floats behind me (the others' pick is not sent)
        const cs = companionSprite(sc.comp), bob = Math.round(Math.sin(now / 260));
        if (cs) ctx.drawImage(cs, Math.round(px - 15 - (cs.width >> 1)), Math.round(py - 4 + bob - (cs.height >> 1)));
      }
      if (sc.players.length > 1) { const nm = pl.name.slice(0, 8), w = textWidth(nm); text(ctx, nm, px - (w >> 1), py - 25, e[0] === sc.meId ? '#fe7' : '#fff'); }
      if (!e[5]) { ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(bx - 8, by - 19, 16, 4); ctx.fillStyle = '#5a1010'; ctx.fillRect(bx - 7, by - 18, 14, 2); ctx.fillStyle = cbp ? cbp.hud.hp : '#e22'; ctx.fillRect(bx - 7, by - 18, Math.max(0, Math.round(14 * e[3] / e[4])), 2); ctx.restore(); }   // everyone's HP bar, mine too, no numbers
      const sy_ = sc.says?.[e[0]], em = sc.emos?.[e[0]];
      if (em && now - em.at < 2000) { ctx.globalAlpha = Math.min(1, (2000 - (now - em.at)) / 400); emo(ctx, EMO.emo[em.k], px, py - 38, 16); ctx.globalAlpha = 1; }   // an emote (2 s) replaces the phrase bubble
      else if (sy_ && now - sy_.at < 3000) { ctx.globalAlpha = Math.min(1, (3000 - (now - sy_.at)) / 500); emo(ctx, EMO.say[sy_.k], px, py - 38, 16); ctx.globalAlpha = 1; }
    }
  }

  // minions: a summoned drowned kid per Utopenec (companion-sized sprite, bobbing), drawn after the heroes
  for (const mn of c.mn || []) {
    const ms = companionSprite('topik');
    if (ms && vis(mn[1], mn[2])) ctx.drawImage(ms, sx(mn[1]) - (ms.width >> 1), sy(mn[2]) - (ms.height >> 1) + Math.round(Math.sin(now / 200)));
  }

  // weapon objects
  for (const o of c.o) {
    if (o[1] === 5 || o[1] === 6) continue;
    const p0 = sc.pm.o.get(o[0]) || o, x = lerp(p0[2], o[2], a), y = lerp(p0[3], o[3], a);
    if (!vis(x, y)) continue;
    const s = objSprite(o[1]);
    if (!s) continue;
    const px = sx(x), py = sy(y);
    // a fire-class shot (the homing fire souls) flies as a fireball streak, the ice shards as an ice ball, along its heading (sheet on; low keeps the sprite)
    const shot = shotSheet(WEAPONS[o[1]]?.id);
    if (shot && fxOn(shot)) { drawFire(ctx, shot, px, py, o[4], 0.5, now); continue; }
    // check if this weapon is evolved (tint overlay)
    const wix = o[1];
    const meWeapon = c.me?.w?.find(([wi]) => wi === wix);
    const evo = meWeapon ? applyEvolution(WEAPONS[wix].id, meWeapon[1]) : null;
    if (o[1] === 11) { ctx.drawImage(s, px - (s.width >> 1), py - (s.height >> 1) + Math.round(Math.sin(now / 150 + o[0]) * 1)); continue; }
    ctx.save(); ctx.translate(px, py);
    ctx.rotate(o[1] === 0 ? o[4] + Math.PI / 2 : o[1] === 9 ? o[4] : o[4] + (o[1] === 1 ? Math.PI * 0.5 + now / 60 : Math.PI / 2));
    ctx.drawImage(s, -(s.width >> 1), -(s.height >> 1));
    if (evo) { ctx.globalAlpha = 0.35; ctx.drawImage(tinted(s, evo.tint), -(s.width >> 1), -(s.height >> 1)); ctx.globalAlpha = 1; }   // evolution tint follows the sprite silhouette
    ctx.restore();
  }
  if (evt) { sc.ev.sky(ctx, evt, evv); sc.ev.fog(ctx, evt, evv, sc.spectate ? W / 2 : sx(sc.predicted ? sc.predicted[0] : hwx), sc.spectate ? H / 2 : sy(sc.predicted ? sc.predicted[1] : hwy), groundAvg(d, gp)); }   // riders, bolts, stars; the fog hides the monsters, never a shot or a hazard
  // enemy bullets: the cached cross with a hot centre in a white ring
  for (const b of c.b) if (vis(b[1], b[2])) {
    const col = (cbp ? cbp.bullets : BULLET_COL)[b[3] || 0], px = sx(b[1]), py = sy(b[2]);
    const bs = bulletSheet(b[3] || 0);   // fire shots (salamander, imp, dragon heads) are fireball streaks, ice and poison ones ice and poison balls, along their flight
    if (bs && fxOn(bs)) { drawFire(ctx, bs, px, py, trailAngle(b[0], b[1], b[2]), 1, now); continue; }
    const s = bulletSprite(col); ctx.drawImage(s, px - (s.width >> 1), py - (s.height >> 1));
  }
  // a dark mage's three orbs (ob = [enemy id, angle in thousandths of a radian]): 50 px round him, the same sum as the sim, which hurts a hero 12 px from one
  for (const [id, an] of c.ob || []) {
    const m = c.e.find((e) => e[0] === id); if (!m) continue;
    const col = (cbp ? cbp.bullets : BULLET_COL)[2], s = bulletSprite(col);
    for (let k = 0; k < 3; k++) {
      const a = an / 1000 + k * 2.0944, px = sx(m[2] + Math.cos(a) * 50), py = sy(m[3] + Math.sin(a) * 50);
      disc(ctx, px, py, 7, col, 0.4); ctx.drawImage(s, px - (s.width >> 1), py - (s.height >> 1));
    }
  }
  // hazards (hz): aoe (kind 0) = red disc + white/red outline rings + a telegraph that fills the
  // radius as the fuse runs out, pulsing faster as fuse -> 0; zone (kind 1) = dim purple disc
  for (const h of c.hz || []) if (vis(h[1], h[2])) {
    const px = sx(h[1]), py = sy(h[2]), r = Math.round(h[3]);
    if (h[5] === 0) { // aoe
      const fuse = h[4];
      const HZ = cbp ? cbp.hazard : HAZARD_COL;
      const seen = Math.max(fuse, sc.hzFuse.get(h[0]) || 0);    // the largest fuse seen for this hazard id
      sc.hzFuse.set(h[0], seen);
      const pulse = Math.sin(now / 200 * (1 + Math.max(0, 2 - fuse) * 3)) * 0.5 + 0.5;
      const alpha = Math.min(1, 0.3 + (1.6 - Math.min(1.6, fuse)) * 0.5) * (0.7 + pulse * 0.3);
      if (h[6]) {                                               // a bell ring (s15): only the band between inner (h[6]) and r hurts
        const inner = Math.round(h[6]);
        ring(ctx, px, py, inner, HZ, alpha); ring(ctx, px, py, inner + 1, '#ffffff', alpha);
        ring(ctx, px, py, r + 1, '#ffffff', alpha); ring(ctx, px, py, r, HZ, alpha);
      } else {
        disc(ctx, px, py, r, HZ, alpha);
        ring(ctx, px, py, r + 1, '#ffffff', alpha);             // 2px outline: white outside, red inside
        ring(ctx, px, py, r, HZ, alpha);
        if (seen > fuse) disc(ctx, px, py, Math.round(r * (1 - fuse / seen)), HZ, 0.45);   // the telegraph
      }
    } else if (h[5] === 4) { // lava crack (s18): a warning rim while its fuse runs, then glowing lava that hurts
      if (h[4] > 0) ring(ctx, px, py, r, '#ffb030', 0.45 + 0.4 * Math.sin(now / 120));
      else { disc(ctx, px, py, r, '#ff5a10', 0.55); ring(ctx, px, py, r, '#ffd23f', 0.85); }
    } else if (h[5] === 3) { // mud patch (s14): brown, slows the players and the monsters inside
      disc(ctx, px, py, r, '#5a3a1a', 0.6);
      ring(ctx, px, py, r, '#9a6a3a', 0.8);
    } else if (h[5] === 2) { // peat pool (s10): dark green, slows the players inside
      disc(ctx, px, py, r, '#2a3a14', 0.55);
      ring(ctx, px, py, r, '#6a8a3a', 0.8);
    } else if (h[5] === 5) { // glow puddle (bludicka, wave C): pale blue, slows the players inside
      disc(ctx, px, py, r, '#6ab8ff', 0.3);
      ring(ctx, px, py, r, '#cfeaff', 0.8);
    } else if (h[5] === 6) { // fire patch (ohnivý muž, wave C3): an orange pool that flickers and hurts the heroes inside
      disc(ctx, px, py, r, '#ff6a1a', 0.4 + 0.12 * Math.sin(now / 90));
      ring(ctx, px, py, r, '#ffd23f', 0.8);
    } else if (h[5] === 7) { // poison puddle (bahňák, wave C4): sickly green, burns the heroes inside
      disc(ctx, px, py, r, '#7aff3a', 0.35 + 0.1 * Math.sin(now / 110));
      ring(ctx, px, py, r, '#d8ff8a', 0.8);
    } else if (h[5] === 8) { // a lightning bolt (s23): a telegraph ring that closes on the spot while a zigzag comes down to it
      const f = Math.min(1, Math.max(0, 1 - h[4])), alpha = 0.35 + 0.6 * f;   // f: 0 when it is marked, 1 at the strike
      ring(ctx, px, py, r, '#ffe85a', alpha); ring(ctx, px, py, Math.max(1, Math.round(r * (1 - f))), '#ffffff', alpha * 0.8);
      ctx.save(); ctx.strokeStyle = '#fff6a0'; ctx.globalAlpha = alpha; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, py - 140);
      for (let i = 1; i <= 6; i++) ctx.lineTo(px + (i % 2 ? 6 : -6), py - 140 + i * (140 / 6));
      ctx.stroke(); ctx.restore();
    } else { // zone
      disc(ctx, px, py, r, '#8a4a8a', 0.25);
      ring(ctx, px, py, r, '#e0b0ff', 0.7);
    }
  }
  for (const id of [...sc.hzFuse.keys()]) if (!c.hz.some((h) => h[0] === id)) sc.hzFuse.delete(id);
  // s19 thorns: the bushes block the way (solid disc), and the thorn ring round each one hurts and slows within THORN_HURT px
  if (d?.mech === 'thorns') for (const [bx, by] of THORNS) if (vis(bx, by, THORN_HURT)) {
    const px = sx(bx), py = sy(by);
    ring(ctx, px, py, THORN_HURT, '#7a9a3a', 0.2);
    disc(ctx, px, py, THORN_R, '#2e4a1e', 1); ring(ctx, px, py, THORN_R, '#1a2a10', 1);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; ctx.fillStyle = '#c8e070'; ctx.fillRect(Math.round(px + Math.cos(a) * (THORN_R - 3)), Math.round(py + Math.sin(a) * (THORN_R - 3)), 2, 2); }
  }
  // s17 fog: the moving murk disc (the sim already hides the monsters inside it beyond 130 px of a hero)
  if (c.fg) { const fx = sx(c.fg[0]), fy = sy(c.fg[1]), fr = Math.round(c.fg[2] || FOG_R); disc(ctx, fx, fy, fr, '#b8c4c0', 0.2); ring(ctx, fx, fy, fr, '#dfe8e4', 0.3); }

  // effects
  sc.fx = sc.fx.filter((f) => now - f.t < f.d);
  for (const f of sc.fx) {
    const t = (now - f.t) / f.d;
    switch (f.k) {
      case 'h': { const x = sx(f.x), y = sy(f.y); ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); break; }
      case 'k': { const x = sx(f.x), y = sy(f.y - t * 8); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 2, y, 5, 1); ctx.fillRect(x, y - 2, 1, 5); break; }
      case 'd': { const x = sx(f.x), y = sy(f.y), n = f.big ? 12 : 4; ctx.fillStyle = f.big ? '#ffd23f' : '#ddd'; ctx.globalAlpha = 1 - t; for (let i = 0; i < n; i++) { const an = i / n * 6.28 + 0.5, r = t * (f.big ? 26 : 9); ctx.fillRect(Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r), 2, 2); } ctx.globalAlpha = 1; break; }
      case 'r': {
        if (t < 0) break;                          // a delayed ring (boss shockwave) has not started yet
        const rr = Math.round(f.r * Math.min(1, t * 2.2)), col = f.col || RING_COL[f.w] || '#fff';
        if (f.ang !== undefined) crescent(ctx, sx(f.x), sy(f.y), rr, col, 0.85 * (1 - t), f.ang - SWEEP_ARC / 2, f.ang + SWEEP_ARC / 2, 2);   // the kosa sweep: an arc, not a full ring
        else if (f.w === 7) { const r1 = Math.round(f.r * t), r2 = Math.round(f.r * Math.max(0, t - 0.2)); ring(ctx, sx(f.x), sy(f.y), r1, col, 1 - t * t); if (r2 > 1) ring(ctx, sx(f.x), sy(f.y), r2, '#ff8a2a', 0.6 * (1 - t)); }   // noon ring: runs out from the hero and fades, a trailing inner ring behind it; no sunburst left on the ground
        else ring(ctx, sx(f.x), sy(f.y), rr, col, 1 - t);
        break;
      }
      case 'b': { const r = Math.round(f.r * (0.4 + t * 0.6)); disc(ctx, sx(f.x), sy(f.y), r, t < 0.4 ? '#ffe08a' : '#ff6a1a', 0.75 * (1 - t)); ring(ctx, sx(f.x), sy(f.y), r, '#ff3a10', 1 - t); break; }
      case 'c': { const p = f.pts; for (let i = 2; i < p.length; i += 2) { const mx = (p[i - 2] + p[i]) / 2 + ((i * 7) % 5 - 2), my = (p[i - 1] + p[i + 1]) / 2 + ((i * 3) % 5 - 2); line(ctx, sx(p[i - 2]), sy(p[i - 1]), sx(mx), sy(my), '#fff6a0'); line(ctx, sx(mx), sy(my), sx(p[i]), sy(p[i + 1]), '#8ad0ff'); } break; }
      case 'p': drawParticle(ctx, f, now, sx, sy); break;
      case 'crack': drawCrack(ctx, f, now, sx, sy); break;
    }
  }
  // pixel effects (pixelfx sheets, public/js/pixelfx.js): over the enemies and the hazards, under the arrows and the HUD
  fxPool.draw(ctx, now, sx, sy, vis, false);
  // pickup juice (streaks, pops, shockwaves)
  drawJuice(ctx, camX, camY, W, H, now, prefs);
  pruneJuice(now);
  // ambient weather of the dungeon (weather.js): a few cheap layers, at most 25 % opacity, under the HUD
  // a dungeon without weather gets its biome's particles (biome.js: ash, spores, fireflies); none in headless runs (no document)
  if (!view.low) drawWeather(ctx, weatherFor(d?.id) || (typeof document !== 'undefined' ? particleKindOf(d?.id) : null), now, W, H);
  // the boss arena (arena.js): the ring of the closed fight and the veil outside it, from the snapshot's ar (none: nothing, or a fade)
  const av0 = arenaTrack.view(c.ar, now), av = av0 && { ...av0, warn: bossWarn(c.me?.boss || 0) };   // warn: the stage boss is below 10 % (the ring blinks before it opens)
  drawArena(ctx, now, av, sx, sy, W, H, d?.deco, d?.arena?.r || 0);
  // the edge hint: an arrow toward the ring's centre when the ring is off screen or I am at its wall (my world position, lerped)
  drawArenaHint(ctx, arenaHint(av, { x: lerp(pme[1], me[1], a), y: lerp(pme[2], me[2], a) }, sx, sy, W, H), d?.deco);
  if (av && av.ramp > 0) { const msg = t('arena_back'); text(ctx, msg, Math.round((W - textWidth(msg)) / 2), Math.round(H * 0.2), '#ffd0c0'); }   // outside the ring: say so
  // the boss names the attack it is starting (me.bm), above its head
  if (c.me?.bm && !prefs.reduce) {
    const bb = (c.e || []).find((e) => e[1] >= 6 && e[1] < 10), msg = t('bm_' + c.me.bm);
    if (bb && msg && vis(bb[2], bb[3], 40)) text(ctx, msg, Math.round(sx(bb[2]) - textWidth(msg) / 2), Math.round(sy(bb[3]) - 40), '#ffd23f');
  }
  if (evt) sc.ev.guide(ctx, evt, evv, hwx, hwy, offIns);
  // off-screen enemies: an arrow at the screen edge for each boss (red) and elite (amber) out of view, the nearest four, with a short label
  const offs = (c.e || []).filter((e) => (e[1] === 5 || (e[1] >= 6 && e[1] < 10)) && !vis(e[2], e[3], 30))
    .sort((u, v) => ((u[2] - camX - W / 2) ** 2 + (u[3] - camY - H / 2) ** 2) - ((v[2] - camX - W / 2) ** 2 + (v[3] - camY - H / 2) ** 2)).slice(0, 4);
  for (const e of offs) {
    const boss = e[1] !== 5, col = boss ? '#ff4a3a' : '#ffb020', px = sx(e[2]), py = sy(e[3]);
    const a0 = Math.atan2(py - H / 2, px - W / 2), k = Math.min((W / 2 - 12) / Math.max(1e-3, Math.abs(Math.cos(a0))), (H / 2 - 12) / Math.max(1e-3, Math.abs(Math.sin(a0))));
    const ax = Math.round(W / 2 + Math.cos(a0) * k), ay = Math.round(H / 2 + Math.sin(a0) * k);
    // a square marker on the edge, the same style as the shrine arrows (black frame, coloured core)
    ctx.globalAlpha = 0.95; ctx.fillStyle = '#000'; ctx.fillRect(ax - 3, ay - 3, 7, 7); ctx.fillStyle = col; ctx.fillRect(ax - 2, ay - 2, 5, 5); ctx.globalAlpha = 1;
    const lbl = t(boss ? 'ind_boss' : 'ind_elite'), lw = textWidth(lbl);
    text(ctx, lbl, Math.min(W - lw - 2, Math.max(2, ax - (lw >> 1))), ay < H / 2 ? ay + 8 : ay - 14, col);
  }
  // pings: a pulsing ring in the player's colour at the spot for 4 s, an edge marker when it is off screen
  if (sc.marks) { sc.marks = sc.marks.filter((m) => now - m.at < 4000); const PC = ['#ffd23f', '#5ab0ff', '#ff7ab8', '#7ee05a'];
    for (const m of sc.marks) {
      const col = PC[(m.pid - 1) % 4], mx = sx(m.x), my = sy(m.y), lbl = t('ping_' + m.k), lw = textWidth(lbl), fade = Math.min(1, (4000 - (now - m.at)) / 600);
      ctx.globalAlpha = fade;
      if (vis(m.x, m.y, 0)) { const r = 8 + ((now - m.at) / 60) % 10; ring(ctx, mx, my, r, col, 0.9); ring(ctx, mx, my, 5, '#000', 0.9); emo(ctx, EMO.ping[m.k], mx, my - 26, 18); }
      else { const a0 = Math.atan2(my - H / 2, mx - W / 2), k = Math.min((W / 2 - 12) / Math.max(1e-3, Math.abs(Math.cos(a0))), (H / 2 - 12) / Math.max(1e-3, Math.abs(Math.sin(a0)))), ax = Math.round(W / 2 + Math.cos(a0) * k), ay = Math.round(H / 2 + Math.sin(a0) * k);
        ctx.fillStyle = '#000'; ctx.fillRect(ax - 5, ay - 5, 11, 11); ctx.fillStyle = col; ctx.fillRect(ax - 4, ay - 4, 9, 9); emo(ctx, EMO.ping[m.k], Math.min(W - 10, Math.max(10, ax)), ay < H / 2 ? ay + 17 : ay - 17, 14); }
      ctx.globalAlpha = 1;
    } }
  // teammates out of view: a chip in the partner's colour at the edge, with the name (off with the off-screen indicators pref)
  if (prefs.offscreen) for (const p of c.p) {
    if (p[0] === sc.meId || vis(p[1], p[2], 10)) continue;
    const col = PARTNER_COL[((p[0] - 1) % 4 + 4) % 4], ch = offChip(sx(p[1]), sy(p[2]), W, H, Math.hypot(p[1] - hwx, p[2] - hwy), offIns);
    if (!ch) continue;
    drawOffChip(ctx, ch, col);
    const lbl = (sc.players?.find((q) => q.id === p[0])?.name || '').slice(0, 8), lw = textWidth(lbl);
    if (lbl) text(ctx, lbl, Math.min(W - lw - 2, Math.max(2, ch.x - (lw >> 1))), ch.y < H / 2 ? ch.y + 8 : ch.y - 14, col);
  }
  // corner minimap (minimap.js): its own canvas in the HUD, the hero at its centre; gfx low redraws every 4th frame, no hazards
  if (sc.mmCv) {
    sc.mmCv.hidden = !prefs.minimap;
    sc.mmN = (sc.mmN || 0) + 1;
    if (prefs.minimap && (!view.low || sc.mmN % 4 === 1)) {
      const mc = sc.mmCtx || (sc.mmCtx = sc.mmCv.getContext('2d')), S = MM_SIZE;
      mc.clearRect(0, 0, S, S); mc.fillStyle = MM_COL.bg; mc.fillRect(0, 0, S, S);
      for (const q of miniDots(c, cx, cy, sc.meId, view.low, tv ? tv.marks(cx, cy) : [])) { mc.globalAlpha = q.alpha; mc.fillStyle = q.col; mc.fillRect(q.x, q.y, q.s, q.s); }
      mc.globalAlpha = 1;
    }
  }
  const hx = sc.spectate ? Math.round(W / 2) : sx(lerp(pme[1], me[1], a)), hy = sc.spectate ? Math.round(H / 2) : sy(lerp(pme[2], me[2], a));
  // s10 peat: standing in a pool fogs the screen, clear within 120 px of the hero
  if ((c.hz || []).some((h) => h[5] === 2 && (me[1] - h[1]) ** 2 + (me[2] - h[2]) ** 2 < h[3] * h[3])) { const fg = fogLayer(W, H); ctx.drawImage(fg, Math.round(hx - fg.width / 2), Math.round(hy - fg.height / 2)); }
  const lt = lightLayer(d, gp, W, H, prefs.gfx); ctx.drawImage(lt, Math.round(hx - lt.width / 2), Math.round(hy - lt.height / 2));      // vignette + hero light: one drawImage
  if (d?.mech === 'night') { const nl = nightLayer(W, H); ctx.drawImage(nl, Math.round(hx - nl.width / 2), Math.round(hy - nl.height / 2)); }   // s20: only the lantern circle round the hero is lit
  // hit feedback: crit star-bursts and the low-HP pulse
  drawHitFeedback(ctx, camX, camY, W, H, now, prefs);
  // the boss intro (juice.js): the slight darkening of the 1.2 s cinematic when a stage boss spawns
  drawBossIntro(ctx, W, H, now, prefs);
  return [cx, cy];
}

// peat fog: a clear disc of 120 px around the hero, thick murk beyond it
const fogCache = new Map();
const CACHE_MAX = 6;                                   // the layer caches are keyed by the view size: keep the last few only
const put = (m, k, v) => { if (m.size >= CACHE_MAX) m.delete(m.keys().next().value); m.set(k, v); return v; };
function fogLayer(W, H) {
  const key = `${W}x${H}`; let cv = fogCache.get(key);
  if (cv) return cv;
  const S = Math.ceil(Math.hypot(W, H)) * 2, h = S / 2;
  cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  if (x.createRadialGradient) {      // the unit-test canvas stub has no gradients
    const gr = x.createRadialGradient(h, h, 120, h, h, h);
    gr.addColorStop(0, 'rgba(30,36,20,0)'); gr.addColorStop(1, 'rgba(30,36,20,0.8)');
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
  }
  return put(fogCache, key, cv);
}

// s20 night: the dark everywhere but a lantern circle of ~0.2 of the short side round the hero (a canvas centred on the hero, cached by size)
const nightCache = new Map();
function nightLayer(W, H) {
  const key = `${W}x${H}`; let cv = nightCache.get(key);
  if (cv) return cv;
  const S = Math.ceil(Math.hypot(W, H)) * 2, h = S / 2, lantern = Math.min(W, H) * 0.2;
  cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  if (x.createRadialGradient) {      // the unit-test canvas stub has no gradients
    const gr = x.createRadialGradient(h, h, lantern, h, h, h);
    gr.addColorStop(0, 'rgba(8,10,24,0)'); gr.addColorStop(0.5, 'rgba(8,10,24,0.7)'); gr.addColorStop(1, 'rgba(8,10,24,0.92)');
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
  }
  return put(nightCache, key, cv);
}

// A soft darkness, tinted with the dungeon's own ground colour, with a clear pool of light around the hero.
// Cached per dungeon and canvas size; darker dungeons get a stronger vignette.
const lightCache = new Map();
function lightLayer(d, gp, W, H, gfx = null) {
  const key = `${d.id}:${W}x${H}:${gfx || 'std'}`; let cv = lightCache.get(key);
  if (cv) return cv;
  const [r, g, b] = groundAvg(d, gp), lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255, dark = lum < 0.28;
  const S = Math.ceil(Math.hypot(W, H) * 1.3) * 2, h = S / 2, rad = Math.min(W, H) * (dark ? 0.42 : 0.62);
  cv = document.createElement('canvas'); cv.width = cv.height = S;
  // dark biomes (biome.js DARK_TINT_OF) grade the vignette with their own colour, std and hd only; the edge never goes past DARK_EDGE_MAX
  const grade = darkTintOf(d.id, gfx);
  const x = cv.getContext('2d'), tint = grade ? grade.rgb.join(',') : `${Math.round(r * 0.25)},${Math.round(g * 0.25)},${Math.round(b * 0.3)}`;
  const edge = grade ? grade.edge : Math.min(DARK_EDGE_MAX, dark ? 0.62 : 0.34);
  const warm = heroPoolTint(gfx === 'hd' ? 'hd' : null);
  if (x.createRadialGradient) {      // the unit-test canvas stub has no gradients
    if (warm) {                      // HD: a faint warm pool under the hero, inside the clear disc (drawn first, the vignette goes over it)
      const [wr, wg, wb] = warm.rgb, wgr = x.createRadialGradient(h, h, 0, h, h, rad);
      wgr.addColorStop(0, `rgba(${wr},${wg},${wb},${warm.a})`); wgr.addColorStop(1, `rgba(${wr},${wg},${wb},0)`);
      x.fillStyle = wgr; x.fillRect(0, 0, S, S);
    }
    const gr = x.createRadialGradient(h, h, rad, h, h, Math.max(W, H) * 0.9);
    gr.addColorStop(0, `rgba(${tint},0)`); gr.addColorStop(1, `rgba(${tint},${edge})`);
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
  }
  return put(lightCache, key, cv);
}

// ---------- the share card: the whole run result as one PNG (800x1000) ----------
// The palette is the UI one (style.css :root), copied here because a canvas cannot read CSS variables.
const CARD = { bg: '#1a1426', panel: '#2b2140', edge: '#0b0814', text: '#f3eefc', dim: '#a99cc4', gold: '#ffd23f', red: '#e04a4a', green: '#66e07a' };
const fmtCard = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.floor((s || 0) % 60)).padStart(2, '0')}`;

// res: the result-screen object (+ party: [{name, cls, level}], modList for a custom run);
// char: {name, cls, level, arm: {id, plus}} or null; dun: the dungeon data or null (co-op fallback)
export async function generateResultImage(res, char, dun) {
  const W = 800, H = 1000, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.fillStyle = CARD.bg; x.fillRect(0, 0, W, H);
  const PAD = 36, inner = W - PAD * 2;
  const txt = (s, px, py, size, col, align = 'left', weight = 600, sh = CARD.edge) => {
    x.font = `${weight} ${size}px Jersey, 'Courier New', monospace`;
    x.textAlign = align; x.textBaseline = 'alphabetic';
    if (sh) { x.fillStyle = sh; x.fillText(s, px + 2, py + 2); }
    x.fillStyle = col; x.fillText(s, px, py);
    return x.measureText(s).width;
  };
  const fit = (s, max, size) => { x.font = `600 ${size}px Jersey, monospace`; s = String(s); while (s.length > 3 && x.measureText(s).width > max) s = s.slice(0, -1); return s; };   // never let a name run out of its column
  const panel = (x0, y0, w, h) => {
    x.fillStyle = CARD.panel; x.fillRect(x0, y0, w, h);
    x.fillStyle = CARD.edge; x.fillRect(x0, y0, w, 4); x.fillRect(x0, y0 + h - 4, w, 4); x.fillRect(x0, y0, 4, h); x.fillRect(x0 + w - 4, y0, 4, h);
  };
  const sprite = (s, cx, cy, box) => { const k = Math.min(box / s.width, box / s.height), w = Math.round(s.width * k), h = Math.round(s.height * k); x.drawImage(s, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h); };
  const mark = (cx, cy, ok) => {      // a chunky ✓ / ✗ painted from rects (fillRect only, like every other sprite here)
    const dline = (x0, y0, x1, y1) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) x.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 4, 4); };
    x.fillStyle = ok ? CARD.green : CARD.red;
    if (ok) { dline(cx - 10, cy + 1, cx - 2, cy + 9); dline(cx - 2, cy + 9, cx + 12, cy - 9); } else { dline(cx - 8, cy - 8, cx + 8, cy + 8); dline(cx + 8, cy - 8, cx - 8, cy + 8); }
  };

  // the dungeon ground shows through the footer band
  if (dun) { x.save(); x.globalAlpha = 0.3; x.fillStyle = ground(x, dun); x.fillRect(0, H - 96, W, 96); x.restore(); }

  // header: the game title, the dungeon, the WIN / LOSS banner
  txt('BÁJNÁ HORDA', W / 2, 72, 50, CARD.gold, 'center', 700);
  txt(dun ? nm(dun) + (res.custom ? ` · ${t('custom_run')}` : '') : t('multi'), W / 2, 106, 25, CARD.dim, 'center');
  const win = !!res.cleared;
  x.fillStyle = win ? CARD.gold : CARD.red; x.fillRect(0, 126, W, 58);
  x.fillStyle = CARD.edge; x.fillRect(0, 126, W, 3); x.fillRect(0, 181, W, 3);
  txt(win ? t('win').toUpperCase() : t('lose').toUpperCase(), W / 2, 167, 33, win ? '#2a1a00' : '#fff', 'center', 700, null);

  // the hero, or the whole party in a co-op run
  const party = (res.party || []).filter((p) => p && p.cls);
  const co = party.length > 1;
  // only my own hero wears my skin (other players' skins are not sent). `me` comes from the room id; names are not unique, so the name is only the fallback
  const isMe = (p) => (p.me != null ? !!p.me : !!char && p.name === char.name);
  const skinFor = (p) => (isMe(p) && char ? char.skin || '' : '');
  panel(PAD, 198, inner, co ? 224 : 206);
  if (co) {
    txt(t('players').toUpperCase(), W / 2, 228, 19, CARD.dim, 'center');
    const n = Math.min(6, party.length), cw = inner / n;
    party.slice(0, 6).forEach((p, i) => {
      const cx = PAD + cw * (i + 0.5), mine = party.length && p.me != null ? !!p.me : (char ? p.name === char.name : i === 0);
      if (mine) {                                    // my cell wears a golden frame with the panel inside (like the UI tiles)
        const fx = Math.round(PAD + cw * i) + 6, fy = 240, fw = Math.round(cw) - 12, fh = 172;
        x.fillStyle = CARD.gold; x.fillRect(fx, fy, fw, fh);
        x.fillStyle = CARD.panel; x.fillRect(fx + 6, fy + 6, fw - 12, fh - 12);
        x.fillStyle = CARD.edge; x.fillRect(fx + 6, fy + 6, fw - 12, 3); x.fillRect(fx + 6, fy + fh - 9, fw - 12, 3); x.fillRect(fx + 6, fy + 6, 3, fh - 12); x.fillRect(fx + fw - 9, fy + 6, 3, fh - 12);
      }
      sprite(heroSprite(p.cls, 0, skinFor(p)), cx, 306, 96);
      txt(fit(p.name, cw - 16, 17), cx, 384, 17, mine ? CARD.gold : CARD.text, 'center');
      txt(`${t('level')} ${p.level}`, cx, 404, 14, CARD.dim, 'center');
    });
  } else {
    const p = party.find((q) => isMe(q)) || party[0] || char;
    if (p) {
      sprite(heroSprite(p.cls, 0, skinFor(p)), PAD + 84, 306, 138);
      const rx = PAD + 178;
      txt(fit(p.name, inner - 190, 30), rx, 278, 30, CARD.text);
      txt(`${nm(CLASS[p.cls])} · ${t('level')} ${p.level}`, rx, 308, 19, CARD.dim);
      if (p.arm && p.arm.id && armSprite(p.arm.id)) {          // the held weapon: icon + name + upgrade
        sprite(armSprite(p.arm.id), rx + 26, 360, 54);
        txt(`${fit(nm(ARM[p.arm.id]), inner - 250, 19)}${p.arm.plus ? ` +${p.arm.plus}` : ''}`, rx + 60, 367, 19, CARD.gold);
      }
      if (res.levelUp > 0) txt(`${t('lvlup')} ${res.level}`, rx, 394, 19, CARD.green);
    }
  }

  // stats: two columns of label → value
  const rw = res.reward || {}, rows = [[t('time'), fmtCard(res.time)], [t('kills'), String(res.kills ?? 0)]];
  if (res.custom) rows.push([t('mods'), res.modList || '']);
  else { rows.push([t('coins'), `+${rw.coins ?? 0} ◆`]); rows.push([t('xp'), `+${rw.xp ?? 0}`]); }
  if (res.carry > 1.05) rows.push([t('carry'), `×${res.carry.toFixed(1)}`]);
  let y = (co ? 422 : 404) + 14, per = Math.ceil(rows.length / 2), sph = 30 + per * 40;
  panel(PAD, y, inner, sph);
  rows.forEach(([lab, val], i) => {
    const cx0 = PAD + 22 + (i < per ? 0 : inner / 2), cy = y + 46 + (i % per) * 40;
    txt(lab, cx0, cy, 19, CARD.dim);
    txt(fit(val, inner / 2 - 60, String(val).length > 20 ? 14 : 19), cx0 + inner / 2 - 44, cy, String(val).length > 20 ? 14 : 19, CARD.gold, 'right');
  });
  y += sph + 14;

  // the three bosses, each with its own animal and a ✓ / ✗
  if (dun && dun.stages) {
    const down = dun.stages.map((st) => win || st.at <= (res.time || 0));    // shortcut: which bosses fell is not on the wire — a boss counts as down when its marker passed and the run ended later (a cleared run beat all three)
    const got = down.filter(Boolean).length;
    panel(PAD, y, inner, 196);
    txt(`${t('bosses').toUpperCase()} ${got}/${down.length}`, PAD + 22, y + 28, 18, CARD.dim);
    const cw = inner / down.length;
    down.forEach((ok, i) => {
      const cx = PAD + cw * (i + 0.5);
      if (dun.boss.designs[i]) sprite(bossSprite(dun.boss.designs[i])[0], cx, y + 104, 96);
      txt(fit(dun.boss.names[i] || '?', cw - 20, 17), cx, y + 166, 17, CARD.text, 'center');
      mark(cx, y + 182, ok);
    });
    y += 196 + 14;
  }

  // what the boss dropped: weapon icons
  if (res.drops?.length) {
    const ids = res.drops.filter((id) => ARM[id]);
    if (ids.length) {
      panel(PAD, y, inner, 92);
      txt(t('boss_drops').toUpperCase(), PAD + 22, y + 26, 17, CARD.dim);
      const cw = (inner - 44) / Math.max(1, ids.length);
      ids.forEach((id, i) => {
        const cx = PAD + 22 + cw * (i + 0.5), s = armSprite(id);
        if (s) sprite(s, cx, y + 58, 46);
      });
    }
  }

  // footer: where to play
  txt('Play at jmoravec01.github.io/bajna-horda', W / 2, H - 26, 21, CARD.text, 'center', 600, CARD.edge);
  return new Promise((done) => cv.toBlob((b) => done(b), 'image/png'));
}
