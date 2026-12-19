// Weapon cooldown readout for the HUD ('Show cooldowns' setting). Client only: the sim is not touched.
// The snapshot carries no weapon timers, so the readout is built from the sim's own 'a' event (a weapon
// fired: [a, x, y, pid, wix]) and the time base of the snapshot (`k`, sim ticks, exact).
// Length of a cooldown = the weapon's stat cd x the passive/relic part of the sim's cdMul. The hero/talent/
// companion part (p.st.cd) is not in the snapshot, so a shot that came at ready teaches the real gap.
// Pure logic: node can test it.
// the sim helpers are handed in by the game (game.js): an import of ../../shared from here works in node but 404s under the /horde/ prefix
export const dep = {};

// the cooldown in seconds from the weapon stats, the spech passive and the quick relic (the parts the snapshot has)
export function cdFormula(id, lvl, ps = {}, rl = []) {
  const base = dep.weaponStats(id, lvl).cd;
  const mul = Math.max(0.4, (1 - 0.06 * (Number(ps?.spech) || 0)) * (Array.isArray(rl) && rl.includes('quick') ? 0.92 : 1));
  return base * mul;
}

// per-run memory of when each weapon last fired (sim ticks) and the gap learned from shots at ready
export class CdTracker {
  constructor() { this.last = new Map(); this.learn = new Map(); }
  // a fire of weapon `wix` at sim tick `tick`; `formula` = cdFormula in seconds for that weapon now
  fired(wix, tick, formula) {
    const prev = this.last.get(wix);
    if (prev !== undefined && tick <= prev) return;       // the same or an older tick: already counted
    if (prev !== undefined) {
      const gap = (tick - prev) * dep.DT;
      // the gap is the real cooldown only when the shot came at ready: not later than the estimate, not absurdly short
      if (gap <= formula * 1.02 + dep.DT && gap >= formula * 0.3) this.learn.set(wix, gap);
    }
    this.last.set(wix, tick);
  }
  // the cooldown in seconds to use now: a learned gap when there is one, else the formula
  length(wix, formula) { return this.learn.get(wix) ?? formula; }
  // seconds left at sim tick `tick`; 0 when ready or never fired
  remaining(wix, tick, formula) {
    const prev = this.last.get(wix);
    if (prev === undefined) return 0;
    const left = this.length(wix, formula) - (tick - prev) * dep.DT;
    return left > 0 ? left : 0;
  }
}

// the text and the fraction of the ring for one weapon: '' and 0 when ready, else seconds (one decimal under 10 s)
export function cdLabel(sec) {
  if (!(sec > 0)) return '';
  return sec < 10 ? sec.toFixed(1) : String(Math.ceil(sec));
}
