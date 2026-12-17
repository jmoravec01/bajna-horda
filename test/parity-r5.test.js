// Parity scenes for the r5 batch (Mokoš, Ježibaba, the eight new relics): fixed seed, spawns off, no rnd draw in the new code,
// the numbers folded into one checksum per scene. The Rust twins are server-rs/src/sim.rs (r5_parity_*), same arithmetic, same numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';

const MOD = 1000000007;
const fold = (h, v) => ((h * 31 + (((Math.round(v) % MOD) + MOD) % MOD)) % MOD);
const hero = (id) => ({ ...newChar(1, 't', id), level: 1, held: 'staff1', arms: { staff1: 0 } });

export function sceneMend() {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero('mokos'), hero('bohatyr'), hero('bohatyr')] });
  sim.spawnAcc = -1e9;
  const [m, near, far] = sim.players;
  m.x = 0; m.y = 0; near.x = 100; near.y = 0; far.x = 400; far.y = 0;
  for (const p of sim.players) p.hp = p.maxHp * 0.5;
  for (let i = 0; i < 205; i++) { sim.setInput(0, 0, 0); sim.step(); sim.enemies = []; }
  let h = 0;
  for (const p of sim.players) h = fold(h, p.hp * 1000);
  return h;
}

export function sceneBrew() {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero('jezibaba')] });
  sim.spawnAcc = -1e9;
  sim.enemies = [];
  for (let i = 0; i < 150; i++) { sim.setInput(0, 0, 0); sim.step(); }
  sim.spawn([sim.players[0]], 0, false);
  for (let i = 0; i < 60; i++) { sim.setInput(0, 0, 0); sim.step(); }
  let h = 0;
  for (const o of sim.objs) if (o.kind === 'z' && o.wid === 'kotel') { h = fold(h, o.x * 1000); h = fold(h, o.y * 1000); h = fold(h, o.life * 1000); h = fold(h, o.r * 1000); h = fold(h, o.dmg * 1000); }
  return h;
}

export function sceneRelics() {
  let h = 0;
  for (const id of ['vodnik', 'hastrman', 'zmok', 'vlkodlak', 'lektvar', 'skritek', 'dub', 'vrana']) {
    const sim = new Sim({ seed: 7, dungeonId: 's1', players: [hero('bohatyr')] });
    const p = sim.players[0];
    sim.gainRelic(p, id);
    h = fold(h, sim.dmgMul(p) * 1e6);
    h = fold(h, p.spd * 1e6);
    h = fold(h, p.rr);
    h = fold(h, p.maxHp);
  }
  return h;
}

test('the r5 parity scenes: the checksums the Rust twins pin', () => {
  const a = sceneMend(), b = sceneBrew(), c = sceneRelics();
  console.log('R5_PARITY', a, b, c);
  assert.equal(a, R5_MEND); assert.equal(b, R5_BREW); assert.equal(c, R5_RELICS);
});

const R5_MEND = 53790400, R5_BREW = 789278512, R5_RELICS = 634524439;   // the Rust twins pin the same three numbers (r5_parity_*)
