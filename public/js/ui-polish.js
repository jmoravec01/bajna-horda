// HUD polish: segmented bars, smooth fill animation, HP flash, boss bar with tick marks.
import { prefs } from './fx.js';
import { MAX_ITEM_LVL } from '../shared/data.js';

const SEG = 10;                          // segments per bar

let bossSegs = [];                       // cached boss bar segment elements

// Initialise the HUD: replace the plain bars with segmented ones, add boss tick marks.
export function initHud(root) {
  const hud = root.querySelector('.hud');
  if (!hud) return;

  // Boss bar: add tick marks at 33% and 66%
  const bossBar = hud.querySelector('.bossbar');
  if (bossBar && !bossBar.querySelector('.bossticks')) {
    const ticks = document.createElement('div');
    ticks.className = 'bossticks';
    ticks.innerHTML = '<i data-p="33"></i><i data-p="66"></i>';
    bossBar.append(ticks);
    bossSegs = Array.from(bossBar.querySelectorAll('i:not([data-p])'));
  }

  // Kill counter panel: ensure consistent small panel styling (CSS handles this)
  const kills = hud.querySelector('.kills');
  if (kills) kills.classList.add('panel');

  // Timer panel: consistent small panel
  const tm = hud.querySelector('.tm');
  if (tm) tm.classList.add('panel');
}

// Update the segmented bars from the current snapshot.
export function updateHud(snap, me, now) {
    // Boss bar segments (if visible)
  const bossBar = document.querySelector('.bossbar');
  if (bossBar && bossBar.classList.contains('on') && bossSegs.length) {
    const bossRatio = Math.min(1, snap.me.boss || 0);
    const bossFilled = Math.round(bossRatio * SEG);
    for (let i = 0; i < Math.min(SEG, bossSegs.length); i++) {
      bossSegs[i].classList.toggle('on', i < bossFilled);
    }
  }
}

// Expose for testing: segment count for a ratio, boss tick positions.
export function segCount(ratio) {
  return Math.round(Math.min(1, Math.max(0, ratio)) * SEG);
}

export function bossTickPositions() {
  return [33, 66];   // percentages
}

// Reduced-motion gate: if prefs.reduce, skip flash animation (CSS handles static state).
export function reduceMotion() {
  return prefs.reduce;
}

// --- Level-up card helpers ---

// Rarity for a level-up card: 'common' (new weapon or passive) | 'rare' (upgrade) |
// 'evolution' (the chest card, offered at MAX_ITEM_LVL + 1 by both sims).
export function cardRarity(kind, lvl) {
  if (kind === 'w') return lvl > MAX_ITEM_LVL ? 'evolution' : lvl > 1 ? 'rare' : 'common';
  if (kind === 'p') return lvl > 1 ? 'rare' : 'common';
  return 'common';                                   // 'h': heal
}

// The level shown on a level-up card: 'Lv N' for a weapon or passive, nothing for the heal card or the chest
// card (its EVOLVES badge says what it is).
export function cardLevelText(lvl, rarity) {
  return rarity === 'evolution' || !lvl ? '' : `Lv ${lvl}`;
}

// Badge for a level-up card: 'NEW' (something not owned yet) | 'EVOLVES' (the chest
// evolution card) | '' (upgrades and heals). Owned ids come from the run state.
export function cardBadge(kind, id, lvl, ownedWeapons, ownedPassives) {
  if (kind === 'w') {
    if (lvl > MAX_ITEM_LVL) return 'EVOLVES';
    return lvl === 1 && !ownedWeapons.includes(id) ? 'NEW' : '';
  }
  if (kind === 'p') return lvl === 1 && !ownedPassives.includes(id) ? 'NEW' : '';
  return '';
}

// --- Menu polish (B3): screen transitions, title embers ---

export const TRANS_MS = 250;         // transition: fade + pixel-dissolve, total
export const DISSOLVE_MS = 150;      // the pixel-dissolve half; the rest is the fade
export const EMBER_CAP = 20;         // ambient embers on the title screen
const reduced = () => prefs.reduce || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const CELL = 8;                      // pixel-dissolve block size in CSS px

// Transition state machine: 'dissolve' -> 'fade' -> 'idle'; 'off' under reduce.
// The DOM swap itself stays synchronous; the overlay covers the fresh screen while it clears.
export function transitionPhase(elapsed) {
  if (reduced()) return 'off';
  if (!(elapsed >= 0)) return 'idle';
  return elapsed < DISSOLVE_MS ? 'dissolve' : elapsed < TRANS_MS ? 'fade' : 'idle';
}

// --- ambient embers: one particle's physics, pure so the test can step it ---

// Cap: never more than EMBER_CAP embers, whatever the caller asks for.
export function capEmbers(n) {
  return Math.max(0, Math.min(EMBER_CAP, Math.floor(n) || 0));
}

// One ember born just below the bottom edge; rises, sways, dies at the top or by age.
export function spawnEmber(w, h) {
  return {
    x: Math.random() * w, y: h + 4 + Math.random() * h * 0.2, vy: 12 + Math.random() * 22,
    ph: Math.random() * 6.283, sw: 0.8 + Math.random() * 1.6, sa: 6 + Math.random() * 14,
    t: 0, life: 5 + Math.random() * 6, c: Math.random() < 0.35 ? '#ff9a3c' : '#ffd98a',
  };
}

// Step one ember (dt in seconds); returns false once it is dead and should be recycled.
export function emberUpdate(p, dt) {
  p.t += dt;
  p.x += Math.sin(p.t * p.sw + p.ph) * p.sa * dt;
  p.y -= p.vy * dt;
  p.life -= dt;
  return p.life > 0 && p.y > -6;
}

// --- title-screen ember canvas (browser only; the pure helpers above carry the test) ---

let embers = [], emberCv = null, emberCtx = null, emberRaf = 0, emberLast = 0, visBound = false;

function emberFrame(now) {
  if (!emberCtx || !emberCv) return;
  const dt = Math.min(0.05, (now - emberLast) / 1000);
  emberLast = now;
  const w = emberCv.width, h = emberCv.height;
  emberCtx.clearRect(0, 0, w, h);
  for (const p of embers) if (!emberUpdate(p, dt)) Object.assign(p, spawnEmber(w, h));
  for (const p of embers) {
    emberCtx.globalAlpha = Math.min(1, p.life) * Math.min(1, p.y / 40) * 0.85;   // fade out near the top
    emberCtx.fillStyle = p.c;
    emberCtx.fillRect(Math.round(p.x), Math.round(p.y), 2, 3);                   // a small pixel mote
  }
  emberCtx.globalAlpha = 1;
  emberRaf = requestAnimationFrame(emberFrame);
}

function startEmbers() {
  if (emberRaf || !emberCtx) return;
  emberLast = performance.now();
  emberRaf = requestAnimationFrame(emberFrame);
}

function stopEmbers() {
  if (emberRaf) cancelAnimationFrame(emberRaf);
  emberRaf = 0;
}

function bindVisibility() {
  if (visBound || typeof document === 'undefined' || !document.addEventListener) return;
  visBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopEmbers();
    else if (emberCv) startEmbers();       // paused while hidden, resumes on return
  });
}

// Title screen: a cheap canvas with EMBER_CAP embers behind the content. Off under reduce.
export function initMenus(root) {
  stopEmbers();
  emberCv = null;
  emberCtx = null;
  // the root may be the screen itself or a container holding it (main.js passes #app)
  const title = root?.matches?.('.screen.title') ? root : root?.querySelector?.('.screen.title');
  if (!title || reduced()) return;
  const cv = document.createElement('canvas');
  cv.className = 'embers';
  const r = title.getBoundingClientRect();
  cv.width = Math.max(64, Math.round(r.width));
  cv.height = Math.max(64, Math.round(r.height));
  title.prepend(cv);
  emberCv = cv;
  emberCtx = cv.getContext('2d');
  embers = Array.from({ length: EMBER_CAP }, () => {
    const p = spawnEmber(cv.width, cv.height);
    p.y = Math.random() * cv.height;      // staggered, not all born at the bottom
    return p;
  });
  bindVisibility();
  startEmbers();
}

// --- screen transition overlay (browser only) ---

let transOv = null, transCtx = null, transBusy = false, transTimer = 0;

// deterministic per-cell threshold, so the grid dissolves instead of flickering
const cellThr = (i, j) => ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 1000) / 1000;

function paintDissolve(ctx, w, h, cover) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b0814';
  for (let j = 0; j < h; j += CELL) {
    for (let i = 0; i < w; i += CELL) if (cellThr(i / CELL, j / CELL) < cover) ctx.fillRect(i, j, CELL, CELL);
  }
}

function overlay() {
  if (transOv) return transOv;
  const ov = document.createElement('div');
  ov.className = 'uipol-ov';
  const cv = document.createElement('canvas');
  ov.append(cv);
  document.body.append(ov);
  transOv = ov;
  transCtx = cv.getContext('2d');
  return ov;
}

// Play the transition after a screen swap: the pixel-dissolve cover clears (150 ms),
// then a short fade (100 ms). Skipped under reduce, while a transition runs, or on a hidden tab.
export function screenTransition() {
  if (reduced() || transBusy || (typeof document !== 'undefined' && document.hidden)) return;
  const ov = overlay(), cv = ov.firstElementChild;
  const w = innerWidth, h = innerHeight;
  cv.width = w;
  cv.height = h;
  transBusy = true;
  const t0 = performance.now();
  const tick = (now) => {
    const e = now - t0, ph = transitionPhase(e);
    if (ph === 'dissolve') {
      paintDissolve(transCtx, w, h, 0.25 + 0.75 * (1 - e / DISSOLVE_MS));   // down to a pixel residue
      ov.style.opacity = '1';
      requestAnimationFrame(tick);
    } else if (ph === 'fade') {
      ov.style.opacity = String(1 - (e - DISSOLVE_MS) / (TRANS_MS - DISSOLVE_MS));
      requestAnimationFrame(tick);
    } else {
      ov.style.opacity = '0';
      transBusy = false;
    }
  };
  requestAnimationFrame(tick);
  clearTimeout(transTimer);   // safety net if rAF is throttled
  transTimer = setTimeout(() => { ov.style.opacity = '0'; transBusy = false; }, TRANS_MS + 60);
}

// --- per-dungeon colour grading (B4): a CSS tint layer over the game view ---

// Strength cap: the tint is a whisper, never a filter. Static by design (no motion),
// so reduced motion needs no switch for it.
export const GRADE_MAX = 0.12;

// One theme per dungeon id in shared/data.js: tint colour, blend mode, strength.
// Key order matches the dungeon list; the test checks it stays in sync.
export const GRADE = Object.freeze({
  s1:  { col: '#4f8f45', mix: 'multiply', str: 0.08 },   // Louka (grass)
  s2:  { col: '#6a5a8a', mix: 'overlay',  str: 0.1 },    // Krypta (bones)
  s3:  { col: '#a03a20', mix: 'multiply', str: 0.12 },   // Sopka (lava)
  s4:  { col: '#2a5a2a', mix: 'overlay',  str: 0.1 },    // Černý les (forest)
  s5:  { col: '#6a6a5a', mix: 'overlay',  str: 0.08 },   // Hradiště (ruins)
  s6:  { col: '#8a7a3a', mix: 'multiply', str: 0.1 },    // Žitné lány (wheat)
  s7:  { col: '#4a5a9a', mix: 'overlay',  str: 0.1 },    // Bouřná hora (storm)
  s8:  { col: '#5a5a7a', mix: 'overlay',  str: 0.1 },    // Zapomenutý hřbitov (graves)
  s9:  { col: '#7a9ab8', mix: 'multiply', str: 0.08 },   // Šumavské hřebeny (peaks)
  s10: { col: '#6a7a4a', mix: 'multiply', str: 0.1 },    // Rašeliniště (peat)
  s11: { col: '#7a6a5a', mix: 'overlay',  str: 0.1 },    // Kostnice Sedlec (skulls)
  s12: { col: '#9ac0e8', mix: 'multiply', str: 0.12 },   // Krakonošova vánice (snow)
  s13: { col: '#a03a2a', mix: 'multiply', str: 0.12 },   // Houska (castle)
  m1:  { col: '#8a7a6a', mix: 'overlay',  str: 0.1 },    // Jeskyně (rocks)
  m2:  { col: '#5a8a5a', mix: 'multiply', str: 0.1 },    // Bažina (reeds)
  m3:  { col: '#b8d8f0', mix: 'multiply', str: 0.12 },   // Ledovec (ice)
  m4:  { col: '#8a5a2a', mix: 'multiply', str: 0.1 },    // Důl (crystals)
  m5:  { col: '#4a9ab8', mix: 'multiply', str: 0.1 },    // Rusalčí jezero (lake)
  r1:  { col: '#6a4a9a', mix: 'overlay',  str: 0.12 },   // Navia (raid)
  s14: { col: '#6a7a3a', mix: 'multiply', str: 0.1 },    // Lysá bažina (bog)
  s15: { col: '#b08a40', mix: 'overlay',  str: 0.1 },    // Zvonice (bell)
  s16: { col: '#9ad0f0', mix: 'multiply', str: 0.12 },   // Skleněná hora (glass)
  s17: { col: '#9aaa9a', mix: 'multiply', str: 0.12 },   // Mlžné údolí (murk)
  s18: { col: '#c0501a', mix: 'overlay',  str: 0.12 },   // Lávové praskliny (lava)
  s19: { col: '#6a8a3a', mix: 'multiply', str: 0.1 },    // Trnová stezka (thorns)
  s20: { col: '#2a3a6a', mix: 'multiply', str: 0.12 },   // Noční Blaník (night)
  s21: { col: '#5a4a9a', mix: 'multiply', str: 0.12 },   // Ozvěnná sluj (echo)
  s22: { col: '#4a8ab0', mix: 'multiply', str: 0.12 },   // Záplavy (flood)
  s23: { col: '#7a8ad0', mix: 'multiply', str: 0.12 },   // Blesková step (storm)
  s24: { col: '#6a3a7a', mix: 'multiply', str: 0.12 },   // Závratná propast (gravity)
  s25: { col: '#a06a3a', mix: 'multiply', str: 0.12 },   // Vřídelní údolí (geyser)
  s26: { col: '#4a7a3a', mix: 'multiply', str: 0.12 },   // Hustý háj (thicket)
  s27: { col: '#5a7aa0', mix: 'multiply', str: 0.12 },   // Kolovratova dráha (spoke)
  s28: { col: '#6a6a72', mix: 'multiply', str: 0.12 },   // Rozštěpená skála (quake)
  s29: { col: '#7a9a4a', mix: 'multiply', str: 0.1 },    // Říp
  r2:  { col: '#5a5a8a', mix: 'overlay',  str: 0.12 },   // Divoký lov (raid)
  r3:  { col: '#6a4a3a', mix: 'overlay',  str: 0.12 },   // Čtyři kříže (raid)
  r4:  { col: '#4a5468', mix: 'overlay',  str: 0.12 },
  r5:  { col: '#8a6a2a', mix: 'overlay',  str: 0.12 },   // Dažbogův kruh (raid)   // Moraniny okovy (raid)
});

export function gradeOf(dunId) { return GRADE[dunId] || null; }

// --- the tint layer itself (browser only) ---

let gradeOv = null;

// A fixed, click-through full-viewport tint layer, created on first use and reused.
function gradeEl() {
  if (gradeOv) return gradeOv;
  const ov = document.createElement('div');
  ov.className = 'uipol-grade';
  document.body.append(ov);
  gradeOv = ov;
  return ov;
}

// Apply the grade of a dungeon; null or an unknown id clears the layer.
export function setDungeonGrade(dunId) {
  const g = gradeOf(dunId);
  if (!g) { clearDungeonGrade(); return; }
  const ov = gradeEl();
  ov.style.background = g.col;
  ov.style.opacity = String(g.str);
  ov.style.mixBlendMode = g.mix;
}

export function clearDungeonGrade() {
  if (gradeOv) gradeOv.style.opacity = '0';
}