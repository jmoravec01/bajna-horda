# Content plan: boss moves, 10 dungeons, new weapons

Goal (from Jakub, 2026-11-28): (1) every boss gets its own special attacks, (2) 10 different dungeons in total, (3) more weapons with their own designs. Then test it with the bots in several dozen iterations.

## Hard rules (every card)
- Two sims must stay equal: `shared/sim.js` (guests, offline) and `server-rs/src/sim.rs` (server). Every sim change goes into BOTH, same numbers, same order of `rnd()` calls.
- Game numbers live in `shared/data.js`. After editing run `node tools/gen-data.mjs` (writes `server-rs/data.json`). Commit both.
- Never reorder or delete existing entries of WEAPONS / ARMS / DUNGEONS / ARCH. Only append (indices go over the network and into the DB).
- Texts: Czech (`cs`) + English (`en`) always. UI strings go to `public/js/i18n.js`.
- Check before every commit: `cd server-rs && cargo test --release` and `node --test test/*.test.js` (build the server first: `cd server-rs && cargo build --release`). Both must be green.
- No mentions of AI / Claude / Hermes in code, comments or commit messages.
- Small commits, one topic each. Do not push. Work only inside your clone (see card).
- Toolchain: `source /home/hermes/bajna-dev-env.sh` (lane A) or `source /home/hermes/bajna-dev-w-env.sh` (lane B). Node 26, cargo, no browser.

## Part 1: boss moves

Existing: every boss already shoots a ring of bullets and summons minions (`bossAI` / `boss_ai`, stage table `BOSS_STAGES` / `TEAM_STAGES`). Keep that. Add a move system on top.

### Data
- `BOSS_MOVES` in `shared/data.js` (exported to data.json): catalog `id -> default params` (below).
- In every dungeon `boss.moves = [stage0, stage1, stage2]`, each stage = list of 1-2 entries `[id, {param overrides}]`. Stage = which of the three bosses of the dungeon.
- Each move has its own timer: first use at 4 s after the boss spawns, then every `cd` seconds (÷ enrage factor that already exists). Two moves of one boss never start in the same tick (second waits 1.5 s).

### New sim state: hazards
`hazards: [{id, x, y, r, fuse, dmg, kind, life, tick}]` (not at all hurting enemies, only players).
- kind `aoe`: counts down `fuse` s (telegraph), then damages every living player within `r` once (through the normal player-hurt function, so shield/invulnerability apply), then disappears.
- kind `zone`: lives `life` s, damages players inside every `tick` s.
- Snapshot field `hz`: `[[id, x, y, r, fuse, kind(0 aoe,1 zone)], ...]` for hazards near the player (same cull as bullets). Add to JS `snapshot` and Rust `snapshot`.
- Client: draw hazards in `public/js/render.js` under bullets: aoe = red filled circle fading in + outline, pulsing faster as fuse -> 0; zone = dim purple circle. Minimum telegraph 0.8 s on every aoe so a player can leave it.
- Bots: `tools/bot.js` and the Rust test bot in `sim.rs` must flee from hazards (aoe with fuse > 0 and zone): treat a hazard like a strong bullet repulsion with radius r + 8.

### Move catalog (id: params, default damage factor f of boss `dmg`)
1. `fan` {n 7, arc 0.9 rad, speed 55, cd 5}: aimed volley at the nearest player. bullet dmg = 0.6 f.
2. `spiral` {arms 2, dur 3, speed 40, cd 9}: every 0.08 s one bullet per arm, arms evenly spaced, the base angle grows by 0.35 rad per emission.
3. `charge` {windup 0.9, dist 110, spd 3.2, cd 8}: boss stops, shows hazard aoe-circle r 14 on itself during windup (damage 0, visual only: use kind aoe with dmg 0), then runs `dist` units straight toward the player's position at windup start, speed = spd x normal speed; contact damage is the normal contact damage.
4. `slam` {r 38, fuse 1.0, ring 10, cd 7}: hazard aoe r at boss, dmg 1.2 f; when it fires also a ring of `ring` bullets.
5. `rain` {n 6, r 14, fuse 1.0, spread 70, cd 8}: n aoe hazards at random points within `spread` of the nearest player, dmg 1.0 f. Fuses spaced 0.12 s apart.
6. `leap` {r 22, fuse 1.1, cd 10}: aoe hazard at the nearest player's position; at fuse 0 the boss jumps there (position set) and the aoe hits, dmg 1.2 f.
7. `vortex` {pull 28, dur 1.6, r 120, cd 12}: for `dur` s every player within `r` is pulled toward the boss at `pull` units/s (position change, never through the arena edge logic that already exists), then an immediate `slam` with default params.
8. `trail` {dur 5, r 9, life 4, tick 0.5, cd 12}: for `dur` s the boss drops a zone hazard under itself every 0.5 s, dmg 0.5 f per tick.
9. `blink` {fuse 0.6, dist 55, cd 9}: aoe-visual (dmg 0) at a point `dist` from the nearest player; at fuse 0 the boss appears there and fires a `fan`.
10. `mines` {n 5, r 10, fuse 2.5, cd 10}: n aoe hazards in a ring (radius 30) around the boss, dmg 1.0 f.
11. `gapring` {n 22, gap 0.55, speed 42, cd 6}: ring of n bullets with one gap of `gap` rad, the gap direction random per use.

Bullets need an optional colour id for the client (`col`: 0 normal, 1 fire, 2 ice, 3 poison, 4 gold). Snapshot `b` entries become `[id, x, y, col]` (client must accept missing col). Colour per move set in `BOSS_MOVES` (`col`).

### Boss table (draft, 30 bosses; designs: existing 21 + 9 new in Part 2). Params: only overrides listed, `*` = stronger variant (n +3 or r +30 %, cd -20 %)
- s1 Louka: fox `fan`; boar `charge`; tur `charge`,`slam`
- s2 Krypta: havran `fan`*; zmije `trail`; kun `rain`,`gapring`
- s3 Sopka: mlok `slam`; kohout `fan`*,`mines`; zarptak `rain`*,`leap`
- m1 Jeskyně: netopyr `blink`; rys `charge`*; medved `slam`*,`mines`
- m2 Bažina: zaba `leap`; vydra `trail`*; stika `vortex`,`rain`
- m3 Ledovec: hranostaj `fan`*; vlk `charge`*,`blink`; mamut `slam`*,`gapring`
- r1 Navia: kocour `blink`,`rain`; sova `vortex`,`fan`*; drak `leap`*,`rain`*,`gapring`*  (3 moves allowed for r1 final boss)
- s4 Černý les: jelen `charge`; rosomak `trail`,`fan`; zubr `leap`,`mines`
- s5 Hradiště: orel `fan`*,`blink`; pes `charge`*,`gapring`; bazilisek `vortex`,`rain`*
- m4 Důl: jezevec `mines`; krysa `trail`*,`blink`; krtek `slam`*,`rain`,`vortex`
All 30 move sets must be pairwise different (ids + params). Names/themes can be adjusted if a move makes no sense for the animal, but keep the set unique.

### Acceptance (boss framework)
- Rust unit test per move: spawn a boss in a test Sim, step 20 s, assert the move produced at least one hazard or bullet batch and the sim stays finite (no NaN positions, no panic). Same in JS test (`test/sim.test.js`).
- Each of the 11 moves exercised by a test in both sims.
- Bot (normal) clears s1 lvl 18 in at least 30 % of 240 runs (it dodges hazards), idle bot dies faster than before.
- `snapshot` JSON contains `hz` (empty list when none).

## Part 2: three new dungeons (10 total)

Existing 7: s1 Louka, s2 Krypta, s3 Sopka, m1 Jeskyně, m2 Bažina, m3 Ledovec, r1 Navia (raid, stays LAST of the multi list).
New, appended to their list (s4, s5 after s3; m4 between m3 and r1):
- `s4` Černý les / Black Forest: deco `forest` (dark trees, mushrooms), bg dark green/blue-black, roster slime? no: wolf, spider, ghost, boar, ogre (new palettes: dark green, violet), elite ogre, boss arch `ogre`, bosses jelen / rosomak / zubr, names Czech first names (Slavic), diff ~2.1, boss hp ~4000, single, 5 min.
- `s5` Hradiště / Hill Fort: deco `ruins` (broken columns, banners, rubble), bg grey stone with red accents, roster skel, imp, ghost, wolf, ogre, bosses orel / pes / bazilisek, diff ~2.6, hp ~5200, single.
- `m4` Důl / Mine: deco `crystals` (glowing crystals, rails), bg brown-blue, roster spider, bat, slime, boar, ogre, bosses jezevec / krysa / krtek, diff ~2.3, hp ~6200, multi (2-4 players, 10 min, 3 shrines).
Each new dungeon needs: DUNGEONS entry (`dun({...})` helper), `boss.moves`, 3 boss sprites in `public/js/bosses.js` (ART table, 32x26 grid, facing right, same helpers E/R/T/legs/eye, palette of 4-5 colours, small/medium/big via `size`), deco painter in `public/js/sprites.js` (next to `grass`, `bones`, ...), legendary weapon (LEGENDS list: unused types only: axe, flail, dagger, mace, staff remain; one each, damage 2.2-2.5, price 7500-11000, Czech+English name), `REC` power in `public/js/main.js`, unlock chain (`shared/meta.js` already derives it from list order: verify that raid stays locked until m4 is cleared and that old profiles keep working), i18n keys if any, `docs/SPEC.md` table.
Acceptance: all 10 dungeons run 12 classes x 3 seeds without panic/NaN in both sims; node tests green; `server.test.js` still passes; bosses.js renders (node can import it only in a browser: the boss will check the sprites visually, so card must also write `public/dev/sprites.html` that draws every boss sprite, every deco tile, and every new weapon icon in a grid with labels).

## Part 3: new weapons

### In-run weapons (level-up pool). Append 6 to `WEAPONS` (indices 12-17), with `objSprite` entries and hero attack animation:
- `kosa` Kosa/Scythe: NEW kind `sweep`: half-circle arc (radius = area, 100 degrees) toward the nearest enemy, hits all in the arc once, knock 6. dmg 12, cd 1.4, area 30, grow ['area'].
- `luk` Luk/Bow: kind `proj`: dmg 10, cd 1.1, count 1, speed 190, dur 1.2, pierce 3, area 3, grow ['count','pierce'].
- `duch` Duch/Spirit: NEW kind `homing`: count orbs that home in on the nearest enemy (turn rate 4 rad/s, speed 70, life 3 s, pierce 0), dmg 6, cd 2.0, count 2, grow ['count'].
- `kopi` Kopí/Spear: kind `proj`: dmg 14, cd 1.6, count 1, speed 170, dur 0.8, pierce 99, area 3, grow ['count'].
- `zvon` Zvon/Bell: kind `pulse` + NEW param `stun` (seconds): pulse freezes non-boss enemies in range for `stun` s (bosses 0.3 s). dmg 6, cd 2.8, area 46, knock 0, stun 0.6, grow ['area'].
- `prak` Prak/Sling: kind `proj`: dmg 5, cd 0.7, count 3, speed 150, dur 1.0, pierce 0, area 3, grow ['count'].
Each: cs/en name, d_cs/d_en description, icon sprite (objSprite O[wix]) of the thrown/placed object, held-pose animation in `atkFx`, `weaponStats` growth works, picked in the level-up choice list, appears in `public/dev/sprites.html`.

### Armory (held weapons). 4 new TYPES x 4 tiers = 16 items, plus ids unchanged:
- `sabre` Šavle (dmg 1.07, perk spd, metal), `halberd` Halapartna (1.12, perk hp, metal), `gusle` Gusle (1.00, perk cd, wood), `whip` Bič (1.03, perk magnet, wood).
- Cs/en names for 4 tiers each (Slavic flavour, like existing `ARM_NAMES`).
- Held sprites in `ARM_ART` in `public/js/sprites.js`: 4 tiers each, same letter-art format and palettes as existing types. Tier look must visibly improve (tier 4 gets gem `j`).
- Shop/merchant lists them automatically; verify (class starters still map to the old 12 types).
Acceptance: `node --test` green, the shop test counts updated, dev sprite sheet shows them.

## Part 4: test and tune (after A+B merged)
Targets (clear rate of the `normal` bot, typical gear, 12 classes x 20 seeds, see `tools/curve.py`):
- Existing dungeons keep their current 50 %-level within +-3 levels: s1 16, s2 19, s3 51, m1 <3, m2 <8, m3 33, r1 68 (moves make bosses harder: compensate with diff / boss hp / move params, NOT with the early game).
- New: s4 about 62, s5 about 78, m4 about 48.
- Curves go up monotonically with level (no dips > 8 percentage points).
- Idle bot (standing still) must never clear anything.
- Loop >= 30 iterations: measure -> change numbers -> measure. Log every iteration in `/home/hermes/bajna-test/results/iterations.md` (what changed, resulting clear rates).
- Regression after tuning: node tests, cargo tests, `loadtest.py` 100 players on m4 and r1 (hazard snapshots must not blow the bandwidth: report KB/s per player), chaos run, 0 panics in server log.

## Part 5: two more single dungeons (29 Nov 2026)
Appended to the single list, so every old index, profile and network id stays valid.
- `s6` Žitné lány / Rye Fields: dusk fields, deco `wheat` (gold ears, poppy), enemies wolf/bat (crows)/ghost/boar/ogre scarecrow, bosses vrana / zajic / strasak (Neklan, Mojmír, Svatopluk), legendary whip `Bič Polednice`, music s6.
- `s7` Bouřná hora / Thunder Peak: slate storm rock, deco `storm` (rock spire + lightning), enemies imp/bat/wolf/spider/ogre, bosses sokol / kamzik / hromoptak (Ratibor, Zdeslav, Perun), legendary mace `Perunova bulava`, music s7.
- Unlock order: Hill Fort -> Rye Fields -> Thunder Peak. Measured (normal bot, 12 classes x 12 seeds, character level 100): s5 42 %, s6 30 %, s7 15 % clear; at level 60 s5 8 %, s6 6 %, s7 1 %. The idle bot clears neither. Both sit above the old 50 %-level targets because level 100 is the cap.
