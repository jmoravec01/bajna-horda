import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { dsin, dcos, datan2, dpow } from '../shared/det.js';

// Parity regression for the JS/Rust drift. The cause was the math, not the RNG: V8's Math.sin/cos/atan2/pow and Rust's (glibc)
// differ by one ulp for some inputs. The first spawn of seed 7 (tick 148) already carried a one-ulp gap, which grew through the
// separation and the edge tests into a visible drift a few seconds after an elite or mini-boss death. shared/det.js and
// server-rs/src/det.rs run the same plain-arithmetic functions, so the bits pinned below are the same in both sims.

const bits = (x) => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x); return d.getBigUint64(0).toString(16).padStart(16, '0'); };
const T = [0.1, 1.0, 2.5, -3.7, 100.25, 0, 6.283, 1e-9, 12345.678, -0.75];
const P = [[0, 0], [1, 1], [-1, 0], [0, -1], [-3, 4], [0.3, -2.1], [5, 1e-6], [-0.0, -1]];   // [y, x]
const Q = [[0.95, 7], [1.7, 0.5], [3.3, 1.15], [0.5, 0.25], [2.2, -3], [7, 1.25], [1.7, 0.25], [40, 1.4]];   // [x, y]

test('det: the trig and pow functions are close to Math.* and give the pinned bits (the Rust twin pins the same)', () => {
  for (const x of T) { assert.ok(Math.abs(dsin(x) - Math.sin(x)) < 1e-12, `sin ${x}`); assert.ok(Math.abs(dcos(x) - Math.cos(x)) < 1e-12, `cos ${x}`); }
  for (const [y, x] of P) assert.ok(Math.abs(datan2(y, x) - Math.atan2(y, x)) < 1e-12, `atan2 ${y} ${x}`);
  for (const [x, y] of Q) assert.ok(Math.abs(dpow(x, y) / Math.pow(x, y) - 1) < 1e-12, `pow ${x} ${y}`);
  assert.deepEqual(T.map((x) => bits(dsin(x))), ['3fb98eaecb8bcb2c', '3feaed548f090cee', '3fe326af0dcfcab0', '3fe0f46aec2e1b41', 'bfd1bf00980dc35d', '0000000000000000', 'bf2849e08aff9bed', '3e112e0be826d695', 'bfe687d5890974a5', 'bfe5cffc16bf8f0e']);
  assert.deepEqual(T.map((x) => bits(dcos(x))), ['3fefd712f9a817c0', '3fe14a280fb5068c', 'bfe9a2f7ef858b7d', 'bfeb23a2ad7dd937', '3feebec72ba6b0ec', '3ff0000000000000', '3feffffff6c8424f', '3ff0000000000000', '3fe6b94c3bbe24b8', '3fe769fec655211f']);
  assert.deepEqual(P.map(([y, x]) => bits(datan2(y, x))), ['0000000000000000', '3fe921fb54442d18', 'bff921fb54442d18', '400921fb54442d18', 'bfe4978fa3269ee1', '4007ff6067fcc98a', '3ff921fb1e9447e3', 'c00921fb54442d18']);
  assert.deepEqual(Q.map(([x, y]) => bits(dpow(x, y))), ['3fe658c775099758', '3ff4dc87d61451da', '400f93e6a4282dc8', '3feae89f995ad3ae', '3fb80ac5565befd6', '4026c5a6806d0cb2', '3ff2450d41a4f50e', '4065de03899d7652']);
});

// the same fold as test/relics.test.js (the Rust twin is fp_snapshot)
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

// the relic scene run past the old drift point: s1 for 130 s with seed 7, the hero standing still, every boss cut down as it appears,
// the mini-boss at 1:30 (its sure relic) and the snapshots from 85 s folded. The Rust twin is the_same_long_scene_checksum_as_the_js_sim.
const LONG_SCENE_CHECKSUM = 788037830;   // re-pinned with the artifact chest (the s1 boss kill drops it; the hero picks 'vrana' now)
test('the long scripted scene (past the old drift point, 2600 ticks): the pinned checksum', () => {
  const hero = (sim) => sim.players[0];
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  let h = 0;
  for (let i = 1; i <= 20 * 130; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step();
    for (const e of sim.enemies) if (!e.dead && (e.boss || (e.mini && i === 20 * 90))) sim.kill(e, hero(sim));
    if (i >= 1700 && i % 20 === 0) h = fold(h, sim.snapshot(1));
  }
  const relics = hero(sim).relics.join(',');
  assert.equal(relics, 'vrana');   // re-pinned from 'quick' with the artifact chest of the s1 boss kill
  for (const c of relics) h = (h * 31 + c.codePointAt(0)) % MOD;
  assert.equal(h, LONG_SCENE_CHECKSUM);
});
