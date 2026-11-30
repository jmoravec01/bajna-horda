# Overnight upgrade plan (30 Nov 2026)

Goal: polish, design, mechanics, multiplayer, ready to deploy. Baseline: main `ef225a7`, JS 139/139 green, Rust 38/38 green, prod up.

## Rules
- One phase = one branch/commit series, merged to main only when `node --test test/*.test.js` AND `cargo test` are green.
- Deploy (`sudo /opt/homelab/stacks/bajna-horda/update.sh`) only at the end of phases marked DEPLOY, after a smoke check (`curl :8078`, WS room join test).
- Sim in `shared/sim.js` and `server-rs/src/sim.rs` must stay identical: every sim change lands in both plus a parity test.
- Worker lanes get inline specs (they cannot read /home/boss). Boss reviews every diff before merge.
- Stuck >30 min on one item: park it in `docs/PARKED.md`, move on.

## Phase 0 — Clean state (DEPLOY)
1. Auto-sell: already fixed in main (`meta::auto_sell_drop`, tests pass). Nothing to do.
2. Close stale kanban cards (prestige, TypeScript, Discord, emote wheel: park/archive); review Strzyga `t_3c7765cf`.
3. Deploy merged quick wins (damage preview, merchant refresh, run history, screenshot, 20 weapons, Strzyga, Vodyanoy).

## Phase 1 — Feel and polish (client only, safe)
1. Colour readability lane from `POLISH-PLAN.md` (WCAG contrast, bullet outlines, hazard telegraph).
2. Damage numbers (crit colour, toggle), screen-shake slider, reduced-motion switch, auto-pause on tab blur.
3. Boss/kill effects in new `public/js/fx.js` (hit flash, death burst, boss intro banner).
4. Colour-blind bullet palette; haptics on phones.
Acceptance: no snapshot changes; screenshots of 3 dungeons before/after in `docs/shots/`.

## Phase 2 — Mechanics (DEPLOY)
1. Run curses (opt-in handicaps for +% coins) — S.
2. Weapon evolutions at boss chest (Kosa + Magnet → Žatva, plus 3 more pairs) — M.
3. Endless mode after the last boss, time score on result screen — M.
4. Balance pass: s1–s7 vs new power curve using a headless sim sweep (`tools/` script, win-rate per class/dungeon, target 35–65 %).

## Phase 3 — Multiplayer
1. Revive by standing next to a downed friend (sim + Rust + protocol).
2. Ping wheel (Go / Help / Boss / Shrine / Merchant), cosmetic, rate-limited.
3. Shared chest roll; disconnect/reconnect keeps the slot for 30 s.
4. Rate limits on WS messages and room creation; `/healthz` with DB check.
5. Two-client integration test (join, play 60 s, leave) in `server-rs` tests.

## Phase 4 — Content (worker lanes, boss reviews)
1. Dungeon s8 (Rye Fields theme is used: pick a new one) and s9 Šumava Peaks (`s9_card.md`).
2. Class Licho (bad luck). Raid r2 only if time remains.
3. Daily seeded dungeon with best-time board (reuses stored `best`).

## Phase 5 — Ship (DEPLOY)
1. Full test run, `graphify update .`, README + screenshot refresh, CHANGELOG entry.
2. Backup DB, deploy, smoke test, push to main (Pages deploy).
3. Morning report to Jakub: what shipped, what parked, how to roll back (`git revert` + update.sh).

## Out of scope tonight
Clans, trading, Steam, mobile stores, TypeScript migration, Redis scaling, prestige (removed half-done code stays removed).
