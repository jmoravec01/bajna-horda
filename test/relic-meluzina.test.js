// Meluzína, the 25th relic: a hit that lands blows the monsters within 60 px away, at most every 5 s.
// Rust twins: server-rs/src/sim.rs (meluzina_*); the scene at the end is pinned there with the same number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';

const hero = (sim) => sim.players[0];
const fresh = (relic = 'meluzina') => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  if (relic) sim.gainRelic(hero(sim), relic);
  return sim;
};
const foe = (sim, dx, o = {}) => { const e = sim.spawn([hero(sim)], 0, false); Object.assign(e, { x: hero(sim).x + dx, y: hero(sim).y, kx: 0, ky: 0, big: false }, o); return e; };
const hit = (sim) => { const h = hero(sim); h.inv = 0; sim.hurtPlayer(h, 5, h.x - 10, h.y); };
const rings = (sim) => sim.ev.filter((v) => v[0] === 'r' && v[3] === 60).length;

test('a hit blows the monsters within 60 px straight away from the hero; the far, the buried and the boss stay', () => {
  const sim = fresh(); sim.enemies = []; sim.ev = [];
  const right = foe(sim, 30), left = foe(sim, -30), big = foe(sim, 30, { big: true }), far = foe(sim, 100), under = foe(sim, 30, { under: true }), boss = foe(sim, 30, { boss: true });
  hit(sim);
  assert.equal(right.kx, 120); assert.equal(left.kx, -120); assert.equal(right.ky, 0);   // 120 px/s, fading by a fifth a tick: 30 px in all
  assert.ok(Math.abs(big.kx - 48) < 1e-9, `big ${big.kx}`);
  for (const e of [far, under, boss]) assert.equal(e.kx, 0);
  assert.equal(rings(sim), 1);
});

test('the gust comes at most every 5 s, needs the relic, a hit that lands and a hero who lives', () => {
  const sim = fresh(); sim.enemies = []; sim.ev = [];
  hit(sim); sim.tick += 99; hit(sim);
  assert.equal(rings(sim), 1, 'not yet at 4.95 s');
  sim.tick += 1; hit(sim);
  assert.equal(rings(sim), 2, 'again at 5 s');
  const none = fresh(''); none.ev = []; hit(none);
  assert.equal(rings(none), 0, 'no relic');
  const shield = fresh(); shield.ev = []; hero(shield).relShield = 1; hit(shield);
  assert.equal(rings(shield), 0, 'the bulwark took the hit');
  const dead = fresh(); dead.ev = []; hero(dead).hp = 1; hit(dead);
  assert.equal(hero(dead).dead, true); assert.equal(rings(dead), 0, 'a fallen hero raises none');
});

// s1 for 90 s, the hero standing still in the crowd: where every monster is, folded once a second
test('the gust scene: the same monsters in the same places as in the Rust sim (checksum pinned)', () => {
  const sim = fresh(); let h = 0, n = 0;
  const fold = (v) => { h = (h * 31 + (((Math.round(v) % 1000000007) + 1000000007) % 1000000007)) % 1000000007; };
  for (let i = 1; i <= 1800; i++) {
    hero(sim).hp = hero(sim).maxHp; sim.setInput(1, 0, 0); sim.step(); n += rings(sim);
    if (i % 20 === 0) for (const e of sim.enemies) { fold(e.x * 100); fold(e.y * 100); }
  }
  console.log('GUST', h, n);
  assert.equal(n, GUSTS); assert.equal(h, GUST_CHECKSUM);
});
const GUSTS = 8, GUST_CHECKSUM = 321780413;   // the Rust twin pins the same two numbers
