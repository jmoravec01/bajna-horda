# Redesign "Voxel 2D"

Goal: the game keeps its top-down 2D gameplay, sizes and hitboxes, but everything looks built from small lit cubes (like Crossy Road / Minecraft sprites seen from the front-top): chunky blocks, a light side and a dark side, visible thickness, soft contact shadows, bevelled blocky UI.

## Hard rules
- Gameplay does not change: sim files, `shared/*`, `server-rs/*`, net protocol, hitboxes, sprite canvas SIZES (the pixel width/height that render.js uses for offsets) stay as they are. Only `public/` changes (js/sprites.js, js/bosses.js, js/render.js, js/main.js, js/game.js, style.css, index.html, dev/*) plus tests in `test/`.
- Switchable: `localStorage.horde_style` = `voxel` (new default) or `classic` (the old look, exactly as before). Read once at start (`export const STYLE` in sprites.js); changing it in settings reloads the page. All new code must be behind `STYLE === 'voxel'`, `classic` must stay pixel-identical (a test compares a classic sprite hash before/after).
- Readability beats style: enemy bullets, hazards (boss aoe circles), pickups, hero and enemies must stay clearly visible on every dungeon background (contrast check in the tests: max per-channel RGB difference of the bullet colour vs the dungeon ground average >= 0.25). Metric decided on 2026-11-28 (kanban t_b91f8d77): a luminance-only rule was rejected because hue contrast is readable too — #ff5a3a on the s1 Meadow average measures only 0.17 luma but 0.77 max-channel; all 5 BULLET_COL colours pass max-channel >= 0.25 against every dungeon average (worst 0.34, so the Ground card's ±6 % block variation stays above the threshold — it re-checks with the real blocks).
- Performance: all sprites are built once and cached (as now). Per-frame work does not grow by more than one drawImage per entity (the contact shadow may be part of the cached sprite canvas: pad the canvas, do not draw a second image).
- No browser for you: verify with node tests + canvas stub (see test/weapons.test.js for the stub) and write ASCII/colour dumps. The boss looks at the dev pages in a real browser in the morning.
- Text: no mention of AI in code or commits. Czech/English UI strings in i18n.js.

## Look definition (the "voxel pass")
A function `voxelize(canvas, opts)` in sprites.js, applied inside `make()` for every sprite when STYLE is voxel (before the dark outline is added; the outline then wraps the result):
1. Per-pixel shading from the pixel's neighbours: a pixel whose upper or left neighbour is transparent gets a LIGHT tone (colour lightened 28 %), a pixel whose lower or right neighbour is transparent gets a DARK tone (darkened 30 %), inner pixels keep the base colour. Gives every shape a cube-bevel rim.
2. Thickness: duplicate the silhouette 1 px down and 1 px right in a darkened colour (35 % darker, behind the sprite). For sprites taller than 24 px use 2 px. (canvas padded accordingly).
3. Contact shadow: a flat dark ellipse (rgba 0,0,0,0.28) under the feet, width 70 % of sprite width, 2 px tall, part of the cached canvas, only for creatures (heroes, enemies, bosses), not for bullets, gems, icons.
4. Slight colour quantisation: round every channel to a multiple of 8 so tones look flat and blocky.
`voxelize` is pure (canvas in, new canvas out) and unit-tested on a 4x4 test image (exact expected pixels).
Bosses (bosses.js) and weapon/held/object icons go through the same `make()`, so they get it automatically: check every one of the 30 bosses, 12 heroes, 9 enemy archetypes, 18 weapon icons, 74 held weapons still look right (ASCII dump + contrast test), tune opts per category if needed (e.g. icons: no shadow).

## Ground
`ground(ctx, d)` voxel version: tile built from square blocks of 8x8 px with a 1 px light top/left edge and a 1 px dark bottom/right edge, block colours from `d.bg` varied per block by +-6 % brightness (seeded rnd as now), occasional 2x2 raised blocks. Decorations (grass, bones, lava, rocks, reeds, ice, forest, ruins, crystals) become small stacked cubes: each deco gets a top face (light), front face (base), 1 px dark side. Keep deco density. Tile stays 128x128 so patterns still repeat seamlessly (test: left edge equals right edge continuity is not required, only size).

## UI (style.css, main.js, game.js, index.html)
Blocky look: panels/buttons with hard 3 px bottom+right shadow in a darker tone and 1 px light top/left edge (no rounded corners over 2 px, no blur shadows), pressed state shifts the button 2 px down and removes the shadow; dungeon cards, shop items, level-up cards, HUD bars (hp/xp bars drawn as segmented blocks of 4 px), menu background a slowly scrolling voxel tile of the first dungeon. Fonts stay. Colours: keep the existing palette variables, only add `--edge-light`, `--edge-dark`.

## Style switch
Settings (the settings dialog in main.js): "Vzhled / Look": Voxel / Klasický / Classic, saved to localStorage, page reload on change. Default voxel.

## Dev pages
Update `public/dev/bosses.html`, `dungeons.html`, `weapons.html` to take `?style=classic|voxel` (they set localStorage.horde_style before importing) and add `public/dev/compare.html`: left classic, right voxel, for 12 heroes, 9 enemies, 6 bosses, 6 weapons, 3 ground tiles.
