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
