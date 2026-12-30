// The client-side half of the weapons that can be checked without a browser: the icons, the attack
// animations in atkFx and the level-up card. The canvas stub records every fillRect into a real
// pixel buffer, so render() and sprites.js run exactly as they do in the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { objSprite, armSprite } = await import('../public/js/sprites.js');
const { Scene, render } = await import('../public/js/render.js');
const { WEAPONS, WEAPON_IDX, DUNGEON, ARMS, ARM_TYPES } = await import('../shared/data.js');
const { SWEEP_ARC, weaponStats } = await import('../shared/sim.js');
const { Run } = await import('../public/js/game.js');
const { t, setLang } = await import('../public/js/i18n.js');

const W = 200, H = 120, HX = 100, HY = 60;      // the hero stands in the middle, the camera starts at 0,0
const ATK = ['a', HX, HY, 1, 12];               // the kosa fired (['a', x, y, playerId, wix])
const RARC = 40, RING = 40;                      // ring radii of the fx events
// one frame of the game: a single hero in an empty dungeon; `events` is the snapshot's event list
// the dungeon is one without ambient weather (s2 Crypt): a meadow's light shafts would paint into the baseline frame
function frame(events, now = 70, dun = 's2') {
  const cv = mk(W, H), ctx = cv.getContext('2d');
  const sc = new Scene(DUNGEON[dun], 1, [{ id: 1, name: 'Tester', cls: 'bohatyr', arm: 'sword2', plus: 3 }]);
  sc.push({ k: 1, T: 1, p: [[1, HX, HY, 100, 100, 0, 1, 0, 0]], e: [], o: [], b: [], g: [], v: events,
    me: { xp: 0, need: 10, level: 1, coins: 0, kills: 0, spd: 50, pend: 0, ch: null, w: [], ps: {}, dead: 0, boss: 0 } }, 0);
  render(ctx, W, H, sc, now, 0);
  return cv;
}
const pxAt = (cv, dx, dy) => cv.ctx.buf[((HY + dy) * W + HX + dx) * 4 + 3] > 0;
const near = (cv, dx, dy, r = 1) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (pxAt(cv, dx + i, dy + j)) return true; return false; };
const band = (cv, from, to) => { let n = 0; for (let dy = from; dy <= to; dy++) for (let dx = -12; dx <= 12; dx++) if (pxAt(cv, dx, dy)) n++; return n; };
const ringR = (r, d, now) => Math.round(r * Math.min(1, now / d * 2.2));    // how far the ring has grown
const IDLE = () => painted(frame([]));
const fakeEl = () => { const e = { hidden: false, html: '', classList: { toggle() {} }, querySelectorAll: () => [] }; Object.defineProperty(e, 'innerHTML', { get: () => e.html, set: (v) => { e.html = v; } }); return e; };

test('all 45 in-run weapons (23 offered + 20 main-hand) have an icon that paints pixels', () => {
  for (const w of WEAPONS) {
    const s = objSprite(WEAPON_IDX[w.id]);
    assert.ok(s, `objSprite(${WEAPON_IDX[w.id]}) missing for ${w.id}`);
    assert.ok(painted(s) >= 8, `${w.id} icon paints only ${painted(s)} px`);
  }
  assert.equal(WEAPONS.filter((w) => !w.held).length, 25); assert.equal(WEAPONS.filter((w) => w.held).length, 20);   // the Šumař's pisen is the 21st offered weapon; the Svarožič's kovadlo and the Leší's stopa the 22nd and 25rd
});

test('the new icons are 5..12 px art and are cached', () => {
  for (const w of WEAPONS.filter((x) => !x.held && WEAPON_IDX[x.id] >= 12)) {
    const s = objSprite(WEAPON_IDX[w.id]);
    assert.ok(s.lw >= 5 && s.lw <= 12 && s.lh >= 5 && s.lh <= 12, `${w.id} is ${s.lw}x${s.lh} px art`);
    assert.equal(objSprite(WEAPON_IDX[w.id]), s, 'the icon cache must hand back the same canvas');
  }
});

test('every weapon kind has an attack animation that paints', () => {
  const idle = frame([]);
  for (const w of WEAPONS) {
    const wix = WEAPON_IDX[w.id];
    const a = frame([['a', HX, HY, 1, wix]]).ctx.buf; let added = 0;     // pixels the attack adds (the hero's own HP bar and idle arm are in both frames)
    for (let i = 3; i < a.length; i += 4) if (a[i] && !idle.ctx.buf[i]) added++;
    assert.ok(added > 0, `${w.id} (${w.kind}) paints nothing when it fires`);
  }
});

test('the kosa sweep is drawn as an arc, a pulse as a full ring', () => {
  const a = ringR(RARC, 200, 70), g = ringR(RING, 260, 70);      // 200 ms for the arc, 260 ms for a ring
  const arc = frame([['r', HX, HY, RARC, 12, 0]]);               // wix 12 = kosa, the arc centre is east
  assert.ok(near(arc, a, 0), 'nothing painted along the arc');
  assert.ok(!near(arc, -a, 0) && !near(arc, 0, -a), 'the arc leaked outside the 100 degree slice');
  for (const wix of [8, 16]) {                                   // wix 8 pest and wix 16 zvon are ordinary pulses
    const r = frame([['r', HX, HY, RING, wix]]);
    assert.ok(near(r, g, 0) && near(r, -g, 0) && near(r, 0, -g), `wix ${wix} must pulse as a full ring`);
  }
  assert.ok(Math.abs(SWEEP_ARC - 1.745) < 0.01, 'the sweep arc is 100 degrees');
});

test('the kosa swing moves across the arc while it lasts', () => {
  const mask = (cv) => Array.from({ length: H }, (_, j) => Array.from({ length: W }, (_, i) => pxAt(cv, i - HX, j - HY)));
  const stillPx = IDLE();
  const early = frame([ATK], 20), late = frame([ATK], 290);
  assert.ok(painted(early) > stillPx && painted(late) > stillPx, 'the swing paints while it lasts');
  assert.notDeepEqual(mask(early), mask(late), 'the blade is somewhere else by the end of the swing');
  assert.equal(painted(frame([ATK], 320)), stillPx, 'after the animation the hero is idle again');
});

test('the level-up card shows a new weapon with its name, description and the stun stat', () => {
  const box = fakeEl(), run = Object.assign(new Run({ root: {}, mode: 'single', dun: 0, players: [{ id: 1, name: 'T', cls: 'bohatyr' }], meId: 1 }), { q: () => box });
  run.levelCards({ ch: [['w', 'zvon', 1]], w: [[0, 1]], ps: {} });
  assert.match(box.html, /Zvon/);
  assert.match(box.html, /Dosah 46/, 'the bell shows its area');
  assert.match(box.html, /0\.6 s/, 'the stun number is shown');
  assert.match(box.html, /Omr/, 'the stun stat has its cs label');
  assert.match(box.html, /DPS: \d+ \([-+]?\d+% oproti současné\)/, 'the new weapon card shows DPS vs current');
  box.html = ''; run.shown = null;
  run.levelCards({ ch: [['w', 'kosa', 1]], w: [[0, 1]], ps: {} });
  assert.match(box.html, /Kosa/);
  assert.match(box.html, /Dosah 30/, 'the sweep shows its area');
  assert.match(box.html, /DPS: \d+ \([-+]?\d+% oproti současné\)/, 'the sweep card shows DPS vs current');
});

test('the level-up card shows the DPS delta on a weapon upgrade', () => {
  const box = fakeEl(), run = Object.assign(new Run({ root: {}, mode: 'single', dun: 0, players: [{ id: 1, name: 'T', cls: 'bohatyr' }], meId: 1 }), { q: () => box });
  // a bow (luk, index 13) at level 2, owned at level 1; compared with an equipped hul (staff) at level 3
  run.levelCards({ ch: [['w', 'luk', 2]], w: [[0, 3]], ps: {} });
  assert.match(box.html, /DPS: \d+ → \d+ \(\+\d+%\)/, 'the upgrade card shows the DPS before → after');
  box.html = ''; run.shown = null;
  run.levelCards({ ch: [['w', 'hul', 4]], w: [[0, 3]], ps: {} });
  assert.match(box.html, /DPS: \d+ → \d+ \(\+\d+%\)/, 'the orbit upgrade card shows the DPS delta too');
});

test('weapon DPS is finite and positive for every kind', () => {
  for (const w of WEAPONS) {
    for (const lvl of [1, 4, 8]) {
      const s = weaponStats(w.id, lvl), { dmg, cd, count, tick, rate, speed } = s;
      assert.ok(dmg > 0 && count > 0, `${w.id} L${lvl}: bad stats`);
      let dps;
      if (w.kind === 'orbit') dps = dmg * count * (speed / 6.28);
      else if (w.kind === 'pulse' || w.kind === 'sweep') dps = dmg / cd;
      else if (w.kind === 'zone') dps = dmg * count / (tick || cd);
      else if (w.kind === 'turret') dps = dmg * count * (rate || 1);
      else dps = dmg * count / cd;
      assert.ok(Number.isFinite(dps) && dps > 0, `${w.id} (${w.kind}) L${lvl}: DPS = ${dps}`);
    }
  }
});

test('the stun stat has a cs and an en label', () => {
  setLang('cs'); assert.equal(t('st_stun'), 'Omráčení');
  setLang('en'); assert.equal(t('st_stun'), 'Stun');
  setLang('cs');
});

// ---- the armory (held weapons): every item has a sprite, and a higher tier looks better ----
const NEW_ARM_TYPES = ['sabre', 'halberd', 'gusle', 'whip'];
const art = (cv) => cv.ascii().split('\n').slice(0, -1).join('\n');          // the picture without the colour legend
const colourSet = (cv) => new Set(cv.ascii().split('\n').pop().split(' ').map((e) => e.split('=')[1]));

test('every held weapon of the armory has a sprite that paints', () => {
  for (const w of ARMS) {
    const s = armSprite(w.id);
    assert.ok(s, `armSprite(${w.id}) is missing`);
    assert.ok(painted(s) > 12, `${w.id} (${w.cs}) paints only ${painted(s)} px`);
    assert.ok(s.px > 0 && s.py > 0 && s.py <= s.height, `${w.id} has no grip point in the art`);
    assert.ok(s.lw <= 16 && s.lh <= 16, `${w.id} does not fit the 16x16 armory tile`);
    for (const l of ['cs', 'en']) { setLang(l); assert.ok(!t('type_' + w.type).startsWith('type_'), `${w.type} has no ${l} type label`); }
    setLang('cs');
  }
  assert.equal(armSprite('nope1'), null);
  assert.equal(armSprite('sword'), null);
});

test('the four tiers of a type look different (own pixel colours per tier)', () => {
  for (const type of Object.keys(ARM_TYPES)) {
    const sets = [1, 2, 3, 4].map((t) => colourSet(armSprite(type + t)));
    for (let i = 1; i < 4; i++) {
      const diff = [...sets[i]].filter((c) => !sets[0].has(c)).length + [...sets[0]].filter((c) => !sets[i].has(c)).length;
      assert.ok(diff > 0, `${type}: tier ${i + 1} paints the same colours as tier 1`);
    }
  }
});

// the sprite rim is lit (x1.25) or shaded (x0.75), so a gem pixel shows up in any of the three tones
const tone = (hex, f) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).toString(16).padStart(2, '0')).join('');
const gemTones = ['#ff5adf', tone('#ff5adf', 1.25), tone('#ff5adf', 0.75)];

test('the four new held weapon types grow with the tier: plain, better material, decorated, gem', () => {
  for (const type of NEW_ARM_TYPES) {
    const pivots = new Set([1, 2, 3, 4].map((t) => armSprite(type + t).px + ':' + armSprite(type + t).py));
    assert.equal(pivots.size, 1, `${type}: every tier is gripped at the same point`);
    const arts = [1, 2, 3, 4].map((t) => art(armSprite(type + t)));
    assert.equal(new Set(arts).size, 4, `${type}: the four tiers must not share one shape`);
    const gem = '#ff5adf';   // the `j` letter of the tier 4 palettes, metal and wood alike
    const hasGem = (spr) => gemTones.some((g) => colourSet(spr).has(g));
    assert.ok(hasGem(armSprite(type + 4)), `${type}4 has no gem`);
    for (const t of [1, 2, 3]) assert.ok(!hasGem(armSprite(type + t)), `${type}${t} carves the gem already`);
    assert.ok(painted(armSprite(type + 4)) > 16, `${type}4 is too small`);
  }
});

test('the legendary tier 5 still renders with the legendary palette of both materials', () => {
  for (const type of Object.keys(ARM_TYPES)) {
    const s = armSprite(type + 5), low = armSprite(type + 3);
    assert.ok(s && painted(s) > 12, `${type}5 does not render`);
    assert.ok([...colourSet(s)].some((c) => !colourSet(low).has(c)), `${type}5 uses the ordinary tier palette`);
  }
});
test('every armory type has its own main-hand attack; the weapon in the hand decides which one a hero carries and how hard it hits', async () => {
  const { Sim } = await import('../shared/sim.js');
  const { ARM_TYPES, WEAPON, heldAttack } = await import('../shared/data.js');
  const { newChar } = await import('../shared/meta.js');
  const kinds = new Set(), dmg = {};
  for (const type of Object.keys(ARM_TYPES)) {
    const w = WEAPON[heldAttack(type + '1')];
    assert.ok(w && w.held, type + ' has a main-hand attack');
    kinds.add(w.kind);
    const c = { ...newChar(1, 't', 'bohatyr'), level: 1, held: type + '1', arms: { [type + '1']: 0 } };
    const sim = new Sim({ seed: 4, dungeonId: 's1', players: [c] });
    assert.deepEqual(sim.players[0].weapons.map((x) => x.id), ['kyj', 'h_' + type], type + ': class weapon + main hand');
    for (let i = 0; i < 20 * 40; i++) { sim.setInput(1, 0, 0); sim.players[0].hp = sim.players[0].maxHp; sim.step(); }
    dmg[type] = sim.players[0].dmgDone;
  }
  assert.ok(kinds.size >= 5, 'the types differ in how they attack: ' + [...kinds]);
  assert.ok(WEAPON.h_axe.dmg > WEAPON.h_sword.dmg && WEAPON.h_axe.cd > WEAPON.h_sword.cd, 'an axe hits harder and slower than a sword');
  assert.ok(WEAPON.h_bow.speed > 0 && WEAPON.h_sword.area < WEAPON.h_halberd.area, 'a bow shoots, a halberd outreaches a sword');
});

test('a higher tier or upgrade makes the same main-hand attack hit harder', async () => {
  const { Sim } = await import('../shared/sim.js');
  const { newChar } = await import('../shared/meta.js');
  const run = (id, plus) => { const c = { ...newChar(1, 't', 'bohatyr'), level: 1, held: id, arms: { [id]: plus } }; const s = new Sim({ seed: 4, dungeonId: 's1', players: [c] }); const p = s.players[0]; p.weapons = [p.weapons[1]]; for (let i = 0; i < 20 * 30; i++) { s.setInput(1, 0, 0); p.hp = p.maxHp; s.step(); } return p.dmgDone; };
  assert.ok(run('sword4', 0) > run('sword1', 0) * 1.2);
  assert.ok(run('sword1', 9) > run('sword1', 0));
});

test('main-hand bonuses: +50 % against the weapon\'s kind of enemy, and a special effect on every Nth hit', async () => {
  const { Sim } = await import('../shared/sim.js');
  const { WEAPON_IDX, WEAPON } = await import('../shared/data.js');
  const { newChar } = await import('../shared/meta.js');
  const mk = (type) => { const c = { ...newChar(1, 't', 'bohatyr'), level: 1, held: type + '1', arms: { [type + '1']: 0 } }; const s = new Sim({ seed: 4, dungeonId: 's1', players: [c] }); s.cw = WEAPON_IDX['h_' + type]; return s; };
  const foe = (s, kind) => ({ hp: 100, maxHp: 100, x: 0, y: 0, boss: kind === 'boss', elite: kind === 'big', big: false, slowUntil: 0, freezeUntil: 0 });
  let s = mk('dagger'), p = s.players[0];
  assert.equal(s.heldBonus(foe(s, 'boss'), 100, p), 150);
  assert.equal(s.heldBonus(foe(s, 'swarm'), 100, p), 100);
  assert.equal(s.heldBonus(foe(s, 'swarm'), 100, p), 100);
  assert.equal(s.heldBonus(foe(s, 'swarm'), 100, p), 250, 'the 4th dagger hit is a heavy crit');
  s = mk('sword'); p = s.players[0];
  assert.equal(s.heldBonus(foe(s, 'swarm'), 100, p), 150);
  assert.equal(s.heldBonus(foe(s, 'big'), 100, p), 100);
  s = mk('hammer'); p = s.players[0]; const e = foe(s, 'big');
  s.heldBonus(e, 100, p); s.heldBonus(e, 100, p); s.heldBonus(e, 100, p);
  assert.ok(e.freezeUntil > 0, 'the 3rd hammer blow stuns');
  s = mk('scythe'); p = s.players[0]; p.hp = 1;
  const w = foe(s, 'swarm'); w.hp = 30;
  assert.equal(s.heldBonus(w, 100, p), 150, 'wounded enemy');
  for (let i = 0; i < 5; i++) s.heldBonus(w, 100, p);
  assert.ok(p.hp > 1, 'every 6th scythe hit heals');
  assert.ok(Object.values(WEAPON).filter((x) => x.held).every((x) => x.vs && x.vsm > 1 && x.procN > 0 && x.proc), 'every main-hand weapon has a bonus and a proc');
});
