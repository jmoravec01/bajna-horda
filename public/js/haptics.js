// Vibrace (haptics) and auto-pause rules, client only. No DOM and no imports at load time, so node can test them.
// The Vibrace toggle defaults ON on touch devices (coarse pointer) and OFF elsewhere; navigator.vibrate is optional,
// so on an unsupported browser every call is a no-op.
export const HAPTIC_PATTERNS = { hit: 40, level: [30, 40, 30], boss: [80, 60, 120] };

export const defaultHaptic = (coarsePointer) => coarsePointer === true;

export function hapticPattern(kind) {
  return Object.prototype.hasOwnProperty.call(HAPTIC_PATTERNS, kind) ? HAPTIC_PATTERNS[kind] : null;
}

// plays the pattern for one event when the toggle is on, reduced motion is off and the device can vibrate
export function vibrateFor(kind, prefs, nav = globalThis.navigator) {
  if (!prefs || prefs.haptic !== true || prefs.reduce) return false;
  const pattern = hapticPattern(kind);
  if (pattern === null || typeof nav?.vibrate !== 'function') return false;
  nav.vibrate(pattern);
  return true;
}

// auto-pause: only a solo run that is live (not a replay, not a server room) pauses when the tab gets hidden
export function shouldAutoPause(prefs, ctx) {
  return !!prefs && prefs.autoPause === true && ctx.hidden === true && ctx.mode === 'single' && !ctx.replay && !ctx.net && !ctx.paused;
}

// the low-HP pulse shows below this share of max hp, and only when its toggle is on
export const LOW_HP_RATIO = 0.25;
export const lowHpOn = (prefs, ratio) => prefs?.lowHp !== false && ratio < LOW_HP_RATIO;
