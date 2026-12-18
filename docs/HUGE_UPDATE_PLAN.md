# Bájná horda — Huge Update Plan (Candidate Items)

Generated: 2026-11-29. Review, reorder, delete, or add. I'll implement what you approve.

---

## A. Content & Balance

### A1 New single dungeons (s6, s7 already exist — next: s8, s9?)
- [ ] s8: theme, roster, 3-stage boss, legendary weapon (whip5/mace5 used? what's next?)
- [ ] s9: same
- [ ] Rebalance existing single dungeons (s1–s7) against new power curve

### A2 New raid dungeon (r2?)
- [ ] r2 design: 4 bosses, shrines = 4 or 5, unique mechanics
- [ ] Legendary reward (scythe5? new weapon type?)

### A3 New classes (beyond 12)
- [ ] 13th: **Vodyanoy** — water/zone control, swim speed, drowning aura
- [ ] 14th: **Strzyga** — lifesteal, flight, bat swarms
- [ ] 15th: **Licho** — bad luck debuffs, curse mechanics
- [ ] Each needs: starter weapon, arm type, 4 traits, sprite, portraits

### A4 New weapons (beyond 19)
- [ ] Crossbow (proj, high pierce, slow)
- [ ] Scythe (sweep, bleed)
- [ ] Totem (turret, AoE buff)
- [ ] Whip upgrades (tier 5 for existing?)
- [ ] Mace upgrades (tier 5)

### A5 New passives (beyond 6)
- [ ] **Plášť** — dodge chance
- [ ] **Rytina** — armor
- [ ] **Jitr** — crit chance
- [ ] **Klíč** — chest quality / merchant prices

---

## B. Systems & Meta

### B1 Prestige / Ascension
- [x] Reset character to level 1, keep cosmetics, gain **Ascension Points**
- [x] Ascension tree: permanent +% dmg, +% hp, +% speed, +% magnet, +% gold, +% xp
- [x] Unlock at level 100 (the s7/r1 unlock is not built)

### B2 Daily / Weekly Runs
- [ ] Seeded run (same seed for everyone), leaderboard per class/dungeon
- [ ] Weekly modifier set (e.g., "enemies 2x hp, you 2x dmg", "no healing", "elite only")
- [ ] Rewards: cosmetics, ascension points, unique weapon skins

### B3 Equipment / Relics (beyond armor/ring/boots)
- [x] **Amulet** slot — passive-like effects (regen, thorns, explode on death); one per run from a special chest (5 amulets)
- [x] **Artifact** slot — run-altering: 3 artifacts from the boss chest (zivy_kmen, kohout, perunuv_hrom); the "start with 2 weapons" idea is not in
- [ ] Crafting / upgrading with new currency (Essence? Souls?)

### B4 Skill Trees per Class
- [ ] 3 branches per class (e.g., Krakonoš: Mountain / Storm / Guardian)
- [ ] Points at levels 10, 25, 50, 75, 100
- [ ] Choices modify starter weapon behavior or add actives

### B5 Pet / Companion System
- [ ] Hatch from eggs (boss drops, merchant, chests)
- [ ] Types: offensive, defensive, utility, cosmetic
- [ ] Level up, evolve, equip pet items

---

## C. Co-op & Social

### C1 Clan / Guild System
- [ ] Create clan (coins), invite, clan XP from runs
- [ ] Clan perks: shared stash, bonus gold/xp, clan raids (r2+)
- [ ] Clan leaderboard (weekly)

### C2 Trading / Gifting
- [ ] Trade weapons between clanmates (cost: coins + cooldown)
- [ ] Gift wrapped items (daily limit)

### C3 Spectator Mode
- [ ] Watch live runs via room code (read-only WS)
- [ ] Replay system (download .horde replay, watch in browser)

### C4 Voice / Ping Wheel
- [ ] Quick pings: "Go here", "Help", "Boss", "Shrine", "Merchant"
- [ ] Optional WebRTC voice (opt-in)

---

## D. Client Polish & UX

### D1 Visual Polish
- [ ] Particle overhaul: GPU instanced, less GC pressure
- [ ] Screen shake presets per boss move
- [ ] Damage numbers: floating, crit color, stacking
- [ ] Weapon trail effects (configurable)
- [ ] UI animations: panel slide, card flip, number tween

### D2 Accessibility
- [ ] Color-blind palettes (protan/deutan/tritan)
- [ ] Reduced motion: disable shake, particles, UI animation
- [ ] High-contrast outlines toggle
- [ ] Screen reader labels (ARIA) on all interactive elements
- [x] Remappable keys / gamepad support (Settings > Controls; stick, pause, card pick, emotes)

### D3 Settings Menu
- [ ] Graphics: pixel scale, VSync, particle quality, UI scale
- [ ] Audio: master, music, sfx, voice, mute on focus loss
- [ ] Gameplay: auto-pause on blur, show damage numbers, show cooldowns
- [ ] Language: add more (DE, PL, SK, RU?)

### D4 Mobile / Touch
- [ ] Virtual stick deadzone config
- [ ] Auto-fire toggle (weapons fire at nearest)
- [ ] Haptic feedback (Vibration API)
- [ ] PWA: install prompt, offline cache (service worker for static assets)

### D5 Dev / Debug Tools (hidden)
- [ ] `/debug` command: spawn enemies, set level, give weapon, teleport
- [ ] Snapshot inspector (pause, step frame, inspect entities)
- [ ] Performance overlay (FPS, frame time, entity count, WS latency)

---

## E. Server & Infrastructure

### E1 Horizontal Scaling
- [ ] Redis pub/sub for multi-instance hub
- [ ] Sticky WS via HAProxy / Caddy
- [ ] Room state in Redis (survive restart)

### E2 Observability
- [ ] Prometheus metrics: active rooms, players, run duration, errors
- [ ] Structured JSON logs (Loki/ELK ready)
- [ ] Health endpoint (/healthz) with DB/WS checks

### E3 Anti-cheat / Validation
- [ ] Server-authoritative movement (already mostly)
- [ ] Replay verification (deterministic sim → hash)
- [ ] Rate limits: WS messages, API calls, room creation

### E4 Data & Analytics
- [ ] Event pipeline: run_start, run_end, level_up, death, purchase → ClickHouse / Postgres
- [ ] Funnel: install → first run → level 10 → first clear → day 7 retention
- [ ] Balance dashboard: weapon pick rates, win rates by class/dungeon

---

## F. Platform & Distribution

### F1 Steam Build
- [ ] Steamworks SDK: achievements, leaderboards, cloud saves, Rich Presence
- [ ] Steam Deck verified (16:10, gamepad, haptics)
- [ ] Workshop: custom sprites, maps, classes (Lua modding?)

### F2 Mobile App Stores
- [ ] Capacitor / Tauri wrapper (iOS/Android)
- [ ] IAP: cosmetics only (no power)
- [ ] Push notifications: daily run ready, clan invite, chest ready

### F3 Console (later)
- [ ] Switch / PS5 / Xbox via Tauri + platform SDKs

---

## G. Technical Debt & Code Quality

### G1 TypeScript Migration (JS → TS)
- [ ] Shared sim first (shared/sim.js, shared/data.js, shared/meta.js)
- [ ] Client screens (main.js, game.js, net.js, render.js, sprites.js…)
- [ ] Strict mode, no `any`, generate .d.ts for server interop

### G2 Rust Client Lib (optional)
- [ ] Compile sim to WASM → run in WebWorker (offload main thread)
- [ ] Shared crate for data structures (serde + wasm-bindgen)

### G3 Test Coverage
- [ ] JS unit tests (vitest) for meta.js, sim.js pure functions
- [ ] E2E: Playwright (boot → login → single run → chest → upgrade)
- [ ] Visual regression (Chromatic / pixelmatch on key screens)

### G4 CI/CD
- [ ] GitHub Actions: lint, test, build, docker push, deploy staging
- [ ] Preview deploy per PR (Vercel / Cloudflare Pages / own k8s)
- [ ] Automated release notes from conventional commits

---

## H. Narrative & World

### H1 Codex / Bestiary
- [ ] Unlock entries by killing enemies, meeting bosses, finding items
- [ ] Lore snippets (Czech/Slavic folklore ties)
- [ ] Rewards: cosmetics, passive bonuses at completion milestones

### H2 Event System
- [ ] Seasonal events (Vánoce, Velikonoce, Walpurgis, Dziady)
- [ ] Limited-time dungeon, enemy skins, weapons, cosmetics
- [ ] Event currency → event shop

### H3 Campaign / Quest Line
- [ ] Main quest: 10–15 steps across dungeons, unlocks final boss
- [ ] Side quests: "Kill 500 wolves", "Clear s3 with Perun", "Open 10 chests"
- [ ] Quest rewards: unique weapons, pets, titles

---

## I. Quick Wins (1–2 days each)

- [ ] **Damage preview on level-up cards** (show Δ DPS vs current weapon)
- [ ] **Merchant refresh button** (pay coins to reroll stock)
- [ ] **Auto-sell toggle** (sell common/white on pickup)
- [ ] **Run history screen** (last 20 runs: time, kills, clears, drops)
- [ ] **Boss practice mode** (start at any boss stage, infinite retries)
- [ ] **Custom game: modifiers** (enemy hp/dmg/spd sliders, no xp/coins)
- [ ] **Emote wheel** (wave, point, sit, dance — cosmetic only)
- [ ] **Screenshot button** (captures canvas + HUD, saves PNG)
- [ ] **Discord Rich Presence** (playing s3, level 42, in party of 3)
- [ ] **Share run result as image** (generate PNG with stats, bosses, drops)

---

## Prioritization Matrix (fill in)

| Item | Impact (1–5) | Effort (1–5) | ROI | You Want It? |
|------|--------------|--------------|-----|--------------|
| A1 s8/s9 | | | | |
| A3 New classes | | | | |
| B1 Prestige | | | | |
| B2 Daily runs | | | | |
| C1 Clans | | | | |
| D1 Visual polish | | | | |
| D2 Accessibility | | | | |
| F1 Steam | | | | |
| G1 TypeScript | | | | |
| I-Quick wins | | | | |

---

## Next Steps

1. You review → mark ✓/✗/reorder
2. I break approved items into spec cards (one per feature)
3. We execute in batches (2–3 parallel max), each with tests + deploy
4. Weekly demo build for you to playtest

---

*Edit this file directly or tell me changes. I'll wait for your go-ahead.*
