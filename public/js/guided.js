// First-run guided run: four short steps in the hint line (move, fight, pick a card, boss). Each step ends by what the player does,
// or by its time cap, so a slow run never gets stuck. Pure: the game feeds it facts (game.js apply), it returns the next state.
// Skipped by a tap on the hint (game.js) and by finishing the steps; the run itself is unchanged (client only, no sim event).

export const GUIDE_STEPS = [
  { k: 'tut_move', max: 25 },     // done after the hero moved 60 px from its start
  { k: 'tut_fight', max: 10 },    // time only: the hero shoots on its own
  { k: 'tut_cards', max: 60 },    // done after one card pick (picks counter grows)
  { k: 'tut_boss', max: 90 },     // done 6 s after the first boss shows up (bossSeen)
];
export const MOVE_PX = 60;
export const BOSS_READ_S = 6;

// the start: now in seconds, the pick count and the moved distance are measured from here
export const guideStart = (now) => ({ on: true, i: 0, at: now, picks0: 0, bossAt: null });

// ctx: { now (s), picks (pick count since the start), moved (px from the start point), bossSeen (bool, a boss spawned since the start) }
// returns the new guide state (a new object when something changes, the same object otherwise)
export function guideTick(g0, ctx) {
  if (!g0.on) return g0;
  const g = ctx.bossSeen && g0.bossAt == null ? { ...g0, bossAt: ctx.now } : g0;   // the moment the boss showed up
  const cur = GUIDE_STEPS[g.i], dt = ctx.now - g.at;
  let done = dt >= cur.max;
  if (!done) {
    if (cur.k === 'tut_move') done = ctx.moved >= MOVE_PX;
    else if (cur.k === 'tut_fight') done = dt >= 10;
    else if (cur.k === 'tut_cards') done = ctx.picks > g.picks0;
    else if (cur.k === 'tut_boss') done = g.bossAt != null && ctx.now - g.bossAt >= BOSS_READ_S;
  }
  if (!done) return g;
  const i = g.i + 1;
  if (i >= GUIDE_STEPS.length) return { ...g, on: false };
  return { ...g, i, at: ctx.now, picks0: ctx.picks };
}

// the text of the current step; null when the guide is over
export const guideText = (g, t) => (g.on ? t(GUIDE_STEPS[g.i].k) : null);
