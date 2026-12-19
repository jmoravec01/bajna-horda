// Kill-streak banner (client only): a chain of kills where each kill is within STREAK_GAP_MS of the last.
// At the milestones the game shows a short line over the play field (game.js 'd' event). Pure logic: node can test it.
import { t } from './i18n.js';

export const STREAK_GAP_MS = 3000;
export const STREAK_MILESTONES = [5, 10, 20, 35, 50];

export const newStreak = () => ({ n: 0, at: -Infinity });

// one kill at time now (performance.now clock). Returns the milestone reached by this kill, else 0.
export function streakKill(s, now) {
  if (now - s.at > STREAK_GAP_MS) s.n = 0;
  s.n++;
  s.at = now;
  return STREAK_MILESTONES.includes(s.n) ? s.n : 0;
}

export const streakLine = (n) => t('streak_n').replace('{n}', n);
