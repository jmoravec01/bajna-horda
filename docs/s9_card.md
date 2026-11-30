## Spec: New Single Dungeon s9

**Context**: Add 9th single dungeon after s8. Theme: **Šumava Peaks** (mountain, wind/ice, altitude mechanics).

**Files to touch**:
- `server-rs/data.json` — new dungeon entry
- `shared/data.js` — DUNGEONS.single
- `server-rs/src/sim.rs` / `shared/sim.js` — new arch/behavior
- `public/js/sprites.js` / `bosses.js` — sprites & boss

**Acceptance criteria**:
1. Dungeon ID: `s9`, mode: `single`, secs: 300, shrines: 0
2. Difficulty: ~5.0 (hardest single), xp: ~4.8
3. Roster: 6 waves, wind/ice enemies + elites
4. 3-stage boss: **Větrník** (wind spirit) — aerial, knockback-heavy
5. Legendary reward: **Glaive** (sweep, wind slash projectiles)
6. Unlock: clear s8
7. REC power recommendation

**Design notes**:
- New arch: `harpy` (hp 14, dmg 15, spd 45, beh: `dive` — flies, dives at player)
- New arch: `yeti` (hp 50, dmg 20, spd 18, beh: `chase` — ice aura slows)
- Boss stages:
  1. Fan (wind blades) + blink
  2. Charge (dive bomb) + trail (icy path)
  3. Vortex (tornado) + rain (icicles) + leap (mountain crash)
- Legendary: `glaive5` (tier 5, new arm type `glaive` — sweep + proj)
- Deco: `mountain` (new background painter)

**Balance**: Bot test all classes, seeds 20