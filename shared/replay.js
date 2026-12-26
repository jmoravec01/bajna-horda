// Run replay (shared with the browser): the input log of a solo run (seed, dungeon, hero, mods, and the events keyed by sim tick) and the driver
// that feeds it back into a fresh Sim. The sim is deterministic, so the log is enough; a final state hash proves the replay
// matched the run. Nothing here touches the profile, XP or coins.
import { Sim } from './sim.js';
import { DT } from './data.js';
import { LAVA_EVERY, BREATH } from './terrain.js';

// the Sim arguments of a run; the log keeps the same values (a JSON copy taken before the sim sees the hero)
// practice: { stage } = a boss practice run (Sim.startPractice); the key is absent on every other run, so their logs keep their shape
export const runMeta = ({ seed, dun, char, mods, skin, comp, practice }) => JSON.parse(JSON.stringify({ v: 1, seed, dun, char, mods: mods || null, skin: skin || '', comp: comp || '', ...(practice ? { practice: { stage: practice.stage | 0 } } : {}) }));
export const makeSim = (meta) => {
  const sim = new Sim({ seed: meta.seed, dungeonId: meta.dun, players: [meta.char], mods: meta.mods });
  if (meta.practice) sim.startPractice(meta.practice.stage);
  return sim;
};

// FNV-1a (32 bit) over a canonical subset of the state. Only sim numbers go in, so the same run gives the same hash.
export function stateHash(sim) {
  const ps = sim.players.map((p) => [p.id, p.x, p.y, p.hp, p.maxHp, p.dead ? 1 : 0, p.inv, p.xp, p.level, p.kills, p.coins, p.dmgDone, p.dmgTaken, p.weapons.map((w) => [w.id, w.lvl, w.cd, w.ang])]);
  const es = sim.enemies.map((e) => [e.id, e.type, e.x, e.y, e.hp, e.dead ? 1 : 0]);
  const s = JSON.stringify([sim.tick, sim.over ? sim.over.time : null, ps, es, sim.objs.length, sim.picks.length, sim.ebul.length, sim.hazards.length]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// Records one run as it is played. dir(k, dx, dy): the move passed to setInput before the step from tick k
// (stored only on change). act(k, name, i): a level-up choice applied at tick k (name: choose | reroll | banish).
export class Recorder {
  constructor(meta) { this.meta = meta; this.ev = []; this.last = null; }
  dir(k, dx, dy) {
    const l = this.last;
    if (l && l[0] === dx && l[1] === dy) return;
    this.last = [dx, dy];
    this.ev.push([k, 'd', dx, dy]);
  }
  act(k, name, i) {
    const code = name === 'choose' ? 'c' : name === 'reroll' ? 'r' : 'b';
    this.ev.push(code === 'r' ? [k, 'r'] : [k, code, i]);
  }
  finish(sim) { return { ...this.meta, ticks: sim.tick, hash: stateHash(sim), ev: this.ev.map((e) => e.slice()) }; }
}

// Plays a log back. Call next() once per tick (it applies the events of the tick, then steps); false = the run is over.
// finish() applies the events after the last step too (a choice made after the death or the quit), then compares the hash.
export class Replayer {
  constructor(log) { this.log = log; this.sim = makeSim(log); this.i = 0; this.dx = 0; this.dy = 0; this.ok = null; }
  apply() {
    const ev = this.log.ev, t = this.sim.tick;
    while (this.i < ev.length && ev[this.i][0] <= t) {
      const e = ev[this.i++];
      if (e[1] === 'd') { this.dx = e[2]; this.dy = e[3]; }
      else if (e[1] === 'c') this.sim.choose(1, e[2]);
      else if (e[1] === 'r') this.sim.reroll(1);
      else this.sim.banish(1, e[2]);
    }
  }
  done() { return this.sim.over || this.sim.tick >= this.log.ticks; }
  next() {
    this.apply();
    if (this.done()) return false;
    this.sim.setInput(1, this.dx, this.dy);
    this.sim.step();
    return true;
  }
  // up to n ticks (the speed control: 4x runs four ticks per frame). Same events at the same ticks, so the hash does not depend on n.
  advance(n) { let k = 0; while (k < n && this.next()) k++; return k; }
  finish() { this.apply(); this.ok = stateHash(this.sim) === this.log.hash; return this.ok; }
}

// ---- the death highlight (client only; the sim is not touched) ----
// The 'watch last 5 s' view starts LAST_TICKS before the death: 5 s at DT (20 steps a second).
export const LAST_TICKS = Math.round(5 / DT);
const HZ_KINDS = ['lava', 'fire', 'poison', 'thicket', 'quake', 'bolt'];   // hazard flags that hurt (names: i18n src_*)
const SHOT = 300;   // [guess] a monster this near counts as the source when nothing else fits (bullets have no owner)

// The source of a hit, looked at just before a step: a hazard about to hit the hero, else the nearest monster in range, else
// the tide (a dungeon whose water hurts the heroes outside the shore). The sim keeps no killer, so this is a derivation.
export function hitSource(sim, p) {
  if (!sim.bossArena && p.lavAcc + DT >= sim.dun.terrain.after && sim.terr.pool(p.x, p.y)) return { hz: sim.dun.terrain.pool };   // the pool he stands in is about to hurt him
  const hot = sim.dun.terrain.dmg > 0;
  if (sim.bossArena && p.lavAcc + DT >= (hot ? LAVA_EVERY : BREATH) && sim.terr.deep(p.x, p.y)) return { hz: hot ? 'lava' : 'water' };   // Čert's lava, Vodník's water
  for (const h of sim.hazards) {
    if (!(h.dmg > 0) || (h.fuse || 0) > DT) continue;
    const d2 = (p.x - h.x) ** 2 + (p.y - h.y) ** 2;
    if (d2 < h.r * h.r && d2 >= (h.inner || 0) ** 2) return { hz: HZ_KINDS.find((k) => h[k]) || 'any' };
  }
  let best = null, bd = SHOT * SHOT;
  for (const e of sim.enemies) {
    if (e.dead) continue;
    const d2 = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (d2 < bd) { bd = d2; best = e; }
  }
  if (best) return { kid: best.kid, boss: !!best.boss, stage: sim.bossN };
  return sim.dun.mech === 'tide' ? { hz: 'water' } : null;
}

// Plays a log (fast, no drawing) to the hero's death. { tick, killer }: tick = the step that killed him (null if he did not die,
// e.g. a quit), killer = hitSource of the last step that lowered his hp (null = unknown).
export function deathOf(log) {
  const rp = new Replayer(log), sim = rp.sim, p = sim.players[0];
  let killer = null;
  for (;;) {
    rp.apply();
    if (rp.done()) return { tick: null, killer: null };
    const hp0 = p.hp, src = hitSource(sim, p);
    sim.setInput(1, rp.dx, rp.dy); sim.step();
    if (p.hp < hp0) killer = src;
    if (p.dead) return { tick: sim.tick, killer };
  }
}
