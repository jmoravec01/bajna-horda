# Parked
- Phase 1.2 damage numbers (crit colour): `h` event carries no damage, adding it changes snapshots (Phase 1 forbids). Revisit with Phase 2 sim changes (both sims + parity test).
- Phase 1 acceptance screenshots in docs/shots/: needs a headless browser run, do in Phase 5.
- Phase 2 balance: bot sweep (`node tools/balance.js 4`) gives s1 36 %, s2 50 %, s3 ~7 % clear. s3 `diff` 1.5–1.8 changes nothing (deaths at 1–3 min, boss/hit-driven), so the bot (always picks card 0) is the likely limit; needs a smarter bot pick and sweeps for s4–s7 before tuning.
- Evolutions: no special card label yet (shows as Lv 9).
- Daily seeded dungeon + best-time board: needs seed passed to client sim and to server solo rooms (rooms.rs seed) plus a board table and UI. Not started, do after the deploy if wanted.
- Plan 2 phase 3: boss attack telegraph label (needs sim data). Done client-side: result build list, personal best on every result, off-screen boss/elite arrows.
