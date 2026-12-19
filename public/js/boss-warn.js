// Boss warning text (client only): the HUD label under the boss bar and the subtitle for a telegraph.
// The builders are pure (tested in node); the DOM side is in game.js.

// the text for the move the boss is doing now (me.bm, '' when none): 'Palba!', or the phase when idle
export function bossStatusLabel(bm, phase2, t) {
  if (bm) { const s = t('bm_' + bm); if (s && s !== 'bm_' + bm) return s; }
  return t(phase2 ? 'boss_p2' : 'boss_p1');
}

// the subtitle for a new telegraph: the move text when bm starts or changes, '' otherwise
export function telegraphSubtitle(prevBm, bm, t) {
  if (!bm || bm === prevBm) return '';
  const s = t('bm_' + bm);
  return s && s !== 'bm_' + bm ? s : '';
}

// how long a subtitle stays on screen (ms); reduced motion and gfx low keep the same time, only without animation
export const SUB_MS = 1600;

// the subtitle takes no animation under reduced motion or on the low graphics setting (text stays readable)
export function subStill(prefs) {
  return !!(prefs.reduce || prefs.gfx === 'low');
}

// the screen shake for a telegraphed move: [px, ms] for the heavy ones (a slam, a bell, a leap, a charge), null for the rest.
// shake() already scales by the shake slider and turns off under reduced motion; this only picks the size.
const MOVE_SHAKE = { slam: [6, 450], toll: [4, 500], leap: [4, 300], charge: [3, 250] };
export function bossMoveShake(bm) {
  const s = bm && Object.prototype.hasOwnProperty.call(MOVE_SHAKE, bm) ? MOVE_SHAKE[bm] : null;
  return s ? [s[0], s[1]] : null;
}
