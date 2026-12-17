import test from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const mkCanvas = installCanvasStub();
const { Scene, render } = await import('../public/js/render.js');
import { Sim, weaponStats, applyEvolution } from '../shared/sim.js';
import { MAX_ITEM_LVL, EVOLUTION_CONFIG, WEAPONS, DUNGEON } from '../shared/data.js';

const mk = () => new Sim({ seed: 3, dungeonId: 's1', players: [{ name: 'a', cls: 'bohatyr', level: 1, equip: { armor: 1, ring: 1, boots: 1 }, arms: {}, held: 'club1' }] });

test('a chest offers the evolution of a maxed weapon with its partner passive; a level-up does not', () => {
  const s = mk(), p = s.players[0];
  p.weapons = [{ id: 'kosa', lvl: MAX_ITEM_LVL, cd: 0.3, ang: 0 }];
  assert.ok(!s.choices(p, true).some((c) => c[2] > MAX_ITEM_LVL), 'no partner passive, no evolution');
  p.passives.magnet = 1;
  assert.ok(!s.choices(p, false).some((c) => c[2] > MAX_ITEM_LVL));
  assert.deepEqual(s.choices(p, true)[0], ['w', 'kosa', MAX_ITEM_LVL + 1]);
  const a = weaponStats('kosa', MAX_ITEM_LVL), b = weaponStats('kosa', MAX_ITEM_LVL + 1);
  assert.ok(b.dmg > a.dmg * 1.6 && b.cd < a.cd);
});

test('a reroll of a chest draw keeps the evolution', () => {
  const s = mk(), p = s.players[0];
  p.weapons = [{ id: 'kosa', lvl: MAX_ITEM_LVL, cd: 0.3, ang: 0 }]; p.passives.magnet = 1;
  p.pending.push(s.choices(p, true));
  assert.ok(s.reroll(1));
  assert.equal(p.pending[0][0][2], MAX_ITEM_LVL + 1);
  s.choose(1, 0);
  assert.equal(p.weapons[0].lvl, MAX_ITEM_LVL + 1);
});

test('applyEvolution returns evolved stats with tint and nameSuffix for configured weapons', () => {
  const evoLvl = MAX_ITEM_LVL + 1;
  // kosa
  const evo = applyEvolution('kosa', evoLvl);
  assert.ok(evo, 'kosa has evolution');
  assert.ok(evo.evolved);
  assert.equal(evo.tint, EVOLUTION_CONFIG.kosa.tint);
  assert.equal(evo.nameSuffix, EVOLUTION_CONFIG.kosa.nameSuffix);
  assert.ok(evo.dmg > weaponStats('kosa', MAX_ITEM_LVL).dmg);
  // valaska
  const evo2 = applyEvolution('valaska', evoLvl);
  assert.ok(evo2, 'valaska has evolution');
  assert.ok(evo2.evolved);
  assert.equal(evo2.tint, EVOLUTION_CONFIG.valaska.tint);
  assert.equal(evo2.nameSuffix, EVOLUTION_CONFIG.valaska.nameSuffix);
  // hul
  const evo3 = applyEvolution('hul', evoLvl);
  assert.ok(evo3, 'hul has evolution');
  assert.ok(evo3.evolved);
  assert.equal(evo3.tint, EVOLUTION_CONFIG.hul.tint);
  assert.equal(evo3.nameSuffix, EVOLUTION_CONFIG.hul.nameSuffix);
  // blesk
  const evo4 = applyEvolution('blesk', evoLvl);
  assert.ok(evo4, 'blesk has evolution');
  assert.ok(evo4.evolved);
  assert.equal(evo4.tint, EVOLUTION_CONFIG.blesk.tint);
  assert.equal(evo4.nameSuffix, EVOLUTION_CONFIG.blesk.nameSuffix);
  // non-evolved weapon returns null
  assert.equal(applyEvolution('kosa', MAX_ITEM_LVL), null, 'not at evolution level');
  assert.equal(applyEvolution('kopi', evoLvl), null, 'kopi has no evolution');
});

test('integration: a chest offers the evolution, choosing it applies the evolved form', () => {
  const s = mk(), p = s.players[0];
  // a maxed kosa with its partner passive: the chest must offer the evolution
  p.weapons = [{ id: 'kosa', lvl: MAX_ITEM_LVL, cd: 1, ang: 0 }];
  p.passives.magnet = 1;
  s.ev = [];
  // the chest pickup (tier 6) triggers the choices; the C event carries the evolution flag
  s.take(p, { id: 99, tier: 6, x: p.x, y: p.y, v: 0, mag: false }, [p]);
  assert.deepEqual(s.ev.filter((v) => v[0] === 'C'), [['C', p.id, 1]], 'the chest event flags the evolution');
  const draw = p.pending[0];
  assert.equal(draw[0][2], MAX_ITEM_LVL + 1, 'the evolution is the first offer');
  // choosing it sets the weapon to the evolution level
  assert.ok(s.choose(1, 0));
  assert.equal(p.weapons[0].lvl, MAX_ITEM_LVL + 1, 'the weapon is now evolved');
  // the evolved weapon deals more damage and fires faster
  const a = weaponStats('kosa', MAX_ITEM_LVL), b = weaponStats('kosa', MAX_ITEM_LVL + 1);
  assert.ok(b.dmg > a.dmg && b.cd < a.cd, 'the evolved form is stronger and faster');
  const evo = applyEvolution('kosa', MAX_ITEM_LVL + 1);
  assert.equal(evo.tint, EVOLUTION_CONFIG.kosa.tint, 'it carries its tint');
  assert.equal(evo.nameSuffix, EVOLUTION_CONFIG.kosa.nameSuffix, 'and its name suffix');
});

test('render: an evolved weapon frames without throwing and its tint follows the sprite', () => {
  const now = 5000, kosa = WEAPONS.findIndex((w) => w.id === 'kosa'), val = WEAPONS.findIndex((w) => w.id === 'valaska');
  const tintDraws = (v, o, w) => {
    const sc = new Scene(DUNGEON['s1'], 1, [{ id: 1, name: 'a', cls: 'bohatyr', arm: 'axe' }]);
    sc.camOverride = [100, 100];
    sc.push({ t: now, v, p: [[1, 100, 100, 100, 0, 0, 1, 0]], e: [], o, g: [], sh: [], tr: 0, b: [], me: { w } }, now);
    const ctx = mkCanvas(300, 150).getContext('2d');
    const src = [];
    const orig = ctx.drawImage.bind(ctx);
    ctx.drawImage = (img, ...rest) => { if (rest.length === 2 && img?.width && ctx.globalAlpha === 0.35) src.push(img); return orig(img, ...rest); };
    render(ctx, 300, 150, sc, now + 100, 1);   // must not throw: the tint uses the canvas in scope, not an undefined one
    return src;
  };
  assert.equal(tintDraws([['a', 0, 0, 1, kosa]], [], [[kosa, MAX_ITEM_LVL + 1]]).length, 1, 'the kosa swing draws the cached tinted sprite over the weapon');
  assert.equal(tintDraws([], [[99, val, 100, 100, 0, 5]], [[val, MAX_ITEM_LVL + 1]]).length, 1, 'the valaska flight draws the cached tinted sprite over the projectile');
});
