// Boss phases: at half hp a stage boss fires its moves faster and a burst ring joins them, once, with a 'P' event for the client.
// The scripted scene at the end is pinned in server-rs/src/sim.rs (`the_same_boss_phase_checksum_as_the_js_sim`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { DUNGEONS, BOSS_PHASE } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same hero as the pinned scenes elsewhere
const hero = (sim) => sim.players[0];
const bossOf = (sim) => sim.enemies.find((e) => e.boss && !e.dead);
const ids = (d, stage) => (d.boss.moves[stage] || []).map(([id]) => id);

const MOD = 1000000007;
function fold(h, s) {
  const push = (v) => { h = (h * 31 + v) % MOD; };
  const R = (v) => Math.round(v * 100);
  const num = (v) => (typeof v === 'number' ? R(v) : v);
  const flat = (a) => { for (const x of a) { if (Array.isArray(x)) flat(x); else if (typeof x === 'string') { for (const c of x) push(c.codePointAt(0)); } else if (typeof x === 'boolean') push(x ? 1 : 0); else push(num(x)); } };
  push(num(s.k)); push(num(s.T));
  for (const k of ['p', 'e', 'o', 'b', 'g', 'hz']) flat(s[k]);
  for (const v of s.v) flat([v]);
  for (const k of ['xp', 'need', 'level', 'coins', 'kills', 'spd', 'pend']) push(num(s.me[k]));
  push(s.me.dead ? 1 : 0); push(num(s.me.boss)); flat(s.me.w);
  for (const k of ['pl', 'gt', 'mk', 'tr', 'wd', 'ar']) { if (s[k] === undefined) push(0); else { push(1); flat([s[k]]); } }
  return h;
}

// the scripted scene: s1, the hero standing still; the first boss (1:00) is set to 40 % hp at 65 s. Snapshots every 2 s from 64 s.
function phaseChecksum() {
  let h = 0;
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  for (let i = 1; i <= 20 * 75; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    if (i === 1300) { const b = bossOf(sim); if (b) b.hp = b.maxHp * 0.4; }
    if (i >= 1280 && i % 40 === 0) h = fold(h, sim.snapshot(1));
  }
  return h;
}
const PHASE_CHECKSUM = 872052010;   // pinned below; the same number as the Rust test the_same_boss_phase_checksum_as_the_js_sim

test('a boss at half hp switches to phase 2 once: faster moves, the burst ring added, a P event', () => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [scene()] });
  for (let i = 1; i <= 20 * 61; i++) { hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); }
  const b = bossOf(sim);
  assert.ok(b, 'the first boss is up at 1:00');
  assert.equal(b.ph2, false, 'phase 1 at full hp');
  const before = b.mlist.map(([id, m]) => [id, m.cd]);
  b.hp = b.maxHp * (BOSS_PHASE.at + 0.01);                     // just above the line: no switch
  sim.setInput(1, 0, 0); hero(sim).hp = hero(sim).maxHp; sim.step();
  assert.equal(b.ph2, false, 'above half hp: still phase 1');
  b.hp = b.maxHp * (BOSS_PHASE.at - 0.01);                     // just below: switch
  let p = 0;
  for (let i = 0; i < 20 * 3; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    p += sim.snapshot(1).v.filter((v) => v[0] === 'P').length;
  }
  assert.equal(b.ph2, true, 'phase 2 after the switch');
  assert.equal(p, 1, 'one P event for the switch');
  assert.equal(b.mlist.length, before.length + 1, 'the burst ring joins the moves');
  assert.equal(b.mlist.at(-1)[0], BOSS_PHASE.burst[0]);
  b.mlist.slice(0, before.length).forEach(([, m], i) => assert.equal(m.cd, before[i][1] * BOSS_PHASE.cd, 'cd x0.75'));
});

test('the four bosses that reuse another boss design have a distinct attack (the signature move the twin lacks)', () => {
  const ALL = [...DUNGEONS.single, ...DUNGEONS.multi];
  const get = (id) => ALL.find((d) => d.id === id);
  for (const [id, twin, sig] of [['s20', 's11', 'mirror'], ['m1', 's17', 'sink'], ['m4', 's19', 'mirror'], ['r1', 's18', 'spiral']]) {
    const d = get(id), t = get(twin);
    assert.equal(d.boss.designs.join(), t.boss.designs.join(), `${id} reuses the design of ${twin}`);
    const mine = [0, 1, 2].flatMap((s) => ids(d, s)), theirs = [0, 1, 2].flatMap((s) => ids(t, s));
    assert.ok(mine.includes(sig), `${id} has its signature ${sig}`);
    assert.ok(!theirs.includes(sig), `${twin} has no ${sig}`);
  }
});

test('the boss phase scene: the same snapshots as the Rust sim (checksum pinned)', () => {
  assert.equal(phaseChecksum(), PHASE_CHECKSUM);
});
