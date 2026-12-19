// juice.js proc marks: which hits get a mark, the per-kind throttle, the shapes, and the life/prune
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const {
  addProc, drawProcs, procDots, PROC_LIFE, PROC_GAP, MAX_PROCS, getProcs,
  pruneJuice, clearJuice,
} = await import('../public/js/juice.js');

const fresh = () => clearJuice();

test('only bleed (4), stun (8) and heal (16) hits get a mark', () => {
  fresh();
  addProc(10, 10, 0, 1000);
  addProc(10, 10, 1, 1000);   // crit alone: no mark
  addProc(10, 10, 2, 1000);   // type bonus alone: no mark
  assert.equal(getProcs().length, 0);
  addProc(10, 10, 4, 1000);
  addProc(50, 10, 8, 1000);
  addProc(90, 10, 16, 1000);
  assert.deepEqual(getProcs().map((p) => p.kind), [4, 8, 16]);
});

test('one mark per hit, bleed beats stun beats heal', () => {
  fresh();
  addProc(0, 0, 4 | 8 | 16, 1000);
  assert.deepEqual(getProcs().map((p) => p.kind), [4]);
  fresh();
  addProc(0, 0, 8 | 16, 1000);
  assert.deepEqual(getProcs().map((p) => p.kind), [8]);
});

test('the same kind is throttled for PROC_GAP ms, another kind is not', () => {
  fresh();
  assert.equal(PROC_GAP, 120);
  addProc(0, 0, 4, 1000);
  addProc(0, 0, 4, 1000 + PROC_GAP - 1);   // too soon: dropped
  addProc(0, 0, 8, 1000 + PROC_GAP - 1);   // another kind: kept
  addProc(0, 0, 4, 1000 + PROC_GAP);       // at the gap: kept
  assert.deepEqual(getProcs().map((p) => p.kind), [4, 8, 4]);
});

test('at most MAX_PROCS marks live; the oldest goes first', () => {
  fresh();
  for (let i = 0; i < MAX_PROCS + 5; i++) addProc(i, 0, 16, 1000 + i * PROC_GAP);
  assert.equal(getProcs().length, MAX_PROCS);
  assert.equal(getProcs()[0].x, 5);
});

test('shapes: two drops, three stars, a plus; all 2 px blocks inside the reach', () => {
  assert.equal(procDots(4, 0.5).length, 2);
  assert.equal(procDots(8, 0.5).length, 3);
  assert.equal(procDots(16, 0.5).length, 5);
  for (const kind of [4, 8, 16]) {
    for (const k of [0, 0.25, 0.5, 0.75, 0.99]) {
      for (const [dx, dy] of procDots(kind, k)) {
        assert.ok(Math.abs(dx) <= 12 && dy >= -20 && dy <= 14, `kind ${kind} k ${k}: ${dx},${dy}`);
      }
    }
  }
});

test('life: a mark is gone after its PROC_LIFE, pruneJuice removes it', () => {
  fresh();
  addProc(0, 0, 4, 1000);
  addProc(0, 0, 8, 1000);
  pruneJuice(1000 + PROC_LIFE[4]);
  assert.deepEqual(getProcs().map((p) => p.kind), [8]);
  pruneJuice(1000 + PROC_LIFE[8]);
  assert.equal(getProcs().length, 0);
});

test('drawProcs paints 2x2 blocks and nothing once the mark is spent', () => {
  fresh();
  addProc(100, 100, 8, 1000);
  const calls = [];
  const ctx = { globalAlpha: 1, fillStyle: '', fillRect: (...a) => calls.push(a) };
  drawProcs(ctx, 0, 0, 1000 + 100);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((c) => c[2] === 2 && c[3] === 2));
  calls.length = 0;
  drawProcs(ctx, 0, 0, 1000 + PROC_LIFE[8]);
  assert.equal(calls.length, 0);
  assert.equal(ctx.globalAlpha, 1);
});
