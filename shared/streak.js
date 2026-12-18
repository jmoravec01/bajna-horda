// Daily login streak: one chest per UTC day, a small coin reward that grows with the streak (capped at day 7). Pure functions shared by the browser (guests) and the Rust server (meta.rs mirrors them).
import { dayNumber } from './meta.js';

export const STREAK_CAP = 7;                                   // the reward stops growing after this many days in a row
export const streakReward = (n) => 10 + 5 * (Math.min(Math.max(n, 1), STREAK_CAP) - 1);   // 10, 15 .. 40 coins

export const freshStreak = () => ({ last: -1, n: 0 });

// a saved value is kept only where it makes sense: a whole day number and a streak length that needs one
export function cleanStreak(s) {
  const last = Number.isSafeInteger(s?.last) && s.last >= 0 ? s.last : -1;
  const n = last >= 0 && Number.isSafeInteger(s?.n) && s.n > 0 ? s.n : 0;
  return last >= 0 ? { last, n } : freshStreak();
}

// the streak as shown today: a missed day (last claim older than yesterday) shows 0 until the next claim
export const streakNow = (s, day = dayNumber()) => (s.n > 0 && s.last >= day - 1 ? s.n : 0);

// what today's claim would give: the streak length and the coins (null when today is already claimed)
export function streakPreview(s, day = dayNumber()) {
  if (s.last >= day) return null;
  const n = s.last === day - 1 ? s.n + 1 : 1;
  return { n, coins: streakReward(n) };
}

// claims today's chest: null after paying the coins, or 'claimed' when today's chest is already open
export function streakClaim(profile, day = dayNumber()) {
  const s = (profile.streak = cleanStreak(profile.streak));
  const pv = streakPreview(s, day);
  if (!pv) return 'claimed';
  profile.coins += pv.coins;
  profile.streak = { last: day, n: pv.n };
  return null;
}
