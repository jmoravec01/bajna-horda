// Main-hand weapon balance: damage dealt per type in standing and walking scenarios.
// usage: node tools/weapon-dps.mjs [iterations]  (>0 iterations: rescales h_* dmg in memory and prints the new values)
import { Sim } from '../shared/sim.js';
import { ARM_TYPES, WEAPON } from '../shared/data.js';
import { newChar } from '../shared/meta.js';
const SCEN = [['s1', 1, false], ['s1', 2, true], ['s2', 3, false], ['s3', 4, true]];
const measure = (t) => {
  let tot = 0;
  for (const [dun, seed, walk] of SCEN) {
    const c = { ...newChar(1, 't', 'bohatyr'), level: 1, held: t + '1', arms: { [t + '1']: 0 } };
    const s = new Sim({ seed, dungeonId: dun, players: [c] }); const p = s.players[0];
    p.weapons = [p.weapons[1]];
    for (let i = 0; i < 20 * 60; i++) { const a = i / 40; s.setInput(1, walk ? Math.cos(a) : 0, walk ? Math.sin(a) : 0); p.hp = p.maxHp; s.step(); }
    tot += p.dmgDone;
  }
  return tot / SCEN.length;
};
// target relative to the average: slow heavy hitters a little above, tiny-reach daggers a little below
const ROLE = { hammer: 1.1, axe: 1.08, pick: 1.05, dagger: 0.95, flail: 0.95, gusle: 0.95 };
const types = Object.keys(ARM_TYPES);
const iters = Number(process.argv[2] || 0);
for (let it = 0; it <= iters; it++) {
  const m = Object.fromEntries(types.map((t) => [t, measure(t)]));
  const avg = types.reduce((a, t) => a + m[t], 0) / types.length;
  const rel = types.map((t) => [t, m[t] / avg / (ROLE[t] || 1)]);
  const spread = Math.max(...rel.map((x) => x[1])) / Math.min(...rel.map((x) => x[1]));
  console.log(`iter ${it}: avg ${Math.round(avg)} spread max/min ${spread.toFixed(2)}`);
  if (it === iters) { console.log(types.map((t) => `${t} ${Math.round(m[t])} (${(m[t] / avg).toFixed(2)})`).join('\n')); break; }
  for (const [t, r] of rel) { const w = WEAPON['h_' + t]; w.dmg = Math.max(1, +(w.dmg / Math.pow(r, 0.9)).toFixed(2)); }
}
if (iters) console.log(JSON.stringify(Object.fromEntries(types.map((t) => [t, WEAPON['h_' + t].dmg]))));
