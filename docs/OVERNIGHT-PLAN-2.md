# Overnight plan 2 (1-2 Dec 2026): UI and redesign, CLIENT ONLY

Source list: `docs/IMPROVEMENT-LIST.md` (read it first). Goal: better UI, readable on phone and desktop, folk redesign. Baseline: main `97cc559`, JS 151/151 green, prod up (full-screen pause/level-up sheet already fixed).

## Rules
- CLIENT ONLY: edit `public/` (style.css, index.html, js/main.js, js/game.js, js/render.js, js/i18n.js, dev/*) and `test/`. Do NOT touch `shared/`, `server-rs/`, net protocol, snapshot format, sprite canvas sizes, hitboxes, game numbers.
- No assistant/tool names in code, comments, commits or repo docs. Czech + English strings go in `public/js/i18n.js`.
- Each phase: small commits on `main` only when `node --test test/*.test.js` is green (baseline 151). After every code edit run `graphify update .` (AST only, ~2 s). Before editing an unfamiliar area run `graphify query "<question>"` or `graphify explain <node>` instead of grepping blindly.
- Before starting, `lcm_grep`/`lcm_recall` for earlier decisions about the Horde UI (e.g. "voxel abandoned", "pixel look") so nothing already rejected is redone.
- Verify visually with the browser tool at 360x640 (phone portrait), 780x437 (landscape), 1280x720 (desktop). Save screenshots to `docs/shots/` (create it). Guest flow: Play as guest -> Create (name >= 2 chars) -> Go play -> "Got it" -> dungeon.
- Stuck > 30 min on one item: write it to `docs/PARKED.md`, go on.
- Append one line per phase to `docs/OVERNIGHT-LOG.md` (time, what, test count).
- Deploy only at the end of phase 4 and phase 6 (DEPLOY): `sudo /opt/homelab/stacks/bajna-horda/update.sh` takes 3+ minutes, run it with background=true and notify, then check `curl -s -o /dev/null -w '%{http_code}' http://192.168.0.10:8078` and `docker ps` shows healthy. Backup is not needed for client-only changes.
- Do not run `rm -rf`, do not delete data under /opt/homelab/data.

## Phase 1: fit every screen (S)  (list A1, A7)
Login, home, class select, dungeon select, shop, settings, result must fit 360x640 and 780x437 without page scroll (only inner lists scroll). Login buttons never cut off. Use `100dvh`, flex, sticky bottom action bar.

## Phase 2: class select and cards (A2-A6)
Detail panel for the selected class (portrait, start weapon, HP/speed/damage bars, one-line playstyle in CS+EN, unlock info), sticky Create button, padlock overlay on locked classes, tap targets >= 44 px, UI scale setting (100/125/150 %), tooltips for the CS and music icons, consistent primary/secondary/danger buttons with focus ring.

## Phase 3: in-run HUD (B1-B3, B6, D)
Bigger level-up cards (icon, level, effect text, badges), clear reroll/banish counters, boss bar with name, better result screen (time, kills, coins, build, personal best), `prefers-reduced-motion`, boss-warning text. Keep the full-screen sheets from the last fix.

## Phase 4: lighting and atmosphere (C3), then DEPLOY
Soft vignette and per-biome colour grading in render.js (cached, no per-frame cost growth > one drawImage), subtle light around the hero in dark dungeons. Readability tests (`test/readability.test.js`) must stay green.

## Phase 5: folk UI frame (C1)
CSS design tokens (`--edge-light`, `--edge-dark`, `--radius`, font sizes), kroj/embroidery-pattern panel borders (CSS gradients or small inline SVG data URIs, no new binary assets needed), parchment/wood panels for dialogs, ornament dividers. Add `public/dev/ui.html` gallery page (buttons, cards, bars, dialogs).

## Phase 6: hub and tutorial (E), then DEPLOY
Home with bottom tab bar (Play / Co-op / Shrine / Bestiary / Settings, only the existing ones), dungeon select as cards with locked state, 60 s skippable first-run hint sequence in the existing tutorial dialog.

## Finish
Update `CHANGELOG.md` (short, no AI mention), commit, push `origin main`, final line in OVERNIGHT-LOG. Final reply to Jakub (Czech, short, scannable): phases done, test count, what is parked, deploy status, list of screenshots.
