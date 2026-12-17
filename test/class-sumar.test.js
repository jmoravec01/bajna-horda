import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../shared/sim.js';
import { CLASS, CLASSES, WEAPON, WEAPON_IDX, ARCH, DT, starterOf } from '../shared/data.js';
import { newChar, newProfile, createChar, classUnlocked } from '../shared/meta.js';

const ch = (cls, level = 5) => ({ ...newChar(1, 't', cls), level });
const foe = (sim, x, y, extra = {}) => {
  const e = { id: -(sim.enemies.length + 10), type: 0, arch: ARCH.slime, beh: 'chase', x, y, hp: 1e6, maxHp: 1e6, dmg: 0, spd: 0, r: 5, xp: 0, kx: 0, ky: 0, t: 0, dead: false, flash: 0, slowUntil: 0, slowF: 0, freezeUntil: 0, hm: null, boss: false, elite: false, big: false, st: 0, dashX: 0, dashY: 0, ...extra };
  sim.enemies.push(e); return e;
};

test('the Šumař is the 18th class: song traits, the song weapon, the gusle starter and an unlock', () => {
  assert.equal(CLASSES.length, 22);   // 18 when the Šumař came; now 22 (the Svarožič and the Leší are appended)
  assert.equal(CLASSES[17].id, 'sumar', 'appended after hejkal, so every older class keeps its index');
  const s = CLASS.sumar;
  assert.deepEqual(s.song, { r: 120, f: 0.1, self: 0.05 });
  assert.equal(s.weapon, 'pisen');
  assert.equal(starterOf('sumar'), 'gusle1');
  assert.equal(WEAPON.pisen.kind, 'sweep', 'the song is a cone (the sweep kind)');
  assert.equal(WEAPON_IDX.pisen, 40, 'the song weapon is appended at index 40');
  assert.ok(/^#[0-9a-f]{6}$/.test(s.col) && s.cs === 'Šumař' && s.en && s.cs_d && s.en_d);
  assert.deepEqual(s.need, { dun: 's16', coins: 8000 });
  const fresh = newProfile();
  assert.equal(classUnlocked(fresh, 'sumar'), false);
  assert.equal(createChar(fresh, 'Sumar', 'sumar', 1), 'locked');
  const cleared = newProfile(); cleared.progress.single = 16;      // s1..s16 cleared
  assert.equal(classUnlocked(cleared, 'sumar'), true);
  const rich = newProfile(); rich.coins = 8000;
  assert.equal(classUnlocked(rich, 'sumar'), true);
});

test('the song: a singer gets +5 % alone, an ally within 120 px gets +10 %, one out of reach nothing', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('sumar'), ch('bohatyr')] });
  const [s, b] = sim.players;
  s.x = 0; s.y = 0; b.x = 100; b.y = 0;
  assert.ok(Math.abs(sim.songMul(s) - 1.05) < 1e-12, 'the singer hears his own song');
  assert.ok(Math.abs(sim.songMul(b) - 1.1) < 1e-12, 'the ally at 100 px gets the song');
  b.x = 121; assert.equal(sim.songMul(b), 1, 'the ally at 121 px does not');
  b.x = 119; assert.ok(Math.abs(sim.songMul(b) - 1.1) < 1e-12, 'the ally at 119 px does');
  b.x = 100;
  const solo = new Sim({ seed: 3, dungeonId: 's1', players: [ch('bohatyr')] });
  assert.equal(solo.songMul(solo.players[0]), 1, 'no singer: exactly 1, so nothing else changes');
});

test('two singers add their shares; a dead singer adds nothing', () => {
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [ch('sumar'), ch('sumar')] });
  const [a, c] = sim.players;
  a.x = 0; a.y = 0; c.x = 60; c.y = 0;
  assert.ok(Math.abs(sim.songMul(a) - 1.15) < 1e-12, 'own 5 % and the other singer 10 %');
  assert.ok(Math.abs(sim.songMul(c) - 1.15) < 1e-12);
  c.dead = true;
  assert.ok(Math.abs(sim.songMul(a) - 1.05) < 1e-12, 'a fallen singer stops singing');
});

test('the song speeds the singer and the allies in reach, and only them', () => {
  const walk = (gap) => {                                           // the ally walks right for 6 ticks (the singer stands still)
    const sim = new Sim({ seed: 4, dungeonId: 's1', players: [ch('sumar'), ch('bohatyr')] });
    const [s, b] = sim.players;
    s.x = 0; s.y = 0; s.weapons = []; b.weapons = []; b.x = gap; b.y = 0;
    for (let i = 0; i < 6; i++) { sim.setInput(1, 0, 0); sim.setInput(2, 1, 0); s.hp = s.maxHp; b.hp = b.maxHp; sim.step(); }
    return b.x - gap;
  };
  const inReach = walk(100), outOfReach = walk(200);
  assert.ok(outOfReach > 0, 'the ally walked');
  assert.ok(Math.abs(inReach / outOfReach - 1.1) < 0.01, `in reach he walks 10 % faster (ratio ${(inReach / outOfReach).toFixed(4)})`);
});

test('pisen: a wave in a half-circle in front of the singer hits the foe ahead and not the one off to the side', () => {
  const sim = new Sim({ seed: 5, dungeonId: 's1', players: [ch('sumar')] });
  const p = sim.players[0];
  p.weapons = [{ id: 'pisen', lvl: 1, cd: 0, ang: 0 }];
  p.x = 100; p.y = 100;
  const ahead = foe(sim, 125, 100);                                 // 25 px ahead: the nearest, the wave aims at it
  const side = foe(sim, 100, 70);                                   // 30 px away, 90 degrees off the aim: outside the cone
  const hp0 = [ahead.hp, side.hp];
  for (let i = 0; i < 3; i++) { p.hp = p.maxHp; sim.step(); }
  assert.ok(ahead.hp < hp0[0], 'the foe ahead is hit');
  assert.equal(side.hp, hp0[1], 'the foe off to the side is not');
});

// the parity checksum: the same scene as the Rust test `the_same_song_checksum_as_the_js_sim` (seed 9, s1, a sumar and a bohatyr, both standing
// still for 600 ticks, 60 px apart, so the song is on both of them). Folds the positions, the damage done and the HP of the two heroes, and the living
// foes, every 100 ticks and at the end (values times 100, rounded).
const foldSong = (h, sim) => {
  const push = (v) => { h = (h * 31 + v) % 1000000007; };
  const num = (v) => Math.round(v * 100);
  for (const p of sim.players) { push(num(p.x)); push(num(p.y)); push(num(p.dmgDone)); push(Math.round(p.hp)); }
  push(sim.enemies.filter((e) => !e.dead).length);
  return h;
};
const SONG_CHECKSUM = 971550528;   // the same number as the Rust test the_same_song_checksum_as_the_js_sim
test('the song scene: the two sims produce the same numbers (checksum pinned)', () => {
  const lvl1 = (cls) => ({ ...newChar(1, 't', cls), level: 1, held: 'staff1', arms: { staff1: 0 } });   // the same heroes as the Rust input(cls, 1)
  const sim = new Sim({ seed: 9, dungeonId: 's1', players: [lvl1('sumar'), lvl1('bohatyr')] });
  const [s, b] = sim.players;
  s.x = 0; s.y = 0; b.x = 60; b.y = 0;
  let h = 0;
  for (let i = 1; i <= 600; i++) {
    sim.setInput(1, 0, 0); sim.setInput(2, 0, 0);
    s.hp = s.maxHp; b.hp = b.maxHp; sim.step();
    if (i % 100 === 0) h = foldSong(h, sim);
  }
  assert.ok(s.dmgDone > 0 && b.dmgDone > 0, 'both heroes fought');
  assert.equal(h, SONG_CHECKSUM);
});
