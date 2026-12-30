// Screens and navigation.
import { CURSES, MAX_CURSES, CLASSES, CLASS, DUNGEONS, DUNGEON, SLOTS, MAX_EQUIP, MAX_CHARS, ARMS, ARM, ARM_TYPES, MAX_PLUS, LEGEND_OF, starterOf, WEAPONS, PASSIVE, RELICS, TALENTS, ASCENSION, MAX_LEVEL, COMPANIONS, BESTIARY, LAND_LORE, EVENT_LORE, BOSS_LORE, ELITE_MODS, ELITE_LORE, ACHIEVEMENTS, SKINS, SKIN } from '../shared/data.js';
import { dailySeed, weeklyMutator, curseBonus, charStats, power, xpNeed, upgradeCost, unlocked, classUnlocked, validName, armOf, armDmg, armUpCost, armSell, talentCost, skinUnlocked, ascPoints } from '../shared/meta.js';
import { t, nm, ds, setLang, getLang, nextLang, detectLang, errText } from './i18n.js';
import * as DATA from '../shared/data.js';
import { localize } from './i18n-content.js';
import { MON_GOAL, MON_CAP, monTypes, monCoinMul } from '../shared/achievements.js';
import { store, profile, Net, OFFLINE, publicRooms } from './net.js';
import { inviteCode, inviteLink, spectateCode, spectateLink, quickPick } from './invite.js';
import { Run, buildOf } from './game.js';
import { toHorde, openHorde, hordeName, MAX_BYTES } from '../shared/replay-file.js';
import { deathOf, LAST_TICKS } from '../shared/replay.js';
import { debugAllowed } from '../shared/debug.js';
import { mountOnboarding, unmountOnboarding, onbReset, touchStreak, dayKey } from './onboard.js';
import { initHud, updateHud, initMenus, screenTransition, setDungeonGrade, clearDungeonGrade } from './ui-polish.js';
import { heroSprite, armSprite, armGlow, ground, enemySprite, hasEnemyArt, wornSkin, passiveSprite, objSprite } from './sprites.js';
import { relicInk } from './relic-ink.js';
import { isNewBest, countAt, achToastTexts } from './resultstats.js';
import { addRun, cleanRuns, runRow } from './runhist.js';
import { applyCb, CB_MODES } from './cb.js';
import { FOCUSABLE, pickNeighbour, newlyDown, axisDir, DPAD } from './menu-nav.js';
import { stickVec, clampDz, DZ_MIN, DZ_MAX, DZ_STEP } from './controls.js';

import { bossSprite } from './bosses.js';
import { drawHeld, generateResultImage } from './render.js';
import { terText, HELP_KINDS } from './terrain-view.js';
import { prefs, loadPrefs, PARTS } from './fx.js';
import { keyName, bindableKey, assignKey, assignPad, DEFAULT_KEYS, DEFAULT_PAD, KEY_ACTIONS, PAD_ACTIONS } from './controls.js';
import { nodeStates, mapPositions, mapDots, mapRows, unlockFrom, MAP_ROW_H } from './dunmap.js';
import { dunModifiers, modIcon } from './dunmods.js';
import { resultFx } from './resultfx.js';
import { announce, resultLine } from './announce.js';
import { startCamp, timeOfDay } from './camp.js';
import { startClassScene } from './class-scene.js';
const announcedRes = new WeakSet();   // a result is read out once; SCREENS.result runs again after the profile loads
const savedRunRes = new WeakSet();    // a result enters the run history once, for the same reason
import { sfx, music, setMuted, isMuted, setVolumes, setHideMute } from './audio.js';
import { weekGoals, weeklyFix, weekEndMs } from '../shared/weekly.js';
import { streakNow, streakPreview } from '../shared/streak.js';
import { dayNumber } from '../shared/meta.js';
import './snow.js';
import { canInstall, promptInstall, onInstallChange } from './install.js';

localize(DATA);   // sk, de, pl, ru names and descriptions of the data entries
let installHooked = false;   // the settings screen re-renders when the install offer appears or goes

const $app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REC = { s1: 100, s2: 190, s3: 300, s4: 450, s5: 700, s6: 780, s7: 880, s8: 960, s9: 1050, s10: 1150, s11: 1250, s12: 1350, s13: 1450, s14: 1550, s15: 1650, s16: 1750, s17: 1850, s18: 1950, s19: 2050, s20: 2150, s21: 2250, s22: 2350, s23: 2450, s24: 2550, s25: 2650, s26: 2750, s27: 2850, s28: 2950, s29: 3050, m1: 130, m2: 230, m3: 340, m4: 520, r1: 600, m5: 650, r2: 750, r3: 900, r4: 1050, r5: 1100 };      // recommended power
const S = { daily: false, screen: 'title', run: null, net: null, room: null, pick: 'bohatyr', msg: '', chest: null, wantDun: null, curses: [], mods: null, custDun: null };
const mutLine = (id) => `<b>${t('mutator')}: ${t('mut_' + id)}</b> · ${t('mut_' + id + '_d')}`;   // the weekly mutator of the daily run
// the per-dungeon board (GET board/<dun>): top 10 fastest solo clears; the caller's own place is highlighted (me, logged in only)
const boardRow = (rank, n, sec, me) => `<div class="brow${me ? ' me' : ''}"><span>${rank}.</span><b>${esc(n)}</b><i>${mmss(sec)}</i></div>`;
const boardRows = (j) => {
  const top = j.top || [], rows = top.map(([n, sec], i) => boardRow(i + 1, n, sec, j.me?.rank === i + 1));
  if (j.me && j.me.rank > top.length) rows.push(`<div class="brow sep">…</div>${boardRow(j.me.rank, j.me.name, j.me.secs, true)}`);
  return rows.length ? rows.join('') : `<p class="note">${t('board_none')}</p>`;
};
const fillBoard = (dun, screen) => profile.board(dun).then((j) => { const el = $app.querySelector('[data-brd]'); if (el && S.screen === screen) el.innerHTML = boardRows(j); }).catch(() => { const el = $app.querySelector('[data-brd]'); if (el) el.innerHTML = ''; });
const MODS = [['hp', 'mod_hp'], ['dmg', 'mod_dmg'], ['spd', 'mod_spd'], ['spawn', 'mod_spawn']];   // custom-run sliders: key → label
const perkText = (w, pl) => { const v = w.perkVal * (1 + pl / MAX_PLUS), k = { hp: 1, spd: 0.5, cd: 1, magnet: 3 }[w.perk]; return w.perk ? `+${(v * k * 100).toFixed(1).replace('.0', '')} % ${t('perk_' + w.perk)}` : t('perk_none'); };
const wTile = (id, plus = 0) => `<div class="atile t${ARM[id].tier}">${armCv(id, plus, 3)}<small>${esc(nm(ARM[id]))}</small></div>`;      // a weapon icon with its name

const activeChar = () => profile.p?.chars.find((c) => c.id === store.d.active) || profile.p?.chars[0] || null;
// a world is found by three hero faces; the wire code is 3 letters, A..M = the class index
const faces = (code, scale = 4) => [...code].map((ch) => heroCv(CLASSES[ch.charCodeAt(0) - 65].id, scale)).join('');
const heroCv = (cls, scale = 3, arm, skin = '') => `<canvas class="hero" data-hero="${cls}" data-s="${scale}"${skin ? ` data-skin="${skin}"` : ''}${arm ? ` data-arm="${arm[0].id}" data-plus="${arm[1]}"` : ''}></canvas>`;
const armCv = (id, plus, scale = 4) => `<canvas class="armcv" data-armid="${id}" data-plus="${plus}" data-s="${scale}"></canvas>`;
function fillHeroes() {
  for (const c of $app.querySelectorAll('canvas[data-hero]')) {
    const s = heroSprite(c.dataset.hero, 0, c.dataset.skin || ''), k = +c.dataset.s, held = c.dataset.arm, pad = held ? 8 : 0, top = held ? 4 : 0;   // room for the weapon in the hand
    c.width = s.width + pad; c.height = s.height + top; c.style.width = c.width * k + 'px'; c.style.height = c.height * k + 'px';
    const x = c.getContext('2d'); x.drawImage(s, 0, top);
    if (held) drawHeld(x, { s: armSprite(held), plus: +c.dataset.plus }, c.dataset.hero === 'golem' ? 13 : 11, top + 12, 0.45, 0);
  }
  for (const c of $app.querySelectorAll('canvas[data-pas],canvas[data-wix]')) {      // a weapon or passive icon (the result's build); no art for it: a green tile
    const s = c.dataset.wix != null ? objSprite(+c.dataset.wix) : passiveSprite(c.dataset.pas), k = +c.dataset.s;
    c.width = 16; c.height = 16; c.style.width = 16 * k + 'px'; c.style.height = 16 * k + 'px';
    const x = c.getContext('2d');
    if (s) x.drawImage(s, 8 - (s.width >> 1), 8 - (s.height >> 1)); else { x.fillStyle = '#3aa86a'; x.fillRect(2, 2, 12, 12); }
  }
  for (const c of $app.querySelectorAll('canvas[data-armid]')) {      // a weapon icon, centred in a 16x16 box; the frame colour shows the upgrade
    const s = armSprite(c.dataset.armid), k = +c.dataset.s;
    c.width = 16; c.height = 16; c.style.width = 16 * k + 'px'; c.style.height = 16 * k + 'px';
    c.getContext('2d').drawImage(s, 8 - Math.round(s.width / 2), 8 - Math.round(s.height / 2));
    c.style.setProperty('--glow', armGlow(+c.dataset.plus) || 'transparent');
  }
}
const SCROLLERS = '.grow, .items, .tiles';
function view(html, bind) {
  unmountOnboarding();       // the guide tips belong to the hub; any other screen drops them (the step is kept)
  const same = S.shown === S.screen;      // a refresh of the same screen (an upgrade, a lobby update) keeps the scroll position instead of jumping to the top
  const keep = same ? [$app.scrollTop, ...[...$app.querySelectorAll(SCROLLERS)].map((e) => e.scrollTop)] : null;
  $app.innerHTML = html;
  for (const e of $app.querySelectorAll('[data-w]')) e.style.width = e.dataset.w + '%';
  fillHeroes();
  for (const e of $app.querySelectorAll('[data-act=lang],[data-act=snd]')) e.title = e.ariaLabel = t(e.dataset.act === 'lang' ? 'tip_lang' : 'tip_snd');
  S.bind = bind;
  bind?.($app);
  for (const m of $app.querySelectorAll('.msg, .ctlmsg')) m.setAttribute('aria-live', 'polite');   // status text is read out when it changes
  if (keep) { $app.scrollTop = keep[0]; $app.querySelectorAll(SCROLLERS).forEach((e, i) => { e.scrollTop = keep[i + 1] || 0; }); }
  initMenus($app);           // ambient embers on the title screen, off under reduce
  if (S.shown !== S.screen) screenTransition();        // pixel-dissolve + fade on a new screen only, not on a refresh of the same one (lobby updates, language toggle); off under reduce
  S.shown = S.screen;
  clearDungeonGrade();       // the per-dungeon tint belongs to a run, not to menus
}
// a sprite drawn on a canvas; a locked entry is drawn as a black silhouette (CSS)
function drawSprite(c, src, k, shown) {
  c.width = src.width; c.height = src.height; c.style.width = src.width * k + 'px'; c.style.height = src.height * k + 'px';
  c.getContext('2d').drawImage(src, 0, 0); c.classList.toggle('silhouette', !shown);
}
const monPal = (arch) => (DUNGEONS.single.flatMap((d) => d.roster).find((r) => r[0] === arch) || DUNGEONS.single[0].roster[0])[1];   // the first palette the monster wears in the single dungeons
// body and screen toasts stack downwards from the top, clear of the buttons at the bottom
const toastTop = () => { const bar = document.querySelector('#app .screen > .top');   // under the top bar, where the screen has one
  return `calc(${bar ? `${Math.round(bar.getBoundingClientRect().bottom)}px` : 'env(safe-area-inset-top)'} + ${6 + 46 * document.querySelectorAll('.stoast').length}px)`; };
// unlocks (achievements) as toasts on the body, so they survive a screen change
function toastAch(ids = []) {
  for (const text of achToastTexts(ids, ACHIEVEMENTS, t('ach_unlock'), nm)) {
    const el = document.createElement('div'); el.className = 'stoast achtoast'; el.setAttribute('role', 'status'); el.style.top = toastTop();
    el.textContent = text; document.body.append(el); sfx('win');
    setTimeout(() => el.remove(), 3200);
  }
}
const wbar = (v, max) => `<div class="mini"><i data-w="${Math.min(100, Math.round(v / max * 100))}"></i></div>`;
const go = (name, ...a) => { if (name === 'help') { S.from = S.screen; S.fromArgs = [...(S.args || [])]; } if (name !== S.screen) sfx('click'); S.screen = name; SCREENS[name](...a); };
// the controls screen shows itself once, before the very first run (whatever starts it), and any time from the "?" button
const withHelp = (fn) => { if (store.d.seenHelp) return fn(); store.d.seenHelp = 1; store.save(); S.afterHelp = fn; go('help'); };
// leaving the result screen while the end chest is still closed loses it: ask first
const leaveOk = () => !(S.chest && !S.chest.taken && !profile.isGuest) || confirm(t('chest_leave'));
const lastDun = () => { const d = DUNGEONS.single.find((x) => x.id === store.d.lastDun); return d && unlocked(profile.p, d) ? d : DUNGEONS.single[0]; };
// a dungeon card: length, bosses, how hard it is for this hero, and the rare weapon its chest can hold
const mmss = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
function dunCard(d, open, pw, lockText) {
  const m = Math.floor(d.secs / 60), s = String(d.secs % 60).padStart(2, '0'), r = pw / REC[d.id];
  const lv = r >= 1.15 ? 'easy' : r >= 0.85 ? 'even' : r >= 0.6 ? 'hard' : 'deadly', lg = ARM[LEGEND_OF[d.id]];
  return `<button class="dun ${open ? '' : 'lock'} ${d.raid ? 'raid' : ''}" data-d="${d.id}" aria-label="${esc(nm(d))}" ${open ? '' : 'disabled'}><b>${esc(nm(d))}${d.raid ? ` · ${t('raid')}` : ''}</b>${dunModifiers(d).map((m) => `<span class="mods"><i class="mod">${modIcon(m)} ${t('mod_' + m)}</i></span>`).join('')}${open
    ? `<small>⏱ ${m}:${s}${profile.p.best?.[d.id] ? ` · 🏆 ${mmss(profile.p.best[d.id])}` : ''} · ☠ ${d.stages.length} ${t('bosses')} · ${t('recommended')}: ${REC[d.id]}</small><span class="dl"><i class="badge ${lv}">${t('diff_' + lv)}</i>${lg ? `${armCv(lg.id, 0, 2)}<small>${esc(nm(lg))}</small>` : ''}</span>`
    : `<small>${lockText}</small>`}<span class="bg bg-${d.deco}"></span></button>`;
}
// single-player dungeon map: nodes on a serpentine path, ★ on cleared, greyed + hint when locked (dunmap.js holds the layout)
function dunMap() {
  const st = nodeStates(DUNGEONS.single, profile.p), pos = mapPositions(st.length), still = prefs.gfx === 'low' || prefs.reduce;
  const trail = mapDots(st).map((d) => `<i class="trail${d.done ? ' done' : ''}" style="left:calc(${d.x.toFixed(2)}% + ${d.px}px);top:${d.y.toFixed(1)}px"></i>`).join('');
  const nodes = st.map((s, i) => {
    const d = DUNGEONS.single[i], p = pos[i], lk = s.state === 'locked', prev = unlockFrom(st, i);
    const label = lk ? t('map_hint').replace('{d}', nm(DUNGEONS.single.find((x) => x.id === prev) || d)) : nm(d);
    const bt = profile.p.best?.[d.id], bestTxt = bt != null ? ` · ${t('best')} ${mmss(bt)}` : '';   // the best time is in the name (tooltip, screen reader); no visible label, the 44 px node has no room
    return `<button class="dnode ${s.state}" data-d="${d.id}" ${lk ? 'aria-disabled="true"' : ''} aria-label="${esc(lk ? `${nm(d)}: ${label}` : nm(d) + bestTxt)}" title="${esc(nm(d) + bestTxt)}" style="left:${p.x.toFixed(2)}%;top:${p.y.toFixed(1)}px;background:${d.bg[0]}"><b>${i + 1}</b>${s.state === 'cleared' ? `<span class="star${still ? '' : ' tw'}">★</span>` : ''}${lk ? '<span class="padlk">🔒</span>' : ''}<span class="dlab">${esc(label)}</span></button>`;
  }).join('');
  return `<div class="dmap${still ? ' still' : ''}" style="height:${mapRows(st.length) * MAP_ROW_H}px">${trail}${nodes}</div>`;
}
const topbar = (back, streak = 0) => `<div class="top">${back ? `<button class="icon-btn" data-go="${back}" aria-label="${t('back')}">‹</button>` : streak ? `<span class="streak" title="${t('streak_d')}">${t('streak_n').replace('{n}', streak)}</span>` : '<span></span>'}<span class="who">${profile.user ? esc(profile.user) : (OFFLINE || !profile.user ? 'Host' : '')}</span><span class="coins">${profile.p ? Math.floor(profile.p.coins) : 0}<i class="coinic"></i></span><button class="icon-btn" data-go="help" aria-label="${t('a11y_help')}">?</button><button class="icon-btn" data-act="lang">${t('lang')}</button><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>`;
function wire(root, extra) {
  root.onclick = (e) => {
    const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'lang') { setLang(nextLang(getLang())); store.d.lang = getLang(); store.save(); return SCREENS[S.screen](...(S.args || [])); }
    if (a === 'snd') { setMuted(!isMuted()); store.d.muted = isMuted(); store.save(); return SCREENS[S.screen](...(S.args || [])); }
    extra?.(e);
  };
}
// a small modal message (instead of the browser alert)
function popup(title, text) {
  const el = document.createElement('div'); el.className = 'popup';
  el.innerHTML = `<div class="card"><h3>${esc(title)}</h3><p>${esc(text)}</p><button class="btn">${t('ok')}</button></div>`;
  dlgRole(el, title);
  el.onclick = (e) => { if (e.target === el || e.target.closest('.btn')) dlgClose(el); };
  dlgOpen(el);
}
const applyUi = () => document.documentElement.style.setProperty('--ui', prefs.ui);
const note = (s, html) => { const el = $app.querySelector('.msg'); if (el) el[html ? 'innerHTML' : 'textContent'] = s; };

// Settings > Controls: the capture state (which chip waits for a key or a button), the last message, the gamepad poll
let ctlCap = null, ctlMsg = '', ctlPrev = new Set(), ctlRaf = 0, ctlHooked = false;
const ctlKeyLabel = (k) => ({ space: 'Space', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' }[k] || k.toUpperCase());
const ctlGroups = [['move', KEY_ACTIONS.slice(0, 4)], ['play', KEY_ACTIONS.slice(4, 8)], ['ping', KEY_ACTIONS.slice(8, 13)], ['emo', KEY_ACTIONS.slice(13)]];
const savePrefs = () => { store.d.prefs = { ...prefs }; store.save(); };
const padNow = (gp) => new Set(gp ? gp.buttons.flatMap((b, i) => (b?.pressed ? [i] : [])) : []);
function ctlDone(msg) {
  ctlCap = null; ctlMsg = msg; cancelAnimationFrame(ctlRaf); ctlRaf = 0;
  if (S.screen === 'controls') SCREENS.controls();
}
function ctlAssign(dev, a, val) {
  const r = dev === 'key' ? assignKey(prefs.keys, a, val) : assignPad(prefs.pad, a, val);
  if (!r) return ctlDone(t('ctl_refused'));
  if (dev === 'key') prefs.keys = r.map; else prefs.pad = r.map;
  savePrefs(); sfx('click');
  ctlDone(r.swapped ? `${t('ctl_swapped')}: ${t('ctl_' + r.swapped)}` : t('ctl_ok'));
}
// the gamepad: the first button that goes down after the capture starts (buttons already held do not count)
function ctlPadLoop() {
  if (!ctlCap || ctlCap.dev !== 'pad' || S.screen !== 'controls') { ctlRaf = 0; return; }
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  const now = padNow(gp), fresh = [...now].find((i) => !ctlPrev.has(i));
  ctlPrev = now;
  if (fresh !== undefined) return ctlAssign('pad', ctlCap.a, fresh);
  ctlRaf = requestAnimationFrame(ctlPadLoop);
}
function ctlBegin(dev, a) {
  ctlCap = { dev, a }; ctlMsg = '';
  if (dev === 'pad') {
    const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
    ctlPrev = padNow(gp); cancelAnimationFrame(ctlRaf); ctlRaf = requestAnimationFrame(ctlPadLoop);
  }
  SCREENS.controls();
}
// the keyboard while a chip waits: capture phase, so the game's own handlers never see the key
const ctlKey = (e) => {
  if (!ctlCap || S.screen !== 'controls') return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') return ctlDone(t('ctl_cancel'));
  if (ctlCap.dev !== 'key') return;
  const k = keyName(e.key);
  if (!bindableKey(k)) return ctlDone(t('ctl_refused'));
  ctlAssign('key', ctlCap.a, k);
};

// ---------- focus: dialogs, keyboard and gamepad menus (menu-nav.js holds the pure part) ----------
let dlgFrom = null;                                  // the control that had focus before the open dialog
const topDialog = () => [...$app.querySelectorAll('.popup')].pop() || null;
const dlgRole = (el, title) => { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', String(title)); };
function dlgOpen(el) {
  dlgFrom = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  $app.append(el);
  el.querySelector('button')?.focus();
}
function dlgClose(el) {
  const had = el.contains(document.activeElement);
  el.remove();
  if ((had || !document.activeElement || document.activeElement === document.body) && dlgFrom?.isConnected) dlgFrom.focus();
  dlgFrom = null;
}
// Esc and gamepad B: close the open dialog, else press the screen's back button (the ‹ in the top bar)
function backOrClose() {
  const d = topDialog();
  if (d) return dlgClose(d);
  $app.querySelector('.top .icon-btn[data-go]')?.click();
}
// the controls a menu can reach: the open dialog only while one is open, else the whole screen; hidden ones dropped
function focusables() {
  const scope = topDialog() || $app;
  return [...scope.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
}
// one step of focus in dir: the nearest control that way (rects from the browser), scrolled into view
function moveFocus(dir) {
  const list = focusables();
  if (!list.length) return;
  const cur = list.indexOf(document.activeElement);
  if (cur < 0) return list[0].focus();
  const rects = list.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const n = pickNeighbour(rects, cur, dir);
  if (n >= 0) { list[n].focus(); list[n].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
const isTyping = (el) => !!el && (el.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !['checkbox', 'radio', 'button', 'submit'].includes(el.type)));
const ARROW_DIR = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
window.addEventListener('keydown', (e) => {
  if (S.run || isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;   // in a run the keys belong to the game
  const dir = ARROW_DIR[e.key];
  if (dir) { e.preventDefault(); return moveFocus(dir); }
  if (e.key === 'Escape') backOrClose();
});
// Tab stays inside an open dialog
document.addEventListener('focusin', (e) => { const d = topDialog(); if (d && !d.contains(e.target)) d.querySelector('button')?.focus(); });
// the gamepad in menus: d-pad and left stick move focus (edge-triggered), the pick button (default A) clicks, B goes back
let menuPadPrev = new Set(), menuStick = '';
function menuPad() {
  requestAnimationFrame(menuPad);
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
  if (!gp || S.run || ctlCap) { menuPadPrev = new Set(); menuStick = ''; return; }
  const now = padNow(gp), fresh = newlyDown(menuPadPrev, now);
  menuPadPrev = now;
  for (const b of fresh) {
    if (DPAD[b]) moveFocus(DPAD[b]);
    else if (b === prefs.pad.pick) { const el = document.activeElement; if (el && focusables().includes(el)) el.click(); else moveFocus('down'); }
    else if (b === 1) backOrClose();
  }
  const dir = axisDir(...stickVec(gp.axes[0] ?? 0, gp.axes[1] ?? 0, prefs.dz));
  if (dir && dir !== menuStick) moveFocus(dir);
  menuStick = dir;
}

const SCREENS = {
  title() {
    music('menu'); S.args = [];
    // the heroes stand around a campfire (camp.js): three on each side, the glow follows the local time of day
    const hero = (c) => heroCv(c, 3), camp = `<div class="camp ${timeOfDay(new Date().getHours())}" aria-hidden="true"><canvas class="fire"></canvas></div>`;
    const parade = `${['krakonos', 'zbojnik', 'perun'].map(hero).join('')}${camp}${['cert', 'vedma', 'baba'].map(hero).join('')}`;
    view(`<div class="screen title"><div class="top"><span></span><span></span><span></span><button class="icon-btn" data-act="lang">${t('lang')}</button><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>
      <h1 class="logo">BÁJNÁ<br>HORDA</h1><p class="sub">${t('sub')}</p><div class="parade">${parade}</div>
      ${OFFLINE ? `<p class="note">${t('offline_note')}</p>` : `<form class="auth" autocomplete="on"><input name="nick" maxlength="16" aria-label="${t('nick')}" placeholder="${t('nick')}" autocomplete="username" required><input name="pass" type="password" aria-label="${t('pass')}" placeholder="${t('pass')}" autocomplete="current-password" minlength="6" required>
        <div class="row"><button class="btn" data-act="login" type="submit">${t('login')}</button><button class="btn alt" data-act="register" type="button">${t('register')}</button></div></form>`}
      <p class="msg"></p><button class="btn ghost" data-act="guest">${t('guest')}</button><p class="note">${t('guest_note')}</p></div>`, (root) => {
      const form = root.querySelector('form');
      const auth = async (kind) => {
        const f = new FormData(form), name = String(f.get('nick') || '').trim(), pass = String(f.get('pass') || '');
        if (!validName(name)) return note(t('err_name'));
        if (pass.length < 6) return note(t('err_pass'));
        try { note(t('saving')); await profile.auth(kind, name, pass); store.d.active = null; afterLogin(); } catch (e) { note(errText(e)); }
      };
      if (form) { form.onsubmit = (e) => { e.preventDefault(); auth('login'); }; root.querySelector('[data-act=register]').onclick = () => auth('register'); }
      wire(root, (e) => { if (e.target.closest('[data-act=guest]')) { profile.startGuest(); afterLogin(); } });
      startCamp(root);
    });
  },

  streakPanel() {                              // the daily chest: the streak as it stands and today's claim (one per UTC day)
    const s = profile.p.streak || { last: -1, n: 0 }, day = dayNumber(), now = streakNow(s, day), pv = streakPreview(s, day);
    const info = pv ? `<button class="btn small go" data-act="claimstreak" aria-label="${esc(`${t('ds_claim')} +${pv.coins} · ${t('ds_series').replace('{n}', pv.n)}`)}"><i class="streakic" aria-hidden="true"></i>${t('ds_claim')} +${pv.coins}</button>` : `<small class="wkdone">✓ ${t('ds_wait')}</small>`;
    const line = now ? t('ds_series').replace('{n}', now) : s.n > 0 ? t('ds_lost') : t('ds_none');
    return `<div class="card streakrow" role="group" aria-label="${t('ds_title')}"><div><b>${t('ds_title')}</b> <small>${line}</small></div>${info}</div>`;
  },
  weeklyPanel() {                              // the week's three goals: progress, claim button; the reset countdown is UTC Monday
    const w = weeklyFix(profile.p), ms = weekEndMs(w.w) - Date.now(), h = Math.max(0, Math.floor(ms / 3600000));
    const left = h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h`;
    const rows = weekGoals(w.w).map((g) => {
      const n = Math.min(g.target, w.prog[g.id] || 0), done = n >= g.target, got = w.got.includes(g.id);
      const btn = got ? `<small class="wkdone">✓ ${t('wk_claimed')}</small>` : done ? `<button class="btn small go" data-act="claimw" data-id="${g.id}">${t('wk_claim')} +${g.coins}</button>` : `<small class="wkn">${n}/${g.target}</small>`;
      return `<div class="wkrow${done ? ' ok' : ''}"><div class="wkt"><b>${esc(nm(g))}</b><div class="wkbar"><i style="width:${Math.round(100 * n / g.target)}%"></i></div></div>${btn}</div>`;
    }).join('');
    return `<div class="card weekly"><div class="wkh"><h3>${t('wk_title')}</h3><small>${t('wk_reset').replace('{t}', left)}</small></div>${rows}</div>`;
  },
  home() {
    music('menu'); S.args = [];
    const c = activeChar(), ld = lastDun();
    const chs = profile.p?.chars || [], COPIES = chs.length ? Math.ceil(5 / chs.length) : 0, ci = Math.max(0, chs.findIndex((x) => c && x.id === c.id));
    const tile = (x, k) => { const cl = CLASS[x.cls], st = charStats(x), aw = armOf(x); return `<div class="cs" data-i="${k % chs.length}">${heroCv(x.cls, 4, armOf(x))}<div class="csi"><b>${esc(x.name)}</b><small>${esc(nm(cl))} · ${t('level')} ${x.level}</small><div class="csst"><span>HP <b>${Math.round(100 * cl.hp * st.hp)}</b></span><span>DMG <b>${Math.round(cl.dmg * st.dmg * 100)} %</b></span><span>${t('power')} <b>${power(x)}</b></span></div><small>${esc(nm(aw[0]))} +${aw[1]}</small></div></div>`; };
    const card = c ? `<div class="cscroll" id="cscroll">${Array.from({ length: COPIES }, () => chs.map((x, k) => tile(x, k)).join('')).join('')}</div><button class="btn small ghost" data-go="chars"><i class="ti ti-hero"></i>${t('chars')}</button>` : `<div class="card empty">${t('no_char')}</div>`;   // tap the hero card: character details
    const tab = (go, ic, label, on, extra = '') => `<button data-go="${go}" aria-label="${label}" ${on ? '' : 'disabled'}><i class="ti ${ic}"></i><span>${label}</span>${extra}</button>`;
    const bag = (profile.p.bag || []).length;
    const sk = touchStreak(store.d.streak, dayKey());     // daily-visit streak: once per local day, client only
    if (sk.changed) { store.d.streak = { last: sk.last, n: sk.n }; store.save(); }
    view(`<div class="screen home fit">${topbar(undefined, sk.n)}<div class="grow homegrid"><div class="homecol">${card}</div><div class="homecol">
      <button class="btn big playbtn" data-act="play" ${c ? '' : 'disabled'}><i class="ti ti-play"></i>${t('play')}<small>${esc(nm(ld))}</small></button>
      <div class="row homerow"><button class="btn alt small" data-go="talents"><i class="ti ti-shrine"></i>${t('shrine')}</button><button class="btn alt small" data-go="bestiary"><i class="ti ti-bes"></i>${t('bes_btn')}</button><button class="btn alt small" data-act="openrep"><i class="ti ti-play"></i>${t('open_rep')}</button><input type="file" id="rfile" accept=".horde,application/json" style="position:absolute;width:1px;height:1px;opacity:0" aria-label="${t('open_rep')}" tabindex="-1"><button class="btn ghost small" data-go="settings"><i class="ti ti-gear"></i>${t('settings')}</button><button class="btn ghost small" data-act="logout">${t('logout')}</button></div>${SCREENS.streakPanel()}${SCREENS.weeklyPanel()}</div></div>
      <nav class="tabbar">${tab('single', 'ti-play', t('play'), c)}${tab('chars', 'ti-hero', t('tab_heroes'), true)}${tab('arms', 'ti-arm', t('armory'), c)}${tab('inv', 'coinic', t('tab_shop'), c, bag ? `<b class="tbadge">${bag}</b>` : '')}${tab('multi', 'ti-coop', t('tab_coop'), c && !OFFLINE)}</nav></div>`, (root) => wire(root, async (e) => {
      if (e.target.closest('[data-act=play]')) return withHelp(() => startSingle((activeChar(), ld.id)));
      if (e.target.closest('[data-act=openrep]')) return root.querySelector('#rfile').click();   // a .horde file from disk (the change listener below)
      if (e.target.closest('[data-act=logout]')) { await profile.logout(); go('title'); }
      if (e.target.closest('[data-act=claimstreak]')) { try { const c = await profile.claimStreak(); sfx('win'); announce(t('ds_got').replace('{c}', c)); } catch (er) { popup(t('ds_title'), errText(er)); } return SCREENS.home(); }
      const cw = e.target.closest('[data-act=claimw]');
      if (cw) { try { await profile.claimWeekly(cw.dataset.id); sfx('win'); } catch (er) { popup(t('wk_title'), errText(er)); } return SCREENS.home(); }
    }));
    mountOnboarding(store);
    const sc = $app.querySelector('#cscroll'); if (sc && chs.length) {
      // endless vertical carousel without native scroll: items sit at (index - pos) rows from the centre, wrapped, so it loops both ways and behaves the same on every browser
      const n = chs.length, items = [...sc.children], m = items.length, RH = 100;
      let pos = ci, vel = 0, drag = null, goal = null, raf = 0, last = 0;
      const wrap = (o) => ((o + m / 2) % m + m) % m - m / 2;
      const draw = () => {
        const cur = Math.round(pos), HH = sc.clientHeight || 300;      // measured on every frame: the screen may still be laying out (transition, rotation) when the carousel is built
        items.forEach((it, j) => { const o = wrap(j - pos); it.style.transform = `translateY(${HH / 2 - 46 + o * RH}px) scale(${Math.abs(o) < 0.5 ? 1 : 0.88})`; it.style.opacity = Math.abs(o) > 2.6 ? 0 : 1 - Math.min(Math.abs(o), 1) * 0.45; it.classList.toggle('on', ((j - cur) % m + m) % m === 0); });
      };
      const commit = () => { const id = chs[(((Math.round(pos) % m) + m) % m) % n].id; if (store.d.active !== id) { store.d.active = id; store.save(); sfx('click'); } };
      const tick = (t) => {
        const dt = Math.min(48, t - (last || t)); last = t;
        if (!drag) {
          if (goal !== null) { pos += (goal - pos) * Math.min(1, dt / 90); if (Math.abs(goal - pos) < 0.003) { pos = goal; goal = null; commit(); } }
          else if (Math.abs(vel) > 0.0004) { pos += vel * dt; vel *= Math.pow(0.993, dt); if (Math.abs(vel) <= 0.0004) goal = Math.round(pos); }
          else { vel = 0; raf = 0; last = 0; draw(); return; }
        }
        draw(); raf = requestAnimationFrame(tick);
      };
      const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
      sc.onpointerdown = (e) => { drag = { y: e.clientY, p: pos, t: e.timeStamp, moved: 0, ly: e.clientY, lt: e.timeStamp }; vel = 0; goal = null; sc.setPointerCapture(e.pointerId); kick(); };
      sc.onpointermove = (e) => { if (!drag) return; const dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.abs(dy)); pos = drag.p - Math.max(-1, Math.min(1, dy / 140));      // one gesture = at most one row, however fast or far the finger goes
       const dt = e.timeStamp - drag.lt; if (dt > 0) { vel = vel * 0.6 + (-(e.clientY - drag.ly) / RH / dt) * 0.4; } drag.ly = e.clientY; drag.lt = e.timeStamp; };
      sc.onpointerup = sc.onpointercancel = (e) => {
        if (!drag) return; const d = drag; drag = null;
        if (d.moved < 8) { const it = document.elementFromPoint(e.clientX, e.clientY)?.closest('.cs');      // the pointer is captured, so e.target is the list itself
           if (it) { goal = Math.round(pos) + wrap(items.indexOf(it) - pos); vel = 0; } }
        else if (e.timeStamp - d.lt > 120 || e.type === 'pointercancel') vel = 0;
        if (goal === null) { const dlt = pos - d.p; goal = Math.round(d.p) + (Math.abs(dlt) > 0.2 ? Math.sign(dlt) : 0); vel = 0; }      // snaps to the neighbour row on a short swipe, no fling
        kick();
      };
      let wacc = 0, wprev = 0, wdec = 0, wlast = 0, wstep = 0;
      sc.onwheel = (e) => { e.preventDefault(); const t = e.timeStamp, dy = e.deltaY, a = Math.abs(dy);
        if (t - wlast > 150) { wacc = 0; wdec = 0; wprev = 0; }      // new gesture
        wlast = t; wdec = a < wprev ? wdec + 1 : (a > wprev ? 0 : wdec); wprev = a;
        if (wdec >= 3) { wacc = 0; return; }      // shrinking deltas = the OS momentum tail after the fingers stopped: ignore it
        if (Math.sign(dy) !== Math.sign(wacc)) wacc = 0;
        wacc += dy;
        if (Math.abs(wacc) >= 60 && t - wstep > 200) { wstep = t; goal = Math.round(goal ?? pos) + Math.sign(wacc); wacc = 0; vel = 0; kick(); } };
      draw(); commit(); addEventListener('resize', () => sc.isConnected && draw()); requestAnimationFrame(draw);
    }
  },

  help() {
    S.args = [];
    view(`<div class="screen help fit"><div class="top"><button class="icon-btn" data-act="helpok" aria-label="${t('back')}">‹</button><span class="who"></span><button class="icon-btn" data-act="lang">${t('lang')}</button><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>
      <h2>${t('help_title')}</h2>
      <div class="grow"><div class="card"><h3>${t('help_touch')}</h3><p>${t('help_touch_d')}</p></div><div class="card"><h3>${t('help_kb')}</h3><p>${t('help_kb_d')}</p></div>
      <div class="card"><h3>${t('help_goal')}</h3><p>${t('help_goal_d')}</p></div><div class="card"><h3>${t('help_ter')}</h3><p>${t('help_ter_d')}</p><ul class="terl">${HELP_KINDS.map((k) => `<li class="ter" data-k="${k}"><i></i><b>${terText(t, k)}</b></li>`).join('')}</ul></div><div class="card"><h3>${t('help_ev')}</h3><p>${t('help_ev_d')}</p></div><div class="card"><h3>${t('help_team')}</h3><p>${t('help_team_d')}</p></div></div>
      <button class="btn big" data-act="helpok">${S.afterHelp ? t('help_go') : t('back')}</button></div>`, (root) => wire(root, (e) => {
      if (!e.target.closest('[data-act=helpok]')) return;
      const f = S.afterHelp; S.afterHelp = null;
      S.screen = S.from && S.from !== 'help' ? S.from : 'home';      // the run that follows has no screen of its own
      if (f) f(); else go(S.from && S.from !== 'help' ? S.from : 'home', ...(S.fromArgs || []));
    }));
  },

  settings() {
    S.args = []; ctlCap = null;
    if (!installHooked) { installHooked = true; onInstallChange(() => { if (S.screen === 'settings') SCREENS.settings(); }); }
    // grouped: sound, language, play feel, colours, display (the screen scrolls inside .grow)
    const grp = (id, body) => `<h4 class="grp" id="grp-${id}">${t('grp_' + id)}</h4>${body}`;
    const card = (title, body, note = '') => `<div class="card"><h3>${title}</h3>${body}${note}</div>`;
    const tog = (k, l) => card(t(l), `<label class="tog"><input type="checkbox" data-pf="${k}" aria-label="${t(l)}" ${prefs[k] ? 'checked' : ''}><span></span></label>`);
    const slider = (k, l) => card(`${t(l)} <span id="pf-${k}-v">${Math.round(prefs[k] * 100)} %</span>`, `<input type="range" data-vol="${k}" aria-label="${t(l)}" min="0" max="1" step="0.05" value="${prefs[k]}">`);
    const dzCard = card(`${t('dz_stick')} <span id="pf-dz-v">${Math.round(prefs.dz * 100)} %</span>`, `<input type="range" id="pf-dz" aria-label="${t('dz_stick')}" min="${DZ_MIN}" max="${DZ_MAX}" step="${DZ_STEP}" value="${prefs.dz}">`);
    const shake = card(`${t('shake')} <span id="pf-shake-v">${Math.round(prefs.shake * 100)} %</span>`, `<input type="range" id="pf-shake" aria-label="${t('shake')}" min="0" max="1" step="0.05" value="${prefs.shake}">`);
    const seg = (items, cur, attr, cls = '') => `<div class="row ${cls}">${items.map(([v, l]) => `<button class="btn small ${cur === v ? '' : 'ghost'}" ${attr}="${v}" aria-label="${esc(l)}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    view(`<div class="screen help fit"><div class="top"><button class="icon-btn" data-go="home" aria-label="${t('back')}">‹</button><span class="who">${t('settings')}</span><button class="icon-btn" data-act="lang">${t('lang')}</button><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>
      <div class="grow">
      ${grp('sound', slider('vmaster', 'vol_master') + slider('vsfx', 'vol_sfx') + slider('vmus', 'vol_music') + tog('hideMute', 'hide_mute'))}
      ${grp('lang', card(t('tip_lang'), seg([['cs', 'Čeština'], ['en', 'English'], ['sk', 'Slovenčina'], ['de', 'Deutsch'], ['pl', 'Polski'], ['ru', 'Русский']], getLang(), 'data-setlang', 'langrow')))}
      ${grp('feel', shake + dzCard + tog('dmg', 'dmg_numbers') + tog('cdShow', 'show_cd') + tog('offscreen', 'offscreen_ind') + tog('reduce', 'reduce_motion') + tog('haptic', 'haptics') + tog('lowHp', 'lowhp_pulse') + tog('wtrail', 'wtrail') + tog('autoPause', 'auto_pause') +
        card(t('auto_sell_common'), `<p>${t('auto_sell_common_d')}</p><label class="tog"><input type="checkbox" id="autoSellCommon" aria-label="${t('auto_sell_common')}" ${store.d.autoSellCommon ? 'checked' : ''}><span></span></label>`))}
      ${grp('colour', card(t('gfx'), seg(['low', 'std', 'hd'].map((v) => [v, t('gfx_' + v)]), prefs.gfx, 'data-gfx') + `<small>${t('gfx_d')}</small>`) + card(t('part_q'), seg(PARTS.map((v) => [v, t('part_' + v)]), prefs.part, 'data-part') + `<small>${t('part_d')}</small>`) + tog('cb', 'cb_bullets') + tog('folk', 'folk_frame') + tog('hc', 'hi_contrast') + (prefs.cb ? card(t('cb_type'), seg(CB_MODES.map((v) => [v, t('cb_' + v)]), prefs.cbt, 'data-cbt')) : ''))}
      ${grp('screen', card(t('rscale'), seg(['auto', '1x', '2x'].map((v) => [v, t('rs_' + v)]), prefs.rscale, 'data-rs') + `<small>${t('rscale_d')}</small>`) +
        card(t('fps_cap'), seg([['max', t('fps_max')], ['30', t('fps_30')]], prefs.fps, 'data-fps') + `<small>${t('fps_d')}</small>`) +
        card(t('ui_scale'), seg([1, 1.25, 1.5].map((v) => [v, v * 100 + ' %']), prefs.ui, 'data-ui')) + (canInstall() ? card(t('install_app'), `<small>${t('install_app_d')}</small><button class="btn small" data-act="install">${t('install_app')}</button>`) : '') + card(t('ob_title'), `<button class="btn small ghost" data-act="onb">${t('ob_again')}</button>`))}
      ${grp('controls', card(t('controls'), `<small>${t('controls_d')}</small><button class="btn small ghost" data-go="controls">${t('controls_open')}</button>`))}
      </div></div>`, (root) => {
      // the volume sliders work from the first drag (the handlers below are only attached on the first click)
      // the dead zone slider is live from the first drag too (a root listener, not the click wiring below)
      root.addEventListener('input', (e) => { if (e.target.id === 'pf-dz') { prefs.dz = clampDz(e.target.value); savePrefs(); root.querySelector('#pf-dz-v').textContent = Math.round(prefs.dz * 100) + ' %'; return; } });
      root.addEventListener('input', (e) => { const r = e.target.closest?.('[data-vol]'); if (!r) return; prefs[r.dataset.vol] = +r.value; setVolumes(prefs.vsfx, prefs.vmus, prefs.vmaster); root.querySelector(`#pf-${r.dataset.vol}-v`).textContent = Math.round(r.value * 100) + ' %'; });
      root.addEventListener('change', (e) => { if (!e.target.closest?.('[data-vol]')) return; store.d.prefs = { ...prefs }; store.save(); sfx('coin'); });
      wire(root, (e) => {
        const save = () => { store.d.prefs = { ...prefs }; store.save(); };
        if (e.target.closest('[data-act=onb]')) { store.d.onb = onbReset(); store.save(); sfx('click'); return go('home'); }
        if (e.target.closest('[data-act=install]')) { sfx('click'); return promptInstall(); }   // the offer change re-renders this row
        const sl = e.target.closest('[data-setlang]'); if (sl) { setLang(sl.dataset.setlang); store.d.lang = getLang(); store.save(); sfx('click'); return SCREENS.settings(); }
        const cbt = e.target.closest('[data-cbt]'); if (cbt && CB_MODES.includes(cbt.dataset.cbt)) { prefs.cbt = cbt.dataset.cbt; save(); applyCb(prefs); sfx('click'); return SCREENS.settings(); }
        const gf = e.target.closest('[data-gfx]'); if (gf) { prefs.gfx = gf.dataset.gfx; save(); sfx('click'); return SCREENS.settings(); }
        const pt = e.target.closest('[data-part]'); if (pt && PARTS.includes(pt.dataset.part)) { prefs.part = pt.dataset.part; save(); sfx('click'); return SCREENS.settings(); }
        const fp = e.target.closest('[data-fps]'); if (fp && ['max', '30'].includes(fp.dataset.fps)) { prefs.fps = fp.dataset.fps; save(); sfx('click'); return SCREENS.settings(); }
        const rs = e.target.closest('[data-rs]'); if (rs && ['auto', '1x', '2x'].includes(rs.dataset.rs)) { prefs.rscale = rs.dataset.rs; save(); sfx('click'); return SCREENS.settings(); }
        const ui = e.target.closest('[data-ui]'); if (ui) { prefs.ui = +ui.dataset.ui; save(); applyUi(); sfx('click'); return SCREENS.settings(); }
        for (const i of root.querySelectorAll('[data-pf]')) i.onchange = () => { prefs[i.dataset.pf] = i.checked; save(); applyCb(prefs); applyFolk(); applyHc(); setHideMute(prefs.hideMute); sfx('click'); if (i.dataset.pf === 'cb') SCREENS.settings(); };   // the type buttons show only with the toggle on
        const sh = root.querySelector('#pf-shake'); if (sh) sh.oninput = () => { prefs.shake = +sh.value; save(); root.querySelector('#pf-shake-v').textContent = Math.round(prefs.shake * 100) + ' %'; };
        const cb = root.querySelector('#autoSellCommon');
        if (cb) {
          cb.onchange = async () => { await profile.setAutoSellCommon(cb.checked); sfx('click'); };
        }
      }); });
  },

  controls() {
    S.args = [];
    if (!ctlHooked) { window.addEventListener('keydown', ctlKey, true); ctlHooked = true; }
    const cap = (dev, a) => ctlCap && ctlCap.dev === dev && ctlCap.a === a;
    const chip = (dev, a) => {
      const v = dev === 'key' ? prefs.keys[a] : prefs.pad[a];
      const txt = cap(dev, a) ? '…' : dev === 'key' ? ctlKeyLabel(v) : `#${v}`;
      return `<button class="btn small ghost ctl${cap(dev, a) ? ' wait' : ''}" ${dev === 'key' ? 'data-ka' : 'data-pa'}="${a}"><span>${t('ctl_' + a)}</span><b>${txt}</b></button>`;
    };
    const grp2 = (id, body) => `<h4 class="grp">${t('grp_' + id)}</h4><div class="ctlgrid">${body}</div>`;
    const msg = ctlCap ? (ctlCap.dev === 'key' ? t('ctl_press_key') : t('ctl_press_pad')) : ctlMsg || t('ctl_hint');
    view(`<div class="screen help fit"><div class="top"><button class="icon-btn" data-go="settings" aria-label="${t('back')}">‹</button><span class="who">${t('controls')}</span><button class="icon-btn" data-act="lang">${t('lang')}</button><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>
      <div class="grow">
      <p class="msg ctlmsg">${esc(msg)}</p>
      <div class="ctlcols"><div class="ctlcol">${grp2('move', ctlGroups[0][1].map((a) => chip('key', a)).join(''))}${grp2('play', ctlGroups[1][1].map((a) => chip('key', a)).join(''))}
        <div class="row"><button class="btn small ghost" data-act="ctlreset">${t('ctl_reset')}</button></div></div>
      <div class="ctlcol">${grp2('ping', ctlGroups[2][1].map((a) => chip('key', a)).join(''))}${grp2('emo', ctlGroups[3][1].map((a) => chip('key', a)).join(''))}${grp2('pad', PAD_ACTIONS.map((a) => chip('pad', a)).join(''))}</div></div>
      </div></div>`, (root) => wire(root, (e) => {
      const kb = e.target.closest('[data-ka]'), pb = e.target.closest('[data-pa]');
      if (kb) return ctlBegin('key', kb.dataset.ka);
      if (pb) return ctlBegin('pad', pb.dataset.pa);
      if (e.target.closest('[data-act=ctlreset]')) {
        prefs.keys = { ...DEFAULT_KEYS }; prefs.pad = { ...DEFAULT_PAD }; savePrefs(); sfx('click');
        return ctlDone(t('ctl_reset_done'));
      }
    }));
  },

  chars() {
    S.args = []; const p = profile.p, c = activeChar();
    const list = p.chars.map((x) => `<button class="tile ${c && x.id === c.id ? 'sel' : ''}" data-id="${x.id}" aria-label="${esc(x.name)}" aria-pressed="${!!(c && x.id === c.id)}">${heroCv(x.cls, 3)}<b>${esc(x.name)}</b><small>${t('level')} ${x.level}</small></button>`).join('');
    const aw = c ? armOf(c) : null;
    const weaponRow = c ? `<div class="eq">${armCv(aw[0].id, aw[1], 3)}<span class="en"><b>${esc(nm(aw[0]))} +${aw[1]}</b><small>${t('weapon')} · ${t('dmg_mul')} ×${armDmg(aw[0], aw[1]).toFixed(2)}</small></span><button class="btn small" data-go="arms">${t('armory')}</button></div>` : '';
    const eq = c ? weaponRow + SLOTS.map((s) => {
      const lvl = c.equip[s], cost = upgradeCost(lvl);
      return `<div class="eq"><span class="en"><b>${t(s)}</b><small>${t(s + '_d')}</small></span><span class="lvl">${lvl}/${MAX_EQUIP}</span>${lvl >= MAX_EQUIP ? `<span class="maxed">${t('maxed')}</span>` : `<button class="btn small" data-up="${s}" aria-label="${t(s)}" ${p.coins >= cost ? '' : 'disabled'}>${cost}<i class="coinic"></i></button>`}</div>`;
    }).join('') : '';
    view(`<div class="screen chars fit">${topbar('home')}<h2>${t('slots')} ${p.chars.length}/${MAX_CHARS}</h2><div class="grow"><div class="tiles">${list}${p.chars.length < MAX_CHARS ? `<button class="tile add" data-go="create">+<small>${t('newchar')}</small></button>` : ''}</div>
      ${c ? `${charCard(c, false)}${skinRow(p)}<div class="eqs">${eq}</div></div><p class="msg"></p><div class="row"><button class="btn go" data-act="go"><i class="ti ti-play"></i>${t('go_play')}</button><button class="btn danger small" data-act="del">${t('del')}</button></div>` : `</div><p>${t('no_char')}</p>`}</div>`, (root) => wire(root, async (e) => {
      const tile = e.target.closest('.tile[data-id]'); if (tile) { store.d.active = +tile.dataset.id; store.save(); sfx('click'); return SCREENS.chars(); }
      const up = e.target.closest('[data-up]'); if (up) { try { await profile.upgrade(c.id, up.dataset.up); sfx('level'); SCREENS.chars(); } catch (er) { note(errText(er)); } return; }
      const sk = e.target.closest('[data-skin]'); if (sk) { try { await pickSkin(sk.dataset.skin); sfx('click'); SCREENS.chars(); } catch (er) { note(errText(er)); } return; }
      if (e.target.closest('[data-act=go]')) return withHelp(() => startSingle(lastDun().id));      // straight into the last (or first) dungeon
      if (e.target.closest('[data-act=del]') && confirm(t('confirm_del'))) { try { await profile.remove(c.id); store.d.active = null; SCREENS.chars(); } catch (er) { note(errText(er)); } }
    }));
  },

  arms() {
    S.args = []; const p = profile.p, c = activeChar(); if (!c) return go('chars');
    const sel = ARM[S.armSel] || armOf(c)[0], has = c.arms[sel.id] !== undefined, plus = c.arms[sel.id] ?? 0, held = armOf(c)[0].id === sel.id;
    const pr = perkText;
    const cost = armUpCost(sel, plus);
    const action = !has ? (c.level < sel.need ? `<button class="btn" disabled>${t('need_lvl')} ${sel.need}</button>` : `<button class="btn" data-op="buy" ${p.coins >= sel.price ? '' : 'disabled'}>${t('buy')} · ${sel.price}<i class="coinic"></i></button>`)
      : `${plus >= MAX_PLUS ? `<span class="maxed">${t('maxed')}</span>` : `<button class="btn" data-op="up" ${p.coins >= cost ? '' : 'disabled'}>${t('upgrade')} +${plus + 1} · ${cost}<i class="coinic"></i></button>`}${held ? `<span class="maxed">${t('held')}</span>` : `<button class="btn alt" data-op="equip">${t('equip')}</button>`}`;
    const grid = Object.keys(ARM_TYPES).map((ty) => `<div class="armrow"><span class="ty">${t('type_' + ty)}</span>${ARMS.filter((w) => w.type === ty && (!w.legend || c.arms[w.id] !== undefined)).map((w) => {
      const o = c.arms[w.id]; return `<button class="atile ${w.id === sel.id ? 'sel' : ''} ${o === undefined ? 'locked' : ''} t${w.tier}" data-arm="${w.id}" aria-label="${esc(nm(w))}" aria-pressed="${w.id === sel.id}">${armCv(w.id, o ?? 0, 3)}<b>${o === undefined ? (c.level < w.need ? '🔒' : '') : '+' + o}</b>${armOf(c)[0].id === w.id ? '<i>✓</i>' : ''}</button>`; }).join('')}</div>`).join('');
    view(`<div class="screen arms fit">${topbar('chars')}<h2>${t('armory')}</h2>
      <div class="card armdetail t${sel.tier}">${armCv(sel.id, plus, 6)}<div class="info"><b>${esc(nm(sel))}${has ? ` +${plus}` : ''}</b><small>${t('type_' + sel.type)} · ${t('t' + sel.tier)}</small>
        <small>${t('dmg_mul')} ×${armDmg(sel, plus).toFixed(2)}${plus < MAX_PLUS && has ? ` → ×${armDmg(sel, plus + 1).toFixed(2)}` : ''}</small><small>${pr(sel, plus)}</small><small>${t('level')} ${sel.need}+</small></div></div>
      <div class="acts">${action}</div><p class="msg"></p><div class="grow"><div class="armgrid">${grid}</div></div></div>`, (root) => wire(root, async (e) => {
      const tile = e.target.closest('[data-arm]'); if (tile) { S.armSel = tile.dataset.arm; sfx('click'); return SCREENS.arms(); }
      const op = e.target.closest('[data-op]')?.dataset.op; if (!op) return;
      try { await profile.arm(c.id, op, sel.id); sfx(op === 'up' ? 'level' : 'click'); SCREENS.arms(); } catch (er) { note(errText(er)); }
    }));
  },

  create() {
    S.args = [];
    const tiles = CLASSES.map((c) => { const open = classUnlocked(profile.p, c.id);
      return `<button class="tile ${c.id === S.pick ? 'sel' : ''} ${open ? '' : 'lock'}" data-cls="${c.id}" aria-label="${esc(nm(c))}" aria-pressed="${c.id === S.pick}">${heroCv(c.id, 3)}<b>${esc(nm(c))}</b>${open ? '' : '<i class="padlock">🔒</i>'}</button>`; }).join('');
    const cl = CLASS[S.pick], cOpen = classUnlocked(profile.p, S.pick), cw = ARM[starterOf(S.pick)] || ARM[cl.weapon];
    const bar = (k, v) => `<div class="stbar"><span>${t(k)}</span><div class="mini"><i data-w="${Math.min(100, Math.round(v / 1.5 * 100))}"></i></div></div>`;
    const hint = !cl.need ? '' : cOpen ? `<p class="lockinfo ok">✓ ${t('unlock_open')}</p>` : `<p class="lockinfo">🔒 ${t('unlock_hint').replace('{d}', nm(DUNGEONS.single.find((d) => d.id === cl.need.dun) || { cs: cl.need.dun, en: cl.need.dun })).replace('{c}', `${cl.need.coins} <i class="coinic"></i>`)}</p>`;
    // the scene: the picked hero walks in next to the campfire (class-scene.js); still under reduced motion or gfx low
    const still = prefs.reduce || prefs.gfx === 'low' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    const scene = `<div class="cscene${still ? ' still' : ''}" aria-hidden="true"><div class="cstep">${heroCv(cl.id, 6)}</div><div class="camp ${timeOfDay(new Date().getHours())}"><canvas class="fire"></canvas></div></div>`;
    view(`<div class="screen create fit">${topbar('chars')}<div class="grow cbody">
      <h2>${t('newchar')}</h2><input id="cname" maxlength="16" aria-label="${t('name')}" placeholder="${t('name')}" value="${esc(S.cname || '')}">
      <div class="card detail">${scene}<div class="info"><b>${esc(nm(cl))}</b><p>${esc(ds(cl))}</p>${bar('st_hp', cl.hp)}${bar('st_spd', cl.spd)}${bar('st_dmg', cl.dmg)}${cw ? `<div class="sw">${armCv(cw.id, 0, 2)}<small>${t('start_weapon')}: ${esc(nm(cw))}</small></div>` : ''}${hint}</div></div>
      <div class="cpick"><p class="sub">${t('pick_class')}</p><div class="tiles">${tiles}</div></div>
      <p class="msg"></p><button class="btn big ${cOpen ? '' : 'locked'}" data-act="make">${t('create')}</button></div></div>`, (root) => wire(root, async (e) => {
      S.cname = root.querySelector('#cname').value;
      const tile = e.target.closest('[data-cls]'); if (tile) { S.pick = tile.dataset.cls; sfx('click'); return SCREENS.create(); }
      if (e.target.closest('[data-act=make]') && !classUnlocked(profile.p, S.pick)) return note(t('class_lock'), true);
      if (e.target.closest('[data-act=make]')) {
        if (!validName(S.cname)) return note(t('err_name'));
        try { await profile.create(S.cname.trim(), S.pick); const ch = profile.p.chars[profile.p.chars.length - 1]; store.d.active = ch.id; store.save(); S.cname = ''; const h = inviteCode(location.href); if (h && !OFFLINE) joinRoom(h); else go('chars'); } catch (er) { note(errText(er)); }
      }
    }));
    startClassScene($app, (f) => heroSprite(cl.id, f));
  },

  single() {
    S.args = []; const c = activeChar();
    view(`<div class="screen single fit">${topbar('home')}<h2>${t('single')}: ${t('dungeons')}</h2><div class="grow">${charCard(c, true)}${dunMap()}
      <div class="card brdbox"><h3>${t('board_title')} · ${esc(nm(lastDun()))}</h3><div class="brd" data-brd>${OFFLINE ? '' : t('board_loading')}</div></div>
      <div class="curses"><span>📅 ${t('daily')}</span><button class="chip${S.daily ? ' on' : ''}" data-daily="1">${t('daily_seed')}</button></div>
      <div class="dailybd">${S.daily ? `${t('daily_d')}<br>${mutLine(weeklyMutator())}` : ''}</div>
      <div class="curses"><span>☠ ${t('curses')}</span>${CURSES.map((c) => `<button class="chip${S.curses.includes(c.id) ? ' on' : ''}" data-curse="${c.id}"${!S.curses.includes(c.id) && S.curses.length >= MAX_CURSES ? ' disabled' : ''}>${t('curse_' + c.id)} +${Math.round(c.bonus * 100)}%</button>`).join('')}</div>
      <div class="row"><button class="btn alt" data-go="custom">${t('custom')}</button><button class="btn alt" data-act="practice">${t('practice')}</button></div></div><p class="msg">${esc(S.msg)}</p></div>`, (root) => wire(root, (e) => {
      const dl = e.target.closest('[data-daily]'); if (dl) { S.daily = !S.daily; sfx('click'); return SCREENS.single(); }
      const k = e.target.closest('[data-curse]'); if (k) { const i = S.curses.indexOf(k.dataset.curse); if (i >= 0) S.curses.splice(i, 1); else if (S.curses.length < MAX_CURSES) S.curses.push(k.dataset.curse); sfx('click'); return SCREENS.single(); }
      if (e.target.closest('[data-act=practice]')) { S.msg = ''; return withHelp(() => startPractice(lastDun().id)); }
      const d = e.target.closest('[data-d]'); if (d && d.getAttribute('aria-disabled') !== 'true') { S.msg = ''; withHelp(() => startSingle(d.dataset.d)); }   // a locked node stays focusable (its hint is read out) but does not start
    }));
    if (!OFFLINE) fillBoard(lastDun().id, 'single');
    if (S.daily && !profile.isGuest && !OFFLINE) profile.daily(lastDun().id).then((j) => { const el = $app.querySelector('.dailybd'); if (el && S.screen === 'single') el.innerHTML = `${t('daily_d')}<br>${mutLine(j.mutator || weeklyMutator())}<br><b>${t('daily_board')} · ${esc(lastDun().id)}</b>` + (j.top.length ? j.top.map(([n, sec], i) => `<br>${i + 1}. ${esc(n)} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`).join('') : '<br>—'); }).catch(() => {});

  },

  custom() {
    S.args = []; const c = activeChar(), pw = power(c);
    if (!c) return go('chars');
    const dun = DUNGEONS.single.find((d) => d.id === S.custDun && unlocked(profile.p, d)) || lastDun();   // the picked dungeon, else the last played
    S.mods ||= { hp: 1, dmg: 1, spd: 1, spawn: 1 };
    const m = S.mods;
    const sliders = MODS.map(([k, lab]) => `<label class="sld"><span>${t(lab)}</span><input type="range" id="m_${k}" aria-label="${t(lab)}" min="0.5" max="3" step="0.1" value="${m[k]}"><b id="mv_${k}">×${m[k].toFixed(1)}</b></label>`).join('');
    const cards = DUNGEONS.single.map((d) => dunCard(d, unlocked(profile.p, d), pw, t('locked'))).join('');
    view(`<div class="screen custom fit">${topbar('single')}<h2>${t('custom')}</h2><div class="grow"><p class="note">${t('custom_note')}</p>${charCard(c, true)}
      <div class="mods">${sliders}</div>
      <h3>${t('dungeons')}</h3><div class="duns">${cards}</div></div>
      <button class="btn big" data-act="go">${t('custom_start')}</button></div>`, (root) => {
      wire(root, (e) => {
        const d = e.target.closest('[data-d]');
        if (d) { S.custDun = d.dataset.d; sfx('click'); return SCREENS.custom(); }
        if (e.target.closest('[data-act=go]')) withHelp(() => startCustom(dun.id, { ...m }));
      });
      for (const [k] of MODS) {                                     // the label next to each slider follows the value
        const inp = root.querySelector('#m_' + k), out = root.querySelector('#mv_' + k);
        inp.oninput = () => { m[k] = +inp.value; out.textContent = '×' + m[k].toFixed(1); };
      }
    });
  },

  multi() {
    S.args = []; S.combo ||= []; const c = activeChar();
    view(`<div class="screen multi fit">${topbar('home')}<h2>${t('multi')}</h2><div class="grow">${charCard(c, true)}
      <button class="btn big" data-act="quick">${t('quick')}</button><p class="note">${t('quick_d')}</p>
      <button class="btn big ${profile.room ? '' : 'locked'}" data-act="mine" ${profile.room ? '' : 'aria-disabled="true"'}>${t('mp_create')}</button>${profile.room ? '' : `<p class="note">${t('guest_mp')}</p>`}
      <h3>${t('join')}</h3><div class="row"><input id="jcode" aria-label="${t('join_ph')}" placeholder="${t('join_ph')}" autocomplete="off" autocapitalize="off"><button class="btn small" data-act="joinlink">${t('join_go')}</button></div>
      <h3>${t('pub_rooms')}</h3><div class="mems pubrooms" id="pubrooms"><p class="note">${t('pub_loading')}</p></div>
      <details class="faces-join" ${S.combo.length ? 'open' : ''}><summary>${t('join_faces')}</summary><p class="note">${t('faces_pick')}</p>
        <div class="slots">${[0, 1, 2].map((i) => `<button class="slot" data-slot="${i}" aria-label="${t('a11y_slot').replace('{n}', i + 1)}">${S.combo[i] != null ? heroCv(CLASSES[S.combo[i]].id, 4) : '?'}</button>`).join('')}</div>
        <div class="picker">${CLASSES.map((c, i) => `<button class="face" data-face="${i}" aria-label="${esc(nm(CLASSES[i]))}">${heroCv(c.id, 3)}</button>`).join('')}</div></details></div>
      <p class="msg">${esc(S.msg)}</p></div>`, (root) => wire(root, (e) => {
      S.msg = '';
      if (e.target.closest('[data-act=quick]')) return quickMatch();
      if (e.target.closest('[data-act=mine]')) { if (!profile.room) return popup(t('need_login'), t('need_login_d')); S.combo = []; S.quick = false; return go('mpcreate'); }
      if (e.target.closest('[data-join]')) return withHelp(() => joinRoom(e.target.closest('[data-join]').dataset.join));   // a public room from the list
      if (e.target.closest('[data-act=joinlink]')) {       // a pasted invite link (…?room=CODE) or the bare code
        const v = root.querySelector('#jcode').value.trim(), watch = spectateCode(v), code = inviteCode(v) || (/^[A-Za-z0-9]{3,12}$/.test(v) ? v.toUpperCase() : '');
        if (watch) return joinSpectate(watch);   // a spectator link: watch, no seat
        if (!code) return note(t('join_bad'));
        return withHelp(() => joinRoom(code));
      }
      const f = e.target.closest('[data-face]'), sl = e.target.closest('[data-slot]');
      const paint = () => { root.querySelector('.slots').innerHTML = [0, 1, 2].map((i) => `<button class="slot" data-slot="${i}" aria-label="${t('a11y_slot').replace('{n}', i + 1)}">${S.combo[i] != null ? heroCv(CLASSES[S.combo[i]].id, 4) : '?'}</button>`).join(''); fillHeroes(); const mg = root.querySelector('.msg'); if (mg) mg.textContent = ''; };   // in place: no screen swap, no transition
      if (sl) { S.combo.splice(+sl.dataset.slot); sfx('click'); return paint(); }
      if (f && S.combo.length < 3) {
        S.combo.push(+f.dataset.face); sfx('click');
        if (S.combo.length === 3) { const code = S.combo.map((i) => String.fromCharCode(65 + i)).join(''); S.combo = []; return withHelp(() => joinRoom(code)); }
        paint();
      }
    }));
    pollPublic();
  },

  mpcreate() {
    S.args = []; const c = activeChar(), pr = profile.p.progress.multi;
    const pw = power(c), cards = DUNGEONS.multi.map((d, i) => dunCard(d, i < pr, pw, d.raid ? t('raid_lock') : t('locked'))).join('');
    view(`<div class="screen multi fit">${topbar('multi')}<h2>${t('mp_create')}</h2><div class="grow">${charCard(c, true)}<p class="note">${t('team_rules')}</p><p class="note">${t('raid_rules')}</p>
      <h3>${t('mp_pick')}</h3><div class="duns">${cards}</div><p class="note">${t('mp_pick_d')}</p></div></div>`, (root) => wire(root, (e) => {
      const d = e.target.closest('[data-d]'); if (d) withHelp(() => { joinRoom(''); S.wantDun = d.dataset.d; });
    }));
  },

  inv() {                                       // inventory and merchant: the bag of spare weapons + what the active character owns; a sale pays a bad rate
    S.args = []; const p = profile.p, c = activeChar(); if (!c) return go('chars');
    const bag = p.bag || [], sel = S.invSel && (S.invSel.src === 'bag' ? bag[S.invSel.i] && { id: bag[S.invSel.i], plus: 0 } : c.arms[S.invSel.id] !== undefined && { id: S.invSel.id, plus: c.arms[S.invSel.id] });
    const w = sel ? ARM[sel.id] : null, fixed = w && S.invSel.src === 'char' && (armOf(c)[0].id === w.id || w.id === starterOf(c.cls));
    const detail = w ? `<div class="card armdetail t${w.tier}">${armCv(w.id, sel.plus, 5)}<div class="info"><b>${esc(nm(w))}${S.invSel.src === 'char' ? ` +${sel.plus}` : ''}</b><small>${t('type_' + w.type)} · ${t('t' + w.tier)}</small><small>${t('dmg_mul')} ×${armDmg(w, sel.plus).toFixed(2)}</small><small>${perkText(w, sel.plus)}</small>${w.legend ? `<small class="gold">${t('legend_note')}</small>` : ''}</div></div>
      <div class="acts">${S.invSel.src === 'bag' ? `<button class="btn" data-op="take" ${c.arms[w.id] !== undefined ? 'disabled' : ''}>${t('give')} (${esc(c.name)})</button>` : ''}${fixed ? `<span class="maxed">${t(armOf(c)[0].id === w.id ? 'is_held' : 'is_starter')}</span>` : `<button class="btn alt" data-op="sell">${t('sell')} · ${armSell(w, sel.plus)}<i class="coinic"></i></button>`}</div>` : `<p class="note">${t('sel_weapon')}</p>`;
    const sellable = bag.filter((id) => !ARM[id].legend), total = sellable.reduce((a, id) => a + armSell(ARM[id], 0), 0);
    const bagTiles = bag.map((id, i) => `<button class="atile ${S.invSel?.src === 'bag' && S.invSel.i === i ? 'sel' : ''} t${ARM[id].tier}" data-src="bag" data-i="${i}" aria-label="${esc(nm(ARM[id]))}" aria-pressed="${S.invSel?.src === 'bag' && S.invSel.i === i}">${armCv(id, 0, 3)}</button>`).join('');
    const own = Object.entries(c.arms).filter(([id]) => ARM[id]).map(([id, pl]) => `<button class="atile ${S.invSel?.src === 'char' && S.invSel.id === id ? 'sel' : ''} t${ARM[id].tier}" data-src="char" data-id="${id}" aria-label="${esc(nm(ARM[id]))}" aria-pressed="${S.invSel?.src === 'char' && S.invSel.id === id}">${armCv(id, pl, 3)}<b>+${pl}</b>${armOf(c)[0].id === id ? '<i>✓</i>' : ''}</button>`).join('');
    view(`<div class="screen inv fit">${topbar('home')}<h2>${t('merchant')}</h2><div class="grow"><p class="note">${t('sell_note')}</p>${detail}<p class="msg"></p>
      <h3>${t('bag')} ${bag.length}/60</h3><div class="baggrid">${bagTiles || `<p class="note">${t('bag_empty')}</p>`}</div>
      ${sellable.length ? `<button class="btn small alt" data-op="sellall">${t('sell_all')} · ${total}<i class="coinic"></i></button>` : ''}
      <h3>${t('chars_arms')}: ${esc(c.name)}</h3><div class="baggrid">${own}</div></div></div>`, (root) => wire(root, async (e) => {
      const tile = e.target.closest('[data-src]');
      if (tile) { S.invSel = tile.dataset.src === 'bag' ? { src: 'bag', i: +tile.dataset.i } : { src: 'char', id: tile.dataset.id }; sfx('click'); return SCREENS.inv(); }
      const op = e.target.closest('[data-op]')?.dataset.op; if (!op) return;
      try {
        if (op === 'sell' && S.invSel.src === 'char') await profile.arm(c.id, 'sell', S.invSel.id); else await profile.bag(c.id, op, S.invSel?.i ?? 0);
        S.invSel = null; sfx(op === 'take' ? 'level' : 'coin'); SCREENS.inv();
      } catch (er) { note(errText(er)); }
    }));
  },

  bestiary(tab = 'mon') {                       // kill counters and lore (monsters and bosses), and the achievements in the same screen
    S.args = [tab]; const p = profile.p, kills = p.kills || {}, got = new Set(p.ach || []);
    const tabs = [['mon', 'bes_tab_mon'], ['land', 'bes_tab_land'], ['ach', 'bes_tab_ach'], ['runs', 'bes_tab_runs']].map(([k, l]) => `<button class="btn small ${tab === k ? '' : 'ghost'}" data-tab="${k}">${t(l)}</button>`).join('');
    const monBar = (n) => { const k = Math.min(n, MON_GOAL), done = n >= MON_GOAL; return `<div class="bp"><i style="width:${k}%"></i></div><small class="${done ? 'done' : ''}">${done ? t('bes_done') : `${k}/${MON_GOAL}`} · ${t('bes_rew')}</small>`; };
    const bonus = `<p class="note">${t('bes_bonus')}: +${Math.round((monCoinMul(p) - 1) * 100)} % · ${monTypes(kills)}/${MON_CAP}</p>`;
    const mons = Object.entries(BESTIARY).filter(([id]) => hasEnemyArt(id)).map(([id, b]) => {   // the four boss archetypes have no monster sprite (their bosses are listed below)
      const n = kills[id] || 0;
      return `<div class="talnode bes ${n ? 'on' : 'locked'}"><canvas data-mon="${id}"></canvas><b>${n ? nm(b) : '???'}</b>${n ? `<small>${t('bes_kills')}: ${n}</small><small>${nm(b.lore)}</small>` : `<small>${t('bes_unknown')}</small>`}${monBar(n)}</div>`;
    }).join('');
    const bosses = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => {
      const n = kills['b:' + d.id] || 0;
      return `<div class="talnode bes ${n ? 'on' : 'locked'}"><canvas data-boss="${d.id}"></canvas><b>${n ? d.boss.names.join(' · ') : '???'}</b>${n ? `<small>${nm(d)} · ${t('bes_kills')}: ${n}</small><small>${nm(BOSS_LORE[d.id])}</small>` : `<small>${t('bes_unknown')}</small>`}</div>`;
    }).join('');
    const elites = ELITE_MODS.map((m) => `<div class="talnode on"><b>${t('elite_' + m)}</b><small>${nm(ELITE_LORE[m])}</small></div>`).join('');   // the elite modifiers: always shown, no kill needed
    const achs = ACHIEVEMENTS.map((a) => `<div class="talnode ${got.has(a.id) ? 'on' : ''}"><b>${nm(a)}</b><small>${ds(a)}</small><small>${got.has(a.id) ? t('ach_done') : t('ach_todo')} · +${a.coins} <i class="coinic"></i></small></div>`).join('');
    // terrain and events: an entry opens with the hero's first mark of it; the icon is the HUD badge's own
    const seen = new Set(p.stats?.seen || []), ico = { water: 'water', lava: 'water', ice: 'water', hollow: 'hill' };
    const land = (lore, pre, cls) => Object.entries(lore).map(([k, e]) => { const on = seen.has(pre + k); return `<div class="talnode bes ${on ? 'on' : 'locked'}" data-land="${pre}${k}">${on ? `<span class="${cls} landic" data-k="${ico[k] || k}"><i></i></span><b>${nm(e)}</b><small>${nm(e.lore)}</small>` : `<b>???</b><small>${t('bes_unmet')}</small>`}</div>`; }).join('');
    const landBody = `<h3>${t('bes_ter')}</h3><div class="talgrid">${land(LAND_LORE, '', 'ter')}</div><h3>${t('bes_ev')}</h3><div class="talgrid">${land(EVENT_LORE, 'ev_', 'evt ter')}</div>`;
    // the last 20 solo runs of this browser (runhist.js): dungeon, result, time, kills, date
    const runs = cleanRuns(store.d.runs).map((r) => { const x = runRow(r); return `<div class="talnode on"><b>${esc(DUNGEON[r.dun] ? nm(DUNGEON[r.dun]) : r.dun)}</b><small>${t(x.cleared ? 'run_won' : 'run_lost')} · ${x.time} · ${t('kills')}: ${x.kills}</small><small>${x.date}</small></div>`; }).join('');
    const runsBody = runs ? `<div class="talgrid">${runs}</div>` : `<p class="note">${t('runs_none')}</p>`;
    const body = tab === 'runs' ? runsBody : tab === 'land' ? landBody : tab === 'ach' ? `<div class="talgrid">${achs}</div>` : `${bonus}<h3>${t('bes_mon')}</h3><div class="talgrid">${mons}</div><h3>${t('bes_boss')}</h3><div class="talgrid">${bosses}</div><h3>${t('bes_elite')}</h3><div class="talgrid elites">${elites}</div>`;
    view(`<div class="screen talents fit bestiary">${topbar('home')}<h2>${t('bes_title')}</h2><div class="row">${tabs}</div><div class="grow">${body}</div></div>`, (root) => {
      for (const c of root.querySelectorAll('canvas[data-mon]')) drawSprite(c, enemySprite(c.dataset.mon, monPal(c.dataset.mon))[0], 3, (kills[c.dataset.mon] || 0) > 0);
      for (const c of root.querySelectorAll('canvas[data-boss]')) { const d = DUNGEON[c.dataset.boss]; drawSprite(c, bossSprite(d.boss.designs.at(-1))[0], 2, (kills['b:' + d.id] || 0) > 0); }
      wire(root, (e) => { const b = e.target.closest('[data-tab]'); if (b) SCREENS.bestiary(b.dataset.tab); });
    });
  },

  ascend() {                                    // Ascension: a max-level hero goes back to level 1 for a point; the points buy the permanent tree
    S.args = []; const p = profile.p, pts = ascPoints(p), tal = p.talents || {};
    const nodes = ASCENSION.map((n) => {
      const lvl = tal[n.id] || 0, act = lvl >= n.max ? `<span class="maxed">${t('maxed')}</span>` : `<button class="btn small" data-asc="${n.id}" ${pts < 1 ? 'disabled' : ''}>${t('buy')}</button>`;
      return `<div class="talnode ${lvl ? 'on' : ''}"><b>${t('tal_' + n.id)} <small>${lvl}/${n.max}</small></b><small>${t('tal_fx_' + n.fx).replace('{n}', Math.round(n.per * 1000) / 10)}</small>${act}</div>`;
    }).join('');
    const heroes = (p.chars || []).filter((c) => c.level >= MAX_LEVEL);
    const rows = heroes.map((c) => `<div class="talnode on"><b>${esc(c.name)} <small>${esc(nm(CLASS[c.cls]))}</small></b><small>${t('level')} ${c.level}</small><button class="btn small" data-ascend="${c.id}">${t('asc_do')}</button></div>`).join('');
    view(`<div class="screen talents fit">${topbar('talents')}<h2>${t('asc_title')}</h2><p class="sub">${t('asc_d')}</p><p class="sub"><b>${t('asc_pts')}: ${pts}</b></p><div class="grow"><div class="talgrid">${nodes}</div><h3>${t('asc_heroes')}</h3>${heroes.length ? `<div class="talgrid">${rows}</div>` : `<p class="sub">${t('asc_none')}</p>`}</div><p class="msg"></p></div>`, (root) => wire(root, async (e) => {
      const n = e.target.closest('[data-asc]'), h = e.target.closest('[data-ascend]');
      if (n) { try { await profile.ascNode(n.dataset.asc); sfx('level'); return SCREENS.ascend(); } catch (er) { return note(errText(er)); } }
      if (h) { if (!confirm(t('asc_confirm'))) return; try { await profile.ascend(Number(h.dataset.ascend)); sfx('win'); return SCREENS.ascend(); } catch (er) { return note(errText(er)); } }
    }));
  },

  talents() {                                   // the shrine: account-wide perks bought with coins
    S.args = []; const p = profile.p, tal = p.talents || {};
    const cols = ['power', 'utility', 'survival'].map((br) => `<div class="card talcol"><h3>${t('tal_' + br)}</h3>${TALENTS.filter((n) => n.br === br).map((n) => {
      const lvl = tal[n.id] || 0, pre = TALENTS.find((x) => x.br === br && x.tier === n.tier - 1), locked = pre && !(tal[pre.id] >= 1), cost = talentCost(n, lvl + 1);
      const amt = n.fx === 'reroll' ? n.per : Math.round(n.per * 100);
      const act = lvl >= n.max ? `<span class="maxed">${t('maxed')}</span>` : `<button class="btn small" data-tal="${n.id}" ${locked || p.coins < cost ? 'disabled' : ''}>${locked ? t('tal_locked') : `${t('buy')} · ${cost}`}${locked ? '' : '<i class="coinic"></i>'}</button>`;
      return `<div class="talnode ${lvl ? 'on' : ''}"><b>${t('tal_' + n.id)} <small>${lvl}/${n.max}</small></b><small>${t('tal_fx_' + n.fx).replace('{n}', amt)}</small>${act}</div>`;
    }).join('')}</div>`).join('');
    const comps = COMPANIONS.map((n) => {                 // companions: one active; locked until its dungeon is cleared once
      const open = p.best?.[n.dun] != null, on = p.companion === n.id;
      const act = on ? `<span class="maxed">${t('comp_on')}</span>` : `<button class="btn small" data-comp="${n.id}" ${open ? '' : 'disabled'}>${open ? t('comp_pick') : t('comp_locked')}</button>`;
      return `<div class="talnode ${on ? 'on' : ''}"><b>${nm(n)}</b><small>${ds(n)}${open ? '' : ` · ${t('comp_clear')}: ${nm(DUNGEON[n.dun])}`}</small>${act}</div>`;
    }).join('');
    view(`<div class="screen talents fit">${topbar('home')}<h2>${t('shrine')}</h2><p class="sub">${t('shrine_d')}</p><div class="grow"><div class="talgrid">${cols}</div><h3>${t('comp_title')}</h3><p class="sub">${t('comp_d')}</p><div class="talgrid">${comps}</div></div><div class="row homerow"><button class="btn alt small" data-go="ascend"><i class="ti ti-shrine"></i>${t('asc_btn')} · ${ascPoints(p)}</button></div><p class="msg"></p></div>`, (root) => wire(root, async (e) => {
      const b = e.target.closest('[data-tal]'), c = e.target.closest('[data-comp]');
      if (c) { try { toastAch(await profile.pickCompanion(c.dataset.comp)); sfx('click'); SCREENS.talents(); } catch (er) { note(errText(er)); } return; }
      if (!b) return;
      try { toastAch(await profile.talent(b.dataset.tal)); sfx('level'); SCREENS.talents(); } catch (er) { note(er.message === 'locked' ? t('tal_locked_d') : errText(er)); }
    }));
  },

  connecting() { view(`<div class="screen center"><p class="sub">${t('connecting')}</p><button class="btn ghost" data-act="cancel">${t('back')}</button></div>`, (r) => wire(r, (e) => {
    if (!e.target.closest('[data-act=cancel]')) return;   // the root keeps this handler once the run replaces the screen: ignore every other click
    if (S.spectating) return leaveSpectate();
    const solo = S.solo, n = S.net; S.net = null; S.solo = false; n?.close(); go(solo ? 'single' : 'multi');
  })); },

  lobby() {
    S.args = []; const r = S.room, me = r.members.find((m) => m.id === r.you), host = r.hostId === r.you, c = activeChar();
    const cls = (id) => nm(CLASS[id]);
    const chars = !profile.isGuest && profile.p.chars.length ? `<select id="chsel" class="chsel" aria-label="${t('mychar')}">${profile.p.chars.map((x) => `<option value="${x.id}" ${me && x.id === me.charId ? 'selected' : ''}>${esc(x.name)} · ${esc(cls(x.cls))} · ${t('level')} ${x.level}</option>`).join('')}</select>` : '';
    const members = r.members.map((m) => `<div class="mem">${heroCv(m.cls, 3, null, wornSkin(m.skin))}<span>${m.id === r.you && chars ? chars : `<b>${esc(m.name)}</b>`}${m.id === r.hostId ? ` <small>${t('host')}</small>` : ''}<small>${t('level')} ${m.level} · ${t('power')} ${m.power}</small></span>${m.id === r.hostId ? '' : `<i class="rdy ${m.ready ? 'on' : ''}" title="${t('ready')}">${m.ready ? '✓' : '…'}</i>`}${host && m.id !== r.you ? `<button class="icon-btn kick" data-kick="${m.id}" title="${t('kick')}" aria-label="${t('kick')}">✕</button>` : ''}</div>`).join('');
    const rdyN = r.members.filter((m) => m.id === r.hostId || m.ready).length;
    const duns = DUNGEONS.multi.map((d, i) => { const open = i < r.unlocked; return `<button class="dun mini ${r.dun === d.id ? 'sel' : ''} ${open ? '' : 'lock'} ${d.raid ? 'raid' : ''}" data-d="${d.id}" aria-label="${esc(nm(d))}" ${host && open ? '' : 'disabled'}><b>${esc(nm(d))}</b><small>${open ? REC[d.id] : '×'}</small></button>`; }).join('');
    const link = inviteLink(location.origin + location.pathname, r.code);
    view(`<div class="screen lobby"><div class="top"><button class="icon-btn" data-act="leave" aria-label="${t('back')}">‹</button><span class="who">${t('room_of')} ${esc(r.hostName)}</span><span class="coins">${profile.p ? Math.floor(profile.p.coins) : 0}<i class="coinic"></i></span><button class="icon-btn" data-act="snd">♪${isMuted() ? '<i class="mute"></i>' : ''}</button></div>
      <div class="card"><p class="note">${t('invite')}</p><div class="faces">${faces(r.code, 5)}</div><div class="row"><button class="btn small" data-act="copy">${t('invite_copy')}</button>${navigator.share ? `<button class="btn small alt" data-act="share">${t('share')}</button>` : ''}</div>${host ? `<label class="pubtog"><input type="checkbox" id="pubtog" aria-label="${t('pub_toggle')}" ${r.public ? 'checked' : ''}> ${t('pub_toggle')}</label>` : ''}<input class="linkbox" id="linkbox" readonly hidden value="${esc(link)}"></div>
      <h3>${t('players')} ${r.members.length}/6</h3><div class="mems">${members}</div>
      <h3>${t('pick_dun')}</h3><div class="duns row3">${duns}</div><p class="note">${r.dun === 'r1' ? t('raid_rules') : t('team_rules')}</p>
      ${host ? `<button class="btn big" data-act="go">${t('start')} · ${rdyN}/${r.members.length} ${t('ready_n')}</button>` : `<button class="btn big ${me?.ready ? 'alt' : ''}" data-act="rdy">${me?.ready ? t('not_ready') : t('ready')}</button><p class="note">${t('waiting')}</p>`}${profile.isGuest ? `<p class="note">${t('guest_mp')}</p>` : ''}</div>`, (root) => wire(root, (e) => {
      const d = e.target.closest('[data-d]'); if (d) { S.net.send({ t: 'dun', dun: d.dataset.d }); sfx('click'); }
      if (e.target.closest('[data-act=go]')) S.net.send({ t: 'start' });
      const k = e.target.closest('[data-kick]'); if (k) { S.net.send({ t: 'kick', id: +k.dataset.kick }); sfx('click'); }
      if (e.target.closest('[data-act=rdy]')) { S.net.send({ t: 'ready', v: !me?.ready }); sfx('click'); }
      if (e.target.closest('[data-act=leave]')) leaveRoom();
      if (e.target.closest('[data-act=share]')) navigator.share({ url: link }).catch(() => {});
      if (e.target.closest('[data-act=copy]')) {
        const btn = e.target.closest('button'), box = root.querySelector('#linkbox');
        copyText(link).then((ok) => { if (ok) btn.textContent = t('copied'); else { box.hidden = false; box.focus(); box.select(); box.setSelectionRange(0, link.length); } });   // insecure origin (http on the LAN) has no clipboard API: show the link selected
      }
    }));
    const pt = $app.querySelector('#pubtog'); if (pt) pt.onchange = () => { S.net?.send({ t: 'public', v: pt.checked }); sfx('click'); };
    const sel = $app.querySelector('#chsel'); if (sel) sel.onchange = () => { store.d.active = +sel.value; store.save(); S.net.send({ t: 'char', id: +sel.value }); };
  },

  result(res) {
    S.args = [res];
    const rw = res.reward || {}, di = DUNGEONS.single.findIndex((d) => d.id === res.dun), nx = res.cleared && di >= 0 ? DUNGEONS.single[di + 1] : null, nxt = res.custom || res.practice ? null : nx && unlocked(profile.p, nx) ? nx : null;   // the next map only once it is open (this win opens it); a custom or practice run has none
    const modList = res.custom ? MODS.map(([k, lab]) => `${t(lab)} ×${res.mods[k].toFixed(1)}`).join(' · ') : '';   // which modifiers the run used
    // personal best on every result (win or lose): the fastest clear of this dungeon, or 'no record yet'; a custom or debug run saves nothing, so it has none
    const noRec = !!(res.custom || res.debug || res.practice);
    // the device-local run history (Bestiary > Runs): solo runs that count for records, newest first, the last 20
    if (!noRec && !res.multi && !savedRunRes.has(res)) {
      savedRunRes.add(res);
      store.d.runs = addRun(cleanRuns(store.d.runs), { dun: res.dun, time: res.time, cleared: !!res.cleared, kills: res.kills ?? 0, at: Date.now() });
      store.save();
    }
    const bestOf = profile.p.best?.[res.dun];
    const newBest = isNewBest({ time: res.time, cleared: res.cleared, best: bestOf, record: !noRec });   // this run is the record (the profile is saved before the result)
    // first clear of this dungeon: this run set its first best time (a tie with an older best also counts; the profile is saved before the result)
    const firstClear = !noRec && !res.multi && !!res.cleared && di >= 0 && bestOf != null && Math.floor(res.time) === Math.floor(bestOf);
    const bestRow = noRec ? '' : `<div><span>${t('best')}</span><b>${bestOf == null ? t('best_none') : `${newBest ? '🏆 ' : ''}${mmss(bestOf)}`}</b></div>`;
    // kills and coins count up from 0 (countUp below); the final numbers are in the markup for reduced motion and screen readers
    const hero = `<div class="rhero"><div class="rt${newBest ? ' best' : ''}"><span>${t('time')}</span><b>${mmss(res.time)}</b>${newBest ? `<em class="newbest">${t('new_best')}</em>` : ''}</div><div class="rt"><span>${t('kills')}</span><b><span data-count="${res.kills ?? 0}">${res.kills ?? 0}</span></b></div>${res.custom ? '' : `<div class="rt"><span>${t('coins')}</span><b>+<span data-count="${rw.coins ?? 0}">${rw.coins ?? 0}</span><i class="coinic"></i></b></div>`}</div>`;
    // the build the run ended with: weapons and passives with their levels
    // icons, not words: weapons and passives with their level, then the relics and the amulet (single runs only; the server does not send a build)
    const bd = res.build, relicList = (res.relics || []).filter((id) => RELICS.some((r) => r.id === id)), amu = res.amulet || '';
    const bIcons = bd ? [
      ...bd.w.map(([wix, lvl]) => `<span class="bi" title="${esc(nm(WEAPONS[wix]))} ${lvl}"><canvas class="pascv" data-wix="${wix}" data-s="2"></canvas><small>${lvl}</small></span>`),
      ...bd.ps.map(([id, lvl]) => `<span class="bi" title="${esc(nm(PASSIVE[id]))} ${lvl}"><canvas class="pascv" data-pas="${id}" data-s="2"></canvas><small>${lvl}</small></span>`),
    ] : [];
    const rIcons = relicList.map((id) => { const r = RELICS.find((x) => x.id === id); return `<i class="rel" title="${esc(t('relic_' + id))}" style="background:${r.col};color:${relicInk(r.col)}">${r.g}</i>`; });
    if (amu) rIcons.push(`<i class="rel amu" title="${esc(t('amulet_' + amu))}">◉</i>`);
    const buildBox = bIcons.length || rIcons.length ? `<div class="build"><span>${t('build')}</span><div class="bicons">${bIcons.join('')}${rIcons.join('')}</div></div>` : '';
    const menuBtn = `<button class="btn ghost" data-act="back">${t('menu')}</button>`;   // a win offers the next map first, the menu second
    view(`<div class="screen result fit"><h1 class="${res.cleared ? 'win' : 'lose'}">${res.cleared ? t('win') : t('lose')}</h1>${res.custom ? `<h2 class="crun">${t('custom_run')}</h2>` : res.practice ? `<h2 class="crun">${t('practice_run')}</h2>` : ''}
      <div class="grow">${hero}<div class="card stats">${bestRow}${buildBox}
      ${res.custom ? `<div><span>${t('mods')}</span><b>${esc(modList)}</b></div><p class="note">${t('custom_note')}</p>` : res.practice ? `<p class="note">${t('practice_note')}</p>` : `<div><span>${t('xp')}</span><b>+${rw.xp ?? 0}</b></div>`}
      ${res.drops?.length ? `<div class="loot"><span>${t('boss_drops')}</span>${res.drops.map((id) => wTile(id)).join('')}</div>` : ''}${res.carry > 1.05 ? `<div><span>${t('carry')}</span><b>×${res.carry.toFixed(1)}</b></div>` : ''}${res.levelUp > 0 ? `<div class="up"><span>${t('lvlup')}</span><b>${res.level}</b></div>` : ''}</div>
      ${!noRec && !res.multi ? `<div class="card brdbox"><h3>${t('board_title')}</h3><div class="brd" data-brd>${OFFLINE ? '' : t('board_loading')}</div></div>` : ''}
      ${res.debug ? `<p class="note">${t('dbg_result')}</p>` : ''}${teamBox(res.team)}${res.chest ? chestBox() : ''}${res.verified != null ? `<p class="note">${res.verified ? t('replay_ok') : t('replay_bad')}</p>` : ''}</div><div class="acts">${res.multi ? `<button class="btn big" data-act="back">${t('back')}</button>` : `${nxt ? `<button class="btn big" data-act="next">${t('next_dun')}: ${esc(nm(nxt))}</button>${menuBtn}<button class="btn alt" data-act="again">${t('again')}</button>` : `<button class="btn big" data-act="again">${t('again')}</button>`}${res.replay && !res.custom ? `<button class="btn alt" data-act="replay">▶ ${t('replay')}</button>${res.lost ? `<button class="btn alt" data-act="watch">⏪ ${t('watch_last')}</button>` : ''}<button class="btn ghost" data-act="dl">⬇ ${t('replay_dl')}</button>` : ''}${nxt ? '' : menuBtn}`}
      <button class="btn alt" data-act="share">↗ ${t('share')}</button></div></div>`, (root) => wire(root, (e) => {
      if (e.target.closest('[data-act=replay]')) return startReplay(res);
      if (e.target.closest('[data-act=watch]')) return startWatchLast(res);
      if (e.target.closest('[data-act=dl]')) return downloadReplay(res.replay);
      if (e.target.closest('[data-act=again]')) { if (!leaveOk()) return; if (res.custom) return go('custom'); return startSingle(res.dun); }   // 'again' in a custom run goes back to the modifiers
      if (e.target.closest('[data-act=next]')) { if (leaveOk()) startSingle(nxt.id); return; }
      if (e.target.closest('[data-act=loot]')) { S.net?.send({ t: 'loot' }); e.target.closest('button').disabled = true; return; }
      if (e.target.closest('[data-act=share]')) return shareRun(res);
      if (!e.target.closest('[data-act=back]') || !leaveOk()) return;
      if (!res.multi) { const n = S.net; S.net = null; n?.close(); }      // a single run kept its connection only for the chest
      if (res.multi && S.net?.open) { S.room ? go('lobby') : go('home'); } else go(res.multi ? 'multi' : 'home');
    }));
    if (!noRec && !res.multi && !OFFLINE) fillBoard(res.dun, 'result');
    music('menu'); sfx(res.cleared ? 'win' : 'lose');
    resultFx($app.querySelector('.screen.result'), res.cleared);   // confetti on a win, a quiet fade on a loss (resultfx.js)
    countUp($app.querySelector('.screen.result'));
  if (!announcedRes.has(res)) { announcedRes.add(res); announce(resultLine(res)); if (firstClear) setTimeout(() => toast(`${t('first_clear')} ${nm(DUNGEONS.single[di])} (${Object.keys(profile.p.best || {}).length}/${DUNGEONS.single.length})`), 700); }   // the first-clear toast once per result, after the screen has drawn
  },
};

// the result's coins and kills count up from 0 to their values over 0.9 s (resultstats.js); reduced motion shows the values at once
function countUp(root) {
  const els = [...(root?.querySelectorAll('[data-count]') || [])];
  if (!els.length || prefs.reduce || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const t0 = performance.now(), dur = 900;
  for (const e of els) e.textContent = '0';
  const tick = (now) => {
    for (const e of els) e.textContent = countAt(+e.dataset.count, now - t0, dur);
    if (now - t0 < dur && root.isConnected) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// watch the saved input log of a finished solo run: the same Run screen, fed from the log; back to the result when it ends
function startReplay(res, onDone, watchLast) {
  const log = res.replay, c = log.char;
  S.run = new Run({ root: $app, mode: 'single', dun: log.dun, replay: log, watchLast, players: [{ id: 1, name: c.name, cls: c.cls, arm: armOf(c)[0].id, plus: armOf(c)[1] }], meId: 1, comp: log.comp, skin: log.skin, char: c, onEnd: (over, st) => {
    S.run = null;
    if (onDone) return onDone(st);
    go('result', { ...res, verified: st.verified });
  } });
  setDungeonGrade(log.dun);
  S.run.start();
}

// the last 5 s of a lost run at 0.5x: the sim is run silently to 5 s before the death, then played to it; the killer's name shows on the hint
function startWatchLast(res) {
  const log = res.replay, { tick, killer } = deathOf(log);
  const from = Math.max(0, (tick ?? log.ticks) - LAST_TICKS);
  startReplay(res, null, { from, killer: killerName(killer, log.dun) });
}
// the display name of a derived killer (replay.js hitSource): a monster from the bestiary, a boss by stage, a hazard by its kind
function killerName(k, dun) {
  if (!k) return t('src_unknown');
  if (k.kid?.startsWith('b:')) return DUNGEON[dun].boss.names[Math.max(0, Math.min(DUNGEON[dun].boss.names.length - 1, (k.stage || 1) - 1))];
  if (k.kid) return nm(BESTIARY[k.kid] || { cs: k.kid, en: k.kid });
  return LAND_LORE[k.hz] ? nm(LAND_LORE[k.hz]) : t('src_' + (k.hz || 'any'));
}

// the run log as a .horde file (a download made in this browser, no server)
function downloadReplay(log) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(toHorde(log))], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = hordeName(log);
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// a .horde file from the home hub: size cap, strict parse and a full replay that must reproduce its hash; then it plays
async function openReplayFile(input) {
  const file = input.files?.[0]; input.value = '';
  if (!file) return;
  if (file.size > MAX_BYTES) return popup(t('rx_title'), t('rx_size'));
  let log;
  try { log = openHorde(await file.text()); }
  catch (er) { return popup(t('rx_title'), t('rx_' + (['size', 'version', 'mismatch'].includes(er.code) ? er.code : 'bad'))); }
  startReplay({ replay: log }, () => go('home'));   // an imported replay is not a result: back to the hub when it ends
}
document.addEventListener('change', (e) => { if (e.target.id === 'rfile') openReplayFile(e.target); });

// the end chest: everybody sees what is inside, only the first to open it gets it
function chestBox() {
  const ch = S.chest; if (!ch) return '';
  const tiles = (ids) => `<div class="loot">${ids.map((id) => wTile(id)).join('')}</div>`;
  if (ch.taken) return `<div class="card chest taken"><h3>${t('chest')}</h3>${tiles(ch.taken.items)}<p class="${ch.taken.mine ? 'gold' : 'note'}">${ch.taken.mine ? `${t('chest_mine')}!` : `${t('chest_by')} ${esc(ch.taken.by)} · ${t('chest_other')}`}</p></div>`;
  return `<div class="card chest"><h3>${t('chest')}</h3>${tiles(ch.items)}<button class="btn big gold" data-act="loot" ${profile.isGuest ? 'disabled' : ''}>${t('chest_open')}</button><small>${profile.isGuest ? t('need_login_d') : t('chest_hint')}</small></div>`;
}

// co-op result: one row per player, the most damage gets the trophy
function teamBox(team) {
  if (!team || team.length < 2) return '';
  const top = team.reduce((a, b) => (b.dmg > a.dmg ? b : a));
  const fmt = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n);
  return `<div class="card teamres"><div class="th"><span></span><b title="${t('t_dmg')}">⚔</b><b title="${t('kills')}">☠</b><b title="${t('t_revs')}">♥</b><b title="${t('t_taken')}">🛡</b></div>${team.map((q) => `<div class="tr${q === top ? ' mvp' : ''}"><span class="who">${q.cls && CLASS[q.cls] ? heroCv(q.cls, 1, null, q.skin || '') : ''}${q === top ? '🏆 ' : ''}${esc(q.name)}</span><b>${fmt(q.dmg)}</b><b>${q.kills}</b><b>${q.revs}</b><b>${fmt(q.taken)}</b></div>`).join('')}<p class="note">${t('t_legend')}</p></div>`;
}

// ---------- share the run result as an image ----------
const shareCard = async (res) => {
  const c = activeChar(), aw = c ? armOf(c) : null;
  return generateResultImage(res, c ? { name: c.name, cls: c.cls, level: c.level, arm: { id: aw[0].id, plus: aw[1] }, skin: profile.p?.skins?.sel || '' } : null, res.dun ? DUNGEON[res.dun] : null);
};
const toast = (s) => { const el = document.createElement('div'); el.className = 'stoast'; el.setAttribute('role', 'status'); el.style.top = toastTop(); el.textContent = s; $app.append(el); setTimeout(() => el.remove(), 2400); };
async function shareRun(res) {
  let blob;
  try { blob = await shareCard(res); } catch { return toast(t('share_err')); }
  const url = await new Promise((done) => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(blob); });   // a data URL: the Pages CSP (img-src 'self' data:) blocks blob: previews
  const file = () => new File([blob], 'bajna-horda.png', { type: 'image/png' });
  const native = navigator.share && navigator.canShare?.({ files: [file()] });
  const el = document.createElement('div'); el.className = 'popup sharebox'; dlgRole(el, t('share'));
  el.innerHTML = `<div class="card"><h3>${t('share')}</h3><img class="shareimg" src="${url}" alt="result">
    <div class="row">${native ? `<button class="btn" data-act="native">${t('share')}</button>` : ''}<button class="btn alt" data-act="save">${t('save')}</button></div>
    <button class="btn ghost small" data-act="close">${t('close')}</button></div>`;
  const close = () => dlgClose(el);
  el.onclick = async (e) => {
    if (e.target === el || e.target.closest('[data-act=close]')) return close();
    if (e.target.closest('[data-act=native]')) {
      try { await navigator.share({ title: 'BÁJNÁ HORDA', text: 'Play at jmoravec01.github.io/bajna-horda', files: [file()] }); close(); }   // the native share sheet (mobile)
      catch (err) { if (err?.name !== 'AbortError') savePng(url, blob); }                                                               // failed (or cancelled): fall back to the download
      return;
    }
    if (e.target.closest('[data-act=save]')) savePng(url, blob);
  };
  dlgOpen(el); sfx('click');
}
async function savePng(url, blob) {
  const a = document.createElement('a'); a.href = url; a.download = 'bajna-horda.png'; a.click(); a.remove();
  toast(await copyImage(blob) ? t('copied') : t('saved'));      // the download always runs; the clipboard copy is the bonus
}
async function copyImage(blob) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return true; } catch { return false; }
}

// hero skins: the default look plus the four palettes; a locked skin shows its price or its achievement
function skinRow(p) {
  const sel = p.skins?.sel || '', opts = [{ id: '', cs: t('skin_def'), en: t('skin_def') }, ...SKINS];
  return `<div class="cpick skins"><p class="sub">${t('skin_title')} · ${t('skin_d')}</p><div class="tiles">${opts.map((s) => {
    const on = s.id === sel, open = !s.id || skinUnlocked(p, s.id), ach = s.id && s.ach && ACHIEVEMENTS.find((a) => a.id === s.ach);
    const state = on ? t('skin_on') : open ? t('skin_use') : s.coins ? `${t('skin_buy')} · ${s.coins}<i class="coinic"></i>` : t('skin_ach').replace('{a}', esc(nm(ach || { cs: s.ach, en: s.ach })));
    return `<button class="tile skin ${on ? 'sel' : ''} ${open ? '' : 'lock'}" data-skin="${s.id}" aria-label="${esc(nm(s))}" aria-pressed="${on}" ${!open && !s.coins ? 'disabled' : ''}><i class="skinsw" style="background:${s.id ? SKIN[s.id].tint : '#c9a05a'}"></i><b>${esc(nm(s))}</b><small>${state}</small></button>`;
  }).join('')}</div></div>`;
}
async function pickSkin(id) {                      // buy (when it is locked and has a price), then wear it
  if (id && !skinUnlocked(profile.p, id)) await profile.skin('buy', id);
  await profile.skin('equip', id);
}

function charCard(c, compact) {
  const cl = CLASS[c.cls], st = charStats(c), pw = power(c);
  return `<div class="card char">${heroCv(c.cls, 4, armOf(c), compact ? '' : profile.p?.skins?.sel || '')}<div class="info"><b>${esc(c.name)}</b><small>${esc(nm(cl))} · ${t('level')} ${c.level}</small>${wbar(c.xp, xpNeed(c.level))}
    ${compact ? '' : `<small>${esc(ds(cl))}</small>`}<small>${t('power')} ${pw} · HP ${Math.round(100 * cl.hp * st.hp)} · ${t('weapon')} ${Math.round(cl.dmg * st.dmg * 100)} %</small></div></div>`;
}

// ---------- co-op: public room list (Co-op tab) ----------
let pubTimer = 0;
// the list refreshes every 5 s while the Co-op tab is open and visible; leaving the tab stops it
function pollPublic() {
  clearInterval(pubTimer);
  const tick = () => {
    if (S.screen !== 'multi') return clearInterval(pubTimer);
    if (!document.hidden) refreshPublic();
  };
  tick();
  pubTimer = setInterval(tick, 5000);
  document.onvisibilitychange = () => { if (!document.hidden) tick(); };
}
async function refreshPublic() {
  const box = $app.querySelector('#pubrooms'); if (!box) return;
  let rooms;
  try { rooms = (await publicRooms()).rooms || []; } catch { box.innerHTML = `<p class="note">${t('pub_err')}</p>`; return; }
  if (!box.isConnected) return;
  box.innerHTML = rooms.length ? rooms.map((r) => {
    const full = r.players >= r.max, dun = DUNGEON[r.dun] ? nm(DUNGEON[r.dun]) : r.dun;
    return `<div class="mem pubroom"><span><b>${esc(r.host)}</b><small>${esc(dun)} · ${r.players}/${r.max}</small></span><button class="btn small" data-join="${esc(r.code)}" ${full ? 'disabled' : ''}>${full ? t('pub_full') : t('join_go')}</button></div>`;
  }).join('') : `<p class="note">${t('pub_none')}</p>`;
}

// Quick match: join the fullest public room with a free seat; none free: a logged-in player opens create and the new room is set public.
async function quickMatch() {
  let rooms;
  try { rooms = (await publicRooms()).rooms || []; } catch { S.msg = t('pub_err'); return go('multi'); }
  const code = quickPick(rooms);
  if (code) { S.quick = false; return withHelp(() => joinRoom(code)); }   // guests can join too
  if (!profile.room) return popup(t('need_login'), t('need_login_d'));   // creating a room needs an account
  S.combo = []; S.quick = true; return go('mpcreate');
}

// ---------- flows ----------
async function copyText(s) {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* no clipboard API (http) or denied: fall back to a selection */ }
  const ta = document.createElement('textarea'); ta.value = s; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.append(ta);
  ta.select(); ta.setSelectionRange(0, s.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove(); return ok;
}
async function afterLogin() {
  const invite = inviteCode(location.href);
  if (!profile.p.chars.length) { go('create'); return; }
  if (!activeChar()) store.d.active = profile.p.chars[0].id;
  if (invite && !OFFLINE) return withHelp(() => joinRoom(invite));
  go('home');
}

async function startSingle(dunId) {
  const c = activeChar(); S.curDun = dunId; store.d.lastDun = dunId; store.save();
  if (!profile.isGuest && !OFFLINE) return startSolo(dunId);
  // guest / offline: the run is simulated here and the result stays in this browser
  // ?debug=1 adds the debug panel here only; a run that used it is not saved (no progress, no board, no replay)
  S.run = new Run({ root: $app, mode: 'single', dun: dunId, seed: S.daily ? dailySeed(dunId) : undefined, curses: [...S.curses], mutator: S.daily ? weeklyMutator() : '', tips: !store.d.tipsDone, onTips: () => { store.d.tipsDone = 1; store.save(); }, debug: debugAllowed(location.search, { local: true, single: true }), players: [{ id: 1, name: c.name, cls: c.cls, arm: armOf(c)[0].id, plus: armOf(c)[1] }], meId: 1, comp: profile.p.companion, skin: profile.p.skins?.sel || '', char: { ...c, talents: profile.p.talents, companion: profile.p.companion }, onEnd: (over, st) => {
    S.run = null;
    if (st.dbg) return go('result', { dun: dunId, debug: true, cleared: st.cleared, time: st.timeSec, kills: st.kills, reward: null, party: [{ name: c.name, cls: c.cls, level: c.level }] });
    const j = profile.runFinishLocal(c.id, { dungeonId: dunId, kills: st.kills, coinsPicked: st.coinsPicked, timeSec: st.timeSec, cleared: st.cleared, curses: S.curses, mutator: S.daily ? weeklyMutator() : '', kinds: st.kinds, evo: st.evo, relics: st.relics, seen: st.seen });
    toastAch(j.ach);
    go('result', { dun: dunId, cleared: st.cleared, lost: st.lost, time: st.timeSec, kills: st.kills, bosses: st.bosses, reward: j.reward, levelUp: j.levelUp, level: activeChar().level, party: [{ name: c.name, cls: c.cls, level: c.level }], replay: st.log, build: st.build, relics: st.relics || [], amulet: st.amulet || '' });
  } });
  setDungeonGrade(dunId);      // per-dungeon colour tint over the game
  S.run.start();
}

// a custom run: the same local sim with enemy modifiers. Nothing is earned or saved: no XP, coins, chest, level-up, best time or profile progress.
function startCustom(dunId, mods) {
  const c = activeChar(); S.curDun = dunId;
  S.run = new Run({ root: $app, mode: 'single', dun: dunId, mods, players: [{ id: 1, name: c.name, cls: c.cls, arm: armOf(c)[0].id, plus: armOf(c)[1] }], meId: 1, comp: profile.p.companion, skin: profile.p.skins?.sel || '', char: { ...c, talents: profile.p.talents, companion: profile.p.companion }, onEnd: (over, st) => {
    S.run = null;
    go('result', { dun: dunId, custom: true, mods, cleared: st.cleared, time: st.timeSec, kills: st.kills, reward: null, party: [{ name: c.name, cls: c.cls, level: c.level }] });
  } });
  setDungeonGrade(dunId);      // per-dungeon colour tint over the game
  S.run.start();
}

// boss practice: a local run that starts at the dungeon's first stage boss (Sim.startPractice, practice: {stage}). Nothing is earned or saved:
// no XP, coins, chest, board, run history, streak or achievements. The replay can still be watched (it is in the result).
function startPractice(dunId) {
  const c = activeChar(); S.curDun = dunId;
  S.run = new Run({ root: $app, mode: 'single', dun: dunId, practice: { stage: 0 }, curses: [], mutator: '', players: [{ id: 1, name: c.name, cls: c.cls, arm: armOf(c)[0].id, plus: armOf(c)[1] }], meId: 1, comp: profile.p.companion, skin: profile.p.skins?.sel || '', char: { ...c, talents: profile.p.talents, companion: profile.p.companion }, onEnd: (over, st) => {
    S.run = null;
    go('result', { dun: dunId, practice: true, cleared: st.cleared, lost: st.lost, time: st.timeSec, kills: st.kills, bosses: st.bosses, reward: null, replay: st.log, party: [{ name: c.name, cls: c.cls, level: c.level }] });
  } });
  setDungeonGrade(dunId);
  S.run.start();
}

// signed-in single player: a private one-player room on the server, which runs the sim and pays out (nothing the client reports counts)
function startSolo(dunId) {
  const c = activeChar();
  leaveRoom(true); S.solo = true; go('connecting');
  S.net = new Net({
    msg: onNet,
    close: () => { if (S.run) { S.run.destroy(); S.run = null; } if (S.net) { S.net = null; S.solo = false; if (S.screen !== 'result') { S.msg = t('lost'); go('single'); } } },
  });
  S.net.connect({ solo: dunId, daily: S.daily, curses: S.curses, char: c.id, nick: c.name, cls: c.cls });
}

// co-op drop: keep the run on screen, show a countdown and retry for 30 s (the server keeps the slot that long); accounts only, the server needs the token to match the slot
const RECONNECT_MS = 30000;
function tryResume() {
  const n = S.net;
  if (!n || !S.run || S.run.ended || S.solo || profile.isGuest || S.screen === 'result') return false;
  n.dropAt ||= performance.now();
  const left = RECONNECT_MS - (performance.now() - n.dropAt);
  if (left <= 0) { reconnectBox(null); return false; }
  reconnectBox(Math.ceil(left / 1000));
  setTimeout(() => { if (S.net === n && !n.open) n.resume(); }, 1500);
  return true;
}
function reconnectBox(sec) {
  let el = document.getElementById('reconn');
  if (sec == null) return el?.remove();
  if (!el) { el = document.createElement('div'); el.id = 'reconn'; document.body.appendChild(el); }
  el.textContent = `${t('reconnecting')} ${sec} s`;
}

function joinRoom(code) {
  const c = activeChar();
  if (!c) return go('create');
  leaveRoom(true); S.solo = false;
  go('connecting');
  S.net = new Net({
    msg: onNet,
    close: () => { if (tryResume()) return; if (S.run) { S.run.destroy(); S.run = null; } if (S.net) { S.net = null; S.room = null; if (S.screen !== 'result') { S.msg = t('lost'); go('multi'); } } },
  });
  S.net.connect({ code, char: profile.isGuest ? 0 : c.id, nick: c.name, cls: c.cls });
}
// ---------- spectator: a read-only watch of a running co-op room (?spectate=CODE) ----------
// The server answers a watcher with the run and ignores what it sends; here the Run gets no input, no pause and no upgrade sheet.
function joinSpectate(code) {
  leaveRoom(true); S.solo = false; S.spectating = true;
  go('connecting');
  S.net = new Net({
    msg: onNet,
    close: () => { if (S.run) { S.run.destroy(); S.run = null; } if (S.net) { S.net = null; if (S.spectating) spectEnd(t('lost')); } },
  });
  S.net.connect({ spectate: code, char: 0, nick: 'Divak', cls: 'bohatyr' });   // a visitor needs no account and no character
}
// the watcher's stand-in for Net: nothing it sends leaves the browser (the server would ignore it anyway); the round trip is kept for the view
const watchNet = (n) => ({ send() {}, get rtt() { return n?.rtt ?? 80; } });
// the host's copy of the watch link (the run HUD): the clipboard, or the link itself in the toast when there is no clipboard
async function copyWatchLink(link) { const ok = await copyText(link); S.run?.toast(ok ? t('copied') : link); }
function stopSpectate() {
  S.spectating = false; const n = S.net; S.net = null; S.room = null;
  if (S.run) { S.run.destroy(); S.run = null; }
  n?.close(); reconnectBox(null);
  history.replaceState(null, '', location.pathname);   // drops ?spectate=CODE, so a reload does not watch again
}
// the watch is over: back to the Co-op tab, or to the title for a visitor with no profile
function leaveSpectate() { stopSpectate(); if (profile.p) go('multi'); else go('title'); }
// a friendly end screen (not running, run ended, room gone) with a way back
function spectEnd(msg) {
  stopSpectate();
  view(`<div class="screen center"><p class="sub">${esc(msg)}</p><button class="btn big" data-act="back">${t('back')}</button></div>`, (r) => wire(r, (e) => { if (e.target.closest('[data-act=back]')) leaveSpectate(); }));
}

function leaveRoom(quiet) {
  const n = S.net; S.net = null; S.room = null; S.wantDun = null;
  if (S.run) { S.run.destroy(); S.run = null; }
  n?.close();
  if (!quiet) { history.replaceState(null, '', location.pathname); go('multi'); }   // drops #/room/CODE and ?room=CODE, so a reload does not rejoin
}

function onNet(m) {
  switch (m.t) {
    case 'room':
      S.room = m; if (!S.run && S.screen !== 'result') go('lobby');
      if (S.wantDun && m.hostId === m.you && m.state === 'lobby') { S.net.send({ t: 'dun', dun: S.wantDun }); S.wantDun = null; }      // "create run" picked the dungeon first
      if (S.quick && m.hostId === m.you && m.state === 'lobby') { S.quick = false; if (!m.public) S.net.send({ t: 'public', v: true }); }   // quick match found no room: the new one is listed at once
      break;
    case 'err': { if (S.spectating) return spectEnd(t({ not_found: 'not_found', not_running: 'spec_none', ended: 'spec_ended', gone: 'spec_gone', spec_full: 'spec_full' }[m.code] || 'err_x'));
      if (S.screen === 'result') return popup(t('need_login'), t('need_login_d'));
      const k = { not_found: 'not_found', in_run: 'in_run', full: 'full_room', busy: 'busy', need_char: 'need_char', need_account: 'need_account', full_world: 'full_world', kicked: 'kicked' }[m.code]; S.msg = t(k || 'err_x'); const solo = S.solo; S.solo = false; leaveRoom(true); go(solo ? 'single' : 'multi'); break; }
    case 'start': {
      const spec = !!m.spectate;   // a watcher: the same run, read-only, the camera on player 1
      if (S.net) S.net.dropAt = 0; reconnectBox(null); S.run?.destroy();   // a resumed run replaces the frozen one
      const host = !spec && !S.solo && !!S.room && S.room.hostId === S.room.you;   // the host can copy the watch link during the run
      S.run = new Run({ root: $app, mode: 'multi', dun: m.dun, players: m.players, meId: spec ? 1 : m.you, mutator: m.mutator || '', comp: profile.p?.companion, skin: spec ? wornSkin(m.players.find((q) => q.id === 1)?.skin) : profile.p?.skins?.sel || '', net: spec ? watchNet(S.net) : S.net, spectate: spec, onLeave: leaveSpectate,
        specLink: host ? spectateLink(location.origin + location.pathname, S.room.code) : '', onSpecCopy: copyWatchLink,
        onEnd: () => (S.solo ? S.net?.send({ t: 'leave' }) : leaveRoom()) });   // solo: the server answers a leave with the result
      setDungeonGrade(m.dun);   // per-dungeon colour tint over the game
      S.run.start(); break;
    }
    case 'mark': S.run?.mark(m); break;
    case 'say': S.run?.say(m); break;
    case 'emo': S.run?.emo(m); break;
    case 's': S.run?.push(m.s, performance.now()); break;
    case 'looted':
      if (S.chest) S.chest.taken = { by: m.by, mine: m.mine, items: m.items };
      sfx(m.mine ? 'win' : 'click');
      profile.load().catch(() => {}).finally(() => { if (S.screen === 'result') SCREENS.result(...S.args); });
      break;
    case 'end': {
      const run = S.run; S.run = null; run?.destroy(); toastAch(m.ach); S.screen = 'result';   // the room message comes right after this one: it must not show the lobby before the result
      const team = (m.team || []).map((q) => { const p = run?.players?.find((x) => x.id === q.id); return { ...q, name: p?.name || '#' + q.id, cls: p?.cls || '', skin: q.id === run?.meId ? run.skin || '' : wornSkin(p?.skin) }; });   // the result list wears the skins of the run
      const solo = S.solo; S.chest = m.chest ? { items: m.chest.items, taken: null } : null;
      if (solo) { S.solo = false; if (!S.chest) { const n = S.net; S.net = null; n?.close(); } }      // a chest keeps the connection until it is opened
      profile.load().catch(() => {}).finally(() => go('result', { multi: !solo, dun: solo ? S.curDun : S.room?.dun, cleared: m.over.cleared, lost: !m.over.cleared, time: m.over.time, kills: m.kills, bosses: run?.bossKills, team, reward: m.reward, levelUp: m.levelUp || 0, level: m.level, carry: m.carry, drops: m.drops, chest: !!m.chest, replay: solo && m.replay ? m.replay : null, party: (S.room?.members || []).map((q) => ({ name: q.name, cls: q.cls, level: q.level, skin: q.skin || '', me: q.id === S.room?.you })) }));
      break;
    }
  }
}

// the folk frame (kroj band, ornament dividers) is CSS: the class on <html> turns it off, nothing is redrawn
const applyFolk = () => document.documentElement.classList.toggle('nofolk', prefs.folk === false);
// high contrast (Settings > Colours and graphics): the class on <html> lifts the frame edge and the dim text, CSS only
const applyHc = () => document.documentElement.classList.toggle('hicontrast', prefs.hc === true);

// ---------- boot ----------
async function boot() {
  store.load(); setLang(store.d.lang || detectLang()); setMuted(!!store.d.muted); Object.assign(prefs, loadPrefs(store.d.prefs)); setVolumes(prefs.vsfx, prefs.vmus, prefs.vmaster); setHideMute(prefs.hideMute); applyUi(); applyCb(prefs); applyFolk(); applyHc();
  // a watch link (?spectate=CODE) opens the run directly: no account or character is needed to watch
  const watch = spectateCode(location.href);
  if (watch && !OFFLINE) { try { await profile.load(); } catch { /* server down: still watch if the socket can connect */ } return joinSpectate(watch); }
  try { if (await profile.load()) { return afterLogin(); } } catch { /* server down: fall through to the title screen */ }
  go('title');
}
window.__horde = S;   // QA handle
requestAnimationFrame(menuPad);
boot();
