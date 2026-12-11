// Auto help (co-op): a player below 25 % HP sends the 'Help!' ping (mark k 1) through the existing channel, at most once per 10 s.
// The server keeps its own limit of one mark per 2 s per player, so a burst never reaches the team.
export const HELP_HP = 0.25, HELP_GAP_MS = 10000;

// hp/maxHp/dead are the snapshot row fields; lastAt is the time of my last auto ping (null = never)
export function helpDue(hp, maxHp, dead, lastAt, now) {
  if (dead || !(maxHp > 0) || hp / maxHp >= HELP_HP) return false;
  return lastAt == null || now - lastAt >= HELP_GAP_MS;
}
