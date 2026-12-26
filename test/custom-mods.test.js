// The custom run: sliders that scale the enemies, the "Custom" badge on the HUD and a result
// screen that labels the run and pays nothing. The sim half is behavioural; the screen half
// checks main.js really builds it (there is no DOM stand-in for the whole app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { Sim } = await import('../shared/sim.js');
const { DUNGEON } = await import('../shared/data.js');
const { newChar } = await import('../shared/meta.js');
const { t, setLang } = await import('../public/js/i18n.js');

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const main = read('public/js/main.js');
const i18n = read('public/js/i18n.js');
const ch = (cls, level = 1) => ({ ...newChar(1, 't', cls), level });
// two sims of the same dungeon and seed: one plain, one with mods; nothing kills anyone and the hero is kept alive, so nothing can pull them out of lockstep
function pair(mods, secs) {
  const a = new Sim({ seed: 9, dungeonId: 's1', players: [ch('bohatyr')] });
  const b = mods ? new Sim({ seed: 9, dungeonId: 's1', players: [ch('bohatyr')], mods }) : null;
  for (const s of [a, b].filter(Boolean)) s.players[0].weapons = [];
  for (let i = 0; i < 20 * secs; i++) for (const s of [a, b].filter(Boolean)) { s.step(); s.players[0].hp = s.players[0].maxHp; }
  return [a, b];
}

test('every custom-modifier string exists in both languages', () => {
  const keys = ['custom', 'custom_run', 'custom_start', 'custom_note', 'mods', 'mod_hp', 'mod_dmg', 'mod_spd', 'mod_spawn'];
  const cs = i18n.slice(0, i18n.indexOf('en: {')), en = i18n.slice(i18n.indexOf('en: {'));
  for (const k of keys) {
    assert.ok(cs.includes(`${k}: `), `cs: ${k}`);
    assert.ok(en.includes(`${k}: `), `en: ${k}`);
    setLang('en'); assert.notEqual(t(k), k, `en lookup: ${k}`);
    setLang('cs'); assert.notEqual(t(k), k, `cs lookup: ${k}`);
  }
});

test('the single screen opens the modifier screen with the four sliders and the start button', () => {
  assert.match(main, /data-go="custom"/, 'a Custom button on the single screen');
  const screen = main.slice(main.indexOf('custom() {'), main.indexOf('multi() {'));
  assert.match(main, /const MODS = \[\['hp', 'mod_hp'\], \['dmg', 'mod_dmg'\], \['spd', 'mod_spd'\], \['spawn', 'mod_spawn'\]\]/, 'four sliders');
  assert.match(screen, /MODS\.map/, 'one row per slider');
  assert.match(screen, /type="range"/);
  assert.match(screen, /min="0\.5" max="3" step="0\.1"/, 'the 0.5x - 3x range with a 0.1 step');
  assert.match(screen, /data-act="go"/, 'the start button');
});

test('the result screen labels a custom run, lists the modifiers and "again" returns to them', () => {
  const res = main.slice(main.indexOf('result(res)'), main.indexOf('// the end chest'));
  assert.match(res, /custom_run/, 'the "Custom Run" label');
  assert.match(res, /modList/, 'the modifiers used');
  assert.match(res, /go\('custom'\)/, 'again goes back to the modifier screen');
  assert.match(res, /res\.custom \|\| res\.practice \? null :/, 'no next-dungeon button for a custom or practice run');
});

test('a run without mods keeps the dungeon numbers', () => {
  const s = new Sim({ seed: 4, dungeonId: 's2', players: [ch('bohatyr')] });
  assert.equal(s.spdMod, 1);
  assert.equal(s.dun.diff, DUNGEON.s2.diff);
  assert.equal(s.dun.hit, DUNGEON.s2.hit);
  assert.equal(s.dun.spawn, DUNGEON.s2.spawn);
});

test('custom modifiers scale enemy hp, damage and speed exactly', () => {
  const [a, b] = pair({ hp: 2, dmg: 0.5, spd: 2, spawn: 1 }, 3);
  assert.ok(a.enemies.length > 0, 'the director spawned something');
  const [ea, eb] = [a.enemies[0], b.enemies[0]];
  assert.equal(ea.type, eb.type, 'the same seed spawns the same enemy');
  assert.ok(Math.abs(eb.hp / ea.hp - 2) < 1e-9, `hp x2: ${ea.hp} -> ${eb.hp}`);
  assert.ok(Math.abs(eb.dmg / ea.dmg - Math.SQRT2 * 0.5) < 1e-9, `dmg x sqrt(2) x 0.5: ${ea.dmg} -> ${eb.dmg}`);
  assert.ok(Math.abs(eb.spd / ea.spd - 2) < 1e-9, `spd x2: ${ea.spd} -> ${eb.spd}`);
});

test('the spawn-rate modifier halves and doubles the waves', () => {
  const [a] = pair(null, 10);
  const half = pair({ hp: 1, dmg: 1, spd: 1, spawn: 0.5 }, 10)[1];
  const twice = pair({ hp: 1, dmg: 1, spd: 1, spawn: 2 }, 10)[1];
  assert.ok(half.enemies.length < a.enemies.length && twice.enemies.length > a.enemies.length,
    `0.5x (${half.enemies.length}) < plain (${a.enemies.length}) < 2x (${twice.enemies.length})`);
});

test('modifiers outside the slider range are clamped to 0.5 - 3', () => {
  const [, b] = pair({ hp: 9, dmg: 0.1, spd: 1, spawn: 1 }, 1);
  assert.equal(b.dun.diff, DUNGEON.s1.diff * 3);
  assert.equal(b.dun.hit, DUNGEON.s1.hit * 0.5);
});

test('the speed modifier also scales the boss chase speed', () => {
  const mk = (spd) => {
    const s = new Sim({ seed: 4, dungeonId: 's1', players: [ch('bohatyr')], mods: { hp: 1, dmg: 1, spd, spawn: 1 } });
    s.players[0].weapons = [];
    const b = s.spawn([s.players[0]], 6, true);          // the first boss of s1
    for (let i = 0; i < 10; i++) { s.step(); s.players[0].hp = s.players[0].maxHp; }
    return s.enemies.find((e) => e.id === b.id).spd;     // bossAI rewrites it every tick: the modifier must survive
  };
  const plain = mk(1), fast = mk(3), slow = mk(0.5);
  assert.ok(Math.abs(fast / plain - 3) < 1e-9, `the boss chases x3: ${plain} -> ${fast}`);
  assert.ok(Math.abs(slow / plain - 0.5) < 1e-9, `the boss chases x0.5: ${plain} -> ${slow}`);
});

test('the speed modifier scales the boss charge run', () => {
  const mk = (spd) => {
    const s = new Sim({ seed: 4, dungeonId: 's1', players: [ch('bohatyr')], mods: { hp: 1, dmg: 1, spd, spawn: 1 } });
    s.players[0].weapons = [];
    const b = s.spawn([s.players[0]], 6, true);
    b.mv = { id: 'charge', m: { spd: 1, windup: 0, dist: 500 }, dx: 0, dy: 0, drive: true, t: 0, left: 500, tx: s.players[0].x, ty: s.players[0].y, ang: 0 };
    s.step();
    s.players[0].hp = s.players[0].maxHp;
    return b.spd;                                        // moveTick charge sets it: the modifier must scale it
  };
  const plain = mk(1), fast = mk(3), slow = mk(0.5);
  assert.ok(Math.abs(fast / plain - 3) < 1e-9, `the charge runs x3: ${plain} -> ${fast}`);
  assert.ok(Math.abs(slow / plain - 0.5) < 1e-9, `the charge runs x0.5: ${plain} -> ${slow}`);
});