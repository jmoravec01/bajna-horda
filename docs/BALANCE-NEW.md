# Balance sweep: new dungeons (s10 to s13, m5, r2)

Two bots, two numbers per row. `tools/balance.js` (JS sim, 12 classes x 12 seeds, geared characters) is the
primary sweep. The Rust balance test (`HORDE_SEEDS=12`, server gear: sword4 held at level 100) is the second one.
The two gear models differ, so the rates are not directly comparable; the guard rules use the JS column.

Rule applied: a dungeon is tuned only when a bot clears it 0 % or more than 90 % of the time (brief).

| dungeon | scenario | JS bot clear | Rust bot clear | note |
|---|---|---|---|---|
| s10 Rasel | lvl 100 | 6 % (144 runs) | 45 % (180 runs) | design target ~22 %; no tuning (inside 0..90 %) |
| s11 Sedlec | lvl 100 | 7 % (144 runs) | 48 % (180 runs) | design target ~16 %; no tuning |
| s12 Krakonošova vánice | lvl 100 | 1 % (144 runs) | 21 % (180 runs) | design target ~12 %; JS bot is nearly 0 %: the first boss deaths (minute 1) dominate. Bots do not model the wind; not tuned (not exactly 0 %) |
| s13 Houska | lvl 100 | 3 % (144 runs) | 33 % (180 runs) | design target ~8 %; no tuning (inside 0..90 %) |
| m5 Rusalka Lake | 3x lvl 40 (team, Rust only) | n/a (team mode is server-only) | 2 % (180 runs) | design target ~25 %; near 0 %, not tuned under the 0 %/90 % rule; flagged for review |
| r2 Wild Hunt | 4x lvl 60 (team, Rust only) | n/a | 2 % (180 runs) | design target ~8 %; not tuned (not 0 %); the horn's hounds and the x1.3 mark are the main risk |

Notes on the table:
- Team dungeons (m5, r2) are not in `tools/balance.js` (singles only), so their JS column is n/a. The Rust balance is the only sweep.
- Clear rates are tuned only for 0 % or > 90 %. None of the six new dungeons hit either bound in both sweeps.
