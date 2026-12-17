// Render scale (Settings: Auto / 1x / 2x): how many canvas pixels one world unit gets. Pure functions only (no DOM),
// so node can test the pref resolution and the Auto switch. The canvas CSS size never changes; only the backing store.
export const RSCALES = ['auto', '1x', '2x'];
export const RSCALE_DEFAULT = '1x';
// Auto thresholds, in ms of frame work (update + draw, measured in the game loop)
export const AUTO = { up: 12, down: 20, upWin: 3000, downWin: 2000, gap: 5000, stale: 500 };

// Effective pixels per world unit. The existing HD graphics setting (gfx 'hd') already gives 2x and is kept as it was;
// the render scale can only add to it. Low graphics and reduced motion force the render scale back to 1x.
export function resolveRes({ gfx, scale, auto, reduce }) {
  const base = gfx === 'hd' ? 2 : 1;
  if (gfx === 'low' || reduce) return base;
  const want = scale === '2x' ? 2 : scale === 'auto' ? (auto?.res === 2 ? 2 : 1) : 1;
  return Math.max(base, want);
}

export function newAuto() { return { res: 1, last: -Infinity, t0: 0, tPrev: -Infinity, s: [] }; }

// One frame's work time (ms) at `now` (ms). Starts at 1x. Goes to 2x only when the last 3 s average is under 12 ms and
// no frame in that window went over 20 ms. Goes back to 1x when the last 2 s average is over 20 ms. At least 5 s between
// switches; after a switch the samples restart, so one decision never reuses the old resolution's numbers.
export function autoStep(st, now, ms) {
  const fresh = st.tPrev === -Infinity || now - st.tPrev > AUTO.stale;   // the first frame, a tab switch or a stall restarts the window
  const kept = (fresh ? [] : st.s).filter(([t]) => now - t <= AUTO.upWin).concat([[now, ms]]);
  const t0 = fresh ? now : st.t0;
  const avg = (w) => { const xs = kept.filter(([t]) => now - t <= w).map(([, m]) => m); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN; };
  const covered = (w) => now - t0 >= w;
  let res = st.res;
  if (now - st.last >= AUTO.gap) {
    if (res === 1 && covered(AUTO.upWin) && avg(AUTO.upWin) < AUTO.up && kept.every(([, m]) => m <= AUTO.down)) res = 2;
    else if (res === 2 && covered(AUTO.downWin) && avg(AUTO.downWin) > AUTO.down) res = 1;
  }
  if (res !== st.res) return { res, last: now, t0: now, tPrev: now, s: [] };
  return { res, last: st.last, t0, tPrev: now, s: kept };
}

// stored value → a valid setting; anything else is the default
export function cleanRscale(v) { return RSCALES.includes(v) ? v : RSCALE_DEFAULT; }
