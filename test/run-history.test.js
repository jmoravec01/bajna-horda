import test from 'node:test';
import assert from 'node:assert/strict';
import { addRun, cleanRuns, runRow, RUN_CAP } from '../public/js/runhist.js';
import { DUNGEONS } from '../shared/data.js';

const row = (i, extra = {}) => ({ dun: 's1', time: 60 + i, cleared: false, kills: i, at: 1700000000000 + i, ...extra });

test('addRun: newest first, capped at 20, the oldest rows fall off', () => {
  let list = [];
  for (let i = 0; i < 25; i++) list = addRun(list, row(i));
  assert.equal(list.length, RUN_CAP);
  assert.equal(RUN_CAP, 20);
  assert.equal(list[0].kills, 24);
  assert.equal(list.at(-1).kills, 5);
});

test('addRun does not mutate the list it got and accepts junk as empty', () => {
  const a = [row(1)];
  const b = addRun(a, row(2));
  assert.equal(a.length, 1);
  assert.equal(b.length, 2);
  assert.deepEqual(addRun(undefined, row(3)), [row(3)]);
});

test('cleanRuns drops rows that are not what addRun wrote', () => {
  const good = row(1, { cleared: true });
  const bad = [null, 'x', { ...row(2), time: NaN }, { ...row(3), cleared: 'yes' }, { ...row(4), dun: 7 }, { ...row(5), at: undefined }];
  assert.deepEqual(cleanRuns([good, ...bad]), [good]);
  assert.deepEqual(cleanRuns('nope'), []);
  assert.equal(cleanRuns(Array.from({ length: 30 }, (_, i) => row(i))).length, RUN_CAP);
});

test('runRow: m:ss time, dd.mm. hh:mm local date, whole kills', () => {
  const d = new Date(2026, 11, 5, 7, 4);
  const x = runRow({ dun: 's1', time: 125.9, cleared: true, kills: 42.4, at: d.getTime() });
  assert.deepEqual(x, { time: '2:05', date: '05.12. 07:04', kills: 42, cleared: true });
});

test('every dungeon id is a string the history can store and look up', () => {
  for (const d of DUNGEONS.single) assert.equal(typeof d.id, 'string');
});

test('main.js wires the runs tab, the save on result and the i18n keys exist', async () => {
  const { readFile } = await import('node:fs/promises');
  const main = await readFile(new URL('../public/js/main.js', import.meta.url), 'utf8');
  const i18n = await readFile(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
  assert.match(main, /\['runs', 'bes_tab_runs'\]/);
  assert.match(main, /savedRunRes\.has\(res\)/);
  assert.match(main, /store\.d\.runs = addRun\(/);
  for (const k of ['bes_tab_runs', 'run_won', 'run_lost', 'runs_none']) {
    assert.ok(i18n.includes(k + ':'), k + ' in i18n');
  }
});

test('bestiary monsters: a grid entry without a sprite is a boss archetype (the grid skips it, no throw)', async () => {
  const { readFile } = await import('node:fs/promises');
  const { BESTIARY, DUNGEONS } = await import('../shared/data.js');
  const src = await readFile(new URL('../public/js/sprites.js', import.meta.url), 'utf8');
  const art = src.match(/const ART = \{([\s\S]*?)\n\};/)[1];
  const sprite = new Set([...art.matchAll(/^\s*([a-z_0-9]+)\s*:/gm)].map((m) => m[1]));
  assert.ok(sprite.size >= 60 && sprite.has('ogre'));
  const bossArch = new Set([...DUNGEONS.single, ...DUNGEONS.multi].map((d) => d.boss.arch));
  const noSprite = Object.keys(BESTIARY).filter((id) => !sprite.has(id));
  assert.ok(noSprite.length > 0 && noSprite.every((id) => bossArch.has(id)), noSprite.join(','));
  const main = await readFile(new URL('../public/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /Object\.entries\(BESTIARY\)\.filter\(\(\[id\]\) => hasEnemyArt\(id\)\)/);
});
