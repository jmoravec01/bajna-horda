# Balance sweep: new dungeons (s10 to s13, m5, r2)

Two bots, two numbers per row. `tools/balance.js` (JS sim, 15 classes x 12 seeds = 180 runs, geared characters) is the
primary sweep. The Rust balance test (`HORDE_SEEDS=15`, 15 classes = 225 runs, server gear: sword4 held at level 100)
is the second one. The two gear models differ, so the rates are not directly comparable; the guard rules use the JS column.

Rule applied: a dungeon is tuned only when a bot clears it 0 % or more than 90 % of the time (brief).
Exception (Nov 2026 brief): s12, m5 and r2 are tuned toward their design targets on purpose (see "Tuning" below).

## Current table (after the tuning below, bot with the wind / mark / pile awareness)

| dungeon | scenario | JS bot clear | Rust bot clear | design target | note |
|---|---|---|---|---|---|
| s10 Rasel | lvl 100 | 7 % | 45 % | ~22 % | no tuning (inside 0..90 %) |
| s11 Sedlec | lvl 100 | 9 % | 41 % | ~16 % | no tuning |
| s12 Krakonošova vánice | lvl 100 | 14 % | 54 % | ~12 % | tuned: `diff` 5.2 → 4.7. JS column meets the target; the Rust column does not (see "Open") |
| s13 Houska | lvl 100 | 3 % | 34 % | ~8 % | no tuning |
| m5 Rusalka Lake | 3x lvl 40 (team, Rust only) | n/a | 26 % | ~25 % | tuned: final boss hp 31000 → 14000 |
| r2 Wild Hunt | 4x lvl 60 (team, Rust only) | n/a | 6 % | ~8 % | tuned: boss hp 36000 → 32000 |

Team dungeons (m5, r2) are not in `tools/balance.js` (singles only); the JS column is n/a for them.

## Before / after (same bot unless noted)

| step | JS s12 | Rust s12 | Rust m5 | Rust r2 |
|---|---|---|---|---|
| HEAD before this card (old bot, data as committed) | 1 % | 20 % | 2 % | 2 % |
| bot awareness only (wind counter-steer, mark ally pull, pile pickup; data unchanged) | 4 % | 51 % | 2 % | 3 % |
| after tuning (final data) | 14 % | 54 % | 26 % | 6 % |

Rust balance rows of the untuned dungeons with the final bot: s10 45 %, s11 41 %, s13 34 %. JS s1 24 %, s2 33 %, s3 2 %
(not in scope; reported only).

## Tuning (iterations, measured as above)

- s12 `diff` (JS, 12 seeds): 5.2 → 4 %; 4.5 → 19 %; 4.8 → 8 %; 4.65 → 15 %; 4.75 → 17 %; 4.7 → 14 %. Final 4.7.
  Rust: 51 % at 5.2, 58 % at 4.65 (the Rust column hardly moves with `diff`).
- m5 final boss `hp` (Rust, 8 seeds unless noted): 31000 → 3 %; 12000 → 33 %; 14000 → 23 % (8 seeds), 26 % (15 seeds). Final 14000.
- r2 final boss `hp` (Rust, 8 seeds unless noted): 36000 → 3 % (15 seeds); 22000 → 40 %; 30000 → 14 %; 32000 → 8 %; 32000 → 6 % (15 seeds). Final 32000.
- Each run of the Rust sweep is a separate `HORDE_SEEDS` run; the 8-seed numbers are noisy by about ±4 points.

## Open

- s12 JS and Rust disagree: 14 % vs 54 %. The Rust bot gear (sword4, level 100) carries the wind far better than the JS bot's
  geared character. Lowering `diff` further to pull the Rust column toward 12 % would push the JS column to 0 %. The two bots
  cannot both hit 12 % with one `diff`. Needs a decision: keep the JS value (current) or change the Rust bot gear.
- Team sims (m5, r2) are server-only: the JS sim has no shrines and the enemy ids diverge from the Rust sim within the first
  seconds of an r2 run. So the snapshot checksum test covers the wind (s12 `wd`) and the gates (s13 `gt`), not the hunt mark
  (`mk`) or the tide radius (`tr`).

## Boss arena (Nov-Dec 2026): before / after

The boss arena (SPEC 4a) closes every stage boss fight in a circle of radius 180 (`ARENA.r`, `shared/data.js`), with the
damage ramp outside (grace 1.5 s, then 2 % + 3 %/s of max hp, cap 12 %/s). The bots (`tools/bot.js`, Rust `bot_step`) now
walk back in when they are within 25 units of the wall (`ARENA_EDGE`) and skip gems out in the ring. Same seeds and
classes as the rows above: JS `node tools/balance.js 12` (singles), Rust `HORDE_SEEDS=15 cargo test --release balance -- --ignored`
(15 classes x 15 seeds, server gear). "before" = the commit before the arena (0fb0f26), "after" = the arena + the arena-aware bot.

| dungeon | JS before | JS after | Rust before | Rust after |
|---|---|---|---|---|
| s1 lvl 1 | 24 % | 20 % | 29 % | 20 % |
| s2 lvl 8 | 33 % | 39 % | 37 % | 38 % |
| s3 lvl 18 | 2 % | 5 % | 3 % | 5 % |
| s10 lvl 100 | 7 % | 2 % | 45 % | 29 % |
| s11 lvl 100 | 9 % | 36 % | 41 % | 83 % |
| s12 lvl 100 | 14 % | 9 % | 54 % | 36 % |
| s13 lvl 100 | 3 % | 2 % | 34 % | 15 % |
| m5 3x lvl 40 (Rust only) | n/a | n/a | 26 % | 20 % |

Chosen numbers: radius 180 (about one phone screen, 180 x 400 world px, plus a margin), grace 1.5 s, base 2 %, slope 3 %/s,
cap 12 %/s, grow 1.5 s. Nothing else was changed in the data: no boss hp, diff or move was touched.

What the numbers say (not tuned, reported as found):
- The target was "within about 3 points". It is not met: the arena moves the bot clear rates by -19 to +42 points (Rust),
  and by -5 to +27 (JS) in dungeons where the bot fights the boss in the open today.
- The radius does not steer the rates. JS s11 with the bot: r 120 -> 37 %, r 180 -> 39 %, r 260 -> 36 %, r 900 -> 32 %
  (6 seeds x 15 classes, 90 runs each). The damage does not either: the bot is almost never outside the ring.
- The cause is the bot's kiting. Without the wall-awareness (`ARENA_EDGE` removed) the bot walks out of the ring and dies (s11
  JS: 0 %); with it, the bot stays in weapon range of the boss, which the open-field bot did not (it is pushed far out and
  shoots less). So the arena helps this bot a lot, mostly on s11 (Rust 83 %), and the difference is a bot policy effect, not
  the ring's damage. A human who kites hard in the ring will fare worse than this bot.
- Options for the owner (not done): (a) keep the arena and raise the boss hp/diff of s11, s12, s13 by the amount that brings
  the Rust column back (for s11 about 2x hp); (b) weaken the wall-awareness (`ARENA_EDGE` 0 gave 36 % JS on s11, no help);
  (c) accept the shift. The data of the arena (`ARENA` in shared/data.js) is ready for either.

Team dungeons (m5 with the tide, r1/r2 with shrines) were measured in Rust only; m5 is 26 -> 20 % (lvl 40 x3).

## Boss arena: known gaps fixed (arena2, not re-measured)
- One stage boss at a time. Before, a boss that was still alive at its next stage time (1:00 / 3:00 / 5:00) was joined by
  the next boss and its arena replaced the old one, so the older boss walked free. Now the due boss waits until the living one
  dies, then spawns at once. Runs where a boss lives past 3:00 or 5:00 get that boss later; the numbers above are from before
  this change. A sweep was not re-run, so the effect on clear rates is unknown. Expect it to matter only where bosses live long.
- Wind (s12) and gate exits (s13) inside an active arena are held at the wall: a gust slides the player along the ring and
  cannot carry him out, so he takes no ramp from it. Outside any arena nothing changed. The bot does not counter-steer
  against this (it already walks back in), so the bot numbers for s12 and s13 should move little; not measured.
- Chosen numbers unchanged: radius 180, grace 1.5 s, base 2 %, slope 3 %/s, cap 12 %/s, grow 1.5 s, wall hold 0.5 units.
