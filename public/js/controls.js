// Remappable keys and gamepad buttons (client only). Pure: no DOM and no imports, so node can test it.
// The keyboard map is the one game.js used to hard-code (WASD/arrows, Esc, 1-5 pings, 6-9 emotes); arrows and Esc
// always work as a fallback, the rest is what the settings screen rebinds. Gamepad: left stick = virtual stick
// (same dead zone as the touch stick), buttons for pause, card pick and the four emotes.

export const STICK_DEADZONE = 0.12;   // the touch stick's dead zone (game.js), reused by the gamepad stick

export const KEY_ACTIONS = ['up', 'down', 'left', 'right', 'pause', 'pick1', 'pick2', 'pick3', 'mark0', 'mark1', 'mark2', 'mark3', 'mark4', 'emo0', 'emo1', 'emo2', 'emo3'];
export const PAD_ACTIONS = ['pause', 'pick', 'emo0', 'emo1', 'emo2', 'emo3'];

export const DEFAULT_KEYS = Object.freeze({
  up: 'w', down: 's', left: 'a', right: 'd', pause: 'p',
  pick1: 'q', pick2: 'e', pick3: 'r',
  mark0: '1', mark1: '2', mark2: '3', mark3: '4', mark4: '5',
  emo0: '6', emo1: '7', emo2: '8', emo3: '9',
});
// standard gamepad indices: 0 A, 4 LB, 5 RB, 6 LT, 7 RT, 9 Start
export const DEFAULT_PAD = Object.freeze({ pause: 9, pick: 0, emo0: 4, emo1: 5, emo2: 6, emo3: 7 });

// names that can never be bound: Esc is always pause, Tab is the spectator switch, the rest the browser or OS needs
const RESERVED = ['escape', 'tab', 'enter', 'f5', 'f11', 'f12', 'control', 'shift', 'alt', 'meta', 'capslock'];
const NAMED = ['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
export const ARROW_OF = Object.freeze({ up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright' });

// KeyboardEvent.key → the stored name: lower case, the space bar is 'space'
export const keyName = (k) => (k === ' ' ? 'space' : String(k ?? '').toLowerCase());
export const bindableKey = (k) => typeof k === 'string' && !RESERVED.includes(k) &&
  (NAMED.includes(k) || (k.length === 1 && k > ' ' && k <= '~'));
export const bindablePad = (b) => Number.isInteger(b) && b >= 0 && b <= 31;
// the arrows are the fallback for the four moves only, so they cannot be bound to anything else
const keyFor = (action, k) => bindableKey(k) && (!k.startsWith('arrow') || Object.prototype.hasOwnProperty.call(ARROW_OF, action));

// which action a key is bound to ('' = none); arrows are the fallback for the four moves
export function actionFor(keys, k) {
  for (const a of KEY_ACTIONS) if (keys[a] === k) return a;
  for (const a of Object.keys(ARROW_OF)) if (ARROW_OF[a] === k) return a;
  return '';
}

// stored bindings → a full, conflict-free map. A bad or missing value takes the default; a value that another
// action already holds takes its default too; if even that clashes, the whole map falls back to the defaults.
function resolve(raw, actions, defaults, valid) {   // valid(action, value)
  const out = {}, used = new Map();
  for (const a of actions) {
    let v = raw && Object.prototype.hasOwnProperty.call(raw, a) && valid(a, raw[a]) ? raw[a] : defaults[a];
    if (used.has(v)) v = defaults[a];
    if (used.has(v)) return { ...defaults };
    out[a] = v; used.set(v, a);
  }
  return out;
}
export const sanitizeKeys = (raw) => resolve(raw, KEY_ACTIONS, DEFAULT_KEYS, keyFor);
export const sanitizePad = (raw) => resolve(raw, PAD_ACTIONS, DEFAULT_PAD, (a, b) => bindablePad(b));

// rebind: the key goes to the action; if another action had it, that one gets the old key (a swap). null = refused.
function assign(map, actions, action, value, valid) {
  if (!actions.includes(action) || !valid(action, value)) return null;
  const out = { ...map }, old = out[action];
  const other = actions.find((b) => b !== action && out[b] === value) || null;
  out[action] = value;
  if (other) out[other] = old;
  return { map: out, swapped: other };
}
export const assignKey = (keys, action, key) => assign(keys, KEY_ACTIONS, action, key, keyFor);
export const assignPad = (pad, action, button) => assign(pad, PAD_ACTIONS, action, button, (a, b) => bindablePad(b));

// the player's dead zone setting (Settings > Feel): 4 to 30 %, step 2 %; the default is the old fixed 12 %
export const DZ_MIN = 0.04, DZ_MAX = 0.30, DZ_STEP = 0.02;
// a stored or typed dead zone → a value in range, rounded to the step; anything else gives the default
export function clampDz(v) {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n)) return STICK_DEADZONE;
  const r = Math.round((Math.min(DZ_MAX, Math.max(DZ_MIN, n)) - DZ_MIN) / DZ_STEP) * DZ_STEP + DZ_MIN;
  return Math.round(r * 100) / 100;
}

// left stick → a move vector: inside the dead zone it is [0, 0], outside it grows linearly to length 1
export function stickVec(x, y, dz = STICK_DEADZONE) {
  const l = Math.hypot(x, y);
  if (!Number.isFinite(l) || l < dz) return [0, 0];
  const m = Math.min(1, (l - dz) / (1 - dz));
  return [(x / l) * m, (y / l) * m];
}

// the pad actions whose button is down right now (gp = a Gamepad, or null)
export function padPressed(gp, pad) {
  const on = new Set();
  if (!gp || !gp.buttons) return on;
  for (const a of PAD_ACTIONS) if (gp.buttons[pad[a]]?.pressed) on.add(a);
  return on;
}
