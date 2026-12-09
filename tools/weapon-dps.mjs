// Main-hand weapon balance. Damage dealt in 60 s against three kinds of target:
//   swarm = a normal run (standing/walking, 4 seeds), big = 3 elites kept next to the hero, boss = one stage boss.
// usage: node tools/weapon-dps.mjs [iterations]   iterations > 0: rescales h_* dmg in memory so the three-way mean evens out, prints new values
import { Sim } from '../shared/sim.js';
import { ARM_TYPES, WEAPON } from '../shared/data.js';
import { newChar } from '../shared/meta.js';
const mk = (t, seed, dun) => { const c = { ...newChar(1, 't', 'bohatyr'), level: 1, held: t + '1', arms: { [t + '1']: 0 } }; const s = new Sim({ seed, dungeonId: dun, players: [c] }); s.players[0].weapons = [s.players[0].weapons[1]]; return s; };
const run = (s, step) => { const p = s.players[0]; for (let i = 0; i < 20 * 60 && !s.over; i++) { step(s, p, i); p.hp = p.maxHp; s.step(); } return p.dmgDone; };
const swarm = (t) => [['s1', 1, 0], ['s1', 2, 1], ['s2', 3, 0], ['s3', 4, 1]].reduce((a, [d, sd, w]) => a + run(mk(t, sd, d), (s, p, i) => { const a2 = i / 40; s.setInput(1, w ? Math.cos(a2) : 0, w ? Math.sin(a2) : 0); }), 0) / 4;
const keep = (s, p, idx, n) => { const alive = s.enemies.filter((e) => !e.dead && e.type === idx); for (let k = alive.length; k < n; k++) { const m = s.spawn([p], idx, true); const a = k * 2.1; m.x = p.x + Math.cos(a) * 22; m.y = p.y + Math.sin(a) * 22; } for (const e of s.enemies) if (e.type !== idx) e.dead = true; };
const big = (t) => run(mk(t, 5, 's1'), (s, p) => keep(s, p, 5, 3));
const boss = (t) => run(mk(t, 6, 's1'), (s, p, i) => { keep(s, p, 6, 1); for (const e of s.enemies) if (e.boss) { e.hp = e.maxHp = 1e9; if (i % 20 === 0) { e.x = p.x + 20; e.y = p.y; } } });
const types = Object.keys(ARM_TYPES);
const measure = (t) => [swarm(t), big(t), boss(t)];
const iters = Number(process.argv[2] || 0);
for (let it = 0; it <= iters; it++) {
  const m = Object.fromEntries(types.map((t) => [t, measure(t)]));
  const col = (i) => types.reduce((a, t) => a + m[t][i], 0) / types.length;
  const avg = [col(0), col(1), col(2)];
  const mean = Object.fromEntries(types.map((t) => [t, (m[t][0] / avg[0] + m[t][1] / avg[1] + m[t][2] / avg[2]) / 3]));   // each target kind counts equally
  const vals = Object.values(mean);
  console.log(`iter ${it}: spread of the 3-way mean max/min ${(Math.max(...vals) / Math.min(...vals)).toFixed(2)}`);
  if (it === iters) {
    for (const t of types) { const r = m[t].map((x, i) => x / avg[i]); console.log(`${t.padEnd(8)} swarm ${r[0].toFixed(2)} big ${r[1].toFixed(2)} boss ${r[2].toFixed(2)} | mean ${mean[t].toFixed(2)} | vs ${WEAPON['h_' + t].vs}`); }
    break;
  }
  for (const t of types) { const w = WEAPON['h_' + t]; w.dmg = +(w.dmg / Math.pow(mean[t], 0.7)).toFixed(2); }
}
if (iters) console.log(JSON.stringify(Object.fromEntries(types.map((t) => [t, WEAPON['h_' + t].dmg]))));
