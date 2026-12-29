// The share card (render.js generateResultImage): one 800x1000 PNG with the header, the WIN/LOSS
// banner, the hero (or the whole party), the stats, three bosses with ✓/✗, the drops and the footer
// — plus the result-screen wiring in main.js and the modal styles in style.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
const stub = installCanvasStub();
const { generateResultImage } = await import('../public/js/render.js');
const { DUNGEON } = await import('../shared/data.js');

const s1 = DUNGEON.s1;
const hero = { name: 'Bohatýr', cls: 'bohatyr', level: 7, arm: { id: 'sword3', plus: 2 } };
const baseRes = () => ({ dun: 's1', cleared: true, time: 302, kills: 128, reward: { coins: 240, xp: 96 }, carry: 1.15, levelUp: 1, level: 8, drops: ['axe2', 'mace3'], party: [{ name: 'Bohatýr', cls: 'bohatyr', level: 7 }] });

// the card canvas is the only 800x1000 one the modules create (the list lives across tests, so take the newest)
const card = async (res, char, dun) => { const before = stub.all.length; await generateResultImage(res, char ?? hero, dun ?? s1); return stub.all.slice(before).find((c) => c.width === 800 && c.height === 1000); };
// painted pixels in a horizontal band
const band = (cv, y0, y1) => { let n = 0; for (let j = y0; j < y1; j++) for (let i = 0; i < cv.width; i++) if (cv.ctx.buf[(j * cv.width + i) * 4 + 3]) n++; return n; };
const px = (cv, i, j) => { const o = (j * cv.width + i) * 4; return [...cv.ctx.buf.slice(o, o + 4)]; };
// a colour near (cx, cy) within a box: the boss ✓/✗ marks are 4x4 rects of pure green / red
const colourNear = (cv, cx, cy, [r, g, b]) => {
  for (let j = cy - 16; j <= cy + 16; j++) for (let i = cx - 16; i <= cx + 16; i++) {
    const p = px(cv, i, j);
    if (p[3] && Math.abs(p[0] - r) < 40 && Math.abs(p[1] - g) < 40 && Math.abs(p[2] - b) < 40) return true;
  }
  return false;
};

test('a cleared single run paints every section of the card and returns a PNG blob', async () => {
  const res = baseRes();
  const before = stub.all.length;
  const blob = await generateResultImage(res, hero, s1);
  assert.ok(blob instanceof Blob && blob.size > 1000, 'a real blob with bytes');
  const cv = stub.all.slice(before).find((c) => c.width === 800 && c.height === 1000);
  assert.ok(cv, 'the card canvas is 800x1000'); assert.equal(cv.height, 1000);
  assert.deepEqual(px(cv, 6, 6), [26, 20, 38, 255], 'the card background is the UI --bg');
  assert.ok(band(cv, 0, 120) > 500, 'the header (title + dungeon) is painted');
  assert.ok(band(cv, 126, 184) > 10000, 'the WIN banner is a painted band');
  assert.deepEqual(px(cv, 60, 150), [255, 210, 63, 255], 'a win banner is gold');
  assert.ok(band(cv, 198, 404) > 4000, 'the hero panel (portrait + weapon) is painted');
  assert.ok(band(cv, 418, 568) > 4000, 'the stats panel is painted');
  assert.ok(band(cv, 582, 778) > 6000, 'the boss panel is painted');
  assert.ok(band(cv, 792, 884) > 1000, 'the drops strip is painted');
  assert.ok(band(cv, 960, 990) > 200, 'the footer is painted');
  const cw = (800 - 72) / 3;                                   // three boss cells, ✓ marks at y = 582 + 182
  for (let i = 0; i < 3; i++) assert.ok(colourNear(cv, Math.round(36 + cw * (i + 0.5)), 764, [102, 224, 122]), `boss ${i + 1} has a green ✓ on a cleared run`);
});

test('a lost run counts the boss deaths the run saw, not the marker time', async () => {
  const cv = await card({ ...baseRes(), cleared: false, time: 400, bosses: 1, drops: [], reward: { coins: 40, xp: 12 }, levelUp: 0 }, hero, s1);
  const cw = (800 - 72) / 3;
  assert.ok(colourNear(cv, Math.round(36 + cw * 0.5), 764, [102, 224, 122]), 'one boss killed: the first is down');
  assert.ok(colourNear(cv, Math.round(36 + cw * 1.5), 764, [224, 74, 74]), 'the second marker passed but it never died');
  assert.ok(colourNear(cv, Math.round(36 + cw * 2.5), 764, [224, 74, 74]), 'the third marker passed but it never died');
});

test('a lost run shows the red banner and only the bosses whose marker passed', async () => {
  const cv = await card({ ...baseRes(), cleared: false, time: 75, drops: [], reward: { coins: 40, xp: 12 }, levelUp: 0 }, hero, s1);
  assert.deepEqual(px(cv, 60, 150), [224, 74, 74, 255], 'a loss banner is red');
  const cw = (800 - 72) / 3;
  assert.ok(colourNear(cv, Math.round(36 + cw * 0.5), 764, [102, 224, 122]), 'the first boss (marker 1:00) is down at 1:15');
  assert.ok(colourNear(cv, Math.round(36 + cw * 1.5), 764, [224, 74, 74]), 'the second boss (3:00) is still up');
  assert.ok(colourNear(cv, Math.round(36 + cw * 2.5), 764, [224, 74, 74]), 'the third boss (5:00) is still up');
  assert.ok(band(cv, 960, 990) > 200, 'without drops the footer still stands');
});

test('a co-op run lists the party and marks my hero', async () => {
  const res = { ...baseRes(), multi: true, party: [
    { name: 'Bohatýr', cls: 'bohatyr', level: 7 },
    { name: 'Vědma', cls: 'vedma', level: 5 },
    { name: 'Golem', cls: 'golem', level: 6 },
  ] };
  const cv = await card(res, hero, s1);
  assert.ok(band(cv, 198, 422) > 8000, 'the party panel is painted (three portraits + names)');
  const cw3 = (800 - 72) / 3;                                                      // three party cells
  assert.ok(colourNear(cv, 36 + 6, 300, [255, 210, 63]), 'my cell carries the golden frame');
  assert.deepEqual(px(cv, 36 + 40, 300), [43, 33, 64, 255], 'inside my frame it is the panel, not gold');
  assert.ok(colourNear(cv, 36 + cw3 * 1.5 + 12, 379, [243, 238, 252]), 'the second member`s name is painted in the text colour');
  assert.ok(band(cv, 436, 586) > 4000, 'the stats panel sits below the taller party panel');
});

test('a co-op team mate wears the skin the lobby sent; an unknown id and my own cell are unchanged', async () => {
  const mk = (skin) => ({ ...baseRes(), multi: true, party: [
    { name: 'Bohatýr', cls: 'bohatyr', level: 7, me: true },
    { name: 'Vědma', cls: 'vedma', level: 5, skin },
  ] });
  const cell = (cv, k) => { const cw = (800 - 72) / 2, out = []; for (let j = 250; j < 360; j++) for (let i = Math.round(36 + cw * k); i < Math.round(36 + cw * (k + 1)); i++) out.push(px(cv, i, j).join()); return out.join('|'); };
  const plain = await card(mk(''), hero, s1), gold = await card(mk('zlaty'), hero, s1), junk = await card(mk('nahodny-kod'), hero, s1);
  assert.notEqual(cell(gold, 1), cell(plain, 1), 'the team mate portrait changes with a known skin');
  assert.equal(cell(junk, 1), cell(plain, 1), 'an unknown skin id falls back to the default look');
  assert.equal(cell(gold, 0), cell(plain, 0), 'my own cell is not affected by a team mate skin');
});

test('a custom run paints the modifiers instead of the rewards', async () => {
  const cv = await card({ ...baseRes(), custom: true, reward: null, modList: 'HP nepřátel ×1.5 · Poškození nepřátel ×2.0', drops: [] }, hero, s1);
  assert.ok(band(cv, 0, 120) > 500, 'the header is painted');
  assert.ok(band(cv, 126, 184) > 10000, 'the banner is painted');
  assert.ok(band(cv, 418, 568) > 4000, 'the stats panel (time, kills, modifiers) is painted');
});

test('without a dungeon (defensive) the card still renders the hero and the footer', async () => {
  const cv = await card({ ...baseRes(), dun: null, drops: [] }, hero, null);
  assert.ok(band(cv, 0, 120) > 500, 'the header falls back to the multiplayer label');
  assert.ok(band(cv, 198, 404) > 4000, 'the hero panel is painted');
  assert.ok(band(cv, 960, 990) > 200, 'the footer is painted');
});

// ---------- the wiring: the button, the modal, the strings ----------
const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const main = read('public/js/main.js'), css = read('public/style.css'), i18n = read('public/js/i18n.js');

test('the result screen carries the Share button next to Again/Next/Menu and wires it', () => {
  assert.match(main, /data-act="share"[^>]*>\s*↗ \$\{t\('share'\)\}/, 'the Share button sits next to the other result buttons');
  assert.match(main, /if \(e\.target\.closest\('\[data-act=share\]'\)\) return shareRun\(res\);/, 'the click calls shareRun');
  assert.match(main, /import \{ drawHeld, generateResultImage \} from '\.\/render\.js';/, 'main.js imports the card builder');
  assert.match(main, /navigator\.share\(\{ title: 'BÁJNÁ HORDA'[\s\S]*?files: \[file\(\)\] \}/, 'the native share sends the PNG file');
  assert.match(main, /a\.download = 'bajna-horda\.png'/, 'the fallback downloads the PNG');
  assert.match(main, /party: \(\[\]\)|party: \[/, 'the result object carries the party');
  assert.match(main, /party: \(S\.room\?\.members \|\| \[\]\)\.map\(\(q\) => \(\{[^}]*skin: q\.skin/, 'the co-op party carries each member skin');
});

test('the share modal and the toast have styles, and the strings exist in both languages', () => {
  assert.match(css, /\.sharebox \.card/, 'the modal card is styled');
  assert.match(css, /\.shareimg \{/, 'the preview image is styled');
  assert.match(css, /\.stoast \{/, 'the toast is styled');
  for (const k of ['save', 'saved', 'close', 'share_err']) {
    assert.match(i18n, new RegExp(`${k}: '[^']+'`, 'g'), `${k} has a Czech string`);
    assert.ok((i18n.match(new RegExp(`\\b${k}: '`, 'g')) || []).length >= 2, `${k} exists in both cs and en`);
  }
});