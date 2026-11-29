// Builds EVERY sprite in the game in the current style and audits them: nothing empty, nothing over
// 64x64, plus a size/pixel count per category. Also writes an ascii dump of 6 sample sprites to
// /home/hermes/bajna-test/results/voxel-ascii.txt (colour legend included) for review without a browser.
import { installCanvasStub, painted } from './canvas-stub.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
if (process.env.HORDE_STYLE) globalThis.HORDE_STYLE = process.env.HORDE_STYLE;
installCanvasStub();
const { heroSprite, enemySprite, armSprite, objSprite, pickSprite, passiveSprite, bulletSprite } = await import('../public/js/sprites.js');
const { bossSprite, BOSS_DESIGNS } = await import('../public/js/bosses.js');
const { CLASS, DUNGEON, ARMS } = await import('../shared/data.js');

const seen = new Set();                    // (arch,pal) pairs across every dungeon: 9 archetypes, every palette
for (const d of Object.values(DUNGEON)) {
  for (const [arch, pal] of [...d.roster, d.elite]) seen.add(arch + '|' + pal.join(','));
  if (d.boss) seen.add(d.boss.arch + '|' + d.boss.pal.join(','));
}

const audit = [];
const add = (cat, name, s) => { audit.push({ cat, name, s }); };
for (const cls of Object.keys(CLASS)) for (const fr of [0, 1]) add('hero', cls + '/' + fr, heroSprite(cls, fr));
for (const key of seen) { const [arch, pal] = key.split('|'); for (const fr of [0, 1]) add('enemy', arch + '/' + fr + ' ' + key, enemySprite(arch, pal.split(','))[fr]); }
for (const b of BOSS_DESIGNS) for (const fr of [0, 1]) add('boss', b + '/' + fr, bossSprite(b)[fr]);
for (let i = 0; i <= 17; i++) { const s = objSprite(i); if (s) add('icon', String(i), s); }
for (const w of ARMS) add('arm', w.id, armSprite(w.id));
for (const tier of [0, 1, 2, 3, 4, 5, 6]) add('pickup', String(tier), pickSprite(tier));
for (const id of ['srdce', 'boty', 'sila', 'spech', 'magnet', 'moudrost']) add('passive', id, passiveSprite(id));

const problems = [];
for (const { cat, name, s } of audit) {
  if (!s) { problems.push(`${cat} ${name}: missing`); continue; }
  const p = painted(s);
  if (!p) problems.push(`${cat} ${name}: empty`);
  if (s.width > 64 || s.height > 64) problems.push(`${cat} ${name}: ${s.width}x${s.height} exceeds 64x64`);
}
console.log(`built ${audit.length} sprites`);
const cats = {};
for (const a of audit) { const c = cats[a.cat] || (cats[a.cat] = { n: 0, w: 0, h: 0 }); c.n++; c.w = Math.max(c.w, a.s.width); c.h = Math.max(c.h, a.s.height); }
for (const [c, v] of Object.entries(cats)) console.log(`  ${c}: ${v.n} sprites, max canvas ${v.w}x${v.h}`);
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : `OK: nothing empty, nothing over 64x64 (worst ${Math.max(...audit.map((a) => Math.max(a.s.width, a.s.height)))} px)`);

// the ascii dump: six samples covering the sprite categories
const samples = [
  ['hero bohatyr frame 0', heroSprite('bohatyr', 0)],
  ['enemy slime frame 0', enemySprite('slime', ['#4fc3f7', '#2a6a8a', '#fff'])[0]],
  ['boss fox frame 0', bossSprite('fox')[0]],
  ['weapon icon 2 (lightning)', objSprite(2)],
  ['held sword tier 3', armSprite('sword3')],
  ['pickup tier 3 (gem)', pickSprite(3)],
];
const dump = samples.map(([n, s]) => `=== ${n} (${s.width}x${s.height}, ${painted(s)} px) ===\n${s.ascii()}`).join('\n\n');
const out = '/home/hermes/bajna-test/results/voxel-ascii.txt';
mkdirSync('/home/hermes/bajna-test/results', { recursive: true });
writeFileSync(out, dump);
console.log(`ascii dump: ${out}`);