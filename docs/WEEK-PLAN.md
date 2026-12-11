# Bájná horda: week plan (11-17 Dec 2026)

Goal: make what exists feel finished and readable, then add depth (progression, daily play, content).
Rules: sim changes only in `shared/sim.js` + `server-rs/src/sim.rs` together, no new RNG, pinned checksums
re-pinned with the measured values stated, `node --test test/*.test.js` and `cargo test --release` green,
backup before each server deploy, CHANGELOG line per feature, honest "not seen on a real device" notes.

## Where we are
- 36 boss designs, 17 classes, dungeons s1-s13, m1-m5, r1-r2, co-op M0-M6 (v0.9-coop), 20 held weapons with
  +50 % type bonus and Nth-hit procs, boss arena with hazards, pixel FX, graphics Low/Std/HD.
- Weak spots: no damage numbers, bonuses/procs invisible, evolution card label, boss telegraph unlabeled,
  class screen is a long list, vivid colours + HD never judged on the phone, co-op never played by two humans,
  no daily content, little long-term goal beyond upgrades.

## Wave 1: readability of combat (Fri)  [SIM + client]
1. **Damage numbers** (`h` event carries damage): white normal, gold crit, orange "weak spot" when the type bonus
   applies, small green for heals; pooled, toggle in settings, off under reduced motion. Parity test JS/Rust.
2. **Proc feedback**: a small icon pop on crit/bleed/stun/heal procs, bleed drip particles, stun stars.
3. **Weapon card text** on level-up/armory: "+50 % vs bosses", proc line, DPS-vs-class bar.
4. **Boss telegraph label** (sim exposes the move name in the snapshot, `bm` field) + ground marker colour per type.
5. **Evolution label** on the card ("Evolution: Žatva") instead of "Lv 9".

7. **Monster damage/defence recheck** (Jakub, 2026-12-11): the first dungeon can almost be cleared on the very first run,
   so enemy damage, HP and armour are too soft early. Measure with bots (first run, no meta, 3+ runs, state the noise):
   time-to-death and how far a fresh hero gets on map 1; raise enemy dmg/hp curve until a fresh hero reliably dies
   before the boss and a levelled one clears it. JS/Rust parity, re-pin checksums, run `tools/weapon-dps.mjs` after.

## Wave 2: design and colour (Sat-Sun)  client only
1. HD-AND-COLOUR plan phase 1: livelier floors per dungeon, brighter pickups/hazards, UI tokens, colour-blind
   bullet palette, reduce vivid saturation to ~1.15 if garish.
2. **Class screen**: grid of cards with stat preview (HP, speed, damage, weapon), filter by role, locked classes
   show unlock hint.
3. **Login / new-character screens**: fix cut-off buttons on small landscape.
4. **Home hub tab bar** (Play, Heroes, Armory, Shop, Co-op), consistent icons (coin everywhere, remaining ◆).
5. Character art refresh: 1 px outline for heroes, 2-frame walk, 2x menu cards; `readability.test.js` stays green.
6. Phone check on the Huawei: Low/Std/HD frame times, HUD in portrait, 9 px labels.

## Wave 3: depth (Mon-Wed)  [SIM + data]
1. **Weapon evolutions**: two maxed items combine at the boss chest (Kosa+Magnet -> Žatva, etc.), 6 evolutions.
2. **Run curses** (opt-in handicaps for +% coins), picked on the dungeon screen.
3. **Shrine talent tree**: permanent perks (+1 reroll, magnet, start XP) paid in coins; the late-coin sink.
4. **Companions**: domovoj, black cat, will-o'-wisp with a small passive, unlocked by clearing dungeons.
5. **Daily dungeon**: seed from the date, fixed modifiers, best-time board, streak reward. Needs seed in the
   client sim and Rust solo rooms plus a board table.
6. **Bestiary + achievements**: kill counters, boss lore cs/en, coin rewards.

## Wave 4: content (Wed-Thu)
1. Dungeons s14-s16 with new biome hazards (bog, bell tower, glass mountain), 3 new bosses with arenas.
2. 2 new classes, one with a minion mechanic. Rebalance with `tools/weapon-dps.mjs` and `tools/balance.js`.
3. Raid r3 with a 4-player mechanic; co-op synergies (healer + tank aura); auto "help" ping at HP < 25 %.

## Wave 5: co-op and network (Fri)
1. Quick match / public room list, invite link, spectator link.
2. Real two-human test (Jakub + one more phone): reconnect, kick, ready, team result.
3. `tc netem` runs for lag; soak 4 bots / 30 min again on the new content.

## Last day: soak and ship
Balance sweep (bots, 3+ runs per dungeon, state the noise), CI on x86 (arena-style drift check), backup, deploy,
CHANGELOG, tag `v1.0`, short report. Tauri/Steam wrapper stays a parked prototype (`~/work/steam-bajna-plan.md`).

## Risks
- Every SIM item doubles the work (JS + Rust + parity); keep one sim change per commit.
- Bot balance is only a guide; Jakub's feel for easy/hard dungeons decides.
- x86 CI can differ from arm64 in float edges; do not claim green before a fresh `gh run` check.
- GitHub Pages deploy of `b67132e` failed ("0 artifacts"), rerun it first.
