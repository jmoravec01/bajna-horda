// Headless check of the weapons: every in-run icon must exist, paint clearly and fit its size, and
// every held weapon of the armory must have a sprite whose tiers visibly improve.
// No browser: the canvas stub in canvas-stub.mjs records every fillRect into a real pixel buffer,
// so make()/outline()/fromArt() run exactly as they do in the client.
//   node tools/check-weapons.mjs              -> checks + writes the ascii dumps
//   node tools/check-weapons.mjs --no-dump    -> checks only
// Reads the style from HORDE_STYLE (defaults to the module default).
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { installCanvasStub, painted } from './canvas-stub.mjs';
if (process.env.HORDE_STYLE) globalThis.HORDE_STYLE = process.env.HORDE_STYLE;
installCanvasStub();
const { objSprite, armSprite, STYLE } = await import('../public/js/sprites.js');
const { WEAPONS, WEAPON_IDX, ARMS, ARM, ARM_TYPES } = await import('../shared/data.js');
const quant = (hex) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) / 8) * 8)).map((v) => v.toString(16).padStart(2, '0')).join('');   // voxelize rounds every channel to a multiple of 8

const MIN_PX = 8, MIN_ART = 5, MAX_ART = 12;
const NEW = WEAPONS.filter((w) => WEAPON_IDX[w.id] >= 12);         // the six added in this card
const ARM_MIN_PX = 12;                                             // a held weapon paints at least this much
const NEW_ARM_TYPES = ['sabre', 'halberd', 'gusle', 'whip'];       // the four types of this card
const pic = (cv) => cv.ascii();                                    // the ascii picture + the colour legend
const colourSet = (cv) => new Set(cv.ascii().split('\n').pop().split(' ').map((e) => e.split('=')[1]));

const rows = [];
for (const w of WEAPONS) {
  const wix = WEAPON_IDX[w.id], s = objSprite(wix);
  assert.ok(s, `objSprite(${wix}) is missing for weapon ${w.id}`);
  const art = [s.lw, s.lh];                                        // logical art size, unaffected by the voxel padding
  const n = painted(s);
  assert.ok(n >= MIN_PX, `${w.id} (wix ${wix}) paints only ${n} px`);
  if (wix >= 12) {                                                  // the new six are 5..12 px art
    assert.ok(art[0] >= MIN_ART && art[0] <= MAX_ART && art[1] >= MIN_ART && art[1] <= MAX_ART,
      `${w.id} (wix ${wix}) is ${art[0]}x${art[1]} px art, expected ${MIN_ART}..${MAX_ART}`);
  }
  rows.push(`${String(wix).padStart(2)} ${w.id.padEnd(11)} ${w.kind.padEnd(10)} art ${String(art[0]).padStart(2)}x${String(art[1]).padStart(2)}  painted ${String(n).padStart(3)} px${wix >= 12 ? '  <-- new' : ''}`);
}

// ---- the armory (held weapons): a sprite per item, tier 4 better than tier 1, tier 5 still legend ----
const armRows = [], bad = [];
for (const type of Object.keys(ARM_TYPES)) {
  const sets = [], arts = [];
  for (let tier = 1; tier <= 4; tier++) {
    const id = type + tier, s = armSprite(id), n = painted(s);
    assert.ok(s, `armSprite(${id}) is missing for ${type}`);
    assert.ok(n >= ARM_MIN_PX, `${id} paints only ${n} px`);
    assert.ok(s.lw <= 16 && s.lh <= 16, `${id} is ${s.lw}x${s.lh} px art and does not fit the 16x16 armory tile`);
    sets.push(colourSet(s)); arts.push(pic(s).split('\n').slice(0, -1).join('\n'));
    armRows.push(`${type.padEnd(8)} t${tier}  art ${String(s.width - 2).padStart(2)}x${String(s.height - 2).padStart(2)}  grip ${String(s.px).padStart(4)},${String(s.py).padEnd(5)} painted ${String(n).padStart(3)} px${NEW_ARM_TYPES.includes(type) ? '  <-- new' : ''}`);
  }
  for (let i = 1; i < 4; i++) {                                     // every tier paints its own colours
    const diff = [...sets[i]].filter((c) => !sets[0].has(c)).length + [...sets[0]].filter((c) => !sets[i].has(c)).length;
    assert.ok(diff > 0, `${type}: tier ${i + 1} paints the same colours as tier 1`);
  }
  const legend = armSprite(type + '5');                             // tier 5: legendary palette, still drawn
  assert.ok(legend && painted(legend) >= ARM_MIN_PX, `${type}5 does not render`);
  if (NEW_ARM_TYPES.includes(type)) {                               // the new four also change shape per tier
    assert.equal(new Set(arts).size, 4, `${type}: the four tiers share one shape`);
    const gem = STYLE === 'voxel' ? quant('#ff5adf') : '#ff5adf';   // the `j` letter of the tier 4 palettes, metal and wood alike
    assert.ok(colourSet(armSprite(type + 4)).has(gem), `${type}4 has no gem (j)`);
    for (const t of [1, 2, 3]) assert.ok(!colourSet(armSprite(type + t)).has(gem), `${type}${t} carves the gem already`);
  }
}
for (const w of ARMS) assert.ok(ARM[w.id] === w && armSprite(w.id), `${w.id}: data and sprite disagree`);

if (!process.argv.includes('--no-dump')) {
  const out = [];
  for (const type of NEW_ARM_TYPES) for (let tier = 1; tier <= 4; tier++) {
    const s = armSprite(type + tier);
    out.push(`# ${type}${tier}  (${s.width - 2}x${s.height - 2} art, grip ${s.px},${s.py})`, pic(s), '');
  }
  await mkdir('/home/hermes/bajna-test/results', { recursive: true });
  await writeFile('/home/hermes/bajna-test/results/arm-ascii.txt', 'armory: ascii dump of the 16 new held weapons (sabre, halberd, gusle, whip x tiers 1..4)\nletters = colours, first seen first; the first letter is the dark outline; "." = transparent\n\n' + out.join('\n'));
  console.log(`ascii dump: /home/hermes/bajna-test/results/arm-ascii.txt (${NEW_ARM_TYPES.length * 4} sprites)`);
}
console.log(rows.join('\n') + '\n' + armRows.join('\n'));
console.log(`\nok: ${WEAPONS.length} icons (${NEW.length} new, 5..${MAX_ART} px, >= ${MIN_PX} painted px), ${ARMS.length} held weapons over ${Object.keys(ARM_TYPES).length} types (tier 4 decorated, tier 5 legendary)`);