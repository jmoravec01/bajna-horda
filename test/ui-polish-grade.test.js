// ui-polish colour grade (B4): every dungeon id has a theme entry and the
// strength stays at most 12%. The tint layer itself needs a real browser and is
// exercised on public/dev/ui-polish.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installCanvasStub } from '../tools/canvas-stub.mjs';
installCanvasStub();

const { gradeOf, GRADE, GRADE_MAX } = await import('../public/js/ui-polish.js');
const { DUNGEONS } = await import('../shared/data.js');

const IDS = [...DUNGEONS.single, ...DUNGEONS.multi].map((d) => d.id);

test('every dungeon id has a grade theme', () => {
  assert.ok(IDS.length >= 20, `the dungeon list grew: ${IDS.length} ids now`);
  for (const id of IDS) {
    const g = gradeOf(id);
    assert.ok(g, `no grade theme for dungeon ${id}`);
    assert.match(g.col, /^#[0-9a-f]{6}$/i, `${id}: tint colour must be #rrggbb`);
    assert.ok(['multiply', 'overlay'].includes(g.mix), `${id}: blend mode must be multiply or overlay`);
    assert.ok(g.str > 0 && g.str <= GRADE_MAX, `${id}: strength must be in (0, ${GRADE_MAX}]`);
  }
});

test('the theme table holds no stale or unknown dungeon ids', () => {
  assert.deepEqual(Object.keys(GRADE).sort(), [...IDS].sort());
});

test('the strength never exceeds the 12% cap', () => {
  assert.equal(GRADE_MAX, 0.12);
  const worst = Math.max(...IDS.map((id) => gradeOf(id).str));
  assert.ok(worst <= 0.12, `worst strength ${worst}`);
  assert.ok(worst >= 0.05, `a grade must be visible (worst ${worst})`);
});

test('an unknown dungeon id has no theme', () => {
  assert.equal(gradeOf('nope'), null);
  assert.equal(gradeOf(undefined), null);
  assert.equal(gradeOf(''), null);
});