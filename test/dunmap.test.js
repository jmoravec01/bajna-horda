// single-player dungeon map: serpentine layout, node states from the profile, trail squares, unlock hint
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DUNGEONS } from '../shared/data.js';
import { newProfile } from '../shared/meta.js';
import { MAP_COLS, MAP_ROW_H, MAP_NODE, mapCell, mapRows, nodeStates, mapPositions, mapDots, unlockFrom } from '../public/js/dunmap.js';

const SINGLE = DUNGEONS.single;
const profileAt = (progress, best = {}) => ({ ...newProfile(), progress: { ...newProfile().progress, single: progress }, best });

test('every single dungeon gets exactly one node, rows hold MAP_COLS nodes', () => {
  assert.equal(SINGLE.length, 28);
  assert.equal(mapRows(SINGLE.length), 6);
  const cells = SINGLE.map((_, i) => mapCell(i));
  assert.equal(new Set(cells.map((c) => c.row + ':' + c.col)).size, SINGLE.length, 'no two nodes share a cell');
  for (const c of cells) assert.ok(c.col >= 0 && c.col < MAP_COLS);
});

test('the path is serpentine: consecutive nodes are neighbours (same row, or same column at the turn)', () => {
  for (let i = 0; i + 1 < SINGLE.length; i++) {
    const a = mapCell(i), b = mapCell(i + 1);
    const horizontal = a.row === b.row && Math.abs(a.col - b.col) === 1;
    const turn = a.col === b.col && b.row === a.row + 1;
    assert.ok(horizontal || turn, `node ${i} -> ${i + 1}`);
  }
  assert.deepEqual(mapCell(5), { row: 1, col: 4 }, 'row 1 runs right to left');
});

test('node positions stay inside the box: x in 0..100 %, y on the row grid', () => {
  for (const p of mapPositions(SINGLE.length)) {
    assert.ok(p.x > 0 && p.x < 100);
    assert.equal(p.y, p.row * MAP_ROW_H + (MAP_ROW_H - MAP_NODE - 26) / 2);
    assert.ok(p.y + MAP_NODE + 26 <= MAP_ROW_H + p.row * MAP_ROW_H);
  }
});

test('fresh profile: first dungeon open, the rest locked, nothing cleared', () => {
  const st = nodeStates(SINGLE, profileAt(1));
  assert.equal(st[0].state, 'open');
  assert.ok(st.slice(1).every((s) => s.state === 'locked'));
});

test('progress N: dungeons before N-1 are cleared, N-1 is the open frontier, the rest locked', () => {
  const st = nodeStates(SINGLE, profileAt(4));
  assert.deepEqual(st.map((s) => s.state).slice(0, 6), ['cleared', 'cleared', 'cleared', 'open', 'locked', 'locked']);
});

test('a best time on record marks a node cleared even when its successor is not open', () => {
  const st = nodeStates(SINGLE, profileAt(1, { s1: 200 }));
  assert.equal(st[0].state, 'cleared');
  assert.equal(st[1].state, 'locked');
});

test('the locked node names the dungeon to clear first (the previous one)', () => {
  const st = nodeStates(SINGLE, profileAt(2));
  assert.equal(unlockFrom(st, 2), SINGLE[1].id);
  assert.equal(unlockFrom(st, 1), null, 'open node: no hint');
  assert.equal(unlockFrom(st, 0), null, 'first node never needs a hint');
});

test('lock state agrees with shared/meta.js unlocked() for every progress value', async () => {
  const { unlocked } = await import('../shared/meta.js');
  for (let p = 0; p <= SINGLE.length; p++) {
    const prof = profileAt(p), st = nodeStates(SINGLE, prof);
    SINGLE.forEach((d, i) => assert.equal(st[i].state !== 'locked', unlocked(prof, d), `progress ${p}, ${d.id}`));
  }
});

test('trail: one run of squares per neighbour pair; a square is done when its source node is cleared', () => {
  const st = nodeStates(SINGLE, profileAt(3));
  const dots = mapDots(st);
  assert.equal(dots.length, (SINGLE.length - 1) * 4);
  assert.ok(dots.slice(0, 4).every((d) => d.done), 'between cleared nodes 0 and 1');
  assert.ok(dots.slice(8, 12).every((d) => !d.done), 'from the open node 2 onwards: not done');
  const turn = dots.filter((d) => d.vertical);
  assert.equal(turn.length, 4 * (mapRows(SINGLE.length) - 1), 'four squares per row turn');
});
