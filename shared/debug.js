// Debug panel logic (pure, no DOM): who may open it and what its buttons do to a local solo Sim.
// Client only. Nothing here runs on the server, in co-op rooms, in replays or in a logged-in solo run via the server.
import { playerLevelNeed as lvlNeed } from './sim.js';
import { WEAPONS, MAX_ITEM_LVL } from './data.js';

// the gate: ?debug=1 in the page URL, and the run is the local solo one (the caller passes local = guest or offline, single = not co-op, not a replay)
export const debugAllowed = (search, { local = false, single = false, replay = false } = {}) =>
  new URLSearchParams(search || '').get('debug') === '1' && local && single && !replay;

// spawn one monster of the dungeon's roster slot idx (0..roster.length-1) next to a living hero; false when nothing was spawned
export function spawnEnemy(sim, idx) {
  const alive = sim.players.filter((p) => !p.dead);
  const n = sim.dun.roster.length;
  if (!alive.length || !Number.isInteger(idx) || idx < 0 || idx >= n) return false;
  sim.spawn(alive, idx, false);
  return true;
}

// raise a hero to level `to` (1..100) at once: the level-up offers of every level in between are queued as usual
export function setLevel(sim, pid, to) {
  const p = sim.players[pid - 1], target = Math.min(100, Math.max(1, Math.floor(to)));
  if (!p || target <= p.level) return false;
  let need = -p.xp;
  for (let l = p.level; l < target; l++) need += lvlNeed(l);
  const mult = (p.cl.xp || 1) * (1 + 0.1 * sim.pl(p, 'moudrost')) * (sim.rel(p, 'scholar') ? 1.1 : 1);
  sim.addXp(p, need / mult + 1);   // +1: a rounding margin, the leftover xp is a point or two
  return true;
}

// give a weapon: a new one at level 1, or one level up for a weapon already owned (the main-hand attacks are not offered)
export function giveWeapon(sim, pid, weaponId) {
  const p = sim.players[pid - 1], def = WEAPONS.find((w) => w.id === weaponId);
  if (!p || !def || def.held) return false;
  const w = p.weapons.find((x) => x.id === weaponId);
  if (w) { if (w.lvl >= MAX_ITEM_LVL) return false; w.lvl++; }
  else p.weapons.push({ id: weaponId, lvl: 1, cd: 0.3, ang: 0 });
  return true;
}

// freeze: the sim does not advance while frozen; a step request advances exactly one tick. Returns the accumulator for this frame.
export function frozenAcc(frozen, stepReq, DT) {
  if (!frozen) return null;
  return stepReq ? DT : 0;
}
