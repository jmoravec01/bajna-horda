# Changelog

## 2026-12-12
- Relics: a rare passive from an elite (25 %) or a mini-boss (the first one of a run is sure). Up to three per run, no duplicates, shown as coloured glyph squares under the hp (tooltip: name and effect, cs/en). Eight of them: ember (+8 % damage), swift (+10 % move speed), lodestone (+30 % pickup radius), bulwark (one hit absorbed, a new charge each minute while none is up), keen (+8 % crit), leech (2 % of the damage dealt back as hp), quick (−8 % weapon cooldown), scholar (+10 % xp). Same rule in the JS and Rust sims.
- Boss phases: every stage boss switches to phase 2 at half hp (once): its moves fire 25 % faster and a fire-coloured gap ring joins them; a toast and a shock ring mark the switch. Four bosses that reuse another boss's design got a distinct signature move (Ctibořek mirror, Vojtěch sink, Bohumil mirror, Martin spiral). JS and Rust sims match; the arena and mini-boss checksums were re-pinned (not seen on a real device)
- Four new dungeons after Skleněná hora: s17 Mlžné údolí (a moving murk hides the monsters beyond 130 px of you; boss Mlhomír), s18 Lávové praskliny (a crack every 4 s, 1 s telegraph then 3 s of lava; boss Pálivec), s19 Trnová stezka (thorn bushes block the way, the thorns round them slow and hurt; boss Trnka), s20 Noční Blaník (night: only a lantern circle is lit, every monster has 40 % more hp and 20 % more damage; boss Ctibor); each with a legendary weapon (bow, axe, whip, dagger), bestiary lore (cs + en) and music. Same rules in the JS sim and the Rust server; balance not measured yet.
## 2026-12-11
- Six more monsters, one swapped into each of s1 to s6 (weight kept): Housenka (caterpillar, slow, splits on death), Upír z hrobu (revenant, sinks on its first fall and rises once at half hp), Blatník (mudman, leaves slowing puddles), Vlkodlak (werewolf, crouches and pounces, 1.5x bite on landing), Rytíř se štítem (knight, takes 70 % less from the side it faces) and Mrazivý vlk (frost wolf, keeps 120 px and fires a three-icicle volley). Each has a bestiary entry (cs + en) and a two-frame sprite. Same rules in the JS sim and the Rust server; balance not measured yet.
- Co-op polish: a downed friend shows a pixel ring that fills while you stand next to them (the 3 s revive, same rule as before); quick emotes (😂 😭 🔥 🎉) with keys 6-9 or the 📣 wheel, a bubble over the hero for 2 s, one per second per player on the server (cosmetic, no sim effect).
- Endless mode: the last boss no longer ends the run. Killing it starts endless waves (automatic, no prompt): enemy hp and damage +15 % for every full minute after the boss, no hard end, the run ends with your death. Score = seconds survived after the last boss, shown on the result screen with your longest survival kept in this browser (not on the account). The old Nekonečno curse is removed (it started endless from the first minute). Same rule in the JS sim and the Rust server; the run's time is still the clear time.
- Run curses: up to three per run (the fourth chip is disabled). Two new ones: Bez léčení / No healing (no heart drops, +15 % coins) and Křehký / Fragile (hero max HP -30 %, +15 % coins). Same rule in the JS sim and the Rust server; the server ignores unknown ids and keeps the first three.
- Three new monsters in the single dungeons, one swapped into each of s1 to s7 (weight kept): Krtek (mole, burrows under the ground, untargetable, then pops up beside you), Roj (swarm, splits into two smaller ones on death) and Bombík (bomber, explodes beside you). Each has a bestiary entry and a two-frame sprite. Same rule in the JS sim and the Rust server.
- Raid r3 Four Crosses (Čtyři kříže, after Divoký lov, rec. power 900): four shrines that must all be held at the same moment, one player on each. The boss shield drops only while every free shrine is occupied; if one circle empties, the progress drains. Boss Lubor and his helpers (grouse, squirrel, roe deer), legendary Spear of the Four Crosses. Balance is not measured yet (no bot sweep); numbers are a first guess.
- Co-op synergy: a krakonos (tank) with a healer (vědma or perun) within 80 px takes 10 % less damage on top of its −15 % armor. Same rule in the JS sim and the Rust server; documented on the class card.
- Auto help: a player under 25 % HP sends the "Help!" ping by itself, at most once per 10 s (the server still allows one mark per 2 s).
- Two new classes, both from Czech folklore. Utopenec (drowned man, unlocks by clearing Šumava Peaks or for 4000 coins; whip starter, homing spirit weapon): he summons Topík, a little drowned boy who follows him, bites the foes that touch him and strikes the nearest one in range every 0.9 s; when Topík falls he returns after 10 s. Hejkal (forest spirit, unlocks by clearing Krakonoš's Blizzard or for 7000 coins; gusle starter, bell weapon): every 6 s he calls the foes within 120 px and each one steps 24 px toward him (bosses are not pulled). Both are in the class select with their own colours and pixel sprites, and both are in the Rust server (same numbers, same snapshot checksum).
- Three new dungeons after Houska: s14 Lysá bažina (mud patches slow you and the monsters in them; boss Dalibor and his sink), s15 Zvonice (every 8 s the bell rings a shockwave ring; only the band hurts; boss Radim and his toll), s16 Skleněná hora (a shard every 3 s; boss Vítek and mirror bolts that bounce off the arena wall). Each has a legendary weapon and a bestiary lore entry; they unlock in order after Houska.
- Bestiary and achievements: a Bestiary button on the home screen. Kill counters per monster type and per dungeon boss (account-wide; guests keep them in this browser); a monster or boss shows its name, kill count and lore (cs/en) after its first kill, a silhouette before. Twelve achievements (first kill, 100/1000/10000 kills, first boss, every boss, clear a dungeon, level 10 and 30, evolve a weapon, buy a talent, adopt a companion), each granted once with coins, with a toast on unlock. Same screen, second tab.
- Companions: domovoj (+6 % HP), black cat (+10 % coins from pickups) and will-o'-wisp (+15 % pickup range) follow you as small pixel sprites. Unlock by clearing Louka, Sopka and Hradiště once; pick one on the Shrine screen. Same for guests and accounts; the server checks the pick.
- Shrine talents: a Shrine button on the home screen buys permanent perks with coins (3 branches of 4 nodes, up to 3 levels: damage, weapon cooldown, pickup range, speed, max HP, +1 reroll per run). Cost 150 × tier × level², a node needs the one before it in its branch. Same for guests and accounts; the server checks every purchase.
## 2026-12-10
- Weapons: the weapon in your hand now decides your main attack. Bow and javelin shoot, sword, sabre, axe and scythe slash in an arc, hammer, mace and club smash around you, spear and trident thrust or throw, staff and wand cast, flail circles you, gusle chains sound. Each type has its own damage, speed and reach (an axe hits harder and slower than a sword; a halberd and a whip reach furthest). Tier and +upgrade scale it. It is in addition to the class weapon and takes no build slot.
- Pause menu: quick graphics level and sound switch.
- Weapons balance: damage of the 20 main-hand attacks tuned with `tools/weapon-dps.mjs` so every type deals within about 10 % of the average (heavy ones a little above, dagger below), in standing and walking runs.
- New-character screen on a short landscape phone: the class tiles get their own scrolling column beside the preview and the Create button (they were squeezed to 20 px before).
- Fix: an open dungeon card on a narrow screen was cut off (the row with the boss drop was hidden); cards now keep their full height.
- Daily seed: a chip on the single-player screen makes the run use today's seed (same randomness for everyone, per dungeon, UTC day). Cleared times of logged-in players go to a daily board (`GET /api/daily/<dungeon>`, top 10, shown on the screen). Guests get the same seed but no board.
- Weapon procs show on the damage number: cyan = stun, crimson = bleed, green = heal (event bits 4 / 8 / 16).
- Boss attack labels: the snapshot names the move in progress (`me.bm`, both sims) and the client prints it above the boss ("▶ Slam!"). Evolution cards say "Evolution ★" instead of "Lv 9".
- Damage numbers over enemies (settings toggle): white = plain, orange = the weapon's type bonus, gold = critical, red = both. The `h` event is now `[h, x, y, damage, bits]` in both sims.
- Fix: upgrading a character no longer jumps the screen back to the top (a same-screen refresh keeps the scroll position). Music and sounds stop when the page is hidden (another app or tab) and resume on return.
- Weapon specialities: every main-hand weapon deals +50 % to one kind of enemy (swords/clubs/wands/whips: ordinary monsters; axes/hammers/halberds/picks: elites and big monsters; daggers/staves/tridents: bosses; scythes/sabres/javelins: wounded enemies; spears/bows/glaives: healthy ones; maces/flails/gusle: slowed or stunned ones) and has a special effect on every 3rd-6th hit (heavy crit, bleeding, stun, or healing 3 %). Re-balanced with `tools/weapon-dps.mjs` (swarm, elites and boss weighted equally). The hit counter decides, no random numbers.

## 2026-12-09 (co-op release)
- Co-op: lobby ready flag and host kick, party HP rows, edge markers, spectating, ping wheel with emoji and quick phrases.
- Co-op result table: damage, kills, revives, damage taken, most damage marked (JS and Rust sims, parity tests).
- Co-op net quality: adaptive snapshot delay against jitter, reconnect overlay with a 30 s resume (accounts), takeover of a half-open socket.
- Look: gold is a coin everywhere, snowflakes behind the menus, enemies and pickups without dark outlines (low-contrast enemies are recoloured), HD graphics by default, desktop HUD in the corners.
- Balance: level-up heals 50 % HP; m4, r1 and r2 made easier.
- Tested with bots only: 4 bots for 30 minutes (server memory flat at 48 MB, no drops) and a netem run at 260 ms RTT with 3 % loss. Not yet tried by two real players.

## 2026-12-02
- UI: every menu screen fits one viewport (phone portrait and landscape), only inner lists scroll.
- Class select: detail panel with stat bars, starting weapon and unlock info; padlocks; UI size setting; tooltips; focus ring; 44 px tap targets.
- Level-up cards bigger, reroll/banish counters, taller boss bar, reduced-motion CSS.
- Vignette and hero light tinted per dungeon.
- Folk frame: cross-stitch bands, parchment dialogs, UI gallery at /dev/ui.html.
- Home bottom tab bar, first-run tip sequence.

## 2026-12-01
- Settings: shake slider, reduced motion, colour-blind bullet palette, haptics, auto-pause.
- Run curses (incl. endless), weapon evolutions from chests.
- Co-op: ping wheel, 30 s reconnect slot, room-open limit, /health DB check.
- New dungeons: Forgotten Graveyard, Šumava Peaks (6 bosses, 2 legendary weapons, 8 shop weapons).
- New class: Licho.
