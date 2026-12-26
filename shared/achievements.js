// Bestiary kill counters and achievements. Pure functions shared by the browser (guests) and the Rust server (accounts, meta.rs).
import { ACHIEVEMENTS, ARCH, CLASS, DUNGEONS, MAX_RELICS, SEEN_KEYS, TERRA_KEYS } from './data.js';
import { classUnlocked } from './meta.js';

const BOSS_KEYS = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => 'b:' + d.id);

// bestiary reward: a monster type killed MON_GOAL times is completed; each completed type adds MON_STEP to coins, up to MON_CAP types (+10 %). Rust mirrors these in meta.rs.
export const MON_GOAL = 100, MON_STEP = 0.01, MON_CAP = 10;
export const monDone = (kills, k) => (kills[k] || 0) >= MON_GOAL;
export const monTypes = (kills = {}) => Object.keys(ARCH).filter((k) => monDone(kills, k)).length;
export const monCoinMul = (profile) => 1 + MON_STEP * Math.min(MON_CAP, monTypes(profile.kills));

// the run's kinds ({ archetype or 'b:<dungeon>': n }) add to the account's counters
export function recordKills(profile, kinds = {}) {
  profile.kills ??= {};
  for (const [k, n] of Object.entries(kinds)) profile.kills[k] = (profile.kills[k] || 0) + n;
}

// the numbers each achievement's `need` is checked against; `evo` is the run that just ended (0 when it had no evolved weapon)
export function achStats(profile, evo = 0) {
  const kills = profile.kills || {}, bosses = BOSS_KEYS.filter((k) => kills[k] > 0).length;
  const talents = Object.values(profile.talents || {}).some((l) => l > 0);
  const seen = new Set(profile.stats?.seen || []);
  return {
    ...Object.fromEntries(SEEN_KEYS.map((k) => [k, seen.has(k) ? 1 : 0])),
    terra: TERRA_KEYS.filter((k) => seen.has(k)).length, survived: SEEN_KEYS.filter((k) => k.startsWith('sv_') && seen.has(k)).length,
    kills: Object.values(kills).reduce((a, b) => a + b, 0), bosses, boss_all: bosses === BOSS_KEYS.length ? 1 : 0,
    clears: Object.keys(profile.best || {}).length, level: Math.max(0, ...(profile.chars || []).map((c) => c.level)),
    evo: evo > 0 ? 1 : 0, talent: talents ? 1 : 0, companion: profile.companion ? 1 : 0,
    types: monTypes(kills), biome: DUNGEONS.single.some((d) => d.roster.every((r) => monDone(kills, r[0]))) ? 1 : 0,
    runs: profile.stats?.runs || 0, coop: profile.stats?.coop || 0, evos: profile.stats?.evos || 0, endless: profile.stats?.endless || 0,
    classes: Object.keys(CLASS).filter((c) => classUnlocked(profile, c)).length,
    relics: (profile.stats?.relics || []).length, relic3: profile.stats?.relic3 || 0, relic3clear: profile.stats?.relic3clear || 0,
  };
}

// relic counters after one finished run (Rust meta.rs record_relics mirrors this): the relics the hero ended with are found;
// wearing MAX_RELICS at the end is a relic3 run, and a clear while wearing them is relic3clear
export function recordRelics(profile, worn = [], cleared = false) {
  const s = (profile.stats ??= { runs: 0, coop: 0, evos: 0, endless: 0 });
  s.relics ??= [];
  for (const id of worn) if (!s.relics.includes(id)) s.relics.push(id);
  if (worn.length >= MAX_RELICS) { s.relic3 = (s.relic3 || 0) + 1; if (cleared) s.relic3clear = (s.relic3clear || 0) + 1; }
}

// the marks a finished run gave the hero (SEEN_KEYS; Rust meta.rs record_seen mirrors this): the account keeps each once
export function recordSeen(profile, marks = []) {
  if (!marks.length) return;
  const s = (profile.stats ??= { runs: 0, coop: 0, evos: 0, endless: 0 });
  s.seen ??= [];
  for (const k of marks) if (SEEN_KEYS.includes(k) && !s.seen.includes(k)) s.seen.push(k);
}

// grants every achievement the account now meets and was not granted yet; returns the ids granted now (coins are credited)
export function checkAchievements(profile, evo = 0) {
  profile.ach ??= [];
  const st = achStats(profile, evo), got = [];
  for (const a of ACHIEVEMENTS) {
    if (profile.ach.includes(a.id) || !Object.entries(a.need).every(([k, n]) => st[k] >= n)) continue;
    profile.ach.push(a.id); profile.coins += a.coins; got.push(a.id);
  }
  return got;
}
