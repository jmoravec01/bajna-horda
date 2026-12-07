# FX and design plan (7 Dec 2026)

Client only (`public/`, `test/`). Do NOT touch `shared/`, `server-rs/`, the net protocol, snapshot fields or checksums.
Already done and not to be redone: pixelfx sheets (`pixelfx.js`), boss/elite auras, procedural weather (`weather.js`), boss arena ring (`arena.js`), result confetti (`resultfx.js`), kroj frame in `style.css`, vignette light layer in `render.js`, shake/flash/banner in `fx.js`.

## Hard rules (every card)
1. Work in your lane clone on your lane branch. Commit after each working step. No push.
2. Commit messages and code comments describe the change only.
3. Respect `prefs.reduce` (reduced motion): every new animation is off or static then. Respect the hidden-tab gate. Effects cap 40 in `pixelfx.js` stays.
4. No browser API that only exists in a test stub. Canvas drawing must work in a real browser. Cache offscreen canvases; at most 1 extra `drawImage` of a full-size layer per frame.
5. Own module per lane, only a few hook lines in shared files: lane A owns `public/js/juice.js`, lane B owns `public/js/ui-polish.js`. Lane B appends CSS at the END of `style.css` under the heading `/* ui-polish */`. Lane A must not edit `style.css`, `index.html`; lane B must not edit `render.js`, `game.js`, `fx.js`, `pixelfx.js`.
6. Every card ends with a node test in `test/` (canvas stub style like `test/pixelfx.test.js`) and the full suite green: `node --test test/*.test.js` (baseline 236 pass). New tests write dumps only to a directory in env `DUMP_DIR`, skipped when unset.
7. Visual work: add a static page `public/dev/<lane>.html` that renders the new thing with fake data, so a reviewer can open it. Keep `public/fx` total under 1.5 MB.
8. STOP RULES: when the acceptance passes, commit and complete the card at once. No extra verification scripts over 5 minutes. A sub-problem over 40 minutes: commit as is, report it as not done, complete the card anyway.

## Lane A: game feel (`juice.js`)
- A1 Ground decals: persistent marks where enemies die (small splat tinted per dungeon `deco`: scorch in fire, frost in ice, slime in bog, ash in graves, neutral otherwise), bigger scorch ring on boss death. Drawn into one cached offscreen layer (world coordinates, redrawn only when a decal is added or the camera moves), cap 80 decals, oldest fade out over 8 s. Acceptance: unit test for cap and fade, theme map covers every dungeon id in `shared/data.js`.
- A2 Pickup juice: gem and coin magnet streak (short fading line from the pickup to the hero while it flies), a small pop ring on collection, and an expanding shockwave ring on level-up and on stage boss spawn (2 frames of lighter screen). Reuse existing events, no sim change. Acceptance: tests for streak lifetime and ring radius over time.
- A3 Hit feedback: white hit-flash tint on a hit enemy for 80 ms (cached white silhouette per sprite, not per-frame filter), crit star-burst, stronger spark scale on elite and boss hits, and a low-HP pulse (red vignette pulsing at about 1.2 Hz under 25 % HP, off under reduce). Acceptance: tests for flash timing, silhouette cache reuse, pulse thresholds.
- A4 Boss intro: when a stage boss spawns, a 1.2 s cinematic: screen darkens slightly, boss name banner with the kroj band (reuse `banner` and the `--kroj` background in a DOM element created by `juice.js`, CSS inline or classes already in `style.css`), camera ease toward the boss is NOT allowed (the sim camera stays). Sync: the arena ring grows 1.5 s, the banner must not cover the player. Acceptance: test for banner timing and that it is skipped under reduce.
- A5 Reviewer (read-only): runs the suites, lists the top 5 defects with file:line, checks no sim files changed (`git diff --stat main..HEAD -- shared server-rs` is empty).

## Lane B: UI and design (`ui-polish.js`, CSS)
- B1 HUD: segmented pixel-frame HP and XP bars (fill animates smoothly, flashes red when losing HP), timer and kill counter in a consistent small panel, boss HP bar at the top with the boss name and tick marks at 66 % and 33 %, everything readable at 360x640 and 780x437. Existing DOM ids and classes used by `game.js` and tests stay.
- B2 Level-up cards: bigger cards with weapon icon, level, short effect text, rarity border (common grey, rare blue, evolution gold with a slow shimmer), badges NEW and EVOLVES, press animation (2 px down), keyboard and gamepad focus ring. Acceptance: the existing tests stay green, a new test checks badge logic on a fake card list.
- B3 Menus: screen transitions (fade plus a short pixel-dissolve overlay, 250 ms, off under reduce), ambient embers on the title screen (cheap canvas, 20 particles, paused when hidden), and consistent buttons (primary yellow, secondary blue, danger red, same pressed state) without breaking the login and class screens.
- B4 Per-dungeon colour grading: a multiply/overlay tint per dungeon theme drawn once per frame by `ui-polish.js` as a CSS overlay element (not canvas), strength at most 12 %, none under reduce is NOT needed (static). A theme table for every dungeon id, test that every id has an entry.
- B5 Reviewer (read-only): runs the suites, lists the top 5 defects with file:line, checks small-screen fit by reading CSS, checks no forbidden files changed.

## After the lanes
Merge lane branches, resolve hook-line conflicts, real-browser run and screenshots, deploy once.
