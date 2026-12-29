// Sudička, the 27th relic: a hit that leaves the hero under 30 % hp wards him for 2 s, at most every 60 s.
// Rust twins: server-rs/src/sim.rs (sudicka_*); the scene at the end is pinned there with the same numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';

const hero = (sim) => sim.players[0];
const fresh = (relic = 'sudicka') => {
  const sim = new Sim({ seed: 7, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } }] });
  if (relic) sim.gainRelic(hero(sim), relic);
  return sim;
};
const wards = (sim) => sim.ev.filter((v) => v[0] === 'r' && v[3] === 24).length;
// a blow that leaves the hero at about `share` of max hp (armour makes the loss at most the amount); returns the hp it took
const hit = (sim, share, amount = 5) => { const h = hero(sim); sim.ev = []; h.inv = 0; h.hp = h.maxHp * share + amount; const was = h.hp; sim.hurtPlayer(h, amount, h.x - 10, h.y); return was - h.hp; };

test('a hit that leaves under 30 % hp wards the hero for 2 s: no further hit hurts, even with inv cleared', () => {
  const sim = fresh();
  assert.ok(hit(sim, 0.2) > 0);
  assert.equal(wards(sim), 1); assert.equal(hero(sim).inv, 2);
  sim.tick += 39; assert.equal(hit(sim, 0.2), 0, 'still warded at 1.95 s');
  sim.tick += 1; assert.ok(hit(sim, 0.2) > 0, 'over at 2 s');
  assert.equal(wards(sim), 0, 'and it rests');
});

test('only under 30 % hp, only with the relic, not for a fallen hero, again after 60 s', () => {
  const sim = fresh();
  hit(sim, 0.5); assert.equal(wards(sim), 0, 'half hp is not low');
  const none = fresh(''); hit(none, 0.2); assert.equal(wards(none), 0, 'no relic');
  const dead = fresh(); hero(dead).hp = 1; hero(dead).inv = 0; dead.hurtPlayer(hero(dead), 50, 0, 0);
  assert.ok(hero(dead).dead); assert.equal(wards(dead), 0);
  hit(sim, 0.2); assert.equal(wards(sim), 1);
  sim.tick += 1199; hit(sim, 0.2); assert.equal(wards(sim), 0, 'not yet at 59.95 s');
  sim.tick += 1; hit(sim, 0.2); assert.equal(wards(sim), 1, 'again at 60 s');
});

// thorns, the tide and boss contact clear inv before they hit; a storm bolt asks only inv (strike)
test('a ward outlasts a source that clears inv: the flicker stays and a storm bolt does not hurt', () => {
  const sim = fresh(); hit(sim, 0.2);
  sim.tick += 10; assert.equal(hit(sim, 0.2), 0);
  assert.equal(hero(sim).inv, 1.5, 'the rest of the ward');
  const hp = hero(sim).hp; sim.strike([hero(sim)], { foe: 0, big: 0, hero: 0.1 }, () => true);
  assert.equal(hero(sim).hp, hp);
});

// s1 for 150 s, the hero standing still and held at 25 % hp between hits: every ward and the hp after each tick, folded
test('the ward scene: the same wards as in the Rust sim (checksum pinned)', () => {
  const sim = fresh(); let h = 0, n = 0;
  const fold = (v) => { h = (h * 31 + (Math.round(v) % 1000000007)) % 1000000007; };
  for (let i = 1; i <= 3000; i++) {
    hero(sim).hp = hero(sim).maxHp * 0.25; sim.setInput(1, 0, 0); sim.step();
    n += wards(sim); fold(hero(sim).hp * 100); if (wards(sim)) fold(sim.tick);
  }
  console.log('WARD', h, n);
  assert.equal(n, WARDS); assert.equal(h, WARD_CHECKSUM);
});
const WARDS = 2, WARD_CHECKSUM = 570366466;   // the Rust twin pins the same two numbers
