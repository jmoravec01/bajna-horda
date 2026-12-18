// Meta progression: character stats, levels, equipment, run rewards. Pure functions shared by the server and the offline (guest) store.
import { CURSES, MAX_CURSES, CLASS, DUNGEON, DUNGEONS, MAX_CHARS, MAX_LEVEL, MAX_EQUIP, SLOTS, ARM, starterOf, MAX_PLUS, TALENTS, TALENT, TALENT_COST, COMPANION, MUTATORS, SKIN, ASCENSION, ASC } from './data.js';
import { monCoinMul } from './achievements.js';

export const newChar = (id, name, cls) => ({ id, name, cls, level: 1, xp: 0, equip: { armor: 1, ring: 1, boots: 1 }, arms: { [starterOf(cls)]: 0 }, held: starterOf(cls) });
export const newProfile = () => ({ coins: 0, chars: [], progress: { single: 1, multi: 1 }, best: {}, talents: {}, asc: 0, companion: '', kills: {}, ach: [], weekly: {}, streak: { last: -1, n: 0 }, stats: { runs: 0, coop: 0, evos: 0, endless: 0, relics: [], relic3: 0, relic3clear: 0 }, skins: { own: [], sel: '' } });

export const validName = (s) => typeof s === 'string' && /^[\p{L}\p{N} _.-]{2,16}$/u.test(s.trim());
export const xpNeed = (level) => Math.round(60 + 30 * Math.pow(level - 1, 1.25));
export const upgradeCost = (lvl) => Math.round(25 * Math.pow(lvl, 1.4));

// ---- armory: the held weapon and its +0..+9 upgrade ----
const armById = (id) => (typeof id === 'string' && Object.hasOwn(ARM, id) ? ARM[id] : null);   // own keys only: no '__proto__' lookups
// legacy characters (a numeric equip.weapon level, no arms yet) get the starter weapon at +(level-1)
export function fixArms(c) {
  const st = starterOf(c.cls);
  if (!c.arms || typeof c.arms !== 'object') c.arms = { [st]: Math.min(MAX_PLUS, Math.max(0, (c.equip?.weapon || 1) - 1)) };
  if (!Object.hasOwn(c.arms, st) && Object.hasOwn(c.arms, 'staff1')) {        // made when every class began with the staff: swap it for the class weapon, upgrades kept
    c.arms[st] = c.arms.staff1; delete c.arms.staff1; if (c.held === 'staff1') c.held = st;
  }
  if (c.equip && 'weapon' in c.equip) delete c.equip.weapon;
  if (!armById(c.held) || !Object.hasOwn(c.arms, c.held)) c.held = Object.hasOwn(c.arms, st) ? st : Object.keys(c.arms).find((k) => armById(k)) || st;
  return c;
}
export const armOf = (c) => { const w = armById(c.held) && Object.hasOwn(c.arms || {}, c.held) ? ARM[c.held] : ARM[starterOf(c.cls)]; return [w, Object.hasOwn(c.arms || {}, w.id) ? c.arms[w.id] : 0]; };
export const armDmg = (w, plus) => w.dmg * (1 + 0.05 * plus);
export const armUpCost = (w, plus) => Math.round(18 * w.tier * Math.pow(plus + 1, 1.5));
// a sale pays a quarter of the shop price plus 30 % of what was spent on upgrades: a bad rate on purpose
export const armSell = (w, plus) => Math.round(0.25 * w.price + 0.3 * Array.from({ length: plus }, (_, k) => armUpCost(w, k)).reduce((a, b) => a + b, 0));
export function armError(profile, charId, op, id) {      // buy | up | equip | sell; returns an error string or null and applies the change
  const c = profile.chars.find((x) => x.id === charId), w = armById(id);
  if (!c || !w) return 'bad';
  fixArms(c);
  const has = Object.hasOwn(c.arms, id);
  if (op === 'buy') {
    if (has) return 'owned';
    if (w.legend) return 'bad';                // a legendary weapon only drops from a chest
    if (c.level < w.need) return 'level';
    if (profile.coins < w.price) return 'poor';
    profile.coins -= w.price; c.arms[id] = 0; return null;
  }
  if (!has) return 'bad';
  if (op === 'equip') { c.held = id; return null; }
  if (op === 'sell') {                           // not the one in the hand, not the free starter
    if (c.held === id || id === starterOf(c.cls)) return 'held';
    profile.coins += armSell(w, c.arms[id]); delete c.arms[id]; return null;
  }
  if (op === 'up') {
    const plus = c.arms[id];
    if (plus >= MAX_PLUS) return 'max';
    const cost = armUpCost(w, plus);
    if (profile.coins < cost) return 'poor';
    profile.coins -= cost; c.arms[id] = plus + 1; return null;
  }
  return 'bad';
}

export function power(c) {
  const e = c.equip, [w, plus] = armOf(c);
  return 100 + 10 * (c.level - 1) + 5 * (e.armor + e.ring + e.boots - 3) + Math.round(5 * (armDmg(w, plus) - 1) / 0.04);
}

// ---- shrine talents: account-wide perks, bought one level at a time with coins ----
export const talentCost = (n, lvl) => TALENT_COST * n.tier * lvl * lvl;
const talentPrev = (n) => TALENTS.find((x) => x.br === n.br && x.tier === n.tier - 1);
// the bought levels summed per effect (unknown ids and levels above max are ignored); the sims multiply the stats by these
export function talentFx(tal = {}) {
  const f = { hp: 0, dmg: 0, cd: 0, spd: 0, magnet: 0, reroll: 0, coin: 0, xp: 0 };
  for (const n of [...TALENTS, ...ASCENSION]) { const l = Math.min(n.max, tal[n.id] || 0); if (l > 0) f[n.fx] += n.per * l; }
  return f;
}
export function talentError(profile, id) {      // buy one level; returns an error string or null and applies the change
  const n = Object.hasOwn(TALENT, id) ? TALENT[id] : null;
  if (!n) return 'bad';
  const tal = (profile.talents ??= {}), lvl = tal[id] || 0;
  if (lvl >= n.max) return 'max';
  const pre = talentPrev(n);
  if (pre && !(tal[pre.id] >= 1)) return 'locked';
  const cost = talentCost(n, lvl + 1);
  if (profile.coins < cost) return 'poor';
  profile.coins -= cost; tal[id] = lvl + 1; return null;
}

// ---- Ascension: a hero at the max level goes back to level 1 and the account gets one point; points buy the a_* nodes ----
export const ascPoints = (profile) => Math.max(0, (profile.asc || 0) - ASCENSION.reduce((a, n) => a + Math.min(n.max, profile.talents?.[n.id] || 0), 0));
export function ascendError(profile, charId) {
  const c = profile.chars.find((x) => x.id === charId);
  if (!c) return 'bad';
  if (c.level < MAX_LEVEL) return 'locked';
  c.level = 1; c.xp = 0; profile.asc = (profile.asc || 0) + 1; return null;
}
export function ascError(profile, id) {         // buy one level of an ascension node; returns an error string or null and applies the change
  const n = Object.hasOwn(ASC, id) ? ASC[id] : null;
  if (!n) return 'bad';
  const tal = (profile.talents ??= {}), lvl = tal[id] || 0;
  if (lvl >= n.max) return 'max';
  if (ascPoints(profile) < 1) return 'nopts';
  tal[id] = lvl + 1; return null;
}

// the active companion picked on the shrine screen: locked until its dungeon is cleared (profile.best has it)
export function companionError(profile, id) {
  if (id === '') { profile.companion = ''; return null; }   // no companion
  const n = Object.hasOwn(COMPANION, id) ? COMPANION[id] : null;
  if (!n) return 'bad';
  if (profile.best?.[n.dun] == null) return 'locked';
  profile.companion = id; return null;
}

// hero skins: a skin is unlocked by its achievement (in profile.ach) or once bought (profile.skins.own). '' = the default look, always free.
export const skinUnlocked = (profile, id) => {
  const s = Object.hasOwn(SKIN, id) ? SKIN[id] : null;
  return !!s && ((!!s.ach && (profile.ach || []).includes(s.ach)) || (profile.skins?.own || []).includes(id));
};
export function skinError(profile, op, id) {         // buy | equip; returns an error string or null and applies the change
  const sk = (profile.skins ??= { own: [], sel: '' });
  if (op === 'equip') {
    if (id === '') { sk.sel = ''; return null; }
    if (!Object.hasOwn(SKIN, id)) return 'bad';
    if (!skinUnlocked(profile, id)) return 'locked';
    sk.sel = id; return null;
  }
  if (op === 'buy') {
    const s = Object.hasOwn(SKIN, id) ? SKIN[id] : null;
    if (!s) return 'bad';
    if (skinUnlocked(profile, id)) return 'owned';
    if (!s.coins) return 'locked';                    // achievement only
    if (profile.coins < s.coins) return 'poor';
    profile.coins -= s.coins; sk.own.push(id); return null;
  }
  return 'bad';
}

// multipliers from character level + equipment + the account's talents + the companion (the class traits are applied in the sim)
export function charStats(c, tal, comp) {
  const e = c.equip, L = c.level - 1, [w, plus] = armOf(c), f = talentFx(tal);
  const k = Object.hasOwn(COMPANION, comp) ? COMPANION[comp] : null;
  if (k) f[k.fx] += k.per;
  const st = {
    hp: (1 + 0.03 * L) * (1 + 0.05 * (e.armor - 1)),
    dmg: (1 + 0.04 * L) * armDmg(w, plus) * (1 + 0.02 * (e.ring - 1)),
    spd: 1 + 0.015 * (e.boots - 1),
    cd: 1 - 0.01 * (e.boots - 1),
    magnet: 1 + 0.03 * (e.ring - 1),
  };
  st.hp *= 1 + f.hp; st.dmg *= 1 + f.dmg; st.spd *= 1 + f.spd; st.cd *= 1 - f.cd; st.magnet *= 1 + f.magnet; st.coin = 1 + f.coin;
  const v = w.perkVal * (1 + plus / MAX_PLUS);          // the weapon's perk grows with the upgrade
  if (w.perk === 'hp') st.hp *= 1 + v; else if (w.perk === 'spd') st.spd *= 1 + v / 2; else if (w.perk === 'cd') st.cd *= 1 - v; else if (w.perk === 'magnet') st.magnet *= 1 + 3 * v;
  return st;
}

// run curses: unknown / duplicate ids are dropped; the sim mods are the product of the picked curses, the coin bonus their sum
export const cleanCurses = (ids) => (Array.isArray(ids) ? [...new Set(ids)].filter((i) => CURSES.some((c) => c.id === i)).slice(0, MAX_CURSES) : []);
export const curseMods = (ids) => { const m = { hp: 1, dmg: 1, spd: 1, spawn: 1, php: 1, noHeal: false }, on = cleanCurses(ids); for (const c of CURSES) if (on.includes(c.id)) for (const [k, v] of Object.entries(c.mods)) { if (typeof v === 'boolean') m[k] = v; else m[k] *= v; } return m; };
export const curseBonus = (ids) => { const on = cleanCurses(ids); return CURSES.filter((c) => on.includes(c.id)).reduce((a, c) => a + c.bonus, 0); };

// the weekly mutator's sim mods merged into the run's curse mods (null = a plain run, as before)
export const mutatorOf = (id) => (typeof id === 'string' && MUTATORS.find((m) => m.id === id)) || null;
export function runMods(curses, mutator) {
  const mu = mutatorOf(mutator);
  const base = curses?.length ? curseMods(curses) : null;
  if (!mu) return base;
  const m = { pdmg: 1, ...(base || curseMods([])) };
  for (const [k, v] of Object.entries(mu.mods)) {
    if (typeof v === 'boolean') m[k] = m[k] || v;
    else if (k === 'kHeal') m[k] = v;                  // a set value (0 when absent), not a multiplier
    else m[k] = (m[k] ?? 1) * v;                       // pspd and the others: multipliers (1 when absent)
  }
  return m;
}

// what a finished run pays (rewardMul > 1 for players carried by stronger friends)
export function runReward({ timeSec, kills, coinsPicked, cleared, dungeonId, rewardMul = 1, curses = [], mutator = '' }) {
  const d = DUNGEON[dungeonId], half = cleared ? 1 : 0.5, xpMul = mutatorOf(mutator)?.xp ?? 1, coinMul = mutatorOf(mutator)?.coins ?? 1;
  const xp = Math.floor((timeSec * 0.4 + kills * 0.6 + (cleared ? 250 : 0)) * d.xp * rewardMul * half * xpMul);
  const coins = Math.floor((coinsPicked + kills * 0.1 + (cleared ? 60 : 0)) * d.xp * rewardMul * half * (1 + curseBonus(curses)) * coinMul);
  return { xp, coins };
}

export function addXp(c, xp) {
  c.xp += xp;
  while (c.level < MAX_LEVEL && c.xp >= xpNeed(c.level)) { c.xp -= xpNeed(c.level); c.level++; }
  if (c.level >= MAX_LEVEL) c.xp = 0;
}

export const unlocked = (profile, d) => d.mode === 'single' || d.mode === 'multi' ? DUNGEONS[d.mode].indexOf(d) < profile.progress[d.mode] : false;

// a class with `need` stays locked until its dungeon is open (cleared through to it) or the coin price is paid
export const classUnlocked = (profile, cls) => {
  const n = CLASS[cls]?.need;
  if (!n) return true;
  const i = DUNGEONS.single.findIndex((d) => d.id === n.dun);
  return (i >= 0 && profile.progress.single > i) || profile.coins >= n.coins;
};

// applies a finished run to the profile; returns the reward
export function applyRun(profile, charId, r) {
  const c = profile.chars.find((x) => x.id === charId);
  if (!c) return null;
  const d = DUNGEON[r.dungeonId], rew = runReward(r);
  rew.xp = Math.floor(rew.xp * (1 + talentFx(profile.talents).xp));   // the ascension xp node (1 when none)
  addXp(c, rew.xp);
  rew.coins = Math.floor(rew.coins * monCoinMul(profile));   // bestiary bonus (1 when no type is completed)
  profile.coins += rew.coins;
  if (r.cleared) {
    const i = DUNGEONS[d.mode].indexOf(d);
    if (i + 1 >= profile.progress[d.mode] && i + 1 < DUNGEONS[d.mode].length) profile.progress[d.mode] = i + 2;
    const t = Math.floor(r.timeSec);
    if (t > 0) { profile.best = profile.best || {}; if (!(profile.best[d.id] <= t)) profile.best[d.id] = t; }   // older guest saves have no best
  }
  return rew;
}

export function upgradeEquip(profile, charId, slot) {
  const c = profile.chars.find((x) => x.id === charId);
  if (!c || !SLOTS.includes(slot)) return 'bad';
  const lvl = c.equip[slot];
  if (lvl >= MAX_EQUIP) return 'max';
  const cost = upgradeCost(lvl);
  if (profile.coins < cost) return 'poor';
  profile.coins -= cost; c.equip[slot] = lvl + 1;
  return null;
}

export function createChar(profile, name, cls, id) {
  if (!validName(name)) return 'name';
  if (typeof cls !== 'string' || !Object.hasOwn(CLASS, cls)) return 'class';
  if (!classUnlocked(profile, cls)) return 'locked';
  if (profile.chars.length >= MAX_CHARS) return 'full';
  profile.chars.push(newChar(id, name.trim(), cls));
  return null;
}
// the daily seed: every player gets the same dungeon run on the same UTC day (the Rust server uses the same formula)
export const dayNumber = (ms = Date.now()) => Math.floor(ms / 86400000);
// the weekly mutator: Monday-based UTC weeks counted from 1970-01-05 (week 1), index = week % MUTATORS.length (the Rust server uses the same)
export const weekNumber = (day = dayNumber()) => Math.floor((day + 3) / 7);
export const weeklyMutator = (day = dayNumber()) => MUTATORS[weekNumber(day) % MUTATORS.length].id;
export function dailySeed(dun, day = dayNumber()) {
  let h = 2166136261;
  for (const c of dun) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return ((Math.imul(day, 1000003) + h) >>> 0) & 0x7fffffff;
}
