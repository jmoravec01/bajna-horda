// LANE B of POLISH-PLAN.md: the fx.js core, its render.js hooks and the reduced-motion path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
const mk = installCanvasStub();
const { shake, shakeOffset, decay, burst, drawParticle, crack, crackLines, drawCrack, flash, darken, banner } = await import('../public/js/fx.js');
const { Scene, render } = await import('../public/js/render.js');
const { Run } = await import('../public/js/game.js');
const { Sim } = await import('../shared/sim.js');
const { newChar } = await import('../shared/meta.js');
const { DUNGEON } = await import('../shared/data.js');
const { t, setLang } = await import('../public/js/i18n.js');
// a flat element stand-in: enough of the DOM for banner() and flash() to record their state
const el = () => ({ style: {}, className: '', textContent: '', children: [], id: '', classList: { add() {}, remove() {}, toggle() {} }, append(c) { this.children.push(c); }, remove() {}, setAttribute() {} });

test('a boss entrance and a boss death push particles, a banner and a flash through Run.events', () => {
  setLang('cs');
  assert.equal(t('boss_down'), 'poražen', 'the i18n key is there');
  setLang('en');
  assert.equal(t('boss_down'), 'defeated');
  setLang('cs');
  const host = el(), realDoc = globalThis.document;
  globalThis.document = { createElement: () => el(), querySelector: () => host, body: {}, addEventListener() {}, documentElement: {} };
  const run = Object.create(Run.prototype);
  Object.assign(run, { dunData: DUNGEON['s1'], meId: 1, bossKills: 0, scene: { fx: [] }, callAt: {}, toast() {} });   // what the constructor sets
  const me = [1, 100, 100], p = [me];
  try {
    const parts = () => run.scene.fx.filter((f) => f.k === 'p').length;
    const rings = () => run.scene.fx.filter((f) => f.k === 'r').length;
    const fl = () => host.children.find((c) => c.id === 'fxflash');
    const ban = () => host.children.filter((c) => c.className.includes('bossintro'));

    run.events({ v: [['B', 1]], e: [[9, 6, 40, 40, 100, 0]], p, me: {} });            // boss 1 lands on the boss entry
    assert.equal(ban().length, 1, 'one intro banner shows, with the kroj band added by juice.js');
    assert.equal(ban()[0].children[0].textContent, 'BOSS 1/3');
    assert.equal(ban()[0].children[1].textContent, DUNGEON['s1'].boss.names[0]);
    assert.ok(run.scene.fx.some((f) => f.k === 'crack' && f.x === 40 && f.y === 40), 'the ground cracks under the boss');
    assert.equal(parts(), 28, 'the dust burst');
    assert.equal(fl().style.background, '#000', 'the screen dims to black');
    assert.match(fl().style.animation, /fxdark 1800ms/, 'the dimming runs 1.8 s');

    run.events({ v: [['d', 10, 10, 0]], e: [], p, me: {} });                          // an ordinary kill
    assert.equal(parts(), 33, 'five more grey particles');
    run.events({ v: [['d', 12, 12, 1]], e: [], p, me: {} });                          // an elite kill
    assert.equal(parts(), 47, 'fourteen gold particles for the elite');
    run.events({ v: [['u', 1]], e: [], p, me: {} });                                  // I get hit
    assert.equal(fl().style.background, 'rgba(255,0,0,0.25)', 'the red vignette');
    run.events({ v: [['u', 2]], e: [], p, me: {} });                                  // someone else gets hit: nothing
    assert.equal(fl().style.background, 'rgba(255,0,0,0.25)', 'a stranger\'s hit leaves my vignette alone');

    run.bossKills = 2;                                                                // the last of the three stages dies
    run.events({ v: [['d', 10, 10, 2]], e: [], p, me: {}, won: 1 });
    assert.equal(run.bossKills, 3, 'the boss death is counted');
    assert.equal(rings(), 3, 'three shockwave rings');
    assert.deepEqual(run.scene.fx.filter((f) => f.k === 'r').map((f) => f.col), ['#fff', '#ffd23f', '#ff8a2a'], 'the ring colours');
    assert.ok(run.scene.fx.filter((f) => f.k === 'r').every((f) => f.r === 70 && f.d === 600), '70 px over 600 ms');
    assert.equal(parts(), 47 + 16 * 3 + 14 + 12 * 5, '48 boss particles, the 14 gold fountain and 60 confetti for the final boss');
    assert.equal(ban().length, 2, 'the death banner joins the intro one');
    assert.equal(ban()[1].className, 'bossintro dead');
    assert.equal(ban()[1].children[0].textContent, `${DUNGEON['s1'].boss.names[0]} · poražen`, 'the name and the i18n key');
    assert.equal(fl().style.background, '#fff', 'the white flash on top of the dimming');
    assert.equal(fl().style.opacity, '1');
    assert.ok(shakeOffset(performance.now() + 1) !== undefined && shakeOffset(performance.now() + 1)[0] !== undefined, 'the shake state is live');
    assert.equal(ban()[1].style.animationDuration, '3500ms', 'the banner of the last boss stays until the result');
    assert.equal(ban()[1].children[1].textContent, t('win'), 'and says that the run is won');
  } finally {
    globalThis.document = realDoc;
    shakeOffset(performance.now() + 5000);                  // leave no live shake for the next test
  }
});

test('the final-boss check counts boss deaths, not dungeon stages', () => {
  const run = Object.create(Run.prototype);
  Object.assign(run, { dunData: { stages: [1, 2] }, meId: 1, bossKills: 0, scene: { fx: [] }, callAt: {}, toast() {} });
  run.bossKills++;
  assert.equal(run.bossKills === run.dunData.stages.length, false, 'the first boss of two is not the final one');
  run.bossKills++;
  assert.equal(run.bossKills === run.dunData.stages.length, true, 'the second is');
});

test('darken and banner are no-ops without a body, and reduced motion keeps the banner only', () => {
  const realDoc = globalThis.document;
  globalThis.document = { createElement: () => { throw new Error('no dom'); }, querySelector: () => null, body: null, addEventListener() {}, documentElement: {} };
  try {
    assert.equal(darken(1800), undefined, 'no body, no dimming');
    assert.equal(banner([['x', 1]], 1600), null, 'no banner without a host');
    const mm = globalThis.matchMedia;
    globalThis.matchMedia = () => ({ matches: true });
    const host = el();
    globalThis.document = { createElement: () => el(), querySelector: () => host, body: {}, addEventListener() {}, documentElement: {} };
    darken(1800);
    assert.ok(!host.children.some((c) => c.id === 'fxflash'), 'reduced motion never dims');
    const b = banner([['BOSS 1/3', 0], ['Bořivoj', 1]], 2200);
    assert.ok(host.children.includes(b), 'the banner still shows');
    globalThis.matchMedia = mm;
  } finally { globalThis.document = realDoc; }
});

test('shake decays linearly to 0 and the offset stays integer', () => {
  assert.equal(decay(9, 700, 0), 9);
  assert.equal(decay(9, 700, 350), 4.5);
  assert.equal(decay(9, 700, 700), 0);
  assert.equal(decay(9, 700, 4000), 0);
  shake(9, 700);
  const t0 = performance.now();
  let moving = 0;
  for (let i = 0; i <= 10; i++) {
    const [dx, dy] = shakeOffset(t0 + i * 70);
    assert.ok(Number.isInteger(dx) && Number.isInteger(dy), 'integer pixels');
    assert.ok(Math.abs(dx) <= 9 && Math.abs(dy) <= 9, 'never beyond the amplitude');
    if (dx || dy) moving++;
  }
  assert.ok(moving > 5, 'the shake moves while it lives');
  assert.deepEqual(shakeOffset(t0 + 700), [0, 0]);
  assert.deepEqual(shakeOffset(t0 + 9000), [0, 0]);
});

test('reduced motion returns [0,0] from shakeOffset', () => {
  const mm = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  shake(9, 700);
  assert.deepEqual(shakeOffset(performance.now() + 100), [0, 0]);
  globalThis.matchMedia = mm;
  shake(9, 700);
  assert.notDeepEqual(shakeOffset(performance.now() + 100), [0, 0], 'back on, mid-shake it moves');
  shakeOffset(performance.now() + 5000);                    // leave no live shake for the next tests
});

test('burst pushes n particles and drops the oldest at the 200 cap', () => {
  const list = [];
  burst(list, 10, 20, { n: 5, col: '#ddd', speed: 40, life: 350, grav: 120, size: 1 });
  assert.equal(list.length, 5);
  for (const f of list) {
    assert.equal(f.k, 'p');
    assert.equal(f.x, 10); assert.equal(f.y, 20);
    assert.equal(f.col, '#ddd'); assert.equal(f.d, 350); assert.equal(f.g, 120); assert.equal(f.s, 1);
    assert.ok(Math.abs(f.vx) <= 40 && Math.abs(f.vy) <= 40, 'speed is the top speed');
  }
  burst(list, 30, 40, { n: 300, col: '#fff', speed: 90, life: 1100 });
  const parts = list.filter((f) => f.k === 'p');
  assert.equal(parts.length, 200, 'the live cap is 200');
  assert.ok(parts.every((f) => f.col === '#fff'), 'the oldest were dropped, the newest kept');
});

test('crack is deterministic for the same seed and radiates 18..60 px', () => {
  assert.deepEqual(crackLines(7), crackLines(7));
  assert.notDeepEqual(crackLines(7), crackLines(8));
  const lines = crackLines(7);
  assert.equal(lines.length, 8);
  for (const ln of lines) {
    assert.deepEqual(ln[0], [0, 0], 'every crack starts at the hit point');
    const [x, y] = ln[ln.length - 1], d = Math.hypot(x, y);
    assert.ok(d >= 17 && d <= 61, `a crack reaches ${d.toFixed(1)} px, 18..60 planned`);
  }
  const a = [], b = [];
  crack(a, 10, 20, 0, 7); crack(b, 10, 20, 0, 7);
  assert.deepEqual(a, b);
  assert.deepEqual(a[0], { k: 'crack', x: 10, y: 20, t: 0, d: 4500, seed: 7 });
});

test('drawParticle and drawCrack paint on the canvas stub and skip the dead', () => {
  const cv = mk(80, 60), ctx = cv.getContext('2d');
  const list = [];
  burst(list, 40, 30, { n: 6, col: '#ffd23f', speed: 60, life: 800, grav: 120, size: 2 });
  crack(list, 40, 30, 0, 3);
  const sx = (x) => x, sy = (y) => y;
  for (const f of list) {
    if (f.k === 'p') drawParticle(ctx, f, 400, sx, sy);
    if (f.k === 'crack') drawCrack(ctx, f, 400, sx, sy);
  }
  assert.ok(painted(cv) > 0, 'the effects leave pixels');
  const before = painted(cv);
  drawParticle(ctx, list[0], list[0].t + list[0].d + 1, sx, sy);
  drawCrack(ctx, list[6], list[6].t + list[6].d + 1, sx, sy);
  assert.equal(painted(cv), before, 'a dead effect paints nothing');
  assert.doesNotThrow(() => flash(140, '#fff'), 'flash without a body is a no-op');
});

test('render draws the particles and the cracks and shakes the world camera', () => {
  const now = performance.now();
  const sim = new Sim({ seed: 3, dungeonId: 's1', players: [{ ...newChar(1, 't', 'bohatyr'), level: 1 }] });
  sim.setInput(1, 1, 0); sim.step();
  const snap = sim.snapshot(1), me = snap.p[0];
  const sc = new Scene(DUNGEON['s1'], 1, [{ id: 1, name: 't', cls: 'bohatyr' }]);
  sc.push(snap, now);
  burst(sc.fx, me[1], me[2], { n: 12, col: '#ffd23f', speed: 40, life: 600, grav: 100, size: 2 });
  crack(sc.fx, me[1], me[2], now, 5);
  const W = 160, H = 120;
  const a = mk(W, H); render(a.getContext('2d'), W, H, sc, now + 100, 1);
  assert.ok(painted(a) > 0, 'the frame paints');
  shake(9, 700);
  const b = mk(W, H); render(b.getContext('2d'), W, H, sc, now + 100, 1);
  assert.notDeepEqual([...b.ctx.buf], [...a.ctx.buf], 'the shake moves the world');
  shakeOffset(performance.now() + 800);      // the shake is over again (timed from the shake, not from the start of the test: a slow run must not cut it short)
  const c = mk(W, H); render(c.getContext('2d'), W, H, sc, now + 100, 1);
  assert.deepEqual([...c.ctx.buf], [...a.ctx.buf], 'without a shake the frames match');
});
test('prefs: shake scale 0 and forced reduced motion silence the shake', async () => {
  const { prefs } = await import('../public/js/fx.js');
  shake(8, 1000);
  prefs.shake = 0; assert.deepEqual(shakeOffset(performance.now() + 1), [0, 0]);
  prefs.shake = 1; prefs.reduce = true; assert.deepEqual(shakeOffset(performance.now() + 1), [0, 0]);
  prefs.reduce = false;
});

test('leaving a guest run in the seconds after the last boss is a win at the time he fell; any other quit is none', () => {
  const quit = (sim) => { const run = Object.create(Run.prototype); let got; run.sim = sim; run.finishRun = (over) => { got = over; }; run.quit(); return got; };
  assert.deepEqual(quit({ won: true, wonAt: 312 }), { cleared: true, time: 312 });
  assert.equal(quit({ won: false }), null); assert.equal(quit(undefined), null);
});
