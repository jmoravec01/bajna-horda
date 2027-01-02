// .horde replay files: the run log (shared/replay.js) as a JSON document that can be downloaded and opened again.
// Parsing is strict and never evaluates anything: a size cap, the version, and every field checked by type and by
// the game's own tables. A file whose replay does not reproduce its finalHash is refused (tampered or from another build).
import { Replayer } from './replay.js';
import { CLASS, ARM, MAX_PLUS, TALENT, COMPANION, DUNGEON, SKIN, MAX_LEVEL, CURSES, MUTATORS } from './data.js';
import { validName } from './meta.js';

export const HORDE_V = 32;     // 2: the maps got terrain, 3: terrain bonuses, 4: a whirlwind gust no longer blows a hero out of a boss arena, 5: a dwarf's dig can be dodged, a geyser throws nobody out of a boss arena, 6: trees and skull heaps fall, footbridges, 7: Vodník floods s14, Čert pours lava on s13; 8: map events strike each place at its own time, 9: the run ends 4 s after the last boss, every pool hurts, 10: weapons and passives stop at level 6, weaker monsters and bosses on the team maps, 11: a 25th relic (another one is drawn), 12: a 26th relic, 13: a 27th relic, 14: a 28th relic, 15: a 29th relic, 16: a 30th relic, 17: a 31st relic, 18: a škrat goblin on the Rye Fields (s6 roster has one more slot) and the fext on s27, Shubin on s21, the lesovik on s26, 19: the šotek takes the wolf's slot on s29, 21: a 33rd relic; older runs no longer replay (rx_version, not rx_mismatch), 22: a 34th relic, Radegast, 23: a 35th relic, Jarovít, 24: a 36th relic, Kupala, 20: a 32nd relic, Zora, and the navka takes the slime's slot on s22, leech heals less, 25: a 37th relic, Dola, 26: a 38th relic, Lada, 27: a 39th relic, Bludný kořen, 28: a 40th relic, Jitřenka, 29: a 41st relic, Mokoš, 30: a 42nd relic, Triglav, 31: a 43rd relic, Berehyně, 32: a 44th relic, Hospodáříček
export const MAX_BYTES = 2 * 1024 * 1024;     // 2 MB: a run is a few thousand small arrays, far below this
export const MAX_TICKS = 72000;               // one hour of sim time (DT = 1/20 s)
export const MAX_INPUTS = 50000;
export const BUILD = 'bajna-horda/0.1.0';     // the client build that wrote the file (informational; the hash is the check)

const KEYS = ['v', 'seed', 'hero', 'dun', 'mods', 'skin', 'comp', 'ticks', 'inputs', 'finalHash', 'build'];
const HERO_KEYS = ['id', 'name', 'cls', 'level', 'xp', 'equip', 'arms', 'held', 'talents', 'companion'];
// the mod keys the game can produce (curses, weekly mutators) and the ones the Sim reads
const MOD_KEYS = new Set(['spd', 'php', 'pdmg', 'pspd', 'kHeal', 'eliteRush', 'noHeal', 'spawn', 'hp', 'dmg',
  ...CURSES.flatMap((c) => Object.keys(c.mods || {})), ...MUTATORS.flatMap((m) => Object.keys(m.mods || {}))]);

// the error codes: 'size' | 'version' | 'bad' | 'mismatch' (the UI maps them to text)
const fail = (code) => { const e = new Error(code); e.code = code; return e; };
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const isNum = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const has = (o, k) => Object.hasOwn(o, k);
const str = (x, max) => typeof x === 'string' && x.length <= max;

// the log (shared/replay.js Recorder.finish) -> the file object
export function toHorde(log) {
  return { v: HORDE_V, seed: log.seed, hero: log.char, dun: log.dun, mods: log.mods ?? null, skin: log.skin || '', comp: log.comp || '',
    ticks: log.ticks, inputs: log.ev.map((e) => e.slice()), finalHash: log.hash, build: BUILD };
}

// the file object -> the log Replayer takes (only after checkHorde passed)
export function fromHorde(o) {
  return { v: 1, seed: o.seed, dun: o.dun, char: o.hero, mods: o.mods, skin: o.skin, comp: o.comp, ticks: o.ticks, hash: o.finalHash, ev: o.inputs };
}

function checkHero(h) {
  if (!plain(h)) throw fail('bad');
  for (const k of Object.keys(h)) if (!HERO_KEYS.includes(k)) throw fail('bad');
  if (!(isInt(h.id, 0, 1e9) || str(h.id, 40)) || !validName(h.name) || !has(CLASS, h.cls) || !isInt(h.level, 1, MAX_LEVEL)) throw fail('bad');
  if (h.xp !== undefined && !isInt(h.xp, 0, 1e9)) throw fail('bad');
  if (!plain(h.equip)) throw fail('bad');
  for (const v of Object.values(h.equip)) if (!isNum(v, 0, 99)) throw fail('bad');
  if (!plain(h.arms)) throw fail('bad');
  for (const [k, v] of Object.entries(h.arms)) if (!has(ARM, k) || !isInt(v, 0, MAX_PLUS)) throw fail('bad');
  if (h.held !== undefined && !(typeof h.held === 'string' && has(ARM, h.held))) throw fail('bad');
  if (h.talents !== undefined) {
    if (!plain(h.talents)) throw fail('bad');
    for (const [k, v] of Object.entries(h.talents)) if (!has(TALENT, k) || !isInt(v, 0, 99)) throw fail('bad');
  }
  if (h.companion !== undefined && h.companion !== '' && !(typeof h.companion === 'string' && has(COMPANION, h.companion))) throw fail('bad');
}

function checkMods(m) {
  if (m === null) return;
  if (!plain(m)) throw fail('bad');
  for (const [k, v] of Object.entries(m)) {
    if (!MOD_KEYS.has(k)) throw fail('bad');
    if (typeof v !== 'boolean' && !isNum(v, -5, 5)) throw fail('bad');
  }
}

function checkInputs(ev, ticks) {
  if (!Array.isArray(ev) || ev.length > MAX_INPUTS) throw fail('bad');
  let last = 0;
  for (const e of ev) {
    if (!Array.isArray(e) || !isInt(e[0], 0, ticks) || e[0] < last) throw fail('bad');
    last = e[0];
    if (e[1] === 'd') { if (e.length !== 4 || !isNum(e[2], -1, 1) || !isNum(e[3], -1, 1)) throw fail('bad'); }
    else if (e[1] === 'r') { if (e.length !== 2) throw fail('bad'); }
    else if (e[1] === 'c' || e[1] === 'b') { if (e.length !== 3 || !isInt(e[2], 0, 9)) throw fail('bad'); }
    else throw fail('bad');
  }
}

// shape and table checks only (no simulation). Throws Error with code 'version' | 'bad'
export function checkHorde(o) {
  if (!plain(o)) throw fail('bad');
  if (o.v !== HORDE_V) throw fail('version');
  if (Object.keys(o).length !== KEYS.length || !KEYS.every((k) => has(o, k))) throw fail('bad');
  if (!isInt(o.seed, 0, 2 ** 32 - 1) || !has(DUNGEON, o.dun) || !isInt(o.ticks, 1, MAX_TICKS)) throw fail('bad');
  if (!(o.skin === '' || (typeof o.skin === 'string' && has(SKIN, o.skin)))) throw fail('bad');
  if (!(o.comp === '' || (typeof o.comp === 'string' && has(COMPANION, o.comp)))) throw fail('bad');
  if (!str(o.build, 40) || typeof o.finalHash !== 'string' || !/^[0-9a-f]{8}$/.test(o.finalHash)) throw fail('bad');
  checkMods(o.mods);
  checkHero(o.hero);
  checkInputs(o.inputs, o.ticks);
}

// plays the whole log and compares the hash; a mismatch or a crash in the sim is a refusal
export function verifyLog(log) {
  let ok = false;
  try {
    const rp = new Replayer(log);
    while (rp.next());
    ok = rp.finish();
  } catch { ok = false; }
  if (!ok) throw fail('mismatch');
  return log;
}

// the text of a .horde file -> a verified log. Throws Error with code: size | bad | version | mismatch
export function openHorde(text) {
  if (typeof text !== 'string') throw fail('bad');
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw fail('size');
  let o;
  try { o = JSON.parse(text); } catch { throw fail('bad'); }
  checkHorde(o);
  return verifyLog(fromHorde(o));
}

// the file name of a download
export const hordeName = (log) => `horda-${log.dun}-${log.hash}.horde`;
