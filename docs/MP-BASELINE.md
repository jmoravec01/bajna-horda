# Multiplayer baseline (8 Dec 2026)

Measured with `node tools/mp-bot.mjs <base> <bots> <seconds> <dungeon>` against a local release server
(Raspberry Pi 5, loopback, so RTT is about 0 and only server-side jitter shows). Bots walk in circles in `m1`, 30 s.

| bots | snapshot bytes p50 / p95 | snapshot gap p50 / p95 / max (ms) | server CPU over the run | RSS |
|---|---|---|---|---|
| 2 | 1049 / 1876 | 100 / 101 / 110 | 39 ticks of 100/s (about 1.3 % of one core) | 47 MB |
| 4 | 1688 / 2833 | 100 / 124 / 159 | 68 ticks of 100/s (about 2.2 % of one core) | 47 MB |

Reading: snapshots arrive at 10 Hz with no loss, the 4-player snapshot is under 3 KB (under 30 KB/s per
player), and CPU is negligible. The gap p95 of 124 ms at 4 bots is a first thing to look at in M5 (tick jitter
under more players). Real RTT, loss and jitter are not covered here: M5 adds `tc netem`.

Re-run after every multiplayer change and compare. `test/mp-smoke.test.js` runs the 2-bot case in CI.
