// Weekly goals (3 per ISO-UTC week) and run counters. Pure functions shared by the browser (guests) and the Rust server (meta.rs mirrors them).
import { WEEKLY } from './data.js';
import { weekNumber, dayNumber } from './meta.js';

export const WEEK_GOALS = 3;

// the week's three goals: an LCG seeded from the week number picks 3 distinct entries of the pool (no sim RNG involved)
export function weekGoals(week) {
  let s = Math.imul(week ^ 0x5bd1e995, 0x9e3779b1) >>> 0;
  const pool = WEEKLY.slice(), out = [];
  for (let k = 0; k < WEEK_GOALS && pool.length; k++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    out.push(pool.splice((s >>> 8) % pool.length, 1)[0]);
  }
  return out;
}

// the start (ms) of the week after `week`: weekNumber(day) = floor((day + 3) / 7), so week w starts on day 7w - 3
export const weekEndMs = (week) => (7 * (week + 1) - 3) * 86400000;

export const freshWeekly = (week) => ({ w: week, prog: {}, got: [] });

// a saved value is kept only where it makes sense: known goal ids, whole progress clamped to the target, claimed ids unique
export function cleanWeekly(w) {
  const week = Number.isSafeInteger(w?.w) && w.w >= 0 ? w.w : -1;
  const out = freshWeekly(week);
  if (week < 0 || !w.prog || typeof w.prog !== 'object') return out;
  for (const g of WEEKLY) {
    if (!Object.hasOwn(w.prog, g.id)) continue;
    const n = Math.floor(Number(w.prog[g.id]));
    if (Number.isFinite(n) && n > 0) out.prog[g.id] = Math.min(g.target, n);
  }
  if (Array.isArray(w.got)) out.got = [...new Set(w.got.filter((id) => typeof id === 'string' && Object.hasOwn(out.prog, id) && out.prog[id] >= goalById(id).target))];
  return out;
}
const goalById = (id) => WEEKLY.find((g) => g.id === id);

// the stored week is replaced when the week has changed (unclaimed goals of the old week lapse)
export function weeklyFix(profile, day = dayNumber()) {
  const week = weekNumber(day);
  if (profile.weekly?.w !== week) profile.weekly = freshWeekly(week);
  return profile.weekly;
}

// the run counters: runs, co-op runs, evolved weapons, best endless seconds (the Rust server keeps the same four)
export function recordRun(profile, info) {
  const s = (profile.stats ??= { runs: 0, coop: 0, evos: 0, endless: 0 });
  s.runs = (s.runs || 0) + 1;
  if (info.coop) s.coop = (s.coop || 0) + 1;
  s.evos = (s.evos || 0) + (info.evo || 0);
  s.endless = Math.max(s.endless || 0, Math.floor(info.endless || 0));
}

const kindCount = (kinds = {}, boss) => Object.keys(kinds).filter((k) => k.startsWith('b:') === boss && kinds[k] > 0).length;

// progress from one finished run (info: { cleared, dun, timeSec, kills, coins, level, kinds, coop, evo, endless }); the coins are the paid reward
export function weeklyRun(profile, info, day = dayNumber()) {
  const w = weeklyFix(profile, day), goals = weekGoals(w.w);
  const bosses = kindCount(info.kinds, true), types = kindCount(info.kinds, false);
  for (const g of goals) {
    if ((w.prog[g.id] || 0) >= g.target) continue;
    const cur = w.prog[g.id] || 0;
    let next = cur;
    switch (g.kind) {
      case 'kills': next = cur + (info.kills || 0); break;
      case 'clears': next = cur + (info.cleared ? 1 : 0); break;
      case 'clear': next = cur + (info.cleared && info.dun === g.dun ? 1 : 0); break;
      case 'fast': next = cur + (info.cleared && Math.floor(info.timeSec) <= g.sec ? 1 : 0); break;
      case 'level': next = Math.max(cur, info.level || 0); break;
      case 'coins': next = cur + (info.coins || 0); break;
      case 'bosses': next = cur + bosses; break;
      case 'coop': next = cur + (info.coop ? 1 : 0); break;
      case 'coopclear': next = cur + (info.coop && info.cleared ? 1 : 0); break;
      case 'runs': next = cur + 1; break;
      case 'types': next = Math.max(cur, types); break;
    }
    if (next > cur) w.prog[g.id] = Math.min(g.target, next);
  }
  return w;
}

// claims one goal of this week: 'bad' (not one of this week's goals), 'claimed', 'locked' (target not reached) or null (paid)
export function weeklyClaim(profile, id, day = dayNumber()) {
  const w = weeklyFix(profile, day);
  const g = weekGoals(w.w).find((x) => x.id === id);
  if (!g) return 'bad';
  if (w.got.includes(id)) return 'claimed';
  if ((w.prog[id] || 0) < g.target) return 'locked';
  w.got.push(id); profile.coins += g.coins; return null;
}
