import { SCORES, compile, freq } from './score.js';
import { ambientOf } from './biome.js';
// Tiny Web Audio synth: sound effects and a looping chiptune. Unlocks on every gesture until the context runs (iOS needs that).
let ctx = null, master = null, musicGain = null, sfxBus = null, vSfx = 0.5, vMus = 1, vMaster = 1, hideMute = true, muted = false, want = null, timer = null;
// master output level: 0.8 is the old fixed gain, so the default (100 %) sounds as before; muted is always 0
export const masterGain = (isMuted, level = 1) => (isMuted ? 0 : 0.8 * Math.min(1, Math.max(0, Number.isFinite(Number(level)) ? Number(level) : 1)));
const last = {};

function ensure() {
  if (ctx) return ctx;
  try { navigator.audioSession && (navigator.audioSession.type = 'playback'); } catch { /* old browser */ }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  ctx.onstatechange = () => { ambSync(); if (ctx.state === 'running' && want && !song) startMusic(); };   // the first tap resumes the context: start the music then
  master = ctx.createGain(); master.gain.value = masterGain(muted, vMaster); master.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.gain.value = 0.16 * vMus; musicGain.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = vSfx; sfxBus.connect(master);   // effects and ambience: their own volume, apart from the music
  return ctx;
}
function unlock() {
  const c = ensure(); if (!c) return;
  if (c.state !== 'running') c.resume();
  const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
  if (c.state === 'running' && want && !song) startMusic();     // never restart a tune that is already playing
}
// the page is hidden (another app, another tab, screen off): silence until it is back
let autoSuspended = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (hideMute && ctx && ctx.state === 'running') { autoSuspended = true; ctx.suspend(); } }
  else if (autoSuspended) { autoSuspended = false; ctx?.resume(); }
});
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, unlock, { capture: true });

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, dest) {
  const c = ctx; if (!c || c.state !== 'running') return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest || sfxBus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.2, hp = 800, dest, delay = 0) {
  const c = ctx; if (!c || c.state !== 'running') return;
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(dest || sfxBus); s.start(ctx.currentTime + delay);
}
const SFX = {
  hit: () => tone(220, 0.05, 'square', 0.045, -80),
  kill: () => noise(0.08, 0.05, 600),
  gem: () => tone(880, 0.06, 'triangle', 0.08, 400),
  coin: () => { tone(1200, 0.05, 'square', 0.07); tone(1600, 0.08, 'square', 0.07, 0, 0.05); },
  heart: () => tone(500, 0.2, 'triangle', 0.2, 500),
  level: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'square', 0.14, 0, i * 0.08)),
  hurt: () => { tone(160, 0.18, 'sawtooth', 0.2, -100); noise(0.1, 0.12, 300); },
  die: () => tone(300, 0.6, 'sawtooth', 0.22, -250),
  boss: () => { tone(90, 0.8, 'sawtooth', 0.3, -30); tone(70, 0.9, 'square', 0.2, -20, 0.1); },
  // the boss lands: brown noise (a random walk, deeper than white) through a 70 Hz lowpass, 0 -> 0.5 -> 0 over 1.6 s
  quake: () => {
    const c = ctx; if (!c || c.state !== 'running') return;
    const dur = 1.6, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime;
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = 70;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.5, t0 + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t0); s.stop(t0 + dur + 0.05);
  },
  bossdie: () => { tone(440, 0.9, 'square', 0.25, -385); noise(0.25, 0.18, 400); },   // the square glides down to 55 Hz, then the debris
  boom: () => { noise(0.3, 0.2, 80); tone(120, 0.25, 'sawtooth', 0.15, -80); },
  zap: () => { noise(0.1, 0.12, 2000); tone(1500, 0.08, 'square', 0.08, -900); },
  pulse: () => tone(200, 0.12, 'sine', 0.2, 200),
  click: () => tone(660, 0.04, 'square', 0.1),
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.18, 'square', 0.15, 0, i * 0.1)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.18, 0, i * 0.15)),
};
// the constant background sounds of a swarm: a minimum gap per kind, and one shared gap so they never pile into a buzz
const MINOR_GAP = { hit: 200, kill: 150, gem: 120, coin: 120 }, MINOR_ANY = 90;
let lastMinor = -1e9;
export function allowed(name, now) {   // also books the call when it is allowed
  const gap = MINOR_GAP[name];
  if (!gap) { if (last[name] && now - last[name] < 30) return false; }
  else {
    if (now - (last[name] ?? -1e9) < gap || now - lastMinor < MINOR_ANY) return false;
    if (name !== 'hit') lastMinor = now;   // hits are the cheapest sound: they yield to kills and pickups and never block them
  }
  last[name] = now; return true;
}
export function sfx(name) { if (allowed(name, performance.now())) SFX[name]?.(); }

// music: each place plays its own score (score.js), scheduled a little ahead on the audio clock so the timing does not drift
let song = null, pos = 0, nextT = 0, tempo = 1;
function note(f, dur, type, vol, delay, sus, det) {
  const c = ctx, t = c.currentTime + delay, g = c.createGain(), n = det ? 2 : 1;
  g.connect(musicGain);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol / (det ? 1.4 : 1), t + 0.008);
  if (sus) g.gain.setValueAtTime(vol, t + dur * 0.8);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  for (let i = 0; i < n; i++) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = i ? det : -det; o.connect(g); o.start(t); o.stop(t + dur + 0.03); }
}
function drum(ch, d) {
  if (ch === 'k') tone(150, 0.14, 'sine', 0.6, -110, d, musicGain);
  else if (ch === 's') { noise(0.1, 0.25, 1500, musicGain, d); tone(190, 0.08, 'triangle', 0.2, -60, d, musicGain); }
  else if (ch === 'h') noise(0.03, 0.1, 7000, musicGain, d);
}
function pump() {
  if (!song || !ctx || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;       // the tab slept: skip ahead instead of rushing
  while (nextT < ctx.currentTime + 0.3) {
    const d = nextT - ctx.currentTime;
    for (const v of song.voices) for (const [m, l] of v.ev.get(pos) || []) note(freq(m), l * song.step, v.w, v.vol, d, v.sus, v.det);
    if (song.drums) drum(song.drums[pos % song.drums.length], d);
    pos = (pos + 1) % song.len; nextT += song.step / tempo;
  }
}
function startMusic() { clearInterval(timer); song = compile(SCORES[want] || SCORES.menu); pos = 0; nextT = ctx.currentTime + 0.08; pump(); timer = setInterval(pump, 80); }
export function setTempo(x) { tempo = x; }   // 1 = written speed; the game speeds the tune up with every boss
export function music(name) { ambient(name); if (name === want) return; want = name; tempo = 1; clearInterval(timer); song = null; if (ctx && ctx.state === 'running' && name) startMusic(); }
export function setVolumes(sfxV, musV, masterV = 1) {   // 0..1 each
  vSfx = sfxV; vMus = musV; vMaster = masterV;
  if (sfxBus) sfxBus.gain.value = vSfx;
  if (musicGain) musicGain.gain.value = 0.16 * vMus;
  if (master) master.gain.value = masterGain(muted, vMaster);
}
// settings switch: silence the page while it is hidden (on by default, as before); off keeps the sound playing in the background
export function setHideMute(on) {
  hideMute = !!on;
  if (!hideMute && autoSuspended) { autoSuspended = false; ctx?.resume(); }
}
export function setMuted(m) { muted = m; if (master) master.gain.value = masterGain(m, vMaster); ambSync(); }
export const isMuted = () => muted;

// ambient loop of the biome (biome.js AMBIENT_OF): noise, drones and random blips, built only while running, unmuted and wanted
let ambWant = null, ambNow = null, ambStop = null;
export function ambient(dunId) { ambWant = ambientOf(dunId); ambSync(); }   // null stops it (menu, pause)
function ambSync() {
  const on = ambWant && !muted && ctx && ctx.state === 'running';
  if (ambStop && (!on || ambNow !== ambWant)) { ambStop(); ambStop = null; }
  if (on && !ambStop) { ambNow = ambWant; ambStop = ambientLoop(ctx, ambNow); }
}
function ambientLoop(c, p) {
  const bus = c.createGain(), nodes = [];
  bus.connect(sfxBus);
  if (p.wind) {
    const s = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = p.wind.f; f.Q.value = p.wind.q; g.gain.value = p.wind.g;
    l.frequency.value = 0.07; lg.gain.value = p.wind.g * 0.6; l.connect(lg); lg.connect(g.gain);   // the gusts: a slow swell
    s.connect(f); f.connect(g); g.connect(bus); s.start(); l.start(); nodes.push(s, l);
  }
  if (p.drone) for (const det of [-4, 4]) {
    const o = c.createOscillator(), g = c.createGain(); o.frequency.value = p.drone.f; o.detune.value = det; g.gain.value = p.drone.g / 2;
    o.connect(g); g.connect(bus); o.start(); nodes.push(o);
  }
  let next = 0;
  const b = p.blip, cr = p.crackle, nb = c.createBuffer(1, c.sampleRate * 0.1, c.sampleRate), nd = nb.getChannelData(0);   // one shared noise buffer for the crackle
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const fire = () => {
    const t = c.currentTime + 0.01;
    if (b) {
      const o = c.createOscillator(), g = c.createGain(), f0 = b.lo + Math.random() * (b.hi - b.lo);
      o.frequency.setValueAtTime(f0, t); if (b.drop) o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + b.dur);
      g.gain.setValueAtTime(b.g, t); g.gain.exponentialRampToValueAtTime(0.0001, t + b.dur);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + b.dur + 0.02);
    }
    if (cr) {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = nb; g.gain.value = cr.g; s.connect(g); g.connect(bus); s.start(t, Math.random() * 0.05, cr.dur);
    }
    next = setTimeout(fire, (1000 / (b || cr).rate) * (0.5 + Math.random()));
  };
  next = setTimeout(fire, 200 + Math.random() * 800);
  return () => { clearTimeout(next); for (const n of nodes) n.stop(); bus.disconnect(); };
}

// every boss has its own voice: [oscillator steps [freq, dur, wave, vol, slide, delay]..., noise [dur, vol, highpass, delay]]. Small (mid-run) bosses sound higher and lighter than the last one.
const VOICE = {
  fox: { t: [[900, .08, 'square', .2, -300, 0], [1100, .08, 'square', .2, -400, .12], [1300, .14, 'square', .2, -600, .24]] },
  boar: { t: [[110, .2, 'sawtooth', .3, -30, 0], [90, .25, 'sawtooth', .3, -20, .22]], n: [.15, .1, 300, 0] },
  tur: { t: [[70, .8, 'sawtooth', .35, 25, 0], [75, .8, 'square', .2, 0, .02]], n: [.5, .1, 200, 0] },
  havran: { t: [[700, .1, 'sawtooth', .2, -200, 0], [650, .1, 'sawtooth', .2, -200, .14], [600, .16, 'sawtooth', .2, -250, .28]], n: [.4, .06, 1500, 0] },
  zmije: { n: [.8, .2, 3000, 0] },
  kun: { t: [[420, .15, 'sawtooth', .22, 500, 0], [900, .45, 'sawtooth', .2, -500, .15], [200, .5, 'sine', .15, 0, 0]] },
  mlok: { t: [[300, .45, 'sawtooth', .1, -100, 0]], n: [.55, .2, 1500, 0] },
  kohout: { t: [[600, .1, 'square', .2, 0, 0], [800, .1, 'square', .2, 0, .12], [700, .1, 'square', .2, 0, .24], [900, .38, 'square', .2, -300, .36]] },
  zarptak: { t: [[1200, .5, 'sine', .2, 800, 0], [1800, .45, 'triangle', .15, -800, .3]], n: [.5, .08, 3000, .1] },
  netopyr: { t: [[2400, .05, 'sine', .14, 500, 0], [2600, .05, 'sine', .14, 500, .08], [2800, .05, 'sine', .14, 500, .16], [3000, .08, 'sine', .14, 400, .24]] },
  rys: { t: [[500, .45, 'sawtooth', .2, 300, 0], [450, .3, 'sawtooth', .15, 200, .02]] },
  medved: { t: [[85, .9, 'sawtooth', .35, -20, 0], [130, .9, 'square', .15, -60, 0]], n: [.8, .12, 150, 0] },
  zaba: { t: [[180, .08, 'square', .25, 60, 0], [220, .08, 'square', .25, 0, .1], [170, .16, 'square', .25, -30, .2]] },
  vydra: { t: [[1400, .06, 'triangle', .2, 300, 0], [1600, .06, 'triangle', .2, 300, .1], [1800, .1, 'triangle', .2, 200, .2]] },
  stika: { t: [[300, .1, 'sine', .3, 400, 0], [400, .1, 'sine', .3, 400, .12], [500, .1, 'sine', .3, 400, .24], [250, .2, 'sine', .3, 300, .36]] },
  hranostaj: { t: [0, 1, 2, 3, 4, 5].map((i) => [2000 + (i % 2) * 300, .04, 'square', .12, 0, i * .07]) },
  vlk: { t: [[300, 1.1, 'sine', .28, 260, 0], [305, 1.1, 'triangle', .12, 260, 0]] },
  mamut: { t: [[220, .9, 'sawtooth', .3, 120, 0], [330, .9, 'square', .15, 100, 0]], n: [.5, .06, 600, .1] },
  kocour: { t: [[500, .3, 'triangle', .25, 300, 0], [800, .38, 'triangle', .25, -400, .28]] },
  sova: { t: [[330, .25, 'sine', .35, -40, 0], [300, .45, 'sine', .35, -40, .4]] },
  drak: { t: [[60, 1.1, 'sawtooth', .4, 40, 0], [120, 1.1, 'sawtooth', .25, -60, .05]], n: [1, .18, 200, .1] },
};
// vol 0..1 (distance), pan -1..1, semi: a smaller boss (higher, lighter)
export function roar(design, semi = false, vol = 1, pan = 0) {
  const c = ctx, v = VOICE[design]; if (!c || c.state !== 'running' || !v) return;
  const bus = c.createGain(); bus.gain.value = vol * (semi ? 0.75 : 1);
  let out = bus; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; bus.connect(p); out = p; }
  out.connect(master); setTimeout(() => bus.disconnect(), 2500);
  const m = semi ? 1.35 : 1;
  for (const [f, d, w, g, sl, dl] of v.t || []) tone(f * m, d, w, g, sl * m, dl, bus);
  if (v.n) noise(v.n[0], v.n[1], v.n[2] * m, bus, v.n[3]);
}
