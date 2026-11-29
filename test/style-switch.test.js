// The style switch: the settings dialog in main.js (Vzhled/Look), ?style= on the dev pages and
// setStyle() in sprites.js, which dev/compare.html uses to build both looks from one module
// instance. Classic sprites must stay pixel-identical to main.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installCanvasStub, painted } from '../tools/canvas-stub.mjs';
installCanvasStub();
const sp = await import('../public/js/sprites.js');       // namespace: STYLE is a live let, read via sp.STYLE
const { heroSprite, enemySprite, armSprite, ground, setStyle } = sp;
const { bossSprite } = await import('../public/js/bosses.js');
const { DUNGEONS } = await import('../shared/data.js');

const fnv = (cv) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < cv.ctx.buf.length; i++) { h ^= cv.ctx.buf[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return ('00000000' + h.toString(16)).slice(-8);
};

// ---------- setStyle(): both looks from one page, the way dev/compare.html does it ----------
test('setStyle rebuilds the sprites in the new style and back, from the same module', () => {
  setStyle('classic');
  const c1 = heroSprite('bohatyr', 0), boss1 = bossSprite('fox')[0], g1 = ground(document.createElement('canvas').getContext('2d'), DUNGEONS.single[0]).img;
  const hClassic = fnv(c1), bClassic = fnv(boss1), tClassic = fnv(g1);

  setStyle('voxel');                                   // the module the game uses, now in the new look
  const v1 = heroSprite('bohatyr', 0), bossV = bossSprite('fox')[0], gV = ground(document.createElement('canvas').getContext('2d'), DUNGEONS.single[0]).img;
  assert.equal(sp.STYLE, 'voxel');
  assert.notEqual(fnv(v1), hClassic, 'the hero looks different in voxel');
  assert.notEqual(fnv(bossV), bClassic, 'the boss looks different in voxel');
  assert.notEqual(fnv(gV), tClassic, 'the ground tile looks different in voxel');
  assert.ok(v1.width > c1.width || v1.height > c1.height, 'the voxel pass adds its padding');
  assert.equal(v1.lw, c1.lw, 'the logical art size does not change');

  setStyle('classic');                                 // and back, byte for byte
  assert.equal(sp.STYLE, 'classic');
  assert.equal(fnv(heroSprite('bohatyr', 0)), hClassic, 'the classic hero is reproducible');
  assert.equal(fnv(bossSprite('fox')[0]), bClassic, 'the classic boss is reproducible');
  assert.equal(fnv(ground(document.createElement('canvas').getContext('2d'), DUNGEONS.single[0]).img), tClassic, 'the classic ground is reproducible');
  
});

test('setStyle covers every cached sprite family and refuses a wrong style', () => {
  const pal = ['#4fc3f7', '#2a6a8a', '#fff'];
  const samples = (s) => [
    heroSprite('morana', 1), enemySprite('wolf', pal)[0], armSprite('sabre4'),
    enemySprite('imp', pal)[1], heroSprite('golem', 0), armSprite('whip2'),
  ].map(fnv);
  setStyle('classic'); const a = samples();
  setStyle('voxel'); const b = samples();
  setStyle('nonsense'); assert.equal(sp.STYLE, 'voxel', 'only voxel and classic are accepted');
  assert.notDeepEqual(a, b, 'every family was rebuilt in voxel');
  setStyle('classic');
  assert.deepEqual(samples(), a, 'every family was rebuilt classic again');
});

test('both styles stay readable: the voxel and the classic sprites paint pixels', () => {
  for (const s of ['classic', 'voxel']) {
    setStyle(s);
    assert.ok(painted(heroSprite('bohatyr', 0)) > 50, `${s}: the hero paints`);
    assert.ok(painted(bossSprite('mamut')[0]) > 300, `${s}: the boss paints`);
    assert.ok(painted(enemySprite('slime', ['#4fc3f7', '#2a6a8a', '#fff'])[0]) > 20, `${s}: the enemy paints`);
  }
  setStyle('voxel');
});

// ---------- the settings dialog in main.js ----------
const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const main = read('public/js/main.js');
const i18n = read('public/js/i18n.js');

test('main.js has a settings screen with the Look switch, saved to localStorage and reloaded', () => {
  assert.match(main, /settings\(back\)\s*\{/, 'a settings screen exists');
  assert.match(main, /data-style="\$\{s\}"|data-style=/, 'both looks are offered as buttons');
  assert.match(main, /localStorage\.horde_style = s/, 'the choice is saved to localStorage.horde_style');
  assert.match(main, /location\.reload\(\)/, 'changing the look reloads the page');
  assert.match(main, /data-go="settings" data-back="\$\{back \|\| 'title'\}"/, 'the settings screen is reachable from the topbar');
  assert.match(main, /data-go="settings" data-back="title"/, 'the title screen offers it too');
  assert.match(main, /topbar\(back === 'title' \? 'title' : 'home'\)/, 'the back button returns to the origin');
  assert.match(main, /t\('look'\)/, 'the dialog shows the Look label');
  assert.match(main, /STYLE === s/, 'the active look is marked on the button');
});

test('i18n.js carries the Look texts in Czech and English', () => {
  const cs = i18n.slice(i18n.indexOf('\n  cs: {'), i18n.indexOf('\n  en: {'));
  const en = i18n.slice(i18n.indexOf('\n  en: {'));
  for (const k of ['settings', 'look', 'look_d', 'style_voxel', 'style_classic']) {
    assert.match(cs, new RegExp(`\\b${k}:\\s*'[^']+'`), `${k} has a cs text`);
    assert.match(en, new RegExp(`\\b${k}:\\s*'[^']+'`), `${k} has an en text`);
  }
  assert.match(cs, /style_classic: 'Klasický'/, 'cs offers Klasický');
  assert.match(en, /style_classic: 'Classic'/, 'en offers Classic');
  assert.match(cs, /look: 'Vzhled'/, 'cs labels the row Vzhled');
  assert.match(en, /look: 'Look'/, 'en labels the row Look');
});

// ---------- the dev pages ----------
const devPage = (name) => read('public/dev/' + name);
for (const name of ['bosses.html', 'dungeons.html', 'weapons.html']) {
  test(`dev/${name} takes ?style= before it imports sprites.js`, () => {
    const html = devPage(name);
    const scriptEnd = html.indexOf('</script>');
    const importAt = html.indexOf('type="module"');
    assert.ok(importAt > scriptEnd || html.indexOf('URLSearchParams') < importAt,
      'the ?style= reader runs in a plain script before the hoisted module imports');
    assert.match(html, /URLSearchParams\(location\.search\)\.get\('style'\)/, `${name} reads ?style=`);
    assert.match(html, /localStorage\.horde_style = q/, `${name} saves the style before the import`);
    assert.match(html, /\?style=classic/, `${name} links both looks`);
  });
}

test('dev/compare.html builds the classic column first and the voxel one from the same modules', () => {
  const html = devPage('compare.html');
  assert.match(html, /setStyle\('classic'\);[\s\S]*setStyle\('voxel'\)/, 'classic is filled first, then the style is switched');
  assert.match(html, /const saved = localStorage\.horde_style \|\| ''[\s\S]*localStorage\.horde_style = saved/, 'the browser keeps its own look afterwards');
  assert.match(html, /import \{[^}]*setStyle[^}]*\} from '\.\.\/js\/sprites\.js'/, 'setStyle comes from sprites.js');
  for (const [re, what] of [[/CLASSES/, '12 heroes'], [/archs/, '9 enemies'], [/BOSS_DESIGNS\.slice\(0, 6\)/, '6 bosses'], [/objSprite\(WEAPONS\.indexOf\(w\)\)/, '6 weapons'], [/DUNGEONS\.single\.slice\(0, 3\)/, '3 ground tiles']])
    assert.match(html, re, `compare.html covers ${what}`);
});

test('every dev page still imports shared/data.js, not the old js/data.js', () => {
  for (const name of ['bosses.html', 'dungeons.html', 'weapons.html', 'compare.html'])
    assert.ok(!devPage(name).includes('../js/data.js'), `${name} must not import the removed js/data.js`);
});