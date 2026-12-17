// Elite-level balance metric: for each single dungeon, the bot plays with 4 classes and records every elite fight:
// time-to-kill (s from its spawn to its death; null if the run ended first), damage the heroes took while it lived,
// and hero deaths while it lived. Output: JSON lines on stdout (raw), or a markdown table with `--table` (reads a JSONL file).
// Usage: node tools/elite-metric.js [seeds=3] > raw.jsonl     node tools/elite-metric.js --table raw.jsonl
// Overlapping elites (an elite alive when the next one spawns) share the damage and deaths of their overlap; the bot
// runs have at most two elites (2:00 and 4:00), so the overlap is rare and noted in the report.
import { readFileSync } from 'node:fs';
import { Sim } from '../shared/sim.js';
import { DT, CLASSES, DUNGEONS } from '../shared/data.js';
import { botStep, geared } from './bot.js';

// the level each single dungeon is played at: s1..s3 as balance.js, s4..s7 [guess] (no project scenario), s8..s24 at 100
const LEVEL = { s1: 1, s2: 8, s3: 18, s4: 28, s5: 40, s6: 50, s7: 60 };
const CLS_IDX = [0, 3, 6, 9];         // krakonos, cert, hastrman, rarasek (the same 4 as balance-elites sweep A)
const MAX_SEC = 900;

export function eliteFights(dunId, clsId, seed, lvl) {
  const chars = [geared(clsId, lvl, 1)];
  const sim = new Sim({ seed, dungeonId: dunId, players: chars });
  const tracked = new Map();           // elite object -> record
  const prevDead = new Map();
  let deaths = 0;
  const dmg = () => sim.players.reduce((a, p) => a + p.dmgTaken, 0);
  const finish = (r, e) => { r.dmg = dmg() - r.d0; r.deaths = deaths - r.x0; if (e) { r.killed = true; r.ttk = sim.tick * DT - r.t0; } };
  while (!sim.over && !sim.won && sim.tick * DT < MAX_SEC) {
    for (const p of sim.players) botStep(sim, p);
    sim.step();
    for (const e of sim.enemies) {
      if (e.elite && !tracked.has(e)) tracked.set(e, { t0: sim.tick * DT, d0: dmg(), x0: deaths, em: e.em, killed: false, ttk: null, dmg: 0, deaths: 0, done: false });
    }
    for (const p of sim.players) { if (p.dead && !prevDead.get(p)) deaths++; prevDead.set(p, p.dead); }
    for (const [e, r] of tracked) if (!r.done && e.dead) { r.done = true; finish(r, true); }
  }
  if (sim.won && !sim.over) sim.finish(true);
  const out = [];
  for (const [e, r] of tracked) {
    if (!r.done) finish(r, false);
    out.push({ dun: dunId, cls: clsId, seed, lvl, em: r.em, killed: r.killed, ttk: r.ttk === null ? null : Math.round(r.ttk * 10) / 10, dmg: Math.round(r.dmg * 10) / 10, deaths: r.deaths });
  }
  return out;
}

const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (x, d = 1) => (x === null || x === undefined || Number.isNaN(x) ? '-' : Math.round(x * 10 ** d) / 10 ** d);

// markdown table per dungeon, plus outlier flags: median ttk > 2x the median over all killed fights of all dungeons,
// or death share (deaths per fight) > 2x the median over dungeons (falls back to the mean when the median is 0)
export function table(rows) {
  const byDun = {};
  for (const r of rows) (byDun[r.dun] ||= []).push(r);
  const ids = Object.keys(byDun).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const stats = ids.map((id) => {
    const rs = byDun[id], k = rs.filter((r) => r.killed);
    return { id, n: rs.length, em: rs[0].em, kills: k.length, kill: k.length / rs.length, ttk: med(k.map((r) => r.ttk)), dmg: med(rs.map((r) => r.dmg)), dmgMean: rs.reduce((a, r) => a + r.dmg, 0) / rs.length, deathShare: rs.reduce((a, r) => a + r.deaths, 0) / rs.length, deathFights: rs.filter((r) => r.deaths > 0).length / rs.length };
  });
  const ttkRef = med(rows.filter((r) => r.killed).map((r) => r.ttk));
  const dsRef = med(stats.filter((s) => s.n >= 8).map((s) => s.deathShare)) || 0;
  let md = '| dungeon | elite | fights | killed | ttk median (s) | dmg taken median | deaths per fight | fights with death | flag |\n|---|---|---|---|---|---|---|---|---|\n';
  for (const s of stats) {
    // a flag needs 8 fights, and the ttk flag needs 5 kills (the median of fewer is noise)
    const flags = [];
    if (s.n < 8) flags.push('low n');
    else {
      if (s.kills >= 5 && ttkRef && s.ttk > 2 * ttkRef) flags.push(`ttk ${round(s.ttk / ttkRef, 1)}x`);
      if (s.deathShare > 2 * dsRef) flags.push(`deaths ${round(s.deathShare / dsRef, 1)}x`);
    }
    md += `| ${s.id} | ${s.em} | ${s.n} | ${round(s.kill * 100, 0)} % | ${round(s.ttk)} | ${round(s.dmg)} | ${round(s.deathShare, 2)} | ${round(s.deathFights * 100, 0)} % | ${flags.join(', ') || '-'} |\n`;
  }
  md += `\nReferences: median ttk over all killed fights ${round(ttkRef)} s; median deaths per fight over dungeons ${round(dsRef, 2)}.\n`;
  return { md, stats, ttkRef, dsRef };
}

if (process.argv[1] && process.argv[1].endsWith('elite-metric.js')) {
  if (process.argv[2] === '--table') {
    const rows = readFileSync(process.argv[3], 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    process.stdout.write(table(rows).md);
  } else {
    const seeds = Number(process.argv[2] || 3);
    const dunIds = DUNGEONS.single.map((d) => d.id);
    for (const dun of dunIds) {
      const lvl = LEVEL[dun] || 100;
      for (const ci of CLS_IDX) for (let s = 1; s <= seeds; s++) {
        for (const r of eliteFights(dun, CLASSES[ci].id, s, lvl)) process.stdout.write(JSON.stringify(r) + '\n');
      }
    }
  }
}
