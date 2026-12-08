// pixelfx: the baked manifest and sheets on disk, the manifest parser, the pool (cap, rate gap, follow, draw), the event mapping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();
const { CAP, RATE, Pool, parseManifest, frameAt, finished, fxAllowed, fxEvents, fxSnapshot, loadPixelFx, fxPool } = await import('../public/js/pixelfx.js');
const { prefs } = await import('../public/js/fx.js');
const { WEAPON_IDX } = await import('../shared/data.js');

const FX = new URL('../public/fx/', import.meta.url);
const raw = JSON.parse(readFileSync(new URL('manifest.json', FX), 'utf8'));
const defs = parseManifest(raw);
const sheetsOf = () => Object.fromEntries(Object.entries(defs).map(([k, d]) => [k, { width: d.cols * d.w, height: d.h * Math.ceil(d.frames / d.cols) }]));
const recorder = () => { const calls = []; return { calls, globalAlpha: 1, drawImage(...a) { calls.push({ a, alpha: this.globalAlpha }); } }; };
const ident = { sx: (x) => x, sy: (y) => y };

test('the baked manifest matches the sheets on disk and stays under the size budget', () => {
  assert.equal(raw.fps, 15);
  const names = Object.keys(raw.effects);
  assert.ok(names.length >= 20 && names.length <= 60, `20 to 60 effects, got ${names.length}`);
  let bytes = 0;
  for (const [k, e] of Object.entries(raw.effects)) {
    const f = new URL(e.file, FX);
    assert.ok(existsSync(f), `${k}: ${e.file} exists`);
    const buf = readFileSync(f);
    bytes += statSync(f).size;
    assert.equal(buf.readUInt32BE(16), e.frame[0] * e.cols, `${k}: sheet width is cols x frame width`);
    assert.equal(buf.readUInt32BE(20), e.frame[1] * Math.ceil(e.frames / e.cols), `${k}: sheet height is the rows x frame height`);
    assert.ok(e.frames >= 1 && e.cols >= 1 && e.cols <= e.frames, `${k}: frame grid`);
    assert.ok(e.anchor[0] >= 0 && e.anchor[0] <= e.frame[0] && e.anchor[1] >= 0 && e.anchor[1] <= e.frame[1], `${k}: anchor inside the frame`);
    assert.equal(typeof e.loop, 'boolean', `${k}: loop flag`);
    assert.ok(e.src && /^[a-z-]+\/[a-z-]+$/.test(e.src), `${k}: pixelfx id`);
  }
  const onDisk = readdirSync(FX).filter((f) => f.endsWith('.png'));
  assert.equal(onDisk.length, names.length, 'no stray sheets, none missing');
  assert.ok(bytes < 1.5 * 1024 * 1024, `asset weight ${bytes} B is under 1.5 MB`);
});

test('the pixelfx MIT notice sits next to the assets and CREDITS names the project', () => {
  const lic = readFileSync(new URL('LICENSE-pixelfx.txt', FX), 'utf8');
  assert.match(lic, /MIT License/);
  assert.match(lic, /Hugo Duprez/);
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  assert.match(credits, /pixelfx/);
  assert.match(credits, /MIT/);
  assert.match(credits, /https:\/\/github\.com\/patch-gg\/pixelfx/);
});

test('parseManifest accepts a good entry and throws on a broken one', () => {
  const good = { effects: { a: { file: 'a.png', frame: [8, 4], frames: 3, cols: 2, fps: 15, anchor: [4, 2], loop: true } } };
  assert.deepEqual(parseManifest(good).a, { file: 'a.png', w: 8, h: 4, frames: 3, cols: 2, fps: 15, ax: 4, ay: 2, loop: true });
  assert.throws(() => parseManifest({}), /no effects/);
  assert.throws(() => parseManifest({ effects: { b: { ...good.effects.a, frame: [8] } } }), /bad manifest entry b/);
  assert.throws(() => parseManifest({ effects: { c: { ...good.effects.a, loop: 'yes' } } }), /bad manifest entry c/);
  assert.throws(() => parseManifest({ effects: { d: { ...good.effects.a, frames: 0 } } }), /bad manifest entry d/);
});

test('frameAt wraps loops and holds one-shots on their last frame; finished follows life or frames', () => {
  const loop = { fps: 15, frames: 4, loop: true }, once = { fps: 15, frames: 4, loop: false };
  assert.equal(frameAt(loop, 0), 0);
  assert.equal(frameAt(loop, 0.27), 0, 'wraps');
  assert.equal(frameAt(once, 0.3), 3);
  assert.equal(frameAt(once, 9), 3, 'holds the last frame');
  assert.equal(finished(once, 0.26, null), false);
  assert.equal(finished(once, 0.27, null), true, 'frames run out at 4 / 15 s');
  assert.equal(finished(loop, 99, null), false, 'an untimed loop never ends by itself');
  assert.equal(finished(loop, 1.5, 1.5), true, 'a timed effect ends at its life');
});

test('pool: the gate, unknown ids, the rate gap and the cap', () => {
  const p = new Pool({ defs, sheets: sheetsOf(), gate: () => true });
  assert.equal(p.spawn('nope', 0, 0, 0), null, 'unknown id');
  assert.ok(p.spawn('hit', 0, 0, 1000), 'first hit');
  assert.equal(p.spawn('hit', 0, 0, 1050), null, 'inside the 90 ms rate gap');
  assert.ok(p.spawn('hit', 0, 0, 1100), 'after the gap');
  assert.equal(RATE.hit, 90);

  const closed = new Pool({ defs, gate: () => false });
  assert.equal(closed.spawn('level-up', 0, 0, 0, 2), null, 'gate shut: nothing spawns');
  assert.equal(closed.follow('z1', 'poison', 0, 0, 0), null, 'gate shut: no followers either');

  assert.equal(CAP, 40);
  const c = new Pool({ defs, gate: () => true });
  const first = c.spawn('level-up', 1, 1, 0, 3);
  for (let i = 1; i <= CAP + 4; i++) c.add('level-up', i, 1, i, 3);
  assert.equal(c.list.length, CAP, 'never more than the cap');
  assert.ok(!c.list.includes(first), 'the oldest goes first');
});

test('pool.draw: source rect, anchor, off-screen culling, life fade and the end of one-shots', () => {
  const p = new Pool({ defs, sheets: sheetsOf(), gate: () => true });
  const d = defs['level-up'];
  p.spawn('level-up', 100, 50, 1000, 2);                 // timed, 2 s
  p.add('poof', 0, 0, 1000, null);                       // untimed one-shot, a frame grid of its own
  const ctx = recorder();
  p.draw(ctx, 1000 + 500, ident.sx, ident.sy, () => true);
  const up = ctx.calls.find((c) => c.a[5] === 100 - d.ax);
  assert.ok(up, 'drawn at the anchor offset');
  assert.equal(up.a[3], d.w, 'source width is the frame width');
  assert.equal(up.a[4], d.h, 'source height is the frame height');
  assert.equal(up.a[7], d.w);
  assert.equal(up.alpha, 1, 'fully opaque before the fade');

  const ctx2 = recorder();
  p.draw(ctx2, 1000 + 1900, ident.sx, ident.sy, () => true);      // 0.1 s before its end
  const fading = ctx2.calls.find((c) => c.a[5] === 100 - d.ax);
  assert.ok(fading && fading.alpha < 1 && fading.alpha > 0, 'fades out over the last quarter second');

  const ctx3 = recorder();
  p.draw(ctx3, 1000 + 2100, ident.sx, ident.sy, () => true);      // past its life: gone
  assert.equal(p.list.filter((i) => i.key === 'level-up').length, 0, 'a timed effect is removed when its life is over');

  const p2 = new Pool({ defs, sheets: sheetsOf(), gate: () => true });
  p2.add('poof', 0, 0, 1000, null);
  const ctx4 = recorder();
  p2.draw(ctx4, 1000 + 500, ident.sx, ident.sy, () => false);    // culled: the vis test says no
  assert.equal(ctx4.calls.length, 0, 'off-screen effects are not drawn');
});

test('follow keeps one instance per key, moves it, and prune drops what stopped coming', () => {
  const p = new Pool({ defs, gate: () => true });
  const a = p.follow('z7', 'poison', 10, 10, 0);
  const b = p.follow('z7', 'poison', 20, 12, 100);
  assert.equal(a, b, 'the same instance');
  assert.equal(b.x, 20);
  assert.equal(p.list.length, 1);
  p.prune(300);
  assert.equal(p.list.length, 1, 'still seen within the ttl');
  p.prune(1000);
  assert.equal(p.list.length, 0, 'pruned once it stops coming');
  assert.equal(p.byKey.has('z7'), false);
});

test('fxEvents maps the client\'s own events to effects, skipping other players\' personal ones', () => {
  const p = new Pool({ defs, gate: () => true });
  const snap = {
    p: [[1, 50, 60, 10, 10, 0, 1, 0, 0]],
    e: [[9, 6, 70, 70, 100, 0]],
    sh: [[30, 30, 100, 1], [80, 80, 40, 0]],
    v: [
      ['h', 40, 40], ['k', 41, 41], ['L', 1], ['L', 2], ['$', 1], ['$', 2],
      ['r', 10, 10, 20, WEAPON_IDX.pest], ['r', 10, 10, 20, WEAPON_IDX.jed], ['r', 10, 10, 12, WEAPON_IDX.kosa, 0.4],
      ['S', 0, 1], ['S', 1, 0], ['b', 5, 5, 24], ['c', [1, 1, 2, 2, 3, 3, 4, 4]], ['B', 1], ['d', 90, 90, 2], ['d', 91, 91, 0],
    ],
  };
  fxEvents(p, snap, 1, 5000);
  const at = (k) => p.list.filter((i) => i.key === k).map((i) => [i.x, i.y]);
  assert.deepEqual(at('hit'), [[40, 40]]);
  assert.deepEqual(at('crit'), [[41, 41]]);
  assert.deepEqual(at('level-up'), [[50, 60]], 'mine only, at my position');
  assert.deepEqual(at('coin'), [[50, 60]], 'gold for me, nothing for the other player');
  assert.deepEqual(at('club'), [[10, 10]], 'pest is a club-style ring; jed is a zone and kosa a sweep: neither');
  assert.deepEqual(at('shrine'), [[30, 30]], 'a shrine that was just held, at its own spot');
  assert.deepEqual(at('bomb'), [[5, 5]]);
  assert.deepEqual(at('chain'), [[1, 1], [2, 2], [3, 3]], 'at most three chain points');
  assert.deepEqual(at('boss-in'), [[70, 70]], 'the boss spawns where its enemy stands');
  assert.deepEqual(at('boss-out'), [[90, 90]]);
  assert.deepEqual(at('poof'), [[91, 91]]);
});

test('fxSnapshot: zones and frozen bosses follow their objects, a telegraphed blast that vanishes goes off', () => {
  const p = new Pool({ defs, gate: () => true });
  const me = [1, 50, 60, 10, 10, 0, 1, 0, 0];
  const s1 = { p: [me], o: [[7, 5, 30, 30, 0, 22, 3.2], [8, 3, 31, 31, 0, 0, 0]], e: [[9, 7, 40, 40, 100, 2], [10, 2, 41, 41, 100, 2]], hz: [[4, 100, 100, 24, 0.1, 0]] };
  fxSnapshot(p, s1, 1, 1000);
  assert.deepEqual(p.list.map((i) => i.key).sort(), ['aura-neutral', 'frost-boss', 'poison'], 'the poison cloud and the boss (with its aura, no dungeon given: neutral); a plain weapon object and a non-boss freeze are ignored');
  const s2 = { p: [me], o: [[7, 5, 31, 31, 0, 22, 3.1]], e: [], hz: [] };
  fxSnapshot(p, s2, 1, 1500);
  assert.equal(p.list.find((i) => i.key === 'poison').x, 31, 'the zone moved with its object');
  assert.equal(p.list.find((i) => i.key === 'bomb').x, 100, 'the blast went off where the telegraph was');
  assert.equal(p.list.some((i) => i.key === 'frost-boss'), false, 'the boss left the snapshot: its overlay was pruned');
});

test('fxAllowed: the reduced-motion setting and the browser preference both switch pixel effects off', () => {
  const mm = globalThis.matchMedia;
  try {
    assert.equal(fxAllowed(), true, 'on by default in node');
    prefs.reduce = true;
    assert.equal(fxAllowed(), false, 'the in-game reduced setting');
    prefs.reduce = false;
    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(fxAllowed(), false, 'the system preference');
  } finally { prefs.reduce = false; globalThis.matchMedia = mm; }
});

test('loadPixelFx reads the manifest and loads the sheets it can', async () => {
  const f = globalThis.fetch, I = globalThis.Image;
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(url); return { ok: true, json: async () => raw }; };
  globalThis.Image = class { set src(v) { asked.push(v); queueMicrotask(() => this.onload?.()); } };
  try {
    const pool = await loadPixelFx('fx/');
    assert.equal(pool, fxPool);
    assert.equal(asked[0], 'fx/manifest.json');
    assert.equal(Object.keys(pool.sheets).length, Object.keys(defs).length, 'every sheet loaded');
    assert.equal(asked.length, 1 + Object.keys(defs).length, 'one manifest, one request per sheet');
  } finally { globalThis.fetch = f; globalThis.Image = I; }
});

// ---------- combat visuals: cast flashes, the legendary chest, the new dungeons' hazards ----------
const { WEAPONS } = await import('../shared/data.js');
const CAST_KINDS = ['proj', 'orbit', 'homing', 'turret', 'boomerang', 'sweep'];
const LOOPING = ['cast-orbit', 'cast-homing', 'wind', 'gate', 'surge', 'mark', 'bog'];

test('the new sheets are in the manifest: one cast flash per weapon family, the legend burst and the four hazards', () => {
  for (const kind of CAST_KINDS) assert.ok(defs[`cast-${kind}`], `cast flash for ${kind}`);
  for (const k of ['cast-melee', 'legend', 'wind', 'gate', 'surge', 'mark', 'bog']) assert.ok(defs[k], `${k} is baked`);
  for (const k of LOOPING) assert.equal(defs[k].loop, true, `${k} loops`);
  for (const k of ['cast-proj', 'cast-turret', 'cast-boomerang', 'cast-sweep', 'cast-melee', 'legend']) assert.equal(defs[k].loop, false, `${k} is a one-shot`);
  for (const k of Object.keys(RATE).filter((x) => x.startsWith('cast-') || x === 'legend')) assert.ok(defs[k], `${k} has a sheet`);
  const life = { 'cast-proj': 0.35, 'cast-sweep': 0.5 };
  for (const [k, l] of Object.entries(life)) assert.ok(l < defs[k].frames / defs[k].fps, `${k}: its life cuts the flash before its frames run out`);
});

test('fxEvents: a shot gets its family flash turned to the direction, a club swings, an evolution chest gets the golden burst', () => {
  const p = new Pool({ defs, gate: () => true });
  const snap = {
    p: [[1, 50, 60, 10, 10, 0, 1, 0, 0]],
    v: [
      ['f', 50, 60, WEAPON_IDX.valaska, 0.5], ['f', 50, 60, WEAPON_IDX.hul], ['f', 50, 60, WEAPON_IDX.kyj], ['f', 50, 60, WEAPON_IDX.kosa, 1.2],
      ['r', 10, 10, 20, WEAPON_IDX.kyj],
      ['C', 1, 1], ['C', 1],
    ],
  };
  fxEvents(p, snap, 1, 5000);
  const at = (k) => p.list.filter((i) => i.key === k);
  assert.equal(at('cast-proj').length, 1, 'the valaska throws: its flash');
  assert.equal(at('cast-proj')[0].ang, 0.5, 'turned to the shot');
  assert.equal(at('cast-orbit').length, 1, 'the staff revolution');
  assert.equal(at('cast-orbit')[0].ang, undefined, 'no direction, no turn');
  assert.equal(at('cast-sweep').length, 1, 'the kosa sweep');
  assert.equal(at('cast-sweep')[0].ang, 1.2);
  assert.equal(at('cast-melee').length, 1, 'the club swings with its ring, the pulse of the kyj has no cast flash of its own');
  assert.equal(at('club').length, 1);
  assert.equal(at('legend').length, 1, 'the evolution chest: the golden burst');
  assert.equal(at('chest').length, 1, 'the same pickup also keeps the ordinary chest effect');
  assert.equal(at('legend')[0].life != null, true, 'the burst is timed');
});

test('a cast flash is rate-gapped per family and a flash that is still running does not stack', () => {
  const p = new Pool({ defs, gate: () => true });
  fxEvents(p, { p: [[1, 0, 0, 1, 1, 0, 1, 0, 0]], v: [['f', 0, 0, WEAPON_IDX.valaska, 0], ['f', 0, 0, WEAPON_IDX.prak, 0]] }, 1, 1000);
  assert.equal(p.list.filter((i) => i.key === 'cast-proj').length, 1, 'two projectile shots in one tick show as one flash');
  fxEvents(p, { p: [[1, 0, 0, 1, 1, 0, 1, 0, 0]], v: [['f', 0, 0, WEAPON_IDX.valaska, 0]] }, 1, 1000 + RATE['cast-proj'] + 1);
  assert.equal(p.list.filter((i) => i.key === 'cast-proj').length, 2, 'after the gap, the next one');
});

test('a cast flash turns with the context transform; without a direction it draws straight', () => {
  const p = new Pool({ defs, sheets: sheetsOf(), gate: () => true });
  const log = [];
  const ctx = { globalAlpha: 1, save() { log.push('save'); }, restore() { log.push('restore'); }, translate(x, y) { log.push(['translate', x, y]); }, rotate(a) { log.push(['rotate', a]); }, drawImage(...a) { log.push(['draw', a.length]); } };
  p.add('cast-proj', 100, 100, 0, 0.35).ang = 0.7;
  p.add('cast-turret', 100, 100, 0, 0.3);
  p.draw(ctx, 10, (x) => x, (y) => y);
  assert.ok(log.includes('save') && log.some((l) => Array.isArray(l) && l[0] === 'rotate' && l[1] === 0.7), 'the rotated flash is drawn in a saved transform');
  assert.equal(log.filter((l) => l === 'save').length, 1, 'only the turned flash saves the transform');
});

test('fxSnapshot: the hazards follow their objects: gust swirl on me, gates, the hunt glyph, the tide edge, peat bubbles', () => {
  const p = new Pool({ defs, gate: () => true });
  const me = [1, 50, 60, 10, 10, 0, 1, 0, 0], other = [2, 300, 0, 10, 10, 0, 1, 0, 0];
  const s1 = { p: [me, other], wd: [1, 0, 2], gt: [[-180, 0], [180, 0]], mk: 2, hz: [[5, 100, 100, 24, 0, 2], [6, 0, 0, 20, 0, 0]] };
  fxSnapshot(p, s1, 1, 1000);
  const at = (k) => p.list.filter((i) => i.key === k).map((i) => [i.x, i.y]);
  assert.deepEqual(at('wind'), [[50, 60]], 'the gust swirls round me');
  assert.deepEqual(at('gate'), [[-180, 0], [180, 0]], 'both gates glow');
  assert.deepEqual(at('mark'), [[300, 0]], 'the glyph is on the marked player');
  assert.deepEqual(at('bog'), [[100, 100]], 'only the peat pool (kind 2) bubbles, not the area hazard');
  assert.equal(p.list.some((i) => i.key === 'surge'), false, 'the tide is not on');
  fxSnapshot(p, { p: [me, other], hz: [] }, 1, 1500);
  assert.equal(p.list.some((i) => ['wind', 'gate', 'mark', 'bog'].includes(i.key)), false, 'gone from the snapshot: pruned');
  const tide = { p: [[1, 290, 0, 10, 10, 0, 1, 0, 0]], tr: 300 };
  fxSnapshot(p, tide, 1, 2000);
  assert.deepEqual(p.list.filter((i) => i.key === 'surge').map((i) => [Math.round(i.x), Math.round(i.y)]), [[300, 0]], 'the tide edge next to me surges');
  fxSnapshot(p, { p: [[1, 0, 0, 10, 10, 0, 1, 0, 0]], tr: 300 }, 1, 2500);   // unseen for over 400 ms: pruned
  assert.equal(p.list.some((i) => i.key === 'surge'), false, 'the middle of the arena: no surge');
});

// ---------- wave 1: boss and elite auras, the boss death, my own feedback, weather, the result screen ----------
const { auraFor, isAura } = await import('../public/js/pixelfx.js');
const { DUNGEON, DUNGEONS } = await import('../shared/data.js');
const { weatherFor, drawWeather, WEATHER, MAX_ALPHA } = await import('../public/js/weather.js');
const { resultPlan } = await import('../public/js/resultfx.js');
const AURAS = ['aura-shadow', 'aura-fire', 'aura-rage', 'aura-frost', 'aura-neutral'];

test('the wave-1 sheets are in the manifest with their loop flags', () => {
  for (const k of [...AURAS, 'aura-elite']) assert.ok(defs[k], `${k} is baked`);
  for (const k of [...AURAS, 'aura-elite']) assert.equal(defs[k].loop, true, `${k} loops`);
  for (const k of ['boss-blast', 'boss-shatter', 'shield', 'heal', 'soul', 'confetti']) {
    assert.ok(defs[k], `${k} is baked`);
    assert.equal(defs[k].loop, k === 'shield', `${k}: one-shot (the shield loops)`);
  }
  for (const k of ['boss-blast', 'boss-shatter', 'boss-out']) assert.ok(RATE[k] > 0, `${k} is rate-gapped`);
});

test('auraFor: each boss gets the glow of its dungeon theme, the neutral one otherwise; every one is a baked sheet', () => {
  assert.equal(auraFor(DUNGEON.s8), 'aura-shadow', 'graves');
  assert.equal(auraFor(DUNGEON.s3), 'aura-fire', 'lava');
  assert.equal(auraFor(DUNGEON.s7), 'aura-rage', 'storm');
  assert.equal(auraFor(DUNGEON.s12), 'aura-frost', 'the ice dungeon');
  assert.equal(auraFor(DUNGEON.s1), 'aura-neutral', 'meadow has no glow of its own');
  assert.equal(auraFor(null), 'aura-neutral', 'no dungeon given');
  assert.equal(auraFor({ deco: 'unknown-theme' }), 'aura-neutral');
  for (const d of [...DUNGEONS.single, ...DUNGEONS.multi]) assert.ok(defs[auraFor(d)], `${d.id} boss aura is baked`);
});

test('a boss on the field gets its theme aura, an elite the thin one, both under the enemies and only while alive', () => {
  const p = new Pool({ defs, sheets: sheetsOf(), gate: () => true });
  const snap = { p: [[1, 50, 60, 10, 10, 0, 1, 0, 0]], e: [[9, 7, 300, 300, 100, 0], [10, 5, 200, 200, 100, 0], [11, 12, 0, 0, 100, 0]] };
  fxSnapshot(p, snap, 1, 1000, DUNGEON.s12);
  const keys = p.list.map((i) => i.key).sort();
  assert.deepEqual(keys, ['aura-elite', 'aura-frost'], 'the boss (type 7) and the elite (type 5); a plain helper gets none');
  assert.equal(p.list.find((i) => i.key === 'aura-frost').alpha, 0.6, 'boss aura strong but under the boss sprite, twice its sheet');
  assert.equal(p.list.find((i) => i.key === 'aura-elite').alpha, 0.6, 'elite aura thinner');
  assert.ok(isAura('aura-frost') && !isAura('poison'));
  const ctx = recorder();
  p.draw(ctx, 1100, ident.sx, ident.sy, undefined, true);
  assert.equal(ctx.calls.length, 2, 'the under pass draws the auras');
  const ctx2 = recorder();
  p.draw(ctx2, 1100, ident.sx, ident.sy, undefined, false);
  assert.equal(ctx2.calls.length, 0, 'the over pass draws nothing but effects');
  fxSnapshot(p, { p: snap.p, e: [] }, 1, 1500, DUNGEON.s12);
  p.prune(2000);
  assert.equal(p.list.some((i) => isAura(i.key)), false, 'both auras go once their enemies are gone');
});

test('cap with auras: bosses first, elites only while the pool has room, auras outlive the ordinary effects', () => {
  const full = () => { const p = new Pool({ defs, gate: () => true }); for (let i = 0; i < CAP; i++) p.add('level-up', i, 0, 1000, 3); return p; };
  const p = full();
  fxSnapshot(p, { p: [[1, 0, 0, 1, 1, 0, 1, 0, 0]], e: [[9, 7, 300, 300, 100, 0], [10, 5, 200, 200, 100, 0]] }, 1, 1000, DUNGEON.s12);
  assert.equal(p.list.length, CAP, 'never over the cap');
  assert.equal(p.list.filter((i) => i.key === 'aura-frost').length, 1, 'the boss gets its aura even with the pool full (the oldest non-aura made room)');
  assert.equal(p.list.filter((i) => i.key === 'aura-elite').length, 0, 'the elite waits: no room with the boss in');
  const q = new Pool({ defs, gate: () => true });
  for (let i = 0; i < CAP - 5; i++) q.add('level-up', i, 0, 1000, 3);
  fxSnapshot(q, { p: [[1, 0, 0, 1, 1, 0, 1, 0, 0]], e: [[10, 5, 200, 200, 100, 0]] }, 1, 1000, DUNGEON.s12);
  assert.equal(q.list.filter((i) => i.key === 'aura-elite').length, 1, 'the elite gets one when there is room (the pool was not full)');
  const r = new Pool({ defs, gate: () => true });
  for (let i = 0; i < 10; i++) r.add('level-up', i, 0, 1000, 3);
  fxSnapshot(r, { p: [[1, 0, 0, 1, 1, 0, 1, 0, 0]], e: [[10, 5, 200, 200, 100, 0]] }, 1, 1000, DUNGEON.s12);
  assert.equal(r.list.filter((i) => i.key === 'aura-elite').length, 1, 'room under the cap: the elite is drawn');
  // a full pool of ordinary effects: a new ordinary one evicts the oldest ordinary one, never the aura
  const s = full();
  s.follow('a9', 'aura-frost', 1, 1, 1000);
  for (let i = 0; i < 30; i++) s.add('hit', i, 0, 1000 + i, null);
  assert.equal(s.list.length, CAP);
  assert.ok(s.list.some((i) => i.key === 'aura-frost'), 'the aura survives the churn');
});

test('a boss death: the blast and the gold burst now, the shards a beat later, rate-gapped; other deaths unchanged', () => {
  const p = new Pool({ defs, gate: () => true });
  fxEvents(p, { p: [], v: [['d', 90, 90, 2]] }, 1, 5000);
  const at = (k) => p.list.filter((i) => i.key === k);
  assert.equal(at('boss-blast').length, 1);
  assert.equal(at('boss-out').length, 1);
  assert.equal(at('boss-shatter').length, 1);
  assert.equal(at('boss-shatter')[0].t, 5250, 'the shards start 250 ms later');
  fxEvents(p, { p: [], v: [['d', 90, 90, 2]] }, 1, 5100);
  assert.equal(at('boss-blast').length, 1, 'a second death inside the gap shows once');
  fxEvents(p, { p: [], v: [['d', 90, 90, 0]] }, 1, 5300);
  assert.equal(at('poof').length, 1, 'an ordinary death is still a poof');
  assert.equal(at('boss-blast').length, 1);
});

test('my own feedback: a heart heals me, a dodge shows the shield over the parry, my death lets the soul rise; the others do not', () => {
  const p = new Pool({ defs, gate: () => true });
  const snap = { p: [[1, 50, 60, 10, 10, 0, 1, 0, 0], [2, 300, 0, 10, 10, 0, 1, 0, 0]], v: [['+', 1], ['+', 2], ['m', 1], ['m', 2], ['x', 1], ['x', 2]] };
  fxEvents(p, snap, 1, 5000);
  const at = (k) => p.list.filter((i) => i.key === k).map((i) => [i.x, i.y]);
  assert.deepEqual(at('heal'), [[50, 60]], 'heal on my pickup only');
  assert.deepEqual(at('heart'), [[50, 60]], 'the heart glow is kept');
  assert.deepEqual(at('shield'), [[50, 60]], 'a shield bubble on my dodge');
  assert.deepEqual(at('dodge'), [[50, 60]], 'the parry is kept');
  assert.deepEqual(at('soul'), [[50, 60]], 'the soul rises from my body');
  assert.equal(p.list.find((i) => i.key === 'shield').life, LIFE_SHIELD, 'the shield is timed');
});
const LIFE_SHIELD = 0.6;

test('weather: each dungeon has at most one kind, the others none, the ice dungeon blizzard', () => {
  assert.equal(weatherFor('s12'), 'blizzard', 'the ice dungeon');
  assert.equal(weatherFor('s10'), 'fog', 'the bog');
  assert.equal(weatherFor('s4'), 'fireflies', 'the black forest');
  assert.equal(weatherFor('s1'), null);   // the meadow has no weather: the light shafts read as screen stripes
  assert.equal(weatherFor('s7'), 'rain');
  assert.equal(weatherFor('s2'), null, 'the crypt has none');
  for (const id of Object.keys(WEATHER)) assert.ok(DUNGEON[id], `${id} is a dungeon`);
});

test('weather draws a cheap layer: at most 25 % opacity, nothing under reduced motion or for no kind', () => {
  const fills = (kind, now = 5000) => {
    const calls = [];
    const ctx = { globalAlpha: 1, fillStyle: '#000', save() {}, restore() {}, fillRect(...a) { calls.push({ a, alpha: this.globalAlpha }); } };
    drawWeather(ctx, kind, now, 160, 90, () => true);
    return calls;
  };
  for (const kind of ['snow', 'blizzard', 'rain', 'fireflies', 'godrays', 'fog']) {
    const c = fills(kind);
    assert.ok(c.length > 0, `${kind} paints`);
    assert.ok(c.length <= 90, `${kind}: a few dozen rects a frame, not thousands`);
    assert.ok(c.every((x) => x.alpha <= MAX_ALPHA + 1e-9 && x.alpha >= 0), `${kind}: no pixel above ${MAX_ALPHA}`);
  }
  assert.equal(fills(null).length, 0, 'no weather, nothing drawn');
  const off = [];
  drawWeather({ globalAlpha: 1, save() {}, restore() {}, fillRect() { off.push(1); } }, 'blizzard', 5000, 160, 90, () => false);
  assert.equal(off.length, 0, 'reduced motion or a hidden tab: off');
  assert.equal(MAX_ALPHA, 0.25);
});

test('the result screen: a win gets confetti and a burst over three seconds, a loss gets nothing', () => {
  assert.deepEqual(resultPlan(false, 160, 90), [], 'a loss: no particles');
  const plan = resultPlan(true, 160, 90, () => 0.5);
  assert.equal(plan[0].key, 'level-up', 'the achievement-style burst first');
  const conf = plan.filter((x) => x.key === 'confetti');
  assert.ok(conf.length >= 8 && conf.length <= 20, `a handful of confetti bursts, got ${conf.length}`);
  assert.ok(conf.every((x) => x.at < 1600 && x.x >= 0 && x.x <= 160 && x.y >= 0 && x.y <= 45), 'within the screen, in the upper half');
  for (const k of ['level-up', 'confetti']) assert.ok(defs[k], `${k} is baked`);
});
