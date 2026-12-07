// HUD polish: segmented bars, smooth fill animation, HP flash, boss bar with tick marks.
import { prefs } from './fx.js';
import { MAX_ITEM_LVL } from '../shared/data.js';

const SEG = 10;                          // segments per bar
const FLASH_MS = 180;                    // red flash duration when HP drops

let hpSegs = [];                         // cached HP segment elements
let xpSegs = [];                         // cached XP segment elements
let bossSegs = [];                       // cached boss bar segment elements
let lastHpRatio = 1;                     // for detecting HP loss
let hpFlashUntil = 0;                    // timestamp until which HP bar flashes red

// Create segmented bar markup: a container with SEG <i> segments.
function segBar(cls, aria) {
  const segs = Array.from({ length: SEG }, (_, i) => `<i data-i="${i}"></i>`).join('');
  return `<div class="${cls}" role="img" aria-label="${aria}">${segs}</div>`;
}

// Initialise the HUD: replace the plain bars with segmented ones, add boss tick marks.
export function initHud(root) {
  const hud = root.querySelector('.hud');
  if (!hud) return;

  // XP bar: replace the single <i> with segmented bar
  const xpBar = hud.querySelector('.xpbar');
  if (xpBar && !xpBar.querySelector('[data-i]')) {
    xpBar.innerHTML = segBar('xpsegs', 'XP');
    xpSegs = Array.from(xpBar.querySelectorAll('i'));
  }

  // HP text bar (hpt): keep the text, add a segmented bar next to it
  const hpt = hud.querySelector('.hpt');
  if (hpt && !hpt.querySelector('.hpsegs')) {
    const hpBar = document.createElement('div');
    hpBar.className = 'hpsegs';
    hpBar.setAttribute('role', 'img');
    hpBar.setAttribute('aria-label', 'HP');
    hpBar.innerHTML = Array.from({ length: SEG }, (_, i) => `<i data-i="${i}"></i>`).join('');
    hpt.append(hpBar);
    hpSegs = Array.from(hpBar.querySelectorAll('i'));
  }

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
  if (!hpSegs.length || !xpSegs.length) return;

  const hpRatio = me[3] / me[4];                 // current / max
  const xpRatio = Math.min(1, snap.me.xp / snap.me.need);

  // Detect HP loss → trigger red flash
  if (hpRatio < lastHpRatio - 0.001) {
    hpFlashUntil = now + FLASH_MS;
  }
  lastHpRatio = hpRatio;

  const flash = now < hpFlashUntil;

  // HP segments
  const hpFilled = Math.round(hpRatio * SEG);
  for (let i = 0; i < SEG; i++) {
    const seg = hpSegs[i];
    const on = i < hpFilled;
    seg.classList.toggle('on', on);
    seg.classList.toggle('flash', flash && on);
  }

  // XP segments (smooth: the last segment shows partial fill via width)
  const xpFull = Math.floor(xpRatio * SEG);
  const xpPartial = (xpRatio * SEG) - xpFull;
  for (let i = 0; i < SEG; i++) {
    const seg = xpSegs[i];
    if (i < xpFull) {
      seg.classList.add('on');
      seg.style.width = '';
    } else if (i === xpFull && xpPartial > 0) {
      seg.classList.add('on');
      seg.style.width = `${Math.round(xpPartial * 100)}%`;
    } else {
      seg.classList.remove('on');
      seg.style.width = '';
    }
  }

  // Boss bar segments (if visible)
  const bossBar = document.querySelector('.bossbar');
  if (bossBar && bossBar.classList.contains('on') && bossSegs.length) {
    const bossRatio = Math.min(1, snap.me.boss || 0);
    const bossFilled = Math.round(bossRatio * SEG);
    for (let i = 0; i < SEG; i++) {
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