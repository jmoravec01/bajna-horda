# POLISH-PLAN: readable colours + boss/kill effects (client only)

Two lanes, both CLIENT ONLY. Do not touch `shared/sim.js`, `server-rs/`, `shared/data.js` game numbers
(only the `bg` colour arrays named below). The sims must stay identical; nothing here may change a snapshot.

Lane A = colours (branch `polish-colors`), lane B = effects (branch `polish-fx`).
Lane B puts its code in the NEW file `public/js/fx.js`; it only adds a few hook lines in `render.js` / `game.js` / `audio.js`.
Lane A owns the bullet / hazard / enemy / HUD drawing code. Do not edit the other lane's areas.

Run tests: `node --test test/*.test.js` must stay green before every commit (only the tests this plan names may change).

## Problem (measured, WCAG contrast ratio of colour vs ground average; below 3 is hard to read)

| Map | bullet `#ff5a3a` | hazard `#ff3030` |
|---|---|---|
| s1 Meadow (ground 59,115,54) | 1.8 | 1.5 |
| m3 Glacier (ground 111,134,145) | 1.2 | 1.0 |
| the other 8 | 2.7-5.1 | 2.7-4.3 |

The current test (`max RGB channel diff >= 0.25`) passes these, so it is the wrong metric. New metric: WCAG contrast
ratio `(L1+.05)/(L2+.05)` with relative luminance `L = .2126 R + .7152 G + .0722 B` after sRGB linearisation
(`v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4`).

## LANE A: colours

A1. `tools/contrast.mjs` (new): exports `contrast(hexA, rgbArray01)` and `groundAvg(dungeon)`; run as a script it prints a
table: dungeon id, ground avg, ratio of every outline colour below. (Start from the canvas-stub approach in `test/readability.test.js`.)

A2. Enemy bullets get a 1 px light outline. In `public/js/sprites.js` `bulletSprite(col)`: sprite grows from 3x3 to 5x5:
outer 1 px ring `#ffffff` (corners cut), inside the existing 3x3 cube in `col`, centre pixel stays the white hot core.
Cache key unchanged. `render.js` centres by `s.width >> 1`, so nothing else changes. Hit circle is in the sim: untouched.
Acceptance: for all 10 dungeons the outer ring colour `#ffffff` has ratio >= 3.0 versus the ground average
(Meadow: 5.5, Glacier needs the A5 darkening to pass).

A3. Hazards (`render.js` section "hazards (hz)"), aoe kind 0: keep the red disc at alpha 0.28 (pulse as now) but
- the outline ring becomes 2 px: outer `#ffffff`, inner `#ff3030` (draw the white ring with radius r+1, then the red one with r),
- a telegraph fill: a second disc of radius `r * (1 - fuse/f0)` in `#ff3030` alpha 0.45 that grows to the full radius as the fuse runs
  out (`f0` = the largest fuse seen for that hazard id; keep it in a `Map` on the Scene keyed by `h[0]`, delete when the id disappears).
Zone kind 1: the disc stays `#8a4a8a` alpha 0.25 and gets a 1 px `#e0b0ff` ring.
Acceptance: ring `#ffffff` ratio >= 3.0 on all 10 grounds.

A4. Enemies: in `sprites.js` `enemySprite` is cached per (archetype, palette). Add `outlined(sprite, groundAvg)` used by `render.js` so that an
enemy sprite whose average opaque colour has ratio < 2.0 versus the ground average of the current dungeon gets a 1 px outline: `#ffffff` if the ground
average luminance < 0.3 else `#10081a`. Compute once per (sprite, dungeon id) and cache. Bosses (type 6..8) are never outlined (they already have the red aura).
Acceptance: unit test with the stub canvas: s1 Meadow + a slime (green) gets an outline, an ogre on s2 does not.

A5. Ground palette tweaks (`shared/data.js`, ONLY the `bg` arrays of `m3` Glacier, then `s1` Meadow if needed): darken m3 by multiplying each RGB
channel by 0.78 and s1 not at all unless the white ring measures < 3.0. Goal: white ring ratio >= 3.0 on every map, ground still clearly "ice"/"grass".
`node tools/gen-data.mjs` afterwards (it writes `server-rs/data.json`: commit it; this does not change the sim, only `bg`).

A6. Elites (enemy type 5, `e[1] === 5` in `render.js`) get a pulsing golden ring: `ring(ctx, px, cy, rr, '#ffd23f', 0.5 + 0.4*sin(now/220))`
with `rr = (max(w,h)>>1) + 3`, drawn under the sprite, plus `disc` alpha 0.12 of the same colour. Same code spot as the boss aura (line with `ff3030`).

A7. HUD (`public/style.css`): `.bm` boss miniatures get `filter: drop-shadow(1px 0 0 #fff) drop-shadow(-1px 0 0 #fff) drop-shadow(0 1px 0 #fff) drop-shadow(0 -1px 0 #fff)`;
the killed ones (`.done`) keep that outline in grey. HUD text (`.hud b`, `.hpt`, `.kills`) gets `text-shadow: 0 1px 0 #000, 1px 0 0 #000, -1px 0 0 #000, 0 -1px 0 #000`.
Keep the voxel tests green (`test/ui-voxel.test.js`: segmented bars).

A8. Test: in `test/readability.test.js` ADD a test per dungeon `${d.id}: bullet outline, hazard ring and gems keep WCAG contrast >= 3.0`:
for `#ffffff` (bullet ring and hazard ring) assert ratio >= 3.0 versus the ground average. Keep the old tests (adapt only if the bullet sprite size makes them fail).
Print the table (`tools/contrast.mjs`) into the final message.

## LANE B: effects (new file `public/js/fx.js`)

All effects respect `window.matchMedia('(prefers-reduced-motion: reduce)').matches`: then shake amplitude 0, no flash, no darkening (particles and banner still show).
Live particle cap: 200 (drop the oldest).

B1. `fx.js` exports:
- `shake(amp, ms)` and `shakeOffset(now)` -> `[dx, dy]` integer pixels, amplitude decays linearly to 0 over `ms`, direction random each frame (use `Math.random`, this is client only).
- `burst(list, x, y, {n, col, speed, life, grav, size})` pushes square particles into `list` (the Scene's `sc.fx` array gets entries `{k:'p', ...}`; see render.js "effects" switch), and `drawParticle(ctx, f, now, sx, sy)` draws one (1x1 or 2x2 px square, gravity, fade out).
- `crack(list, x, y, now)` pushes a ground-crack effect `{k:'crack', x, y, t: now, d: 4500, seed}`: 8 jagged lines radiating 18..60 px from (x,y) (deterministic from `seed`), colour `#120a0a`, 1 px, fading in over 300 ms and out over the last 1000 ms.
- `flash(ms, col)` shows a full-screen div `#fxflash` (create once, `pointer-events:none`, z-index above the canvas below the HUD).
Pure functions (step, decay) must be testable without a DOM.

B2. Boss entrance, in `game.js` `events()` case `'B'` (right after the existing `sfx('boss')`): call `introBoss(x,y,k,n,name)`:
- the boss position: the enemy of the newest boss type in the current snapshot (`snap.e` entry with `e[1] === 5 + k`, x=`e[2]`, y=`e[3]`; if it is not found yet use the player).
- shake 7 px for 1600 ms; darken the screen with `#fxflash` col `#000` ramping to alpha 0.4 and back over 1800 ms (CSS animation `@keyframes fxdark` in `style.css`),
- `crack()` at the boss, `burst()` 28 grey-brown dust particles rising (grav negative, life 900 ms),
- a DOM banner `.bossintro` (new CSS in `style.css`): the text `${t('boss')} ${k}/${n}` on the first line (small), the boss name on the second (large, pixel font like `.toast`),
  slides in from the top, stays 1.4 s, fades out; total 2.2 s; `pointer-events:none`,
- sound `sfx('quake')` (see B5).
The sim keeps running (no pause).

B3. Boss death: in `events()` case `'d'` with `v[3] === 2`:
- `flash(140, '#fff')`, shake 9 px for 700 ms,
- 3 expanding shockwave rings (`{k:'r', ...}` style, colours `#fff`, `#ffd23f`, `#ff8a2a`, delayed 0/120/240 ms, max radius 70 px, 600 ms),
- `burst()` 48 particles in the boss colour (use `#ffd23f` / `#ff8a2a` / `#ffffff` mix), speed 90, gravity 160, life 1100 ms,
- gold sparkle fountain: 14 `#ffd23f` 2x2 particles that fly up then fall, life 1400 ms,
- a banner `.bossintro.dead` with the text `${bossName} · ${t('boss_down')}` (new i18n key `boss_down`: cs `poražen`, en `defeated`), 1.6 s,
- if it was the final boss (the `v[1..2]` position is the last boss; use `this.bossName` and `this.dunData.stages.length`: final = `this.bossKills === n`, count boss deaths in `this.bossKills`): additionally 60 confetti particles in the 5 `BULLET_COL` colours falling over 2500 ms,
- sound `sfx('bossdie')` (B5).

B4. Ordinary kills and hurt feedback:
- case `'d'` with `v[3] !== 2`: `burst()` `n=5` (elite `v[3]===1`: `n=14`, gold) particles in the colour `#ddd` (elite `#ffd23f`), life 350 ms, speed 40, gravity 120.
- case `'u'` for my own player (`v[1] === this.meId`): `shake(2, 150)` and a 120 ms red vignette: reuse `#fxflash` col `rgba(255,0,0,0.25)`.

B5. `public/js/audio.js`: add `sfx('quake')` (brown noise through a lowpass at 70 Hz, gain ramp 0 -> 0.5 -> 0 over 1.6 s) and `sfx('bossdie')`
(a square-wave tone gliding 440 -> 55 Hz over 0.9 s plus a short noise burst). Follow the existing helper style in that file; no external assets.

B6. Render hooks in `render.js` (a few lines): (1) in the "effects" switch add `case 'p'` -> `drawParticle`, `case 'crack'` -> draw; (2) the camera: add `shakeOffset(now)` to the final camera / translate used for drawing the world
(world only, NOT the HUD, which is DOM).

B7. Tests: `test/fx.test.js` (new): shake decays to 0 and stays integer; `burst` respects the 200 cap; `crack` is deterministic for the same seed;
`drawParticle` and the crack drawing run on the canvas stub (`tools/canvas-stub.mjs`) without throwing; reduced-motion makes `shakeOffset` return `[0,0]`.
Also a dev page `public/dev/fx.html` (works from file: static server) with buttons "intro", "boss death", "final boss", "kill", so the boss can look at the result in a browser.

## Out of scope
Anything in the sim, server, balance numbers, new i18n keys other than `boss_down`, new dependencies.
