# Roadmap: multiplayer first, ideas parked (8 Dec 2026)

How it works: one day = one release (small, tested, deployed). Take the next unchecked item, ship it, tick it.
Rules from `FX-DESIGN-PLAN.md` hold: client-only items need no protocol change; sim items must be mirrored in
`shared/sim.js` and `server-rs/src/sim.rs` with no new RNG and a parity test. Always run `cargo test --release`
and `node --test test/*.test.js` before a deploy, back up the DB first.

What exists already (checked in the code): rooms by 5-char code and `#/room/CODE` link, host starts the run,
WS server authority with 10 Hz snapshots, reconnect slot of 30 s, revive by standing next to a downed friend,
ping wheel server message `mark` (go/help/boss/shrine/merchant, 1 per 2 s), `pause`, `loot`, `banish`,
threat scaling by party, shared XP crystals, 5 co-op dungeons + 2 raids.

## Week 1: multiplayer

Size: S = under half a day, M = a day.

### Day 1: measure before changing (M) — M0
- [x] `tools/mp-bot.mjs`: N headless WS clients that join one room, run a dungeon, log per-tick RTT, snapshot bytes, disconnects.
- [x] Baseline numbers for 2 and 4 players on s-co-op dungeons: snapshot size, server CPU, RTT jitter. Save in `docs/MP-BASELINE.md`.
- [x] Smoke test in CI: 2 bots, 8 s run, no panic, both see each other.
- Done when: one command prints the baseline table and CI runs the 2-bot smoke.

### Day 2: lobby (M) — M1
- [x] Ready check: each player toggles ready, the start button shows ready count (new WS msg `ready`, server only, no sim change). Informational: the host may start anyway and kicks an idle player.
- [ ] Lobby shows each member's class, level, weapon, and the chosen dungeon with its difficulty.
- [x] Host can kick (WS msg `kick`, the kicked player gets err `kicked`); share button copies the `#/room/CODE` link.
- [ ] Clear errors for full room, run in progress, wrong dungeon (text exists, check all paths).
- Done when: two browsers can ready up, host starts, a kicked player sees why.

### Day 3: downed, revive, spectate (M) — M2
- [x] Revive progress bar over the downed player (existed already; no ring on the reviver, no downed timer: the sim has no bleed-out).
- [x] Dead player spectates a living teammate (camera follow, switch with the button or Tab) instead of a frozen screen.
- [x] Party HUD: teammate name, HP bar, downed state; off-screen arrows to teammates (see IMPROVEMENT-LIST 5).
- Sim: only if the revive progress is not in the snapshot yet; check first, otherwise client-only.
- Done when: a 2-player run shows both bars and the spectate camera works after death.

### Day 4: communication (S–M) — M3
- [x] Client ping wheel (button, keys 1-5 on desktop) wired to the existing `mark`; marker with the player colour appears in the world for 4 s and as an edge arrow.
- [x] Quick-chat phrases (6, cs/en), bubble over the hero for 3 s; WS msg `say`, shares the 1-per-2-s limit with the ping.
- Done when: a mark from player A shows in player B's world within 200 ms of RTT.

### Day 5: shared loot and run result (M) — M4
- [x] Team result screen: damage, kills, revives, damage taken per player; MVP tag. Needs per-player counters in the sim snapshot at the end of the run only (sim change, parity test).
- [ ] Chest roll: when one chest drops an item, all players see who got it; no loot stealing messages when the pick is simultaneous.
- [x] Level-up pause rule for co-op: no manual pause. In co-op `pause` is ignored (only solo rooms pause); the world only holds when every living player is choosing at once; each player's level-up cards are personal (`pending`) and the world keeps running while he picks. Decision: keep it, no auto-pick (a downed or slow picker never blocks the team).
- Done when: a finished 2-player run shows the team table on both screens.

### Day 6: network quality (M) — M5
- [x] Adaptive interpolation buffer from measured jitter; no rubber-banding at 150 ms RTT (test with `tc netem` on the bot).
- [x] Reconnect UX: "reconnecting… 30 s" overlay, then the player is back in the run; test a 5 s and a 40 s drop.
- [ ] Snapshot diet if Day 1 numbers show a problem (drop far entities, round floats). Protocol-compatible.
- Done when: bots with 150 ms and 3 % loss complete a run without desync warnings.

### Day 7: balance and release (M) — M6
- [x] Bot sweep for 2, 3 and 4 players per co-op dungeon; target clear rate 30 to 60 % at mid power. Tune `threat` factor 0.25 if 4-player is too easy.
- [x] 30-minute soak with 4 bots, memory flat.
- [x] CHANGELOG, tag, deploy, announce. Honest note of what was only tested with bots.

## Parked ideas (launch one at a time when the week is done)

Tag: C = client only, S = sim + parity, B = backend/DB. Size S/M/L as in `IDEAS.md`.

Multiplayer next:
- P1 Public room list / quick match (B, M).
- P2 Friends list and invite by link to a named friend (B, M).
- P3 Co-op synergies: combo bonuses between classes (healer + tank aura, two casters share a field) (S, L).
- P4 Co-op best-time board per dungeon and party size (B, M).
- P5 Raid r3 with a 4-player mechanic (S, L).
- P6 Co-op daily dungeon (shared seed) (S+B, M).
- P7 Voice-free "I need help" auto ping when HP < 25 % (C, S).
- P8 Spectator link for a running room (B+C, M).

Game feel and content (from `IDEAS.md`, `PARKED.md`, `IMPROVEMENT-LIST.md`):
- G1 Damage numbers, needs an `h` event with damage (S, M); toggle in settings (C).
- G2 Evolution card label instead of "Lv 9" (C, S).
- G3 Boss attack telegraph label (S, M).
- G4 Daily seeded dungeon and best-time board (S+B, M).
- G5 Run curses with a coin bonus (S, S).
- G6 Shrine talent tree (B, M).
- G7 Companions: domovoj, black cat, will-o'-wisp (S, M).
- G8 Bestiary and achievements (C+B, M).
- G9 New dungeons s14+ and new classes (S, L).
- G10 Character art refresh: 1 px outline, 2-frame walk, bigger menu cards (C, L).
- G11 Accessibility: colour-blind bullet palette, shake slider, reduced motion audit (C, S).
- G12 Login and new-character screens: small landscape fix, class stat preview (C, S).
- G13 Home hub tab bar (C, M).
- G14 PWA install and phone controls polish (C, M).
- G15 Tauri wrapper for desktop / Steam test (see `~/work/steam-bajna-plan.md`) (L).

Known loose ends: `tools/check-bosses.mjs` fails on sprite `lebka` (59.4 % vs 60 %); JS and Rust sims drift
slightly on s10 after about 15 s (libm rounding); arena bot test limit is 8 % because CI measures 5.1 %.
