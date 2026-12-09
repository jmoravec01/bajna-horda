# Plan: sharper picture, vivid colours, better design

Client only (`public/`, `test/`). No change to `shared/`, `server-rs/`, protocol or hitboxes.
Effort: S = hours, M = a day, L = several days.

## Where we are
- The world is drawn on a small canvas (about 190 px wide on a phone, 270 px high on a desktop) and scaled up with integer pixel scaling (`resize()` in `game.js`). On a 1080p screen one art pixel is 4 screen pixels.
- The server only sends what lies within about 290 world units of the hero, so the visible world must not grow. "Higher resolution" therefore means more detail per world unit, not a wider view.
- Palette: dark violet UI (`#1a1426`), muted ground tiles, sprites with flat colours. Per-dungeon colour grade exists (`GRADE_MAX` 0.12).
- Text, HUD and menus are DOM/CSS, so they are already sharp. Canvas text and effects are blocky.

## Goal
1. Sharper picture on large and high-DPI screens.
2. Brighter, more saturated, more readable colours.
3. A more consistent, finished look of HUD and menus.

## Stage 1: colour (S–M, biggest visible gain per hour)
1. **Global grade on the canvas:** CSS `filter: saturate(1.25) contrast(1.08) brightness(1.03)` on `.play .cv`, with a setting "Colours: vivid / original" (default vivid). Check the cost on a phone first.
2. **Ground tiles per dungeon:** raise saturation and lightness of the base and detail colours so the floor is clearly separated from enemies and pickups (lower the floor contrast, raise the actor contrast). Keep `test/readability.test.js` green.
3. **Actor outline:** a 1 px dark outline under every enemy and hero (drawn once into the cached sprite), so bright colours never merge with the floor.
4. **Pickups and hazards:** brighter gems, coins and chests; hazards and enemy bullets in a distinct warm colour with a light core (readability beats beauty here).
5. **UI tokens:** brighter `--gold`, `--blue`, `--red`, `--green`; a second, lighter panel tone; one accent per area (HP red, XP gold, boss orange, team green/blue). Update `public/dev/ui.html` as the review gallery.
6. **Colour-blind palette** for bullets and markers (already on the accessibility list) so brighter does not mean less readable.

Done when: before/after screenshots at 780x437 and 1280x720 in `docs/shots/`, readability test green, the user approves the look on his phone.

## Stage 2: sharper picture (M–L, pick one)
- **Option A, recommended: 2x internal resolution for everything except sprites' art.** The canvas gets twice the pixels per world unit. Sprites are drawn at 2x with nearest neighbour (same look), but:
  - the camera and entities move on half-pixel steps (no more jitter),
  - lighting, vignette, glow, shadows, particles, text and the arena ring are drawn at full detail,
  - a 1 device pixel outline and soft shadows under actors become possible.
  - Cost: 4x fill rate. Add a render-scale setting (Auto / 1x / 2x) and measure on the Huawei P40 Pro. Auto drops to 1x when the frame time stays above 20 ms.
- **Option B: redraw art at 2x** (heroes, bosses first, then enemies). Highest quality, effort L, and the earlier HD/voxel attempt failed because it replaced the style. Only do it per sprite, keep canvas size ratios and hitboxes, and keep the pixel style. Needs Option A first.
- **Not doing:** a full style switch, SVG/vector sprites, a different engine.

Done when: the picture is visibly crisper on a 1080p monitor and a phone, frame time on the phone stays below 16 ms at 1x and below 22 ms at 2x in a boss fight.

## Stage 3: general design polish (M)
1. Login and character screens fit 360x640 and 780x437 with no page scroll (open items from `IMPROVEMENT-LIST.md` A1–A4).
2. Class select with a stat preview panel (HP, speed, damage, weapon, playstyle).
3. Consistent buttons: primary (yellow), secondary (blue), danger (red), one pressed state, focus ring.
4. Level-up cards: bigger, weapon icon, level, short effect text, NEW and evolution badges.
5. Result screen as the "wow" screen: time, kills, coins, build, personal best, share image.
6. Folk frame (kroj border on panels) used everywhere the same way.
7. Settings screen: sound, language, screen shake slider, damage numbers, colour mode, render scale.

## Order and risk
1. Stage 1 steps 1–3 (one day, low risk, instant effect).
2. Stage 1 steps 4–6, then Stage 3 items 1–3.
3. Stage 2 Option A behind a setting, off by default until measured on the phone.
4. Stage 3 items 4–7.
5. Option B only if Option A is not enough.

Risks: fill rate on the phone (setting plus Auto), readability when colours get brighter (readability test plus colour-blind palette), cached sprites double in memory at 2x (cap the cache).

## Needs from the user
- Which look: "vivid" (strong saturation, still dark dungeons) or "bright" (lighter dungeons overall).
- A phone test of each stage; headless screenshots cannot judge colour or smoothness.
