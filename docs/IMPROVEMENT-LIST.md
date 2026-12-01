# Improvement list: redesign and better UI (1 Dec 2026)

Scope: client only (`public/`). The sim (`shared/`, `server-rs/`) and net protocol do not change.
Effort: S = a day, M = a few days, L = a week+.

## Where we are (seen on prod, 780x437 viewport)
- Pixel look is back (voxel pass abandoned 29 Nov, see `VOXEL-PLAN.md`). Title screen is clean, palette is good (dark violet + yellow/blue buttons).
- Login screen: the Log in / Register buttons sit at the bottom edge and are cut off on a small landscape screen; the page has a browser scrollbar.
- New-character screen: 3 columns of class cards and a long vertical list (17 classes) with one locked class. No preview of stats, weapon or playstyle before choosing; user must scroll in a small viewport.
- Fonts are small (class names ~8 px), low contrast on the dark violet cards.
- Source is small (`style.css` 175 lines, `index.html` 17 lines), so a UI rework is cheap.

## A. UI quick wins (S each, do first)
1. **Fit small screens:** all menus must fit 360x640 portrait and 780x437 landscape without page scroll (use `100dvh`, flex layout, sticky bottom button bar). Login buttons always visible.
2. **Class select:** show a detail panel for the selected class: portrait, start weapon, 3 stat bars (HP / speed / damage), one-line playstyle ("crit + dodge"), unlock condition. Replace the long list with a horizontal carousel or 4-column grid with sticky "Create" button.
3. **Bigger tap targets:** min 44 px, fonts min 10–12 px effective, class labels readable. Add a UI scale setting (100 / 125 / 150 %).
4. **Locked items:** show a padlock overlay and unlock cost on the card itself instead of the long text.
5. **Consistent buttons:** one primary (yellow), one secondary (blue), one danger; same pressed state (2 px down), focus ring for keyboard/gamepad.
6. **Language switch (CS) and music (♪)** are unlabelled icons: add tooltips and a settings screen (sound sliders, language, screen shake, damage numbers, colour-blind palette: already in IDEAS #10).
7. **Remove the browser scrollbar** from the app shell; only inner lists scroll.

## B. In-run HUD (S–M)
1. HUD checks on a phone: HP / XP bar size, level, timer, kill counter, pause button placed away from the joystick thumb.
2. **Level-up cards:** bigger cards with weapon icon, level, short effect text, "new" / "evolves" badges; show reroll / banish counts clearly (IDEAS #1 is done, make it visible).
3. **Boss HP bar** at top with the boss name and a short telegraph label for the next attack.
4. **Damage numbers** (toggle) and kill feedback: needs a sim event change (parked in `PARKED.md` as Phase 1.2), do together with sim work.
5. **Minimap / off-screen indicator** for chests, shrines and co-op partners.
6. **Result screen:** run summary (time, kills, coins, build), personal best, share image (exists: `share-image.test.js`): make it the "wow" end screen.

## C. Redesign directions (pick ONE, M–L)
The voxel pass failed because it was applied to the old sprites. The cheaper, safer redesign is a **UI-first redesign** with the pixel art kept:
1. **"Slavic folk" frame (recommended):** keep pixel sprites, restyle the UI as carved wood / embroidered cloth (kroj patterns on panel borders, folk-ornament dividers, parchment dialogs). Fits the theme (Czech/Slavic classes). Mostly CSS + a few 9-slice border images. Effort M.
2. **Menu scene:** the title and class screens become a small animated village scene (heroes idle around a fire, day/night by real time); class select = walking to the hero in the scene. Effort M–L.
3. **Dungeon backgrounds and lighting:** soft vignette, per-biome colour grading, simple dynamic light around the hero in dark dungeons. Effort S–M, high visual gain.
4. **Character art refresh:** consistent outline (1 px dark), 2-frame walk cycle for every class, bigger heroes on menu cards (2x). Effort L; the readability tests (`test/readability.test.js`) must stay green.
5. Avoid: another full-style switch (voxel / HD). Keep sprite canvas sizes and hitboxes unchanged.

## D. Accessibility and feel (S)
- Colour-blind bullet palette, damage-number toggle, screen-shake slider, auto-pause on hidden tab, haptics on phones (IDEAS #10).
- Reduced-motion: respect `prefers-reduced-motion`.
- Subtitles for boss warnings (text, not only sound).

## E. Menu structure and onboarding (M)
- Home hub after login: Play / Co-op / Shrine (meta upgrades) / Bestiary / Settings in a bottom tab bar (mobile style).
- First-run tutorial: 60 s guided run (move, auto-attack, pick card, boss), skippable.
- Dungeon select as a map (nodes with stars, locked dungeons greyed) instead of a list.
- Co-op lobby: room code, ready checks, emote wheel (IDEAS #9).

## F. Tech notes
- Keep `style.css` as the single theme file, define tokens: `--bg`, `--panel`, `--accent`, `--edge-light`, `--edge-dark`, `--radius` (2 px), `--font-size-*`.
- Add a `public/dev/ui.html` gallery page (buttons, cards, bars, dialogs) to review UI in a real browser.
- Screenshot test: Playwright / browser harness at 360x640, 780x437, 1280x720, saved under `docs/shots/` (parked task from Phase 1).
- Do not change `shared/`, `server-rs/`, the snapshot format or sprite canvas sizes.

## Suggested order
1. A1–A7 (one day): fit screens, class detail panel, tap targets.
2. D + B2 + B6: level-up cards, result screen, accessibility.
3. C3 lighting/vignette (quick visual win).
4. C1 folk UI frame.
5. E hub + tutorial.
6. C4 character art refresh (largest, last).

## Open questions for Jakub
1. Main device: phone (portrait / landscape) or desktop browser?
2. Folk UI frame (C1) or something else?
3. Is Czech the main language, with English secondary?
4. Is more characters / content higher priority than UI right now?
