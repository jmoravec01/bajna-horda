// One run on screen: canvas, joystick, HUD, level-up cards. Single player steps its own Sim; co-op is fed snapshots by the server.
import { weaponStats, applyEvolution } from '../shared/sim.js';
import { runMeta, makeSim, Recorder, Replayer } from '../shared/replay.js';
import { frozenAcc } from '../shared/debug.js';
import { EV_LEN } from '../shared/events.js';
import { groundUnder, terText } from './terrain-view.js';
import { mountDebugPanel } from './debug-panel.js';
import { perfHeader } from './perf-line.js';
import { shotName, saveCanvas, hudLine, composeShot } from './shot.js';
import { DT, DUNGEON, CLASS, WEAPONS, PASSIVE, WEAPON_IDX, MAX_ITEM_LVL, RELICS, EVOLUTION_CONFIG } from '../shared/data.js';
import { runMods, curseBonus, mutatorOf } from '../shared/meta.js';
import { CdTracker, cdFormula, cdLabel, dep as cdDep } from './cooldown.js';
import { Scene, render } from './render.js';
import { objSprite, passiveSprite, text } from './sprites.js';
import { bossSprite } from './bosses.js';
import { relicInk } from './relic-ink.js';
import { setTempo, sfx, music, roar, setMuted, isMuted, ambient } from './audio.js';
import { view } from './render.js';
import { introFx, killFx, bossDeathFx, banner, shake, flash, prefs } from './fx.js';
import { keyName, actionFor, ARROW_OF, stickVec, padPressed } from './controls.js';
import { fxPool, fxEvents, fxSnapshot, loadPixelFx } from './pixelfx.js';
import { vibrateFor, shouldAutoPause, lowHpOn } from './haptics.js';
import { WakeLock, wantAwake } from './wakelock.js';
import { hitStopHeld, ELITE_HITSTOP_MS, HITSTOP_MS } from './hitstop.js';
import { frameDue } from './frame-cap.js';
import { addKillDecal, addBossDecal, addStreak, addPop, addShock, addDmg, mergeDmg, addCritBurst, setLowHp, bossIntro, addProc } from './juice.js';
import { initHud, updateHud, cardRarity, cardBadge, cardLevelText } from './ui-polish.js';
import { t, nm, dd, EMO, nbPct } from './i18n.js';
import { announce, bossLine, levelUpLine } from './announce.js';
import { guideStart, guideTick, guideText } from './guided.js';
import { bossStatusLabel, telegraphSubtitle, subStill, SUB_MS, bossMoveShake } from './boss-warn.js';
import { helpDue } from './autohelp.js';
import { Jitter } from './jitter.js';
import { OFF_PAD } from './offscreen.js';
import { resolveRes, autoStep, newAuto } from './render-scale.js';
cdDep.weaponStats = weaponStats; cdDep.DT = DT;   // see cooldown.js

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// the build of a finished run (what the player held at the end): [[weapon index, lvl], ...] and [[passive id, lvl], ...]; from the last snapshot's `me`
export const buildOf = (m) => (m ? { w: (m.w || []).map(([wix, lvl]) => [wix, lvl]), ps: Object.entries(m.ps || {}) } : null);

function iconCanvas(kind, id) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 16; c.className = 'icon';
  const x = c.getContext('2d');
  const sp = kind === 'w' ? objSprite(WEAPON_IDX[id]) : kind === 'p' ? passiveSprite(id) : null;
  if (sp) x.drawImage(sp, 8 - (sp.width >> 1), 8 - (sp.height >> 1));
  else { x.fillStyle = kind === 'w' ? '#4a6fd4' : '#3aa86a'; x.fillRect(2, 2, 12, 12); x.fillStyle = '#0006'; x.fillRect(2, 12, 12, 2); text(x, id[0], 6, 5, '#fff'); }
  return c;
}

// what an upgrade adds, in words: the change of the next level of a weapon / the per-level bonus of a passive
const fill = (k, n) => t(k).replace('{n}', n);
const pct = (x, y) => Math.round((x / y - 1) * 100);
function weaponGain(id, lvl) {
  const a = weaponStats(id, lvl - 1), b = weaponStats(id, lvl), out = [fill('gain_dmg', pct(b.dmg, a.dmg))];
  if (a.cd > 0 && b.cd < a.cd) out.push(fill('gain_cd', -pct(b.cd, a.cd)));
  if (b.count > a.count) out.push(fill('gain_count', b.count - a.count));
  if (a.area > 0 && b.area > a.area) out.push(fill('gain_area', pct(b.area, a.area)));
  if (b.pierce > a.pierce) out.push(fill('gain_pierce', b.pierce - a.pierce));
  if (a.dur > 0 && b.dur > a.dur) out.push(fill('gain_dur', pct(b.dur, a.dur)));
  return out.join(' · ');
}
function weaponNow(id, lvl) {
  const s = weaponStats(id, lvl), out = [`${t('st_dmg')} ${Math.round(s.dmg)}`];
  if (s.cd > 0) out.push(`${t('st_cd')} ${s.cd.toFixed(1)} s`);
  if (s.stun > 0) out.push(`${t('st_stun')} ${s.stun.toFixed(1)} s`);
  if (s.count > 1) out.push(`${t('st_count')} ${s.count}`);
  if (s.area > 0) out.push(`${t('st_area')} ${Math.round(s.area)}`);
  if (s.pierce > 0) out.push(`${t('st_pierce')} ${s.pierce}`);
  return out.join(' · ');
}
const passiveTotal = (d, lvl) => d.replace(/\d+/, (n) => +n * lvl);      // '+12 % max HP' at level 3 -> '+36 % max HP'

// DPS estimation per weapon kind from weaponStats output
function weaponDps(id, lvl) {
  const s = weaponStats(id, lvl), w = WEAPONS[WEAPON_IDX[id]], k = w.kind;
  if (k === 'orbit') return s.dmg * s.count * (s.speed / 6.28);              // continuous rotation, hit every ~0.45 s per blade
  if (k === 'pulse' || k === 'sweep') return s.dmg / s.cd;                    // area / arc once per cd
  if (k === 'zone') return s.dmg * s.count / (s.tick || s.cd);                // ticks every tick seconds
  if (k === 'turret') return s.dmg * s.count * (s.rate || 1);                 // turrets fire at rate
  // proj, boomerang, homing, bomb, chain: projectiles per cd
  return s.dmg * s.count / s.cd;
}

// ?perf=1 on the URL: a small overlay listing frames slower than 40 ms (gap since the last frame, the JS time spent in render and in the whole frame callback)
const PERF = typeof location !== 'undefined' && /[?&]perf=1/.test(location.search);
let pf = null, pLast = 0, pRender = 0, pT0 = 0, pLog = [], pWin = [], pN = 0, pSlow = 0;
function perfTick(now, info = {}) {
  const t = performance.now();
  if (!pf) { pf = document.createElement('pre'); pf.style.cssText = 'position:fixed;left:2px;top:2px;z-index:99;margin:0;font:10px monospace;color:#0f0;background:#000a;pointer-events:none'; document.body.append(pf); pT0 = t; }
  if (pLast) {
    const g = now - pLast; pWin.push(g); if (pWin.length > 120) pWin.shift();
    const med = [...pWin].sort((x, y) => x - y)[pWin.length >> 1]; pN++;
    if (pWin.length > 30 && g > med * 1.35) { pSlow++; pLog.push(`${((t - pT0) / 1000).toFixed(1)}s gap ${g.toFixed(0)} (norm ${med.toFixed(1)}) render ${pRender.toFixed(1)}`); if (pLog.length > 10) pLog.shift(); }
    if (pN % 10 === 0) pf.textContent = perfHeader({ medMs: med, slow: pSlow, total: pN, jerk: pf.dataset.j || '-', ents: info.ents, rtt: info.rtt }) + '\n' + pLog.join('\n');
  }
  pLast = now;
}
let pCam = null, pCamT = 0, pSp = [], pJerk = 0, pJN = 0;
function perfRender(ms, cam, fa) {
  pRender = ms;
  if (!cam) return;
  const t = pLast;
  if (pCam && t > pCamT) {
    const v = Math.hypot(cam[0] - pCam[0], cam[1] - pCam[1]) / (t - pCamT) * 1000;   // camera speed, px/s
    if (v > 20) {
      pSp.push(v); if (pSp.length > 60) pSp.shift();
      const med = [...pSp].sort((x, y) => x - y)[pSp.length >> 1]; pJN++;
      if (pSp.length > 20 && Math.abs(v - med) > med * 0.25) { pJerk++; pLog.push(`${((performance.now() - pT0) / 1000).toFixed(1)}s CAM speed ${v.toFixed(0)} (norm ${med.toFixed(0)}) fa ${(fa ?? 0).toFixed(2)}`); if (pLog.length > 10) pLog.shift(); }
    }
  }
  pCam = cam.slice(); pCamT = t;
  if (pf) pf.dataset.j = `${pJerk}/${pJN}`;
}

export class Run {
  // opts: root, mode, dun, players [{id,name,cls}], meId, char (single), net (multi), comp (my companion id), skin (my hero skin id), mods (custom run), curses (ids of the picked run curses), mutator (weekly mutator id, '' = none), onEnd(over, stats)
  constructor(o) {
    Object.assign(this, o);
    this.dunData = DUNGEON[this.dun];
    this.scene = new Scene(this.dunData, this.meId, this.players); if (this.practice || this.replay?.practice) this.scene.ev.off = true; this.scene.comp = this.comp || ''; this.scene.skin = this.skin || ''; this.jit = new Jitter();
    this.dir = [0, 0]; this.keys = new Set(); this.touch = null; this.paused = false; this.ended = false;
    this.padDir = [0, 0]; this.padPrev = new Set(); this.padSel = 0; this.padUp = false; this.padDn = false;   // gamepad: stick move, edge-detected buttons, d-pad card highlight
    this.cdt = new CdTracker(); this.wpKey = ''; this.wpEls = new Map();   // weapon cooldown row (the 'Show cooldowns' setting)
    this.frozen = false; this.stepReq = false; this.dbgUsed = false;   // debug panel: freeze the sim, one step on request; dbgUsed: the run is not saved
    this.lastHud = {}; this.callAt = {}; this.picked = null; this.lastSend = 0; this.sentDir = [9, 9]; this.pp = null; this.acc = 0; this.prevT = 0; this.shown = null; this.bossKills = 0;
  }

  start() {
    const r = this.root;
    r.innerHTML = `<div class="play"><canvas class="cv"></canvas>
      <div class="hud"><div class="xpcoin" role="img"><b class="lv"></b></div>
        <div class="toprow"><span class="goldcol"><span class="bank"></span><div class="kills" title="${t('kills')}" aria-label="${t('kills')}"><b>0</b><i class="mon"></i></div></span>${this.mutator && mutatorOf(this.mutator) ? `<span class="badge cust" title="${t('mut_' + this.mutator + '_d')}">⚡ ${t('mut_' + this.mutator)}</span>` : ''}${this.mods ? `<span class="badge cust">${t('custom')}</span>` : this.curses?.length ? `<span class="badge cust">☠ +${Math.round(curseBonus(this.curses) * 100)}%</span>` : ''}<button class="icon-btn pbtn" aria-label="${t('pause')}">II</button></div>
        <div class="prog"><i></i><span class="tm"></span>${this.dunData.stages.map((b, n) => `<canvas class="bm" width="20" height="20" data-d="${this.dunData.boss.designs[n]}" style="left:${b.at / this.dunData.secs * 100}%"></canvas>`).join('')}</div>
        <div class="hpt"><span>♥</span> <b></b></div><div class="relics"></div><div class="ter"><i></i><b></b></div><div class="evt ter"><i></i><b></b><small></small></div><div class="wpns" hidden></div>${this.dunData.shrines ? '<div class="shr"></div>' : ''}<div class="bossbar"><i></i><b>${t('boss')}</b><div class="bbl" aria-hidden="true"></div></div><div class="team"></div><button class="spec" hidden></button>${this.mode === 'multi' ? `<button class="icon-btn pingbtn" aria-label="${t('ping_title')}">📣</button><div class="pingwheel" hidden>${[0, 1, 2, 3, 4].map((k) => `<button data-mk="${k}" title="${t('ping_' + k)}" aria-label="${t('ping_' + k)}">${EMO.ping[k]}</button>`).join('')}${[0, 1, 2, 3, 4, 5].map((k) => `<button data-say="${k}" class="say" title="${t('say_' + k)}" aria-label="${t('say_' + k)}">${EMO.say[k]}</button>`).join('')}${[0, 1, 2, 3].map((k) => `<button data-emo="${k}" class="emo" title="${EMO.emo[k]} (${k + 6})" aria-label="${EMO.emo[k]}">${EMO.emo[k]}</button>`).join('')}</div>` : ''}
        <div class="hint">${this.dunData.shrines ? t('hint_team') : matchMedia('(pointer: coarse)').matches ? t('hint_move') : t('hint_move_kb')}</div><div class="toast"></div><div class="bsub" aria-hidden="true"></div></div>
      <div class="stick"><div class="knob"></div></div>
      <div class="sheet lvlup" hidden></div><div class="sheet pausebox" hidden></div></div>`;
    this.q = (s) => r.querySelector(s);
    for (const c of r.querySelectorAll('.bm')) { const s = bossSprite(c.dataset.d)[0], k = Math.min(20 / s.width, 20 / s.height), w = Math.round(s.width * k), h = Math.round(s.height * k), x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(s, (20 - w) >> 1, (20 - h) >> 1, w, h); }   // each boss as a thumbnail on the progress bar
    this.cv = this.q('.cv'); this.ctx = this.cv.getContext('2d');
    if (this.debug && this.mode === 'single' && !this.replay && !this.net) mountDebugPanel(this);   // ?debug=1, local solo only (see shared/debug.js)
    this.rauto = newAuto();                                  // Auto render scale: starts at 1x every run
    this.bind(); this.resize();
    if (this.spectate) this.watchBar(); else if (this.specLink) this.copyLinkButton();
    initHud(this.root);
    music(this.dunData.id);
    banner([[nm(this.dunData), true]], 2000, prefs.reduce ? 'dunintro still' : 'dunintro');   // 2 s name banner; reduced motion: shown still, no fade
    if (this.mode === 'single' && this.replay) {          // a replay: the sim comes from the log, the hint says so
      this.rp = new Replayer(this.replay);
      const wl = this.watchLast;   // { from, killer } for 'watch last 5 s' (null for a plain replay)
      while (wl && this.rp.sim.tick < wl.from && this.rp.next());   // the same events, no drawing, up to the start tick
      this.sim = this.rp.sim;
      const h0 = this.q('.hint'); if (h0) { h0.textContent = wl ? `${t('replay_badge')} · ${t('killed_by')}: ${wl.killer}` : t('replay_badge'); h0.classList.remove('gone'); }
      this.speed = wl ? 0.5 : 1; this.mountSpeed();   // the watch starts at slow-mo (0.5x)
    } else if (this.mode === 'single') {
      const meta = runMeta({ seed: this.seed ?? ((Math.random() * 2 ** 31) | 0), dun: this.dun, char: this.char, mods: this.mods || runMods(this.curses, this.mutator), skin: this.skin, comp: this.comp, practice: this.practice });
      this.sim = makeSim(meta); this.rec = new Recorder(meta);   // the input log of this run (seed, hero, mods, moves, picks)
    }
    if (this.mode === 'single') this.push(this.sim.snapshot(1));
    this.raf = requestAnimationFrame((n) => this.frame(n));
    loadPixelFx().catch(() => {});                 // pixel effects: without them the run is the same, just plainer
    setTimeout(() => { if (!this.watchLast && !this.guide?.on) this.q('.hint')?.classList.add('gone'); }, this.dunData.shrines ? 10000 : 6000);   // a watch keeps the killer's name on the hint
    const h = this.q('.hint');
    if (this.tips && h && !this.replay && !this.spectate) {      // first run: a guided run in four steps (guided.js) in the hint line; a tap on the hint skips it
      this.guide = guideStart(0); this.guideHint = h;   // guide time = sim time (DT 1/20 s): a paused or hidden tab does not count
      this.showGuide();
      h.onclick = () => this.endGuide();
    }
  }

  // the hint line shows the current guide step, with the skip hint; ends with the step list
  showGuide() {
    const txt = guideText(this.guide, t), h = this.guideHint;
    if (!txt || !h) return;
    h.textContent = `${txt} · ${t('tut_skip')}`; h.classList.remove('gone');
  }

  endGuide() {
    if (!this.guide?.on) return;
    this.guide = { ...this.guide, on: false };
    this.guideHint?.classList.add('gone'); this.onTips?.();
  }

  // called per snapshot (single first run only): the facts the guide needs, then the next step if it changed
  guideStep(snap) {
    if (!this.guide?.on) return;
    const me = snap.p.find((p) => p[0] === this.meId);
    if (me && !this.gx0) this.gx0 = [me[1], me[2]];
    const moved = me && this.gx0 ? Math.hypot(me[1] - this.gx0[0], me[2] - this.gx0[1]) : 0;
    const g0 = this.guide, g = guideTick(g0, { now: this.sim.tick / 20, picks: this.picks || 0, moved, bossSeen: !!this.bossSeen });
    if (g === g0) return;
    this.guide = g;
    if (g.on) this.showGuide(); else this.endGuide();
  }

  bind() {
    const play = this.q('.play'), stick = this.q('.stick'), knob = this.q('.knob');
    this.on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); (this.offs ||= []).push(() => el.removeEventListener(ev, fn, opt)); };
    this.on(play, 'pointerdown', (e) => {
      if (this.spectate || e.target.closest('button, .sheet')) return;   // a watcher has no stick
      this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY }; play.setPointerCapture(e.pointerId);
      const b = play.getBoundingClientRect(); stick.style.transform = `translate(${e.clientX - b.left - 36}px, ${e.clientY - b.top - 36}px)`; stick.classList.add('on'); knob.style.transform = 'translate(0,0)';
    });
    this.on(play, 'pointermove', (e) => {
      if (!this.touch || e.pointerId !== this.touch.id) return;
      let dx = (e.clientX - this.touch.x) / 34, dy = (e.clientY - this.touch.y) / 34; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      this.dir = l < prefs.dz ? [0, 0] : [dx, dy]; knob.style.transform = `translate(${dx * 24}px, ${dy * 24}px)`;
    });
    const up = (e) => { if (this.touch && e.pointerId === this.touch.id) { this.touch = null; this.dir = [0, 0]; stick.classList.remove('on'); } };
    this.on(play, 'pointerup', up); this.on(play, 'pointercancel', up);
    // the keys are the player's bindings (prefs.keys, set in Settings > Controls); Esc and the arrows always work too
    this.on(window, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = keyName(e.key), a = actionFor(prefs.keys, k);
      if (/^(up|down|left|right)$/.test(a) || Object.values(ARROW_OF).includes(k)) { this.keys.add(k); e.preventDefault(); }
      if ((a === 'pause' || k === 'escape') && !e.repeat) this.togglePause();
      if (this.mode === 'multi' && this.net && /^mark[0-4]$/.test(a)) this.net.send({ t: 'mark', k: +a[4] });   // pings 1-5
      if (this.mode === 'multi' && this.net && /^emo[0-3]$/.test(a)) this.net.send({ t: 'emo', k: +a[3] });     // emotes
      if (/^pick[1-3]$/.test(a)) this.pickAt(+a[4] - 1);                                                         // level-up card by key
    });
    this.on(window, 'keyup', (e) => this.keys.delete(keyName(e.key)));
    this.on(window, 'blur', () => { this.keys.clear(); this.dir = [0, 0]; });
    this.on(document, 'visibilitychange', () => { if (shouldAutoPause(prefs, { hidden: document.hidden, mode: this.mode, replay: this.replay, net: this.net, paused: this.paused })) this.togglePause(); });   // solo live runs only: co-op, server rooms and replays never pause
    this.on(window, 'resize', () => this.resize());
    const pb = this.q('.pingbtn'), pw = this.q('.pingwheel');      // co-op: ping and quick phrases
    if (pb) {
      this.on(pb, 'click', () => { pw.hidden = !pw.hidden; sfx('click'); });
      this.on(pw, 'click', (e) => { const b = e.target.closest('button'); if (!b) return; this.net.send(b.dataset.say != null ? { t: 'say', k: +b.dataset.say } : b.dataset.emo != null ? { t: 'emo', k: +b.dataset.emo } : { t: 'mark', k: +b.dataset.mk }); pw.hidden = true; });
    }
    this.spec = 0; this.on(this.q('.spec'), 'click', () => { this.spec++; sfx('click'); });
    this.on(window, 'keydown', (e) => { if (e.key === 'Tab' && this.mode === 'multi') { e.preventDefault(); this.spec++; } });
    this.on(this.q('.pbtn'), 'click', () => { sfx('click'); this.togglePause(); });
    this.on(this.q('.lvlup'), 'click', (e) => { const b = e.target.closest('[data-ban]'), r = e.target.closest('[data-rr]'), c = e.target.closest('[data-i]'); if (b) this.lvAct('banish', +b.dataset.ban); else if (r) this.lvAct('reroll'); else if (c) this.pick(+c.dataset.i); });
    this.on(this.q('.pausebox'), 'click', (e) => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'resume') this.togglePause(); if (a === 'quit') this.quit();
      if (a === 'shot') saveCanvas(this.shotCanvas(), shotName(this.dun)).then(() => this.toast(t('shot_saved')), () => this.toast(t('shot_fail')));
      const g = e.target.closest('[data-gfx]')?.dataset.gfx, sn = e.target.closest('[data-snd]');   // data-snd, not data-act: main.js owns data-act=snd
      if (g || sn) import('./net.js').then(({ store }) => {      // loaded lazily: net.js needs a real DOM                              // quick settings: graphics level and sound, saved like the ones in the menu
        if (g) { prefs.gfx = g; store.d.prefs = { ...prefs }; this.resize(); } else { setMuted(!isMuted()); store.d.muted = isMuted(); }
        store.save(); sfx('click'); this.pauseQuick();
      });
    });
  }

  // a watcher (?spectate=CODE): a banner with Leave; no ping wheel, no hint about moving
  watchBar() {
    for (const el of this.root.querySelectorAll('.pingbtn, .pingwheel, .hint')) el.remove();
    const bar = document.createElement('div');
    bar.className = 'watchbar';
    bar.innerHTML = `<b>${t('spec_banner')}</b><button class="btn small ghost" data-act="watchleave">${t('spec_leave')}</button>`;
    this.q('.play').append(bar);
    this.on(bar, 'click', (e) => { if (e.target.closest('[data-act=watchleave]')) this.onLeave?.(); });
  }
  // the host's copy button for the watch link, next to the ping button
  copyLinkButton() {
    const b = document.createElement('button');
    b.className = 'icon-btn watchlink';
    b.textContent = '👁';
    b.title = t('spec_copy'); b.setAttribute('aria-label', t('spec_copy'));
    this.q('.pingbtn').after(b);
    this.on(b, 'click', () => { sfx('click'); this.onSpecCopy?.(this.specLink); });
  }

  resize() {
    const wide = window.innerWidth > 700;                  // desktop window: fill all of it, ~270 px of world high and at most 540 wide (the server only sends what is within 290 px of the hero)
    const cw = wide ? window.innerWidth : Math.min(window.innerWidth, 500), s = wide ? Math.max(2, Math.round(window.innerHeight / 270), Math.ceil(window.innerWidth / 540)) : Math.max(2, Math.round(cw / 190));
    const W = Math.floor(cw / s), H = wide ? Math.floor(window.innerHeight / s) : Math.min(480, Math.floor(window.innerHeight / s));
    const reduce = prefs.reduce || (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true);
    const R = resolveRes({ gfx: prefs.gfx, scale: prefs.rscale, auto: this.rauto, reduce }); view.res = R; view.low = prefs.gfx === 'low';
    this.W = W; this.H = H; this.cv.width = W * R; this.cv.height = H * R; this.s = s;
    this.cv.style.width = W * s + 'px'; this.cv.style.height = H * s + 'px';
    // off-screen chips (render.js): 24 px clear of the top bars (progress bar, top row) and, on touch, of the bottom where the stick lands; in logical px
    const cvTop = this.cv.getBoundingClientRect().top, bars = [...this.root.querySelectorAll('.toprow, .prog')].map((el) => el.getBoundingClientRect().bottom - cvTop + 8);
    const topCss = Math.max(OFF_PAD, ...bars), botCss = matchMedia('(pointer: coarse)').matches ? 96 : OFF_PAD;
    this.offIns = { l: OFF_PAD / s, r: OFF_PAD / s, t: topCss / s, b: botCss / s };
    if (this.scene) this.scene.offIns = this.offIns;
    this.ctx.imageSmoothingEnabled = false;
    this.cv.style.filter = prefs.gfx !== 'low' ? 'saturate(1.3) contrast(1.08) brightness(1.04)' : '';   // vivid colours (setting), the sim and sprites stay untouched
    const z = wide ? s / 2 : 1;                           // the HUD is CSS-sized: grow it with the pixel scale on a big window
    for (const el of this.root.querySelectorAll('.hud, .sheet')) el.style.zoom = z;
  }

  // move: the keys, then the touch stick, then the gamepad stick (the first one that is pushed wins)
  curDir() {
    const K = prefs.keys, k = this.keys;
    if (k.size) {
      const h = (a) => k.has(K[a]) || k.has(ARROW_OF[a]);
      const dx = (h('right') ? 1 : 0) - (h('left') ? 1 : 0), dy = (h('down') ? 1 : 0) - (h('up') ? 1 : 0);
      if (dx || dy) { const l = Math.hypot(dx, dy); return [dx / l, dy / l]; }
    }
    return this.dir[0] || this.dir[1] ? this.dir : this.padDir;
  }

  // gamepad, once per frame: the left stick into padDir, pressed buttons fire once on the edge, d-pad up/down moves the card highlight
  padFrame() {
    const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
    if (!gp || this.spectate) { this.padDir = [0, 0]; this.padPrev = new Set(); return; }
    this.padDir = stickVec(gp.axes[0] || 0, gp.axes[1] || 0, prefs.dz);
    const now = padPressed(gp, prefs.pad);
    for (const a of now) if (!this.padPrev.has(a)) this.padAct(a);
    this.padPrev = now;
    const up = !!gp.buttons[12]?.pressed, dn = !!gp.buttons[13]?.pressed;
    if (this.shown) { if (up && !this.padUp) this.padMove(-1); if (dn && !this.padDn) this.padMove(1); this.padMark(); }
    this.padUp = up; this.padDn = dn;
  }
  padAct(a) {
    if (a === 'pause') return this.togglePause();
    if (a === 'pick') return this.pickAt(this.padSel);
    const e = /^emo([0-3])$/.exec(a);
    if (e && this.mode === 'multi' && this.net) this.net.send({ t: 'emo', k: +e[1] });
  }
  cards() { return this.q?.('.lvlup')?.querySelectorAll('[data-i]') || []; }
  cardCount() { return this.cards().length; }
  padMove(d) { const n = this.cardCount(); if (n) this.padSel = (this.padSel + d + n) % n; }
  padMark() {        // the highlighted card: a ring, kept in step with padSel
    const n = this.cardCount(); if (!n) return; this.padSel = Math.min(this.padSel, n - 1);
    this.cards().forEach((c, i) => c.classList.toggle('padsel', i === this.padSel));
  }
  pickAt(i) { if (this.shown && i >= 0 && i < this.cardCount()) this.pick(i); }

  togglePause() {
    if (this.ended || this.spectate) return;   // a watcher's Escape does nothing
    this.paused = !this.paused;
    ambient(this.paused ? null : this.dunData.id);   // the loop stops with the pause menu
    if (this.mode === 'multi' && this.net) this.net.send({ t: 'pause' });
    const b = this.q('.pausebox');
    b.hidden = !this.paused;
    if (this.paused) {
      b.innerHTML = `<h2>${this.mode === 'single' ? t('pause') : t('menu')}</h2><div class="items">${this.itemRows(this.scene.cur?.me)}</div><div class="quick"></div><button class="btn ghost" data-act="shot">${t('shot_btn')}</button><button class="btn" data-act="resume">${t('resume')}</button><button class="btn danger" data-act="quit">${t('quit')}</button>`;
      for (const e of b.querySelectorAll('.ic')) e.append(iconCanvas(e.dataset.k, e.dataset.id));
      this.pauseQuick();
    }
  }

  pauseQuick() {
    this.q('.pausebox .quick').innerHTML = `<div class="row">${['low', 'std', 'hd'].map((v) => `<button class="btn small ${prefs.gfx === v ? '' : 'ghost'}" data-gfx="${v}">${t('gfx_' + v)}</button>`).join('')}<button class="btn small ${isMuted() ? 'ghost' : ''}" data-snd="1">${isMuted() ? t('snd_off') : t('snd_on')}</button></div>`;
  }
  // the upgrades picked so far, with what each one adds (shown in the pause menu, not on the play field)
  itemRows(m) {
    if (!m) return '';
    const row = (k, id, name, lvl, desc, now) => `<div class="irow"><span class="ic" data-k="${k}" data-id="${esc(id)}"></span><span class="it2"><b>${esc(name)}</b> <small>Lv ${lvl}</small><span>${esc(desc)}</span>${now ? `<em>${esc(now)}</em>` : ''}</span></div>`;
    const rows = m.w.map(([wix, lvl]) => { const w = WEAPONS[wix]; return row('w', w.id, nm(w), lvl, dd(w), weaponNow(w.id, lvl)); })
      .concat(Object.entries(m.ps).map(([id, lvl]) => { const p = PASSIVE[id], d = dd(p); return row('p', id, nm(p), lvl, passiveTotal(d, lvl), ''); }));
    return rows.join('') || `<p>${t('no_upgrades')}</p>`;
  }
  quit() { const s = this.sim; this.finishRun(s?.won ? { cleared: true, time: s.wonAt } : null); }   // left in the seconds after the last boss: still a win

  // ---- loop ----
  frame(now) {
    if (this.ended) return;
    (this.wake ||= new WakeLock(navigator)).sync(wantAwake({ mode: this.mode, replay: this.replay, spectate: this.spectate, paused: this.paused, ended: this.ended, hidden: document.hidden }));   // screen stays on during a live solo run
    const f0 = performance.now();
    if (PERF) perfTick(now, { ents: this.sim?.enemies?.length ?? null, rtt: this.net?.rtt ?? null });
    const dt = Math.min(0.1, (now - (this.prevT || now)) / 1000); this.prevT = now;
    this.padFrame();
    const dir = this.spectate ? [0, 0] : this.curDir();
    if (this.mode === 'single') {
      if (!this.paused) {
        const me = this.sim.players[0];
        this.acc += this.rp ? dt * this.speed : dt;   // replay speed 1x/2x/4x: more ticks per frame, the same events at the same ticks
        if (this.frozen) { this.acc = frozenAcc(true, this.stepReq, DT); this.stepReq = false; }   // debug freeze: no time passes, a step request is one tick
        if (this.rp) {                                       // replay: the log's moves and picks, no live input, no pick sheet
          while (this.acc >= DT) {
            this.acc -= DT;
            if (!this.rp.next()) return this.endReplay();
            this.push(this.sim.snapshot(1), now);
            if (this.sim.over) return this.endReplay();
          }
        }
        while (!this.rp && this.acc >= DT) {
          this.acc -= DT;
          if (me.pending.length) { this.acc = 0; break; }
          this.rec?.dir(this.sim.tick, dir[0], dir[1]);
          this.sim.setInput(1, dir[0], dir[1]); this.sim.step(); this.push(this.sim.snapshot(1), now);
          if (this.sim.over) { this.finishRun(this.sim.over); return; }
        }
      }
    } else {
      const c = this.scene.cur, hold = c && (c.me.pend > 0 || this.paused) && c.p.length === 1;   // a solo run waits for the upgrade pick or the menu, like the offline one
      this.drain(now);
      if (!this.spectate) { this.sendInput(hold ? [0, 0] : dir, now); this.predict(hold ? [0, 0] : dir, dt, now); }
    }
    if (this.mode === 'single') this.scene.fa = this.paused || this.frozen || this.sim.players[0].pending.length ? 1 : Math.min(1, this.acc / DT);
    if (frameDue(now, this.drawAt, prefs.fps)) {   // frame cap (Settings > Display): a skipped frame keeps the sim running, only the draw waits
      this.drawAt = now;
      this.ctx.setTransform(view.res, 0, 0, view.res, 0, 0);
      const r0 = PERF ? performance.now() : 0;
      if (!hitStopHeld(now, this.hitStopAt, prefs.reduce, this.hitStopMs || HITSTOP_MS)) render(this.ctx, this.W, this.H, this.scene, now, dir[0] || dir[1] ? 1 : 0);   // hitstop: a boss death holds the last picture for 90 ms, an elite 50 ms
      if (PERF) perfRender(performance.now() - r0, this.scene.dbgCam, this.scene.fa);
      if (prefs.rscale === 'auto') {                           // Auto: the frame's work time decides 1x or 2x (render-scale.js)
        const next = autoStep(this.rauto, now, performance.now() - f0);
        const changed = next.res !== this.rauto.res;
        this.rauto = next;
        if (changed) this.resize();
      }
    }
    this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  sendInput(dir, now) {
    const dx = Math.round(dir[0] * 20) / 20, dy = Math.round(dir[1] * 20) / 20;
    if (dx !== this.sentDir[0] || dy !== this.sentDir[1] || now - this.lastSend > 400) { this.net.send({ t: 'in', dx, dy }); this.sentDir = [dx, dy]; this.lastSend = now; }
  }
  predict(dir, dt, now) {
    const c = this.scene.cur; if (!c) return;
    const me = c.p.find((p) => p[0] === this.meId); if (!me) return;
    const dead = me[5];
    if (!this.pp) this.pp = [me[1], me[2]];
    const spd = c.me.spd * this.scene.land.t.walk(this.pp[0], this.pp[1], dir[0], dir[1]);   // slopes and pools, as the server counts them
    const lat = (this.net.rtt / 2 + this.jit.delay + now - this.scene.tCur) / 1000;
    const tx = me[1] + (dead ? 0 : dir[0] * spd * lat), ty = me[2] + (dead ? 0 : dir[1] * spd * lat);
    if (!dead) { this.pp[0] += dir[0] * spd * dt; this.pp[1] += dir[1] * spd * dt; }
    const k = Math.min(1, 7 * dt);
    const ex = tx - this.pp[0], ey = ty - this.pp[1], err = Math.hypot(ex, ey);
    if (err > 50) { this.pp[0] = tx; this.pp[1] = ty; }
    else if (err) {
      // late packets move the target by a few px: pull gently (15 % of walking speed) so the camera does not surge, harder only past 16 px
      const step = Math.min(err * k, Math.max(c.me.spd * 0.15, 7 * (err - 16)) * dt) / err;
      this.pp[0] += ex * step; this.pp[1] += ey * step;
    }
    this.scene.predicted = this.pp; this.scene.camOverride = this.pp;
    // down in co-op: the camera follows a living teammate (this.spec picks which one)
    const mates = dead ? c.p.filter((p) => p[0] !== this.meId && !p[5]) : [];
    this.scene.spectate = mates.length ? mates[this.spec % mates.length][0] : 0;
    if (this.scene.spectate) { const m = mates[this.spec % mates.length]; this.cam ||= [m[1], m[2]]; const k = Math.min(1, 6 * dt); this.cam[0] += (m[1] - this.cam[0]) * k; this.cam[1] += (m[2] - this.cam[1]) * k; this.scene.camOverride = this.cam; } else this.cam = null;
  }

  push(snap, now = performance.now()) {            // from the sim (single) or the server (co-op: held back by the adaptive jitter delay, drained every frame)
    if (this.mode === 'single') return this.apply(snap, now);
    this.jit.add(snap, now); this.drain(now);
  }
  drain(now) { for (const q of this.jit.due(now)) this.apply(q.snap, q.at); }
  apply(snap, now) {
    this.scene.push(snap, now);
    this.events(snap); this.mapEvent(snap); fxEvents(fxPool, snap, this.meId, now); fxSnapshot(fxPool, snap, this.meId, now, this.dunData); this.updateHud(snap); this.bossCalls(snap, now); if (this.guide?.on) this.guideStep(snap);
  }

  events(snap) {
    const me = snap.p.find((p) => p[0] === this.meId) || snap.p[0];
    let shown = 0;      // at most 8 damage numbers per snapshot, so a crowd of hits stays readable
    for (const v of snap.v) {
      switch (v[0]) {
        // a hit on a number that is still live grows that number (mergeDmg) and does not use one of the 8 new slots
        case 'h': sfx('hit'); if (v[3] && prefs.dmg !== false && !mergeDmg(v[1], v[2], v[3], v[4] | 0) && shown++ < 8) addDmg(v[1], v[2], v[3], v[4] | 0); addProc(v[1], v[2], v[4] | 0); break;
        case 'g': sfx('gem'); if (me) { addStreak(v[1], v[2], me[1], me[2], '#4aa8e8'); addPop(v[1], v[2], '#4aa8e8'); } break;
        case '$': sfx('coin'); if (me) { addStreak(v[1], v[2], me[1], me[2], '#ffd23f'); addPop(v[1], v[2], '#ffd23f'); } break;
        case 'k': if (me) { const hit = (snap.e || []).find((q) => Math.abs(q[2] - v[1]) < 12 && Math.abs(q[3] - v[2]) < 12); addCritBurst(v[1], v[2], !hit ? 1 : hit[1] >= 6 ? 3 : hit[1] === 5 ? 2 : 1); } break;
        case '+': sfx('heart'); break;
        case 'L': case 'C': sfx('level'); if (me) addShock(me[1], me[2], false); if (v[0] === 'L' && !this.replay) vibrateFor('level', prefs); break;
        case 'A': sfx('level'); if (me) addShock(me[1], me[2], false); if (v[1] === this.meId && snap.me?.am) this.toast(`${t('amulet_got')} ${t('amulet_' + snap.me.am)}`); break;   // the amulet chest: my hero got an amulet (name in the toast)
        case 'Y': sfx('level'); if (me) addShock(me[1], me[2], false); if (v[1] === this.meId && snap.me?.ar) this.toast(`${t('art_got')} ${t('art_' + snap.me.ar)}`); break;   // the artifact chest: my hero got an artifact (name in the toast)
        case 'x': sfx('die'); break;
        case 'u': sfx('hurt'); if (v[1] === this.meId) { shake(2, 150); if (!this.replay) vibrateFor('hit', prefs); flash(120, 'rgba(255,0,0,0.25)'); } break;   // my own hit: a small shake and a red vignette
        case 'd': {
          if (v[3] === 2) {
            sfx('boom'); sfx('bossdie'); if (!this.replay) vibrateFor('boss', prefs);
            this.bossKills++; this.hitStopAt = performance.now(); this.hitStopMs = HITSTOP_MS;   // boss death: the picture holds for a moment (hitstop.js)
            const won = !!snap.won;
            bossDeathFx(this.scene.fx, v[1], v[2], won);
            addBossDecal(v[1], v[2], this.dunData.deco);
            banner([[(this.bossName || t('boss')) + ' · ' + t('boss_down'), 1], ...(won ? [[t('win'), 1]] : [])], won ? 3500 : 1600, 'dead');   // the last one: the run is won, the result comes 4 s later
          } else { if (v[3] === 1) { this.hitStopAt = performance.now(); this.hitStopMs = ELITE_HITSTOP_MS; } sfx(v[3] ? 'boom' : 'kill'); killFx(this.scene.fx, v[1], v[2], v[3] === 1); addKillDecal(v[1], v[2], this.dunData.deco); }
          break;
        }
        case 'B': { const n = this.dunData.stages.length, k = v[1] || n; this.bossPhase2 = false; this.bossSeen = true; sfx('boss'); sfx('quake'); this.callAt[k] = performance.now(); roar(this.dunData.boss.designs[k - 1], k < n); setTempo(1 + 0.33 * k); this.bossName = this.dunData.boss.names[k - 1]; announce(bossLine(k, n, this.bossName), true);
          const b = (snap.e || []).find((e) => e[1] === 5 + k), bx = b ? b[2] : me ? me[1] : 0, by = b ? b[3] : me ? me[2] : 0;   // the new boss, or the player until it shows up (no toast here: the banner says the same and in landscape the two lines overlapped)
          const ib = introFx(this.scene.fx, bx, by, k, n, this.bossName, t); if (me) addShock(bx, by, true); bossIntro(this.bossName, `${t('boss')} ${k}/${n}`, prefs.reduce, undefined, ib); break; }
        case 'P': { this.bossPhase2 = true; sfx('boss'); if (me) addShock(v[1], v[2], true); this.toast(`${t('phase2')} · ${this.bossName || t('boss')}`); break; }   // the boss hit half hp: phase 2
        case 'S': sfx(v[2] ? 'level' : 'boss'); this.toast(`${t(v[2] ? 'shrine_on' : 'shrine_lost')} · ${snap.sh.filter((h) => h[3]).length}/${snap.sh.length}`); break;
        case 'b': sfx('boom'); break; case 'c': sfx('zap'); break; case 'r': case 'M': sfx('pulse'); break;
      }
    }
  }
  // map events (events-view.js): the announcement 3 s ahead, the sounds, and the chip with the seconds left
  mapEvent(snap) {
    const sc = this.scene, w = sc.evNew, e = sc.ev.at(snap.k), L = this.lastHud, chip = this.q('.evt');
    if (w?.say) { const s = t('ev_' + w.say); banner([[t('ev_soon'), 0], [s, 1], [t('ev_' + w.say + '_d'), 0]], 2900, prefs.reduce ? 'evb still' : 'evb'); announce(`${s}. ${t('ev_' + w.say + '_d')}`); sfx(w.say === 'star' ? 'level' : 'quake'); }
    if (w?.hit) sfx(w.hit === 'storm' ? 'zap' : w.hit === 'rocks' ? 'boom' : 'quake');
    if (w?.got) { addShock(w.got[0], w.got[1], false); this.toast(t('ev_star_got')); sfx('level'); }
    const v = !e || e.u < 0 || (e.kind === 'star' && sc.ev.starN === e.n) ? '' : e.kind + Math.ceil((EV_LEN - e.u) / 20);
    if (!chip || L.evt === v) return; L.evt = v;
    chip.classList.toggle('on', !!v); if (!v) return;
    if (chip.dataset.k !== e.kind) { chip.dataset.k = e.kind; chip.children[1].textContent = t('ev_' + e.kind + '_d'); }
    chip.lastChild.textContent = Math.ceil((EV_LEN - e.u) / 20);
  }
  // a boss calls out now and then, louder the closer it is and from the side it is on, so you can tell which one is near without looking
  bossCalls(snap, now) {
    const me = snap.p.find((p) => p[0] === this.meId) || snap.p[0], n = this.dunData.stages.length;
    for (const e of snap.e) {
      if (e[1] < 6 || e[1] >= 10 || !me) continue;
      const k = e[1] - 5, last = this.callAt[k] || 0; if (now - last < (k < n ? 7000 : 5500)) continue;
      const dx = e[2] - me[1], dy = e[3] - me[2], dist = Math.hypot(dx, dy);
      this.callAt[k] = now; roar(this.dunData.boss.designs[k - 1], k < n, Math.max(0.12, 0.6 - dist / 400), Math.max(-1, Math.min(1, dx / 90)));
    }
  }
  mark(m) {        // a ping from a teammate: a marker in the world for 4 s (render.js draws it) and a toast
    const q = this.players?.find((p) => p.id === m.pid), sc = this.scene; if (!sc) return;
    (sc.marks ||= []).push({ x: m.x, y: m.y, k: m.k, pid: m.pid, at: performance.now() }); if (sc.marks.length > 8) sc.marks.shift();
    this.toast(`${q?.name || ''}: ${t('ping_' + m.k)}`); sfx('click');
  }
  say(m) { if (this.scene) (this.scene.says ||= {})[m.pid] = { k: m.k, at: performance.now() }; }   // bubble over the hero for 3 s
  emo(m) { if (this.scene) (this.scene.emos ||= {})[m.pid] = { k: m.k, at: performance.now() }; }   // emote bubble over the hero for 2 s (cosmetic)
  // a text line under the boss bar for SUB_MS; reduced motion and gfx low: no animation, the text stays
  subtitle(s) {
    const e = this.q('.bsub'); if (!e) return;
    clearTimeout(this.subT); e.textContent = s; e.classList.toggle('still', subStill(prefs));
    e.classList.remove('show'); void e.offsetWidth; e.classList.add('show');
    this.subT = setTimeout(() => e.classList.remove('show'), SUB_MS);
  }
  // the picture: the world canvas plus a band with the run's level, hp, kills, coins and time (the HUD is DOM)
  shotCanvas() {
    const c = this.scene?.cur, m = c?.me; if (!c || !m) return this.cv;
    const me = c.p.find((p) => p[0] === this.meId) || c.p[0] || [];
    return composeShot(this.cv, hudLine({ lv: m.level, hp: me[3], maxHp: me[4], kills: m.kills, coins: m.coins, time: fmtTime(c.T) }, { lv: t('lv'), kills: t('kills') }));
  }
  toast(s) { const e = this.q('.toast'); if (!e || !s) return; e.textContent = s; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }

  updateHud(snap) {
    const me = snap.p.find((p) => p[0] === this.meId) || snap.p[0], m = snap.me, L = this.lastHud;
    if (this.mode === 'multi' && this.net && me && helpDue(me[3], me[4], me[5], this.lastHelp ?? null, performance.now())) {   // auto help: my HP under 25 %
      this.lastHelp = performance.now(); this.net.send({ t: 'mark', k: 1 }); this.toast(t('auto_help'));
    }
    const set = (k, el, v, fn) => { if (L[k] !== v) { L[k] = v; fn(this.q(el), v); } };
    set('xp', '.xpcoin', Math.round(m.xp / m.need * 100), (e, v) => { e.style.setProperty('--p', v + '%'); });
    set('lv', '.lv', m.level, (e, v) => { e.innerHTML = `<small>${t('lv')}</small>${v}`; e.parentNode.setAttribute('aria-label', `${t('level')} ${v}`); });
    set('tm', '.tm', Math.floor(snap.T), (e, v) => { e.textContent = fmtTime(v); });
    const coinsBefore = L.bank;
    set('bank', '.bank', m.coins, (e, v) => { e.innerHTML = `${v}<i class="gem"></i>`; });
    if (coinsBefore !== undefined && m.coins > coinsBefore) {   // coins went up: the counter pops (CSS; still under in-game reduce)
      const bank = this.q('.bank'), row = bank.closest('.toprow');
      row?.classList.toggle('still', !!prefs.reduce);
      bank.classList.remove('bump'); void bank.offsetWidth; bank.classList.add('bump');
    }
    set('kills', '.kills b', m.kills, (e, v) => { e.textContent = v; });
    set('pg', '.prog i', Math.min(100, Math.round(snap.T / this.dunData.secs * 200) / 2), (e, v) => { e.style.width = v + '%'; });
    set('pgb', '.prog', Math.floor(snap.T), (e, T) => { e.querySelectorAll('.bm').forEach((u, n) => u.classList.toggle('done', T >= this.dunData.stages[n].at)); });
    updateHud(snap, me, performance.now());
    set('rl', '.relics', (m.rl || []).join(',') + '|' + (m.am || '') + '|' + (m.ar || ''), (e) => { e.innerHTML = (m.rl || []).map((id) => { const r = RELICS.find((x) => x.id === id); return r ? `<i class="rel" title="${t('relic_' + id)}: ${t('relic_' + id + '_d')}" style="background:${r.col};color:${relicInk(r.col)}">${r.g}</i>` : ''; }).join('') + (m.am ? `<i class="rel amu" title="${t('amulet_' + m.am)}: ${t('amulet_' + m.am + '_d')}">◉</i>` : '') + (m.ar ? `<i class="rel art" title="${t('art_' + m.ar)}: ${t('art_' + m.ar + '_d')}">✦</i>` : ''); });   // relic icons and the amulet (one), name and effect as tooltip
    set('hpt', '.hpt b', me[3] + '/' + me[4], (e, v) => { e.textContent = v; });
    // what the ground under the hero does to him; off ('') the badge keeps its last text while it fades
    const land = me[5] ? '' : groundUnder(this.scene.land.t, me[1], me[2], !!snap.ar), safe = !!snap.ar || (land === 'water' && !!CLASS[this.players?.find((q) => q.id === this.meId)?.cls]?.swim);
    set('ter', '.ter', land && land + (safe ? '' : '!'), (e, v) => {
      e.classList.toggle('on', !!v); if (!v) return;
      e.dataset.k = land; e.lastChild.textContent = terText(t, land, !safe);
    });
    // s29: an arrow leads to the top of the mountain (render.js) until its boss falls; half a minute before his time and when it comes a message says so
    const n = this.dunData.stages.length, at = this.dunData.stages[n - 1].at, top = !snap.ar && (this.bossKills || 0) < n && this.dunData.terrain.rise;
    this.scene.goal = top || null;
    set('top', '.toast', top && snap.T >= at - 30 ? 1 + (snap.T >= at) : 0, (e, v) => { if (v) this.toast(t('climb')); });
    // low-HP pulse
    const hpRatio = me[4] > 0 ? me[3] / me[4] : 1;
    setLowHp(lowHpOn(prefs, hpRatio), hpRatio);
    set('boss', '.bossbar', m.boss, (e, v) => { e.classList.toggle('on', v > 0); e.querySelector('i').style.width = v + '%'; });
    set('bbl', '.bbl', m.boss > 0 ? bossStatusLabel(m.bm, this.bossPhase2, t) : '', (e, v) => { e.textContent = v; });   // the next attack or the phase, under the boss bar
    const sub = m.boss > 0 ? telegraphSubtitle(this.lastBm, m.bm, t) : '';
    this.lastBm = m.bm || ''; if (sub) this.subtitle(sub);   // a new telegraph: visible text, not only sound
    if (sub) { const bs = bossMoveShake(m.bm); if (bs) shake(bs[0], bs[1]); }   // a heavy move (slam, bell, leap, charge) shakes the screen a little
    set('shield', '.bossbar', `${!!m.shield}${this.bossName}`, (e) => { e.classList.toggle('shield', !!m.shield); e.querySelector('b').textContent = m.shield ? t('shield') : this.bossName || t('boss'); });
    if (snap.sh) set('shr', '.shr', snap.sh.filter((h) => h[3]).length, (e, v) => { e.textContent = `⚑ ${v}/${snap.sh.length}`; });
    if (m.dead && !this.wasDead && snap.p.length > 1) this.toast(t('revive'));   // once per fall: repeating it every snapshot restarts the fade, so it never shows and it wipes every other toast
    this.wasDead = m.dead;
    this.teamHud(snap, me);
    this.weaponRow(snap, m);
    this.levelCards(m);
  }

  // weapon row (the 'Show cooldowns' setting, off by default): one icon per held weapon, a dark sector that
  // shrinks over its cooldown and the seconds left. Fire events ('a', my hero) drive it; orbit weapons never
  // fire, so they show no readout. Spectators and the dead see no row.
  weaponRow(snap, m) {
    const row = this.q('.wpns'); if (!row) return;
    const on = !!prefs.cdShow && !this.spectate && !m.dead && (m.w || []).length > 0;
    if (row.hidden === on) row.hidden = !on;
    if (!on) return;
    const lvlOf = (wix) => ((m.w || []).find(([i]) => i === wix) || [0, 1])[1];
    const formulaOf = (wix) => cdFormula(WEAPONS[wix].id, lvlOf(wix), m.ps, m.rl);
    for (const v of snap.v || []) if (v[0] === 'a' && v[3] === this.meId && WEAPONS[v[4]]) this.cdt.fired(v[4], snap.k, formulaOf(v[4]));
    const key = (m.w || []).map(([w, l]) => w + ':' + l).join(',');
    if (key !== this.wpKey) {                                      // the held weapons changed: rebuild the icons
      this.wpKey = key; this.wpEls = new Map(); row.innerHTML = '';
      for (const [wix] of m.w) {
        const el = document.createElement('i'); el.className = 'wp'; el.dataset.w = wix;
        el.innerHTML = '<span class="sweep"></span><b></b>'; el.prepend(iconCanvas('w', WEAPONS[wix].id));
        el.title = nm(WEAPONS[wix]);
        row.append(el); this.wpEls.set(wix, { el, lbl: el.querySelector('b'), sw: el.querySelector('.sweep'), orbit: WEAPONS[wix].kind === 'orbit' });
      }
    }
    for (const [wix, o] of this.wpEls) {
      if (o.orbit) continue;
      const f = formulaOf(wix), L = this.cdt.length(wix, f) || 1, rem = this.cdt.remaining(wix, snap.k, f), frac = Math.round(rem / L * 100);
      const lbl = cdLabel(rem), sw = `${Math.min(100, Math.max(0, frac))}%`;
      if (o.lbl.textContent !== lbl) o.lbl.textContent = lbl;
      if (o.sw.style.getPropertyValue('--f') !== sw) o.sw.style.setProperty('--f', sw);
    }
  }

  // co-op: HP rows of the teammates and, when I am down, the spectate button
  teamHud(snap, me) {
    const L = this.last ||= {}, mates = snap.p.filter((p) => p[0] !== this.meId);
    const key = mates.map((p) => `${p[0]}:${p[3]}/${p[4]}:${p[5]}:${Math.round(p[8] * 4)}`).join('|') + (me[5] ? 'd' : '') + this.spec;
    if (L.team === key) return; L.team = key;
    const nm = (id) => this.players?.find((q) => q.id === id)?.name || '';
    this.q('.team').innerHTML = mates.map((p) => `<div class="tm ${p[5] ? 'down' : ''}"><b>${nm(p[0]).replace(/</g, '&lt;')}</b><span><i style="width:${p[5] ? Math.min(100, Math.round(p[8] / 3 * 100)) : Math.round(p[3] / Math.max(1, p[4]) * 100)}%"></i></span></div>`).join('');
    const sp = this.q('.spec'), alive = mates.filter((p) => !p[5]);
    sp.hidden = !(me[5] && alive.length);
    if (!sp.hidden) sp.textContent = `${t('spectating')}: ${nm(alive[this.spec % alive.length][0])} ›`;
  }

  levelCards(m) {
    if (this.spectate) return;                 // a watcher never gets the upgrade sheet (player 1's choice is not theirs)
    const box = this.q('.lvlup'), key = m.ch ? JSON.stringify(m.ch) : null;
    if (!key || key === this.picked || this.rp) { box.hidden = true; this.shown = null; return; }
    if (this.shown === key) return;
    this.shown = key; box.hidden = false; box.classList.toggle('mp', this.mode === 'multi');
    box.classList.toggle('still', !!prefs.reduce);      // in-game reduced motion: the sheet appears at once (CSS keyframes off)
    const ownedWeapons = (m.w || []).map(([wix]) => WEAPONS[wix].id);
    const ownedPassives = Object.keys(m.ps || {});
    const cards = m.ch.map(([k, id, lvl], i) => {
      let name, fx, cd = '', lv, evoSuffix = '', evoTint = null;
      if (k === 'w') {
        const w = WEAPONS[WEAPON_IDX[id]]; name = nm(w); lv = lvl;
        // evolution visual: tint overlay and name suffix
        const evo = applyEvolution(id, lvl);
        evoSuffix = evo ? nm(EVOLUTION_CONFIG[id].suffix) : '';
        evoTint = evo ? evo.tint : null;
        const ndps = weaponDps(id, lvl);
        if (lvl > 1) {
          const odps = weaponDps(id, lvl - 1);
          fx = weaponGain(id, lvl);
          cd = `DPS: ${Math.round(odps)} → ${Math.round(ndps)} (+${pct(ndps, odps)}%)`;
        } else {
          const cur = m.w[0];
          const cdps = cur ? weaponDps(WEAPONS[cur[0]].id, cur[1]) : 0;
          const dv = cdps > 0 ? pct(ndps, cdps) : 0;
          fx = dd(w);
          cd = `${weaponNow(id, 1)} · DPS: ${Math.round(ndps)}${cdps > 0 ? ` (${dv >= 0 ? '+' : ''}${dv}% ${t('vs_cur')})` : ''}`;
        }
      }
      else if (k === 'p') { const p = PASSIVE[id], d = dd(p); name = nm(p); fx = d; cd = lvl > 1 ? `${t('total')} ${passiveTotal(d, lvl)}` : ''; lv = lvl; }
      else { name = t('heal'); fx = t('heal_d'); lv = 0; }
      const rarity = cardRarity(k, lvl);
      const badge = cardBadge(k, id, lvl, ownedWeapons, ownedPassives);
      // the level is always shown (the chest card has none, its evolution badge says it); the new/evolves badge sits in the same row
      const lvTxt = cardLevelText(lv, rarity);
      const tags = badge || lvTxt ? `<span class="tags">${badge ? `<span class="card-badge ${badge.toLowerCase()}">${t(badge === 'NEW' ? 'new' : 'evolves')}</span>` : ''}${lvTxt ? `<small class="lv">${lvTxt}</small>` : ''}</span>` : '';
      const evoHtml = evoSuffix ? `<span class="evo-badge" style="background:${evoTint}">${esc(evoSuffix)}</span>` : '';
      return `<button class="card${evoSuffix ? ' evolved' : ''}" data-i="${i}" data-rarity="${rarity}" style="--i:${i}${evoTint ? `;--evo-tint:${evoTint}` : ''}">${m.bn > 0 && k !== 'h' ? `<span class="ban" data-ban="${i}" title="${t('banish')}">✕</span>` : ''}<span class="ic" data-k="${k === 'h' ? 'p' : k}" data-id="${k === 'h' ? 'srdce' : esc(id)}"></span><span class="ct"><b>${esc(name)}${evoHtml}</b>${tags}</span><span class="fx">${esc(nbPct(fx))}</span>${cd ? `<span class="cd">${esc(nbPct(cd))}</span>` : ''}</button>`;
    }).join('');
    const rr = `<div class="lvtools">${m.rr > 0 ? `<button class="lvrr" data-rr>⟳ ${t('reroll')} ×${m.rr}</button>` : ''}${m.bn > 0 ? `<span class="lvbn">✕ ${t('banish')} ×${m.bn}</span>` : ''}</div>`;
    box.innerHTML = `<div class="lvpanel"><h2>${t('levelup')}</h2><p>${t('choose')}</p>${cards}${rr}</div>`;
    for (const s of box.querySelectorAll('.ic')) s.append(iconCanvas(s.dataset.k, s.dataset.id));
    announce(levelUpLine([...box.querySelectorAll('.ct > b')].map((b) => b.textContent.trim())));   // the card names, once per opened sheet
  }
  lvAct(act, i) {
    if (!this.shown || this.rp) return;
    sfx('click');
    if (this.mode === 'single') { this.rec?.act(this.sim.tick, act, i); this.sim[act](1, i); this.push(this.sim.snapshot(1)); }
    else this.net.send({ t: act, i });
  }
  pick(i) {
    const key = this.shown; if (!key || this.rp) return;
    sfx('click');
    this.picks = (this.picks || 0) + 1;
    if (this.mode === 'single') { this.rec?.act(this.sim.tick, 'choose', i); this.sim.choose(1, i); this.push(this.sim.snapshot(1)); }
    else { this.net.send({ t: 'pick', i }); this.picked = key; this.q('.lvlup').hidden = true; this.shown = null; }
  }

  // replay speed buttons (0.5x, 1x, 2x, 4x) in the top row; the log's events stay keyed by tick, so the hash does not change
  mountSpeed() {
    const box = document.createElement('div'); box.className = 'spds'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', t('spd_label'));
    box.innerHTML = [0.5, 1, 2, 4].map((s) => `<button class="icon-btn spdbtn" data-spd="${s}" aria-label="${t('spd_label')} ${s}×" aria-pressed="${s === this.speed}">${s}×</button>`).join('');
    this.q('.toprow').append(box);
    this.on(box, 'click', (e) => {
      const b = e.target.closest('[data-spd]'); if (!b) return;
      this.speed = +b.dataset.spd; sfx('click');
      for (const x of box.querySelectorAll('[data-spd]')) x.setAttribute('aria-pressed', String(x === b));
    });
  }

  // a replay ran to its end (the last tick or the death): check the hash, then the same exit as a run
  endReplay() { this.rp.finish(); this.finishRun(this.sim.over); }

  finishRun(over) {
    if (this.ended) return;
    this.ended = true; cancelAnimationFrame(this.raf); ambient(null); this.wake?.sync(false);
    for (const off of this.offs || []) off();
    const c = this.scene.cur, m = c?.me;
    const mp = this.sim?.players.find((p) => p.id === this.meId);     // the bestiary counts also a run that was quit
    this.onEnd(over, { lost: !!over && !over.cleared, dbg: !!this.dbgUsed, log: this.rec && !this.dbgUsed ? this.rec.finish(this.sim) : null, verified: this.rp ? this.rp.ok : null, kills: m?.kills || 0, bosses: this.bossKills || 0, coinsPicked: Math.floor(m?.coins || 0), timeSec: Math.floor(over ? over.time : (c?.T || 0)), cleared: !!over?.cleared, build: buildOf(m), kinds: mp?.kinds || {}, evo: mp ? mp.weapons.filter((w) => w.lvl > MAX_ITEM_LVL).length : 0, relics: mp?.relics || [], amulet: mp?.amulet || '', seen: mp ? [...mp.seen] : [] });
  }
  destroy() { this.ended = true; cancelAnimationFrame(this.raf); this.wake?.sync(false); for (const off of this.offs || []) off(); this.offs = []; }
}
