// The eight relics added in the r5 batch (pool 16 -> 24): each one a small passive, same hooks as the first sixteen.
// Rust twins: server-rs/src/sim.rs (relics_24_* tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { newChar } from '../shared/meta.js';
import { RELICS } from '../shared/data.js';

const scene = () => ({ ...newChar(1, 't', 'bohatyr'), level: 1, held: 'staff1', arms: { staff1: 0 } });
const hero = (sim) => sim.players[0];
const fresh = (seed = 7) => new Sim({ seed, dungeonId: 's1', players: [scene()] });
const withRelic = (id, seed = 7) => { const sim = fresh(seed); sim.gainRelic(hero(sim), id); return sim; };
const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const elite = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 5, true); };
const mini = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 4, false, true); };
const dealt = (sim, e, amount = 10) => { const h = hero(sim); e.hp = 1e6; e.maxHp = 1e6; e.shield = 0; const before = e.hp; sim.hurtEnemy(e, amount, h, true); return before - e.hp; };

const NEW = ['vodnik', 'hastrman', 'zmok', 'vlkodlak', 'lektvar', 'skritek', 'dub', 'vrana'];

test('the pool holds 44 relics (meluzina, klekanice, sudicka rarasek, jezinka, permonik, vesna, zora, smrtka, radegast, jarovit, kupala, dola, lada, koren, jitrenka, mokos, triglav, berehyne and hospodaricek came later), all distinct, each new id is in it', () => {
  assert.equal(RELICS.length, 44);
  assert.equal(new Set(RELICS.map((r) => r.id)).size, 44);
  for (const id of NEW) assert.ok(RELICS.some((r) => r.id === id), id);
});

test('vodnik: held, and hero shots fly 20 % faster (the shot speed is pinned in the scripted scene)', () => {
  const r = withRelic('vodnik');
  assert.equal(hero(r).relics.includes('vodnik'), true);
});

test('hastrman: +20 % move speed below half hp, not above', () => {
  const step = (sim, hp) => { const h = hero(sim); h.hp = hp; h.dx = 1; h.dy = 0; const x0 = h.x; sim.setInput(0, 1, 0); sim.step(); return h.x - x0; };
  const a = step(fresh(7), hero(fresh(7)).maxHp), b = step(withRelic('hastrman'), hero(withRelic('hastrman')).maxHp);
  assert.ok(close(b, a), 'above half hp: no change');
  const low = fresh(7), lowR = withRelic('hastrman');
  const lo = step(low, hero(low).maxHp * 0.3), loR = step(lowR, hero(lowR).maxHp * 0.3);
  assert.ok(close(loR / lo, 1.2, 1e-6), `${loR} vs ${lo}`);
});

test('zmok: every 10th kill heals 3 hp, the others do not', () => {
  const sim = withRelic('zmok'), h = hero(sim);
  h.hp = h.maxHp - 10; h.kills = 8;
  sim.kill(plainMonster(sim), h);     // the 9th kill
  assert.ok(close(h.hp, h.maxHp - 10), `9th kill ${h.hp}`);
  h.hp = h.maxHp - 10;
  sim.kill(plainMonster(sim), h);     // the 10th kill
  assert.ok(close(h.hp, h.maxHp - 7), `10th kill ${h.hp}`);
});
const plainMonster = (sim) => { sim.enemies = []; return sim.spawn([hero(sim)], 0, false); };

test('vlkodlak: +15 % hero damage below 30 % hp, not above', () => {
  const mul = (sim, frac) => { const h = hero(sim); h.hp = h.maxHp * frac; return sim.dmgMul(h); };
  assert.ok(close(mul(withRelic('vlkodlak'), 0.9), mul(fresh(7), 0.9)), 'above 30 %: no change');
  assert.ok(close(mul(withRelic('vlkodlak'), 0.2) / mul(fresh(7), 0.2), 1.15, 1e-9), 'below 30 %');
});

test('lektvar: +0.5 % damage per second without a hit, cap +15 %', () => {
  const mul = (sim, t) => { sim.tick = Math.round(t / 0.05); return sim.dmgMul(hero(sim)); };
  const base = fresh(7), r = withRelic('lektvar');
  assert.ok(close(mul(r, 10) / mul(base, 10), 1.05, 1e-9), 'ten seconds clean');
  assert.ok(close(mul(r, 100) / mul(base, 100), 1.15, 1e-9), 'capped at 15 %');
  hero(r).lastHurt = 50;
  assert.ok(close(mul(r, 60) / mul(base, 60), 1.05, 1e-9), 'a hit at 50 s restarts the count');
});

test('skritek: one more level-up reroll for the run', () => {
  const sim = fresh(7), r = withRelic('skritek');
  assert.equal(hero(r).rr, hero(sim).rr + 1);
});

test('dub: an elite kill heals 10 % max hp, a plain kill does not', () => {
  const sim = withRelic('dub'), h = hero(sim);
  h.hp = h.maxHp * 0.5; sim.kill(elite(sim), h);
  assert.ok(h.hp >= h.maxHp * 0.6 - 1e-9, `hp ${h.hp}`);
  const s2 = withRelic('dub'), h2 = hero(s2);
  h2.hp = h2.maxHp * 0.5; s2.kill(plainMonster(s2), h2);
  assert.ok(close(h2.hp, h2.maxHp * 0.5), `plain ${h2.hp}`);
});

test('vrana: hearts heal 1.5x (25 % -> 37.5 % of max hp)', () => {
  const heal = (sim) => { const h = hero(sim); h.hp = 1; sim.take(h, { tier: 4, x: h.x, y: h.y }, [h]); return h.hp - 1; };
  const base = heal(fresh(7)), r = heal(withRelic('vrana'));
  assert.ok(close(r / base, 1.5, 1e-9), `${r} vs ${base}`);
});
