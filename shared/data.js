// Game data: classes, weapons, passives, enemies, dungeons. Pure data, shared by client and server.

export const DT = 1 / 20;            // simulation step (s)
export const MAX_CHARS = 8;          // characters per account
export const MAX_PLAYERS = 6;        // players per room
export const RUN_SECONDS = 300;      // a run is 5 minutes
export const PACE = 1.1;             // the difficulty curves were tuned for 8 minutes: the difficulty clock runs a little faster than the wall clock (bot runs: 1.6 was far too hard)
// three bosses, each harder than the last (hp is x5 since Nov 29: they died at once); `minions` = how many of the boss's own helpers (type 10 + stage) stand next to it; killing the last one clears the dungeon. hp/dmg multiply the dungeon boss, size scales its sprite
export const BOSS_STAGES = [
  { at: 60,  hp: 0.25, dmg: 0.5,  size: 0.6, ring: 6,  minions: 1, every: 12 },
  { at: 180, hp: 1.25, dmg: 0.7,  size: 0.8, ring: 9,  minions: 2, every: 10 },
  { at: 300, hp: 3.5,  dmg: 1,    size: 1.3, ring: 14, minions: 3, every: 8 },
];
// phase 2: at half hp every stage boss gets its moves to fire `cd` times as often (x0.75) and one more move: a fire-coloured gap ring (`burst`)
export const BOSS_PHASE = { at: 0.5, cd: 0.75, burst: ['gapring', { n: 16, gap: 0.5, speed: 48, cd: 7, col: 1 }] };
// every boss has its own Czech first name and its own animal (public/js/bosses.js), from old ones (Bořivoj) to new ones (Jakub), in the order a player meets them
// team runs (multiplayer and the raid) last 10 minutes: bosses at 2:00, 5:30 and 9:00, and each one is shielded until enough shrines are held
export const TEAM_SECONDS = 600;
export const TEAM_STAGES = [
  { at: 120, hp: 0.5, dmg: 0.5, size: 0.6, ring: 8,  minions: 2, every: 12 },
  { at: 330, hp: 2,   dmg: 0.7, size: 0.8, ring: 11, minions: 3, every: 10 },
  { at: 540, hp: 5,   dmg: 1,   size: 1.3, ring: 16, minions: 4, every: 8 },
];
export const MAX_LEVEL = 100;
export const WATER_DMG = 2;            // m5 Rusalka Lake: a player outside the shore takes this every 0.5 s
export const MAX_KINDS = 6, MAX_ITEM_LVL = 6;   // MAX_KINDS: weapons + passives together; once full, level-ups only upgrade what you own

// ---- classes (all from Slavic / Czech folklore) ----
// stats: hp / speed / dmg multipliers; trait fields are read by the sim
export const CLASSES = [
  { id: 'krakonos', cs: 'Krakonoš', en: 'Krakonoš', weapon: 'hul', arm: 'hammer', hp: 1.35, spd: 0.9, dmg: 1, armor: 0.85, col: '#5b8c3a',
    cs_d: 'Pán hor. Tank: −15 % přijatého poškození. Synergie: s léčitelem (Vědma, Perun) do 80 px dalších −10 %.', en_d: 'Lord of the mountains. Tank: −15 % damage taken. Synergy: with a healer (Herbwitch, Perun) within 80 px another −10 %.' },
  { id: 'zbojnik', cs: 'Zbojník', en: 'Outlaw', weapon: 'valaska', arm: 'dagger', hp: 0.85, spd: 1.2, dmg: 1, crit: 0.2, col: '#b5651d',
    cs_d: 'Rychlý a obratný. +20 % rychlost, vyšší šance na krit.', en_d: 'Fast and nimble. +20 % speed, higher crit chance.' },
  { id: 'perun', cs: 'Perun', en: 'Perun', weapon: 'blesk', arm: 'axe', hp: 1, spd: 1, dmg: 0.9, healAura: 1.5, magnet: 1.3, col: '#4a7fd4',
    cs_d: 'Hromovládce. Léčí spoluhráče v dosahu, větší dosah sběru.', en_d: 'Thunder god. Heals nearby allies, bigger pickup range.' },
  { id: 'cert', cs: 'Čert', en: 'Devil', weapon: 'peklo', arm: 'spear', hp: 0.75, spd: 1, dmg: 1.25, burn: 0.25, armor: 1.2, col: '#c0392b',
    cs_d: 'Skleněné dělo. +25 % poškození, všechny zásahy pálí, ale bere o 20 % víc.', en_d: 'Glass cannon. +25 % damage, hits burn, takes 20 % more.' },
  { id: 'bohatyr', cs: 'Bohatýr', en: 'Hero', weapon: 'kyj', arm: 'sword', hp: 1.1, spd: 1, dmg: 1, xp: 1.2, col: '#d4a017',
    cs_d: 'Univerzál. +20 % zkušeností z krystalů.', en_d: 'All-rounder. +20 % XP from gems.' },
  { id: 'vedma', cs: 'Vědma', en: 'Herbwitch', weapon: 'jed', arm: 'wand', hp: 1, spd: 1, dmg: 0.95, regen: 1, heartLuck: 2, col: '#7d3c98',
    cs_d: 'Léčitelka. Regenerace 1 HP/s, srdíčka padají častěji.', en_d: 'Healer. 1 HP/s regeneration, hearts drop more often.' },
  { id: 'hastrman', cs: 'Hastrman', en: 'Water Goblin', weapon: 'louze', arm: 'flail', hp: 1, spd: 1, dmg: 0.95, zoneSlow: 0.4, swim: 1.1, col: '#1f8a8a',
    cs_d: 'Vodník. Louže zpomalují o 40 %, ve vodě je rychlejší.', en_d: 'Master of puddles. Puddles slow by 40 %, faster while in water.' },
  { id: 'polednice', cs: 'Polednice', en: 'Noon Witch', weapon: 'poledne', arm: 'scythe', hp: 0.95, spd: 1, dmg: 1, ramp: 1, col: '#e8d44d',
    cs_d: 'Časem sílí: poškození roste až o +60 %, první 2 minuty je slabší.', en_d: 'Grows stronger: damage up to +60 % over the run, weak for the first 2 minutes.' },
  { id: 'golem', cs: 'Golem', en: 'Golem', weapon: 'pest', arm: 'mace', hp: 1.7, spd: 0.75, dmg: 1, armor: 0.9, knock: 1.5, col: '#8d8d7a',
    cs_d: 'Pražský kolos. Hodně HP, −10 % poškození, pěst odhazuje víc.', en_d: 'Colossus of Prague. Huge HP, −10 % damage taken, stronger knockback.' },
  { id: 'rarasek', cs: 'Rarášek', en: 'Rarášek', weapon: 'cepice', arm: 'bow', hp: 0.9, spd: 1.05, dmg: 1, dodge: 0.15, coins: 1.3, blink: 1, col: '#e67e22',
    cs_d: 'Šejdíř. 15 % úhyb, +30 % mincí, při zásahu cvakne pryč.', en_d: 'Trickster. 15 % dodge, +30 % coins, blinks away when hit.' },
  { id: 'morana', cs: 'Morana', en: 'Morana', weapon: 'led', arm: 'staff', hp: 0.95, spd: 1, dmg: 0.85, freeze: 1, col: '#aee1f5',
    cs_d: 'Zima. Každých 10 s zmrazí okolní nepřátele na 2 s.', en_d: 'Winter. Every 10 s freezes nearby enemies for 2 s.' },
  { id: 'baba', cs: 'Bába Jaga', en: 'Baba Yaga', weapon: 'chaloupka', arm: 'club', hp: 1, spd: 0.95, dmg: 0.75, extra: 1, col: '#6b4f2a',
    cs_d: 'Přivolává pomocníky. +1 chaloupka, vlastní zbraně slabší.', en_d: 'Summoner. +1 hut, weaker own weapons.' },
  // vodyanoy traits: swim/bless/zoneSlow read the player's own water zones, aura hurts what stands close, knock damps his knockback
  { id: 'vodyanoy', cs: 'Vodyanoy', en: 'Vodyanoy', weapon: 'boure', arm: 'trident', hp: 1.1, spd: 1, dmg: 0.95, armor: 0.9, swim: 1.3, zoneSlow: 0.3, aura: 2, bless: 1, knock: 0.6, need: { dun: 's5', coins: 5000 }, col: '#2e8b9a',
    cs_d: 'Vodní duch. Po vodních zónách chodí bez zpomalení a je v nich rychlejší, okolní nepřátele topí, příboj tlumí odhození a ve vodě se léčí.', en_d: 'Water spirit. Walks water zones unhindered and faster, drowns nearby enemies, the tide damps knockback, and heals while in water.' },
  { id: 'strzyga', cs: 'Strzyga', en: 'Strzyga', weapon: 'krvavylist', arm: 'dagger', hp: 0.8, spd: 1.25, dmg: 1.1, crit: 0.15, lifesteal: 0.15, flight: 1.2, col: '#a0a0a0', cs_d: 'Vampirská netopýří hybrid. Lifestal, vidí ve tmě, dash, max HP klesá.', en_d: 'Vampire bat hybrid. Lifesteal, night vision, dash, max HP decays.' },
  { id: 'licho', cs: 'Licho', en: 'Licho', weapon: 'prak', arm: 'dagger', hp: 0.9, spd: 1.05, dmg: 1, crit: 0.25, dodge: 0.1, heartLuck: 0.3, col: '#556b2f',
    cs_d: 'Jednooké neštěstí. +25 % šance na krit a 10 % úhyb, ale srdíčka padají málokdy.', en_d: 'One-eyed misfortune. +25 % crit chance and 10 % dodge, but hearts rarely drop.' },
  // minion: a summoned drowned kid (Topík) follows him, bites the enemies that touch it and fights the nearest one every cd s; it wears down under contact and returns respawn s after it falls
  { id: 'utopenec', cs: 'Utopenec', en: 'Drowned Man', weapon: 'duch', arm: 'whip', hp: 0.9, spd: 0.95, dmg: 0.9, minion: { hp: 60, dmg: 8, cd: 0.9, range: 110, speed: 150, bite: 3, respawn: 10 }, need: { dun: 's9', coins: 4000 }, col: '#5a6f86',
    cs_d: 'Utopenec z hlubin. Přivolá Topíka, malého utopence, který bojuje po tvém boku; padne-li, vrátí se za 10 s.', en_d: 'A drowned man from the depths. Summons Topík, a little drowned one who fights at your side; when he falls he returns after 10 s.' },
  // lure: every 6 s he calls the enemies near him, and each one takes a step toward him (not bosses)
  { id: 'hejkal', cs: 'Hejkal', en: 'Hejkal', weapon: 'zvon', arm: 'gusle', hp: 1, spd: 1.05, dmg: 0.9, lure: { every: 6, r: 120, pull: 24 }, need: { dun: 's12', coins: 7000 }, col: '#2f6b4f',
    cs_d: 'Lesní strašidlo. Každých 6 s přitáhne okolní nepřátele k sobě; bossy nepřitáhne.', en_d: 'A forest spirit. Every 6 s he pulls the enemies near him toward himself; bosses are not pulled.' },
  // song: his own song gives him +5 % damage and speed; every ally within 120 px gets +10 % (each singer adds his share; a dead singer adds nothing)
  { id: 'sumar', cs: 'Šumař', en: 'Minstrel', weapon: 'pisen', arm: 'gusle', hp: 0.95, spd: 1.05, dmg: 0.9, song: { r: 120, f: 0.1, self: 0.05 }, need: { dun: 's16', coins: 8000 }, col: '#d9489a',
    cs_d: 'Lidový muzikant. Vlastní píseň mu dá +5 % poškození a rychlost; spoluhráči do 120 px dostanou +10 %. Zbraň: vlna písně v půlkruhu.', en_d: 'A folk fiddler. His song gives him +5 % damage and speed; allies within 120 px get +10 %. Weapon: a wave of song in a half-circle.' },
  // anvil: every 8 s he strikes the anvil; a 70 px ring round him hurts every foe in it and knocks it back (bosses take the hit, not the knock)
  { id: 'svarozic', cs: 'Svarožič', en: 'Svarozhich', weapon: 'kovadlo', arm: 'hammer', hp: 1.2, spd: 0.9, dmg: 1.05, armor: 0.9, anvil: { every: 8, r: 70, dmg: 12, knock: 4 }, need: { dun: 's20', coins: 9000 }, col: '#c0622a',
    cs_d: 'Bůh kovářů. Každých 8 s udeří do kovadliny: kruh 70 px kolem něj zraní všechny nepřátele uvnitř a odhodí je; −10 % přijatého poškození.', en_d: 'God of the smiths. Every 8 s he strikes the anvil: a 70 px ring around him hurts every enemy inside and knocks it back; 10 % less damage taken.' },
  // mark: every 4 s he marks the nearest foe within 220 px for 5 s; every hit on a marked foe (from any hero) deals +30 %
  { id: 'lesij', cs: 'Leší', en: 'Leshy', weapon: 'stopa', arm: 'bow', hp: 0.95, spd: 1.1, dmg: 0.95, crit: 0.1, mark: { every: 4, r: 220, dur: 5, f: 0.3 }, need: { dun: 's21', coins: 9500 }, col: '#3f6e3a',
    cs_d: 'Lesní lovec. Každé 4 s označí nejbližšího nepřítele v dosahu 220 px; zásahy do označeného nepřítele (od kohokoli) dělají +30 % poškození.', en_d: 'Forest hunter. Every 4 s he marks the nearest foe within 220 px; hits on a marked foe (from anyone) deal +30 % damage.' },

  // mend: every 10 s her thread mends every hero within 150 px (herself too) by 4 % of max hp (Mokoš, the first healer class)
  { id: 'mokos', cs: 'Mokoš', en: 'Mokosh', weapon: 'vreteno', arm: 'staff', hp: 1.0, spd: 1.0, dmg: 0.9, mend: { every: 10, r: 150, f: 0.04 }, need: { dun: 's23', coins: 10000 }, col: '#8a6fb0',
    cs_d: 'Slovanská bohyně předení. Každých 10 s její nit zahojí všechny hrdiny v dosahu 150 px o 4 % max. života (i ji samu).', en_d: 'Slavic goddess of spinning. Every 10 s her thread mends every hero within 150 px by 4 % of max hp (herself too).' },
  // brew: every 10 s a poison pool (40 px, 4 s, a hit every 0.5 s) under the nearest non-boss foe within 240 px (Ježibaba)
  { id: 'jezibaba', cs: 'Ježibaba', en: 'Witch', weapon: 'kotel', arm: 'wand', hp: 0.9, spd: 1.0, dmg: 1.0, xp: 1.05, brew: { every: 10, r: 240, area: 40, dur: 4, tick: 0.5, dmg: 6 }, need: { dun: 's24', coins: 10500 }, col: '#4f7a3a',
    cs_d: 'Lesní čarodějka. Každých 10 s uvaří lektvar: jedovatý kruh 40 px pod nejbližším nepřítelem do 240 px drží 4 s a každou půl sekundu zraní.', en_d: 'Forest witch. Every 10 s she brews: a 40 px poison pool under the nearest foe within 240 px lasts 4 s and hurts every 0.5 s.' },];
export const CLASS = Object.fromEntries(CLASSES.map((c) => [c.id, c]));

// ---- weapons ----
// kind: proj | orbit | pulse | chain | boomerang | bomb | zone | turret | sweep | homing
// dmg/cd/count/area/speed/dur are level-1 values; see weaponStats() for the per-level scaling
export const WEAPONS = [
  { id: 'hul', kind: 'orbit', cs: 'Hůl', en: 'Staff', dmg: 7, cd: 0, count: 2, area: 24, speed: 2.6, grow: ['count'], d_cs: 'Rotující hůl kolem tebe.', d_en: 'A staff spinning around you.' },
  { id: 'valaska', kind: 'proj', cs: 'Valaška', en: 'Hatchet', dmg: 9, cd: 0.9, count: 1, speed: 120, dur: 1.4, pierce: 1, area: 4, grow: ['count', 'pierce'], d_cs: 'Hází valašky na nejbližší nepřátele.', d_en: 'Throws hatchets at the nearest enemies.' },
  { id: 'blesk', kind: 'chain', cs: 'Blesk', en: 'Lightning', dmg: 11, cd: 1.5, count: 3, area: 70, grow: ['count'], d_cs: 'Řetězový blesk skáče mezi nepřáteli.', d_en: 'Chain lightning jumps between enemies.' },
  { id: 'peklo', kind: 'bomb', cs: 'Pekelná bomba', en: 'Hell bomb', dmg: 20, cd: 2.2, count: 1, area: 24, dur: 0.7, burn: 0.3, grow: ['count', 'area'], d_cs: 'Bomba exploduje a podpálí.', d_en: 'A bomb that explodes and ignites.' },
  { id: 'kyj', kind: 'pulse', cs: 'Kyj', en: 'Club', dmg: 14, cd: 1.8, area: 34, knock: 14, grow: ['area'], d_cs: 'Ráz do okolí odhodí nepřátele.', d_en: 'A shockwave that knocks enemies back.' },
  { id: 'jed', kind: 'zone', cs: 'Jedový oblak', en: 'Poison cloud', dmg: 4, cd: 3.5, count: 1, area: 22, dur: 4, tick: 0.5, grow: ['count', 'area'], d_cs: 'Oblak jedu zůstává na zemi.', d_en: 'A cloud of poison lingers on the ground.' },
  { id: 'louze', kind: 'zone', cs: 'Vodní louže', en: 'Puddle', dmg: 2, cd: 4, count: 1, area: 26, dur: 5, tick: 0.5, slow: 0.25, grow: ['count', 'area'], d_cs: 'Louže zpomaluje nepřátele.', d_en: 'A puddle that slows enemies.' },
  { id: 'poledne', kind: 'pulse', cs: 'Polední kruh', en: 'Noon ring', dmg: 8, cd: 1.1, area: 40, knock: 0, grow: ['area'], d_cs: 'Pálivý kruh kolem tebe.', d_en: 'A scorching ring around you.' },
  { id: 'pest', kind: 'pulse', cs: 'Kamenná pěst', en: 'Stone fist', dmg: 22, cd: 2.4, area: 26, knock: 26, grow: ['area'], d_cs: 'Těžký úder, který odhazuje.', d_en: 'A heavy hit that knocks enemies away.' },
  { id: 'cepice', kind: 'boomerang', cs: 'Kouzelná čepice', en: 'Magic cap', dmg: 8, cd: 1.6, count: 1, speed: 95, dur: 1.6, area: 6, grow: ['count'], d_cs: 'Čepice letí a vrací se.', d_en: 'A cap that flies out and comes back.' },
  { id: 'led', kind: 'proj', cs: 'Ledová tříšť', en: 'Ice shards', dmg: 6, cd: 1.0, count: 2, speed: 110, dur: 1.2, pierce: 0, area: 4, slow: 0.5, grow: ['count'], d_cs: 'Střepy ledu zpomalují.', d_en: 'Ice shards that slow enemies.' },
  { id: 'chaloupka', kind: 'turret', cs: 'Chaloupka', en: 'Hut', dmg: 8, cd: 6, count: 1, speed: 100, dur: 10, rate: 1.3, area: 8, grow: ['count', 'dur'], d_cs: 'Chaloupka na kuřích nožkách střílí na nepřátele.', d_en: 'A hut on chicken legs shooting enemies.' },
  // indices 12..17: the six new in-run weapons (kosa = the new sweep kind, duch = homing, zvon = pulse + stun, luk/kopi/prak = proj)
  { id: 'kosa', kind: 'sweep', cs: 'Kosa', en: 'Scythe', dmg: 12, cd: 1.4, area: 30, knock: 6, grow: ['area'], d_cs: 'Zášleh v půlkruhu před tebou, co odhodí nepřátele.', d_en: 'A sweeping slash in a half-circle in front of you that knocks enemies back.' },
  { id: 'luk', kind: 'proj', cs: 'Luk', en: 'Bow', dmg: 10, cd: 1.1, count: 1, speed: 190, dur: 1.2, pierce: 3, area: 3, grow: ['count', 'pierce'], d_cs: 'Šíp proletí až tři nepřátele.', d_en: 'An arrow that pierces up to three enemies.' },
  { id: 'duch', kind: 'homing', cs: 'Duch', en: 'Spirit', dmg: 6, cd: 2.0, count: 2, speed: 70, dur: 3, pierce: 0, area: 5, grow: ['count'], d_cs: 'Ohnivé duše, co pronásledují nejbližší nepřátele.', d_en: 'Wisps of spirit that home in on the nearest enemies.' },
  { id: 'kopi', kind: 'proj', cs: 'Kopí', en: 'Spear', dmg: 14, cd: 1.6, count: 1, speed: 170, dur: 0.8, pierce: 99, area: 3, grow: ['count'], d_cs: 'Dlouhé kopí probodne několik nepřátel v řadě.', d_en: 'A long spear that punches through everything in a line.' },
  { id: 'zvon', kind: 'pulse', cs: 'Zvon', en: 'Bell', dmg: 6, cd: 2.8, area: 46, knock: 0, stun: 0.6, grow: ['area'], d_cs: 'Zazvonění zmrazí nepřátele v okolí.', d_en: 'A peal of the bell freezes the enemies around you.' },
  { id: 'prak', kind: 'proj', cs: 'Prak', en: 'Sling', dmg: 5, cd: 0.7, count: 3, speed: 150, dur: 1.0, pierce: 0, area: 3, grow: ['count'], d_cs: 'Tři kameny letí na nejbližší nepřátele.', d_en: 'Three stones fly at the nearest enemies.' },
  // index 18: the vodyanoy starter — a water projectile that slows
  { id: 'boure', kind: 'proj', cs: 'Bouře', en: 'Storm Surge', dmg: 8, cd: 1.15, count: 2, speed: 115, dur: 1.4, pierce: 1, area: 5, slow: 0.4, grow: ['count'], d_cs: 'Vodní koule zpomalují, koho trefí.', d_en: 'Water orbs that slow whoever they hit.' },
  { id: 'krvavylist', kind: 'proj', cs: 'Krvavý List', en: 'Blood Leaf', dmg: 9, cd: 0.9, count: 1, speed: 120, dur: 1.4, pierce: 1, area: 4, lifesteal: 0.15, grow: ['count'], d_cs: 'Krvavý list se při zásahu léčí.', d_en: 'Blood leaf heals on hit.' },
  // indices 20..39: the main-hand attack of each armory type (held:true). A character always carries the one of the weapon in its hand; it never shows up in level-up offers and takes no build slot
  { id: 'h_sword', kind: 'sweep', held: true, cs: 'Seknutí', en: 'Slash', dmg: 11.25, cd: 1.0, area: 28, knock: 4, vs: 'swarm', vsm: 1.5, procN: 6, proc: 'bleed', grow: ['area'], d_cs: 'Rychlý sek mečem v půlkruhu před tebou. Bonus: +50 % proti běžným příšerám; každý 6. zásah: krvácení.', d_en: 'A quick sword slash in a half-circle ahead. Bonus: +50 % vs ordinary monsters; every 6th hit: bleeding.' },
  { id: 'h_dagger', kind: 'sweep', held: true, cs: 'Bodnutí', en: 'Stab', dmg: 4.4, cd: 0.45, area: 17, knock: 0, vs: 'boss', vsm: 1.5, procN: 4, proc: 'crit', grow: ['area'], d_cs: 'Velmi rychlé bodání nablízko, slabé údery. Bonus: +50 % proti bossům; každý 4. zásah: kritický zásah (×2,5).', d_en: 'Very fast close stabs, light hits. Bonus: +50 % vs bosses; every 4th hit: a heavy crit (x2.5).' },
  { id: 'h_axe', kind: 'sweep', held: true, cs: 'Úder sekerou', en: 'Axe chop', dmg: 12.02, cd: 1.7, area: 30, knock: 8, vs: 'big', vsm: 1.5, procN: 5, proc: 'crit', grow: ['area'], d_cs: 'Pomalý, ale těžký sek, odhazuje. Bonus: +50 % proti elitám a velkým příšerám; každý 5. zásah: kritický zásah (×2,5).', d_en: 'A slow, heavy chop that knocks back. Bonus: +50 % vs elites and big monsters; every 5th hit: a heavy crit (x2.5).' },
  { id: 'h_hammer', kind: 'pulse', held: true, cs: 'Rána kladivem', en: 'Hammer smash', dmg: 11.65, cd: 2.3, area: 24, knock: 18, vs: 'big', vsm: 1.5, procN: 3, proc: 'stun', grow: ['area'], d_cs: 'Dopad kladiva okolo tebe, silně odhazuje. Bonus: +50 % proti elitám a velkým příšerám; každý 3. zásah: omráčení.', d_en: 'A smash around you that hurls enemies away. Bonus: +50 % vs elites and big monsters; every 3th hit: a stun.' },
  { id: 'h_mace', kind: 'pulse', held: true, cs: 'Rána bulavou', en: 'Mace blow', dmg: 11.41, cd: 1.7, area: 26, knock: 8, stun: 0.3, vs: 'slowed', vsm: 1.5, procN: 4, proc: 'stun', grow: ['area'], d_cs: 'Úder kolem tebe, krátce omráčí. Bonus: +50 % proti zpomaleným a omráčeným; každý 4. zásah: omráčení.', d_en: 'A blow around you that briefly stuns. Bonus: +50 % vs slowed or stunned enemies; every 4th hit: a stun.' },
  { id: 'h_spear', kind: 'proj', held: true, cs: 'Bodnutí kopím', en: 'Spear thrust', dmg: 9.08, cd: 1.4, count: 1, speed: 200, dur: 0.33, pierce: 99, area: 3, vs: 'full', vsm: 1.5, procN: 6, proc: 'crit', grow: ['count'], d_cs: 'Krátký výpad, probodne celou řadu nepřátel. Bonus: +50 % proti zdravým (nad 70 % životů); každý 6. zásah: kritický zásah (×2,5).', d_en: 'A short thrust that pierces a whole line. Bonus: +50 % vs healthy enemies (over 70 % HP); every 6th hit: a heavy crit (x2.5).' },
  { id: 'h_staff', kind: 'proj', held: true, cs: 'Magický šíp', en: 'Arcane bolt', dmg: 9.33, cd: 1.0, count: 1, speed: 120, dur: 1.5, pierce: 1, area: 4, slow: 0.2, vs: 'boss', vsm: 1.5, procN: 5, proc: 'bleed', grow: ['count', 'pierce'], d_cs: 'Pomalá kouzelná střela, trochu zpomalí. Bonus: +50 % proti bossům; každý 5. zásah: krvácení.', d_en: 'A magic bolt that slows a little. Bonus: +50 % vs bosses; every 5th hit: bleeding.' },
  { id: 'h_wand', kind: 'homing', held: true, cs: 'Jiskry', en: 'Sparks', dmg: 8.58, cd: 1.2, count: 2, speed: 80, dur: 2.2, pierce: 0, area: 4, vs: 'swarm', vsm: 1.5, procN: 5, proc: 'heal', grow: ['count'], d_cs: 'Dvě jiskry, které samy hledají cíl. Bonus: +50 % proti běžným příšerám; každý 5. zásah: léčí 3 % životů.', d_en: 'Two sparks that seek their target. Bonus: +50 % vs ordinary monsters; every 5th hit: heals 3 % HP.' },
  { id: 'h_scythe', kind: 'sweep', held: true, cs: 'Žeň', en: 'Reaping', dmg: 13.93, cd: 1.3, area: 36, knock: 5, vs: 'hurt', vsm: 1.5, procN: 6, proc: 'heal', grow: ['area'], d_cs: 'Široký zášleh s velkým dosahem. Bonus: +50 % proti raněným (pod 40 % životů); každý 6. zásah: léčí 3 % životů.', d_en: 'A wide sweep with long reach. Bonus: +50 % vs wounded enemies (under 40 % HP); every 6th hit: heals 3 % HP.' },
  { id: 'h_club', kind: 'pulse', held: true, cs: 'Rána kyjem', en: 'Cudgel bash', dmg: 9.16, cd: 1.5, area: 30, knock: 14, vs: 'swarm', vsm: 1.5, procN: 5, proc: 'stun', grow: ['area'], d_cs: 'Úder kolem tebe, odhodí nepřátele. Bonus: +50 % proti běžným příšerám; každý 5. zásah: omráčení.', d_en: 'A bash around you that knocks enemies back. Bonus: +50 % vs ordinary monsters; every 5th hit: a stun.' },
  { id: 'h_bow', kind: 'proj', held: true, cs: 'Šíp', en: 'Arrow', dmg: 6.66, cd: 1.0, count: 1, speed: 200, dur: 1.3, pierce: 2, area: 3, vs: 'full', vsm: 1.5, procN: 5, proc: 'crit', grow: ['count', 'pierce'], d_cs: 'Šíp z dálky, proletí dvěma nepřáteli. Bonus: +50 % proti zdravým (nad 70 % životů); každý 5. zásah: kritický zásah (×2,5).', d_en: 'A long-range arrow that pierces two enemies. Bonus: +50 % vs healthy enemies (over 70 % HP); every 5th hit: a heavy crit (x2.5).' },
  { id: 'h_flail', kind: 'orbit', held: true, cs: 'Mrštění cepu', en: 'Flail swing', dmg: 28.39, cd: 0, count: 1, area: 22, speed: 3.2, vs: 'slowed', vsm: 1.5, procN: 5, proc: 'stun', grow: ['count'], d_cs: 'Cep krouží kolem tebe. Bonus: +50 % proti zpomaleným a omráčeným; každý 5. zásah: omráčení.', d_en: 'A flail swinging around you. Bonus: +50 % vs slowed or stunned enemies; every 5th hit: a stun.' },
  { id: 'h_sabre', kind: 'sweep', held: true, cs: 'Sek šavlí', en: 'Sabre cut', dmg: 6.31, cd: 0.65, area: 26, knock: 2, vs: 'hurt', vsm: 1.5, procN: 5, proc: 'crit', grow: ['area'], d_cs: 'Rychlé seknutí střední délky. Bonus: +50 % proti raněným (pod 40 % životů); každý 5. zásah: kritický zásah (×2,5).', d_en: 'Quick cuts of medium reach. Bonus: +50 % vs wounded enemies (under 40 % HP); every 5th hit: a heavy crit (x2.5).' },
  { id: 'h_halberd', kind: 'sweep', held: true, cs: 'Seknutí halapartnou', en: 'Halberd sweep', dmg: 12.99, cd: 1.4, area: 40, knock: 8, vs: 'big', vsm: 1.5, procN: 6, proc: 'bleed', grow: ['area'], d_cs: 'Dlouhý zášleh, největší dosah ze zbraní na blízko. Bonus: +50 % proti elitám a velkým příšerám; každý 6. zásah: krvácení.', d_en: 'A long sweep, the longest melee reach. Bonus: +50 % vs elites and big monsters; every 6th hit: bleeding.' },
  { id: 'h_gusle', kind: 'chain', held: true, cs: 'Zvuk gusel', en: 'Gusle tune', dmg: 13.36, cd: 1.5, count: 3, area: 55, vs: 'slowed', vsm: 1.5, procN: 5, proc: 'heal', grow: ['count'], d_cs: 'Zvuková vlna skáče mezi třemi nepřáteli. Bonus: +50 % proti zpomaleným a omráčeným; každý 5. zásah: léčí 3 % životů.', d_en: 'A sound wave that jumps between three enemies. Bonus: +50 % vs slowed or stunned enemies; every 5th hit: heals 3 % HP.' },
  { id: 'h_whip', kind: 'sweep', held: true, cs: 'Bič', en: 'Whip lash', dmg: 8.88, cd: 0.75, area: 44, knock: 0, vs: 'swarm', vsm: 1.5, procN: 5, proc: 'bleed', grow: ['area'], d_cs: 'Slabé, ale velmi dlouhé šlehnutí. Bonus: +50 % proti běžným příšerám; každý 5. zásah: krvácení.', d_en: 'A weak lash with a very long reach. Bonus: +50 % vs ordinary monsters; every 5th hit: bleeding.' },
  { id: 'h_trident', kind: 'proj', held: true, cs: 'Trojzubec', en: 'Trident', dmg: 3.43, cd: 1.2, count: 3, speed: 150, dur: 0.8, pierce: 1, area: 3, vs: 'boss', vsm: 1.5, procN: 5, proc: 'bleed', grow: ['count'], d_cs: 'Tři krátké hody na nejbližší nepřátele. Bonus: +50 % proti bossům; každý 5. zásah: krvácení.', d_en: 'Three short throws at the nearest enemies. Bonus: +50 % vs bosses; every 5th hit: bleeding.' },
  { id: 'h_pick', kind: 'sweep', held: true, cs: 'Úder perlíkem', en: 'Pick strike', dmg: 15.88, cd: 1.7, area: 22, knock: 2, vs: 'big', vsm: 1.5, procN: 4, proc: 'stun', grow: ['area'], d_cs: 'Velmi silný, ale krátký úder. Bonus: +50 % proti elitám a velkým příšerám; každý 4. zásah: omráčení.', d_en: 'A very strong but short strike. Bonus: +50 % vs elites and big monsters; every 4th hit: a stun.' },
  { id: 'h_glaive', kind: 'sweep', held: true, cs: 'Seknutí glejtem', en: 'Glaive cut', dmg: 9.34, cd: 1.1, area: 34, knock: 4, vs: 'full', vsm: 1.5, procN: 6, proc: 'bleed', grow: ['area'], d_cs: 'Vyvážený zášleh s dobrým dosahem. Bonus: +50 % proti zdravým (nad 70 % životů); každý 6. zásah: krvácení.', d_en: 'A balanced sweep with good reach. Bonus: +50 % vs healthy enemies (over 70 % HP); every 6th hit: bleeding.' },
  { id: 'h_javelin', kind: 'proj', held: true, cs: 'Oštěp', en: 'Javelin', dmg: 10.28, cd: 1.5, count: 1, speed: 170, dur: 1.0, pierce: 2, area: 3, vs: 'hurt', vsm: 1.5, procN: 4, proc: 'crit', grow: ['count', 'pierce'], d_cs: 'Vržený oštěp s velkým dosahem a průrazem. Bonus: +50 % proti raněným (pod 40 % životů); každý 4. zásah: kritický zásah (×2,5).', d_en: 'A thrown javelin with long range and pierce. Bonus: +50 % vs wounded enemies (under 40 % HP); every 4th hit: a heavy crit (x2.5).' },
  // index 40: the Šumař's song, a wave in a half-circle in front of him (appended, so every older index holds)
  { id: 'pisen', kind: 'sweep', cs: 'Píseň', en: 'Song', dmg: 9, cd: 1.3, area: 42, knock: 2, grow: ['area'], d_cs: 'Zvuková vlna v půlkruhu před tebou, lehce odhodí nepřátele.', d_en: 'A wave of song in a half-circle in front of you that pushes enemies back a little.' },
  // index 41 (the Svarožič's first spell): a heavy hammer blow in a half-circle in front of him
  { id: 'kovadlo', kind: 'sweep', cs: 'Kovadlina', en: 'Anvil', dmg: 11, cd: 1.2, area: 38, knock: 3, grow: ['area'], d_cs: 'Těžký úder kladivem v půlkruhu před tebou, odhodí nepřátele.', d_en: 'A heavy hammer blow in a half-circle in front of you that knocks enemies back.' },
  // index 42 (the Leší's first spell): a slow orb that turns toward the nearest foe, a track he follows
  { id: 'stopa', kind: 'homing', cs: 'Stopa', en: 'Track', dmg: 7, cd: 1.1, count: 1, speed: 90, dur: 2.6, pierce: 0, area: 5, grow: ['count'], d_cs: 'Lesní střela, která pomalu zatáčí za nejbližším nepřítelem.', d_en: 'A forest bolt that slowly turns after the nearest enemy.' },

  // index 43 (the Mokoš's first spell): two spindles circle her and hit what they touch
  { id: 'vreteno', kind: 'orbit', cs: 'Vřeteno', en: 'Spindle', dmg: 6, cd: 0, count: 2, area: 20, speed: 2.2, grow: ['count'], d_cs: 'Dvě vřetena krouží kolem tebe a zasahují nepřátele.', d_en: 'Two spindles circle you and hit the enemies.' },
  // index 44 (the Ježibaba's first spell): a brew thrown from the cauldron, it bursts on the foe it lands on
  { id: 'kotel', kind: 'bomb', cs: 'Kotel', en: 'Cauldron', dmg: 14, cd: 2.4, count: 1, area: 24, dur: 0.7, burn: 0, grow: ['count', 'area'], d_cs: 'Lektvar z kotle, který se rozbije o nepřítele.', d_en: 'A brew from the cauldron that bursts on the enemy.' },];
export const WEAPON = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
export const heldAttack = (armId) => 'h_' + armId.replace(/\d+$/, '');   // armory id 'bow3' -> in-run main-hand attack 'h_bow'
export const WEAPON_IDX = Object.fromEntries(WEAPONS.map((w, i) => [w.id, i]));

export const PASSIVES = [
  { id: 'srdce', cs: 'Srdce', en: 'Heart', d_cs: '+12 % max HP', d_en: '+12 % max HP' },
  { id: 'boty', cs: 'Boty', en: 'Boots', d_cs: '+6 % rychlost', d_en: '+6 % speed' },
  { id: 'sila', cs: 'Síla', en: 'Might', d_cs: '+10 % poškození', d_en: '+10 % damage' },
  { id: 'spech', cs: 'Spěch', en: 'Haste', d_cs: '−6 % čekání zbraní', d_en: '−6 % weapon cooldown' },
  { id: 'magnet', cs: 'Magnet', en: 'Magnet', d_cs: '+25 % dosah sběru', d_en: '+25 % pickup range' },
  { id: 'moudrost', cs: 'Moudrost', en: 'Wisdom', d_cs: '+10 % zkušeností', d_en: '+10 % XP' },
  { id: 'rytina', cs: 'Rytina', en: 'Armour', d_cs: '−6 % poškození přijatého', d_en: '−6 % damage taken' },
  { id: 'klic', cs: 'Klíč', en: 'Key', d_cs: '+8 % zlata', d_en: '+8 % gold' },
  { id: 'plast', cs: 'Plášť', en: 'Cloak', d_cs: '+3 % šance na úhyb', d_en: '+3 % dodge chance' },
  { id: 'jitr', cs: 'Jitr', en: 'Edge', d_cs: '+4 % šance na kritický zásah', d_en: '+4 % crit chance' },
];
export const PASSIVE = Object.fromEntries(PASSIVES.map((p) => [p.id, p]));

// ---- enemies ----
// archetypes: base stats + behaviour. beh: chase | zig | shoot | dash | ghost | burrow | split | bomb | revive | mud | leap | shield | volley
// burrow (mole): 2.2 s under the ground (untargetable, faster, no bite), then pops up beside the hero for 1.4 s (bites)
// split (brood): on death two smaller swarmlings (30 % hp, 80 % dmg, 60 % size) that do not split again
// bomb: walks at the hero and explodes beside him (an aoe hazard, 1.5x dmg, 38 px); it leaves no drop and no kill
// wave A: caterpillar (split, slow tank), revenant (revive: sinks on its first death, rises at 50 % hp after 1.2 s),
// mudman (mud: a slowing puddle under its feet every 1.5 s, at most 8 on the field), werewolf (leap: crouches 0.85 s,
// pounces at 4x for 0.35 s, 1.5x bite on landing beside the hero), knight (shield: hits from the side it faces take 70 % less,
// the facing turns slowly toward the hero), frostwolf (volley: stops at 120 px, three icicles in a fan every 2.5 s)
// wave B: vodyanoy (drown: stops at 32 px, a drowning aura hurts the heroes within 36 px every 0.5 s),
// strzyga (flit: hops 26 px sideways every 1.6 s; heals a quarter of its bite while it touches a hero),
// leshyspawn (roots: rooted, a slow root under a hero every 2.5 s), rusalka (lure: keeps 130 px, every 3 s pulls the heroes within 150 px 20 px toward her)
export const ARCH = {
  slime:  { hp: 8,  dmg: 6,  spd: 22, r: 5, xp: 1, beh: 'chase' },
  bat:    { hp: 5,  dmg: 5,  spd: 40, r: 4, xp: 1, beh: 'zig', fly: true },
  skel:   { hp: 14, dmg: 8,  spd: 26, r: 5, xp: 2, beh: 'chase', undead: true },
  wolf:   { hp: 12, dmg: 9,  spd: 42, r: 5, xp: 2, beh: 'chase' },
  spider: { hp: 10, dmg: 7,  spd: 28, r: 5, xp: 2, beh: 'shoot' },
  ghost:  { hp: 16, dmg: 10, spd: 24, r: 5, xp: 3, beh: 'ghost', fly: true },
  ogre:   { hp: 60, dmg: 16, spd: 17, r: 9, xp: 8, beh: 'chase' },
  boar:   { hp: 26, dmg: 14, spd: 24, r: 7, xp: 5, beh: 'dash' },
  imp:    { hp: 9,  dmg: 8,  spd: 33, r: 5, xp: 2, beh: 'shoot' },
  mole:   { hp: 12, dmg: 9,  spd: 30, r: 5, xp: 2, beh: 'burrow' },
  brood:  { hp: 10, dmg: 6,  spd: 26, r: 6, xp: 1, beh: 'split' },
  bomb:   { hp: 7,  dmg: 8,  spd: 34, r: 5, xp: 2, beh: 'bomb' },
  caterpillar: { hp: 16, dmg: 7,  spd: 14, r: 6, xp: 2, beh: 'split' },
  revenant:    { hp: 14, dmg: 10, spd: 22, r: 6, xp: 3, beh: 'revive', undead: true },
  mudman:      { hp: 22, dmg: 8,  spd: 20, r: 7, xp: 3, beh: 'mud' },
  werewolf:    { hp: 20, dmg: 13, spd: 30, r: 6, xp: 4, beh: 'leap' },
  knight:      { hp: 30, dmg: 12, spd: 16, r: 7, xp: 4, beh: 'shield' },
  frostwolf:   { hp: 13, dmg: 9,  spd: 28, r: 6, xp: 3, beh: 'volley' },
  // wave B
  vodyanoy:    { hp: 18, dmg: 6,  spd: 18, r: 7, xp: 3, beh: 'drown' },
  strzyga:     { hp: 11, dmg: 9,  spd: 46, r: 5, xp: 2, beh: 'flit', fly: true },
  leshyspawn:  { hp: 24, dmg: 6,  spd: 6,  r: 8, xp: 3, beh: 'roots' },
  rusalka:     { hp: 13, dmg: 7,  spd: 24, r: 6, xp: 3, beh: 'lure' },
  // wave C
  rakev:       { hp: 22, dmg: 9,  spd: 0,  r: 7, xp: 3, beh: 'coffin', undead: true },
  hrobnik:     { hp: 16, dmg: 7,  spd: 14, r: 7, xp: 3, beh: 'grave' },
  bludicka:    { hp: 9,  dmg: 2,  spd: 26, r: 5, xp: 3, beh: 'wisp', fly: true },
  // wave E5: a night hag that chases the hero (plain chase; the numbers are the only new thing) [guess]
  prelud:      { hp: 10, dmg: 7, spd: 34, r: 5, xp: 2, beh: 'chase' },
  // wave E6: the plivník, a house imp hatched from a black hen's egg; it spits fire like the salamander (beh 'spit'), weaker and a bit quicker [guess]
  plivnik: { hp: 8, dmg: 5, spd: 24, r: 5, xp: 2, beh: 'spit' },
  // wave E7: a weak, quick goblin that nips at the hero (plain chase; the numbers are a [guess])
  skrat: { hp: 4, dmg: 3, spd: 40, r: 4, xp: 1, beh: 'chase' },
  // wave E8: the fext, a soldier no lead or iron could harm; a slow, tough walker (plain chase; the numbers are a [guess])
  fext: { hp: 14, dmg: 6, spd: 22, r: 5, xp: 2, beh: 'chase' },
  // wave E9: Shubin, the old mine spirit in a sheepskin coat (plain chase; the numbers are a [guess])
  shubin: { hp: 16, dmg: 7, spd: 24, r: 5, xp: 2, beh: 'chase' },
  // wave E10: the lesovik, a little old man of the woods grown over with moss (plain chase; the numbers are a [guess])
  lesovik: { hp: 10, dmg: 6, spd: 25, r: 5, xp: 2, beh: 'chase' },
  // wave E11: the šotek, a small quick household sprite gone wild (plain chase; the numbers are a [guess])
  sotek: { hp: 9, dmg: 7, spd: 38, r: 4, xp: 2, beh: 'chase' },
  // wave E12: the navka, the soul of a drowned girl come up with the flood (plain chase; the numbers are a [guess])
  navka: { hp: 8, dmg: 5, spd: 27, r: 5, xp: 1, beh: 'chase' },
  // wave E13: the fire hound, a treasure-guarding dog of legend (plain chase, a little weaker than the wolf; the numbers are a [guess])
  ohnivy_pes: { hp: 12, dmg: 8, spd: 38, r: 5, xp: 2, beh: 'chase' },
  // wave E14: the basilisk of the Houska underground (plain chase, slower and a little tougher than the wolf; the numbers are a [guess])
  bazilisek: { hp: 14, dmg: 8, spd: 30, r: 5, xp: 2, beh: 'chase' },
  // wave E15: the red rooster, fire come alive out of the lava cracks (plain chase, a little weaker than the skeleton it replaces and faster; the numbers are a [guess])
  cerveny_kohout: { hp: 12, dmg: 7, spd: 30, r: 5, xp: 2, beh: 'chase' },
  // wave C, batch 2
  hejkal:      { hp: 14, dmg: 8, spd: 30, r: 7, xp: 3, beh: 'blink' },
  polednice_m: { hp: 12, dmg: 6, spd: 22, r: 6, xp: 3, beh: 'thorns' },
  kikimora:    { hp: 18, dmg: 6, spd: 20, r: 7, xp: 3, beh: 'hook' },
  // wave C, batch 3
  ohnivy_muz:  { hp: 15, dmg: 9, spd: 24, r: 7, xp: 3, beh: 'fire' },
  lesni_pani:  { hp: 11, dmg: 8, spd: 26, r: 6, xp: 3, beh: 'archer' },
  zmok:        { hp: 10, dmg: 5, spd: 20, r: 7, xp: 2, beh: 'zmok' },
  // wave C, batch 4
  vlkodlak_pup:   { hp: 7, dmg: 5, spd: 40, r: 4, xp: 1, beh: 'pack' },
  bahnak:         { hp: 16, dmg: 7, spd: 18, r: 7, xp: 3, beh: 'bog' },
  hastrman_elder: { hp: 22, dmg: 6, spd: 14, r: 7, xp: 4, beh: 'pot' },
  // wave D, batch 1
  kostlivec_lucistnik: { hp: 12, dmg: 6, spd: 22, r: 6, xp: 3, beh: 'bow', undead: true },
  umrlec:              { hp: 40, dmg: 7, spd: 9,  r: 7, xp: 4, beh: 'regen', undead: true },
  vampyr_maly:         { hp: 18, dmg: 8, spd: 30, r: 6, xp: 4, beh: 'drain', undead: true },
  // wave D, batch 2
  strasidlo_helma:     { hp: 30, dmg: 9, spd: 12, r: 7, xp: 4, beh: 'helma' },
  morous:              { hp: 26, dmg: 11, spd: 14, r: 7, xp: 4, beh: 'morous' },
  kostej_pul:          { hp: 24, dmg: 8, spd: 16, r: 6, xp: 4, beh: 'kostej', undead: true },
  lebka_leta:          { hp: 9, dmg: 5, spd: 34, r: 5, xp: 2, beh: 'orbit', fly: true },
  // wave D, batch 3
  duch_dama:           { hp: 16, dmg: 9, spd: 9, r: 5, xp: 3, beh: 'wraith', fly: true },
  snezny_muz:          { hp: 40, dmg: 12, spd: 14, r: 8, xp: 4, beh: 'yeti' },
  mrazik:              { hp: 14, dmg: 6, spd: 16, r: 5, xp: 2, beh: 'frost' },
  ledova_panna:        { hp: 14, dmg: 9, spd: 22, r: 6, xp: 3, beh: 'fanner' },
  // wave E, batch 1
  jeskynni_netopyr:    { hp: 9, dmg: 6, spd: 30, r: 5, xp: 2, beh: 'swoop', fly: true },
  trpaslik_zly:        { hp: 20, dmg: 9, spd: 18, r: 6, xp: 3, beh: 'dig' },
  kamenny_obr:         { hp: 220, dmg: 14, spd: 5, r: 10, xp: 9, beh: 'golem' },
  salamandr:           { hp: 16, dmg: 8, spd: 20, r: 6, xp: 3, beh: 'spit' },
  // wave E, batch 2
  troll_most:          { hp: 30, dmg: 6, spd: 10, r: 12, xp: 7, beh: 'club' },
  vichrice:            { hp: 16, dmg: 4, spd: 18, r: 7, xp: 3, beh: 'whirl', fly: true },
  drak_maly:           { hp: 40, dmg: 10, spd: 16, r: 8, xp: 5, beh: 'breath', fly: true },
  // wave F, batch 1
  cernoknaznik:        { hp: 46, dmg: 10, spd: 12, r: 7, xp: 5, beh: 'orbs' },
  cert_pekelnik:       { hp: 70, dmg: 12, spd: 18, r: 8, xp: 5, beh: 'grab' },
  svatojansky_brouk:   { hp: 14, dmg: 12, spd: 20, r: 6, xp: 3, beh: 'flash', fly: true },
  // wave G, batch 2
  frankenstein:        { hp: 80, dmg: 14, spd: 6, r: 12, xp: 8, beh: 'bolt' },
  mumie:               { hp: 30, dmg: 8, spd: 9, r: 8, xp: 4, beh: 'sand', undead: true },
  zombie_horda:        { hp: 12, dmg: 6, spd: 10, r: 5, xp: 1, beh: 'horde', undead: true },
  // wave G, batch 3 (the two boss arches keep the ogre's numbers, like morena; bubak is an ambusher)
  dracula:             { hp: 60, dmg: 16, spd: 17, r: 9, xp: 8, beh: 'boss' },    // the castle boss of s13
  kostlivy_kral:       { hp: 60, dmg: 16, spd: 17, r: 9, xp: 8, beh: 'boss' },    // the crypt boss of s2
  bubak:               { hp: 22, dmg: 9, spd: 15, r: 7, xp: 4, beh: 'fade' },     // the forest ambusher of s17: fades in and out, bites only while visible
  // wave G, batch 4
  golem:               { hp: 110, dmg: 16, spd: 6, r: 11, xp: 9, beh: 'word' },    // the castle elite of s13: slow; a hit from behind its facing takes 1.5x (the word on its back)
  cernokneznik_faust:  { hp: 40, dmg: 9, spd: 12, r: 7, xp: 5, beh: 'contract' },  // doktor faust, the castle miniboss of s15: a contract marks a hero for the rest of his life
  strasak:             { hp: 24, dmg: 8, spd: 0, r: 7, xp: 3, beh: 'scarecrow' },  // the field turret of s6: stands on its pole until a hero comes within 180 px, then crows
  medved_kouzelny:     { hp: 120, dmg: 14, spd: 13, r: 10, xp: 6, beh: 'bear' },   // the forest brute of s4: winds up for a second, then charges
  // wave G, batch 5: a ghostly hag on a sleeper; she drifts at the hero, and her circle drains the heroes inside it (at most one on the field)
  mara:                { hp: 26, dmg: 4, spd: 9, r: 7, xp: 3, beh: 'hag', fly: true },
  // wave G, batch 1 (the hut's imps use the imp archetype, see HUT_IMP in sim.js)
  baba_jaga_hut:       { hp: 44, dmg: 10, spd: 11, r: 8, xp: 6, beh: 'hut' },
  morena:              { hp: 60, dmg: 16, spd: 17, r: 9, xp: 8, beh: 'boss' },   // the snow boss of s12 (the ogre's numbers: the boss keeps its size and speed)
  zmej:                { hp: 60, dmg: 16, spd: 17, r: 9, xp: 8, beh: 'boss' },    // the mountain boss of s7
};

// ---- dungeons ----
// roster: [arch, palette[main, dark, accent], appears-at-seconds, weight]; the last two entries are the elite and the boss
// team dungeons (mode 'multi') get 10-minute runs, shrines to hold and a pace of their own; single ones keep the 5-minute defaults
function stronger(m, isStar) { if (!isStar) return m; return { ...m, n: (m.n || 0) + 3, r: m.r ? Math.round(m.r * 1.3) : 0, cd: m.cd ? Math.round(m.cd * 0.8) : 0 }; }
// boss arena: while a stage boss lives, a closed circle of radius r forms round the fight (it grows from the boss over `grow` s).
// The boss, its helpers and every other enemy stay inside; a player outside is hurt after `grace` s by base + slope * (s past grace)
// of his max HP per second, capped at `cap`. r ~ one phone screen (180 x 400 world px) plus a margin. A dungeon may override any key in `arena`.
export const ARENA = { r: 180, grow: 1.5, grace: 1.5, base: 0.02, slope: 0.03, cap: 0.12 };
// ---- terrain (shared/terrain.js) ----
// what a pool does: slow = the share of speed it takes from a hero who wades in it, foe = from a monster; harm = the hp a hero loses every 0.5 s once he has
// stood in it for `after` s, always the same (no armor or other reduction): he drowns, freezes, is poisoned, chokes, is clawed; dmg > 0 = hot lava, it burns monsters too
// bones: a pit full of bones whose hands hold the monsters much harder than the hero, so it is a trap for them
const pool = (slow, harm, after, foe = slow, dmg = 0) => ({ slow, foe, dmg, harm, after });
export const POOLS = { water: pool(0.35, 2, 2), lava: pool(0.2, 4, 0.5, 0.2, 4), ice: pool(0.25, 2, 1.5), bog: pool(0.4, 2, 1), tar: pool(0.4, 2, 1), bones: pool(0.3, 2, 1, 0.6) };
// dungeon -> [pool kind, share of the 220 px cells that hold a pool, hill threshold (lower = more hills and hollows)]
// a dungeon whose own mechanic is already a pool (peat s10, mud s14, lava cracks s18, flood s22, tide m5) gets another kind
export const TERRAIN = {
  s1: ['water', 0.6, 0.15], s2: ['bones', 0.45, 0.17], s3: ['lava', 0.6, 0.14], s4: ['water', 0.55, 0.15], s5: ['bog', 0.45, 0.13],
  s6: ['water', 0.45, 0.17], s7: ['water', 0.45, 0.11], s8: ['bog', 0.5, 0.15], s9: ['ice', 0.55, 0.11], s10: ['water', 0.6, 0.18],
  s11: ['bones', 0.45, 0.16], s12: ['ice', 0.6, 0.13], s13: ['lava', 0.55, 0.15], s14: ['water', 0.6, 0.18], s15: ['bog', 0.4, 0.14],
  s16: ['ice', 0.6, 0.11], s17: ['water', 0.55, 0.13], s18: ['tar', 0.5, 0.14], s19: ['water', 0.45, 0.16], s20: ['water', 0.5, 0.13],
  s21: ['water', 0.55, 0.13], s22: ['bog', 0.45, 0.16], s23: ['water', 0.45, 0.15], s24: ['lava', 0.4, 0.12], s25: ['water', 0.6, 0.14],
  s26: ['bog', 0.45, 0.15], s27: ['ice', 0.55, 0.16], s28: ['lava', 0.4, 0.11], s29: ['water', 0.35, 0.15],
  m1: ['water', 0.5, 0.14], m2: ['bog', 0.65, 0.18], m3: ['ice', 0.65, 0.13], m4: ['lava', 0.4, 0.14], m5: ['bog', 0.45, 0.17],
  r1: ['bones', 0.5, 0.14], r2: ['water', 0.5, 0.14], r3: ['bog', 0.4, 0.14], r4: ['ice', 0.55, 0.14], r5: ['lava', 0.4, 0.15],
};
// what else lies on the ground, by the theme of the map: the share of all the 220 px cells that hold one (with the pools at most 1 together, a cell holds one thing).
// wood, skulls = cover from shots; spring, circle, ring = rare; holy = burns the undead (what each does: shared/terrain.js)
export const SITES = {
  s1: { wood: 0.1, spring: 0.05, circle: 0.05, ring: 0.06 }, s2: { skulls: 0.18, holy: 0.14 }, s3: { circle: 0.07 }, s4: { wood: 0.22, spring: 0.07, circle: 0.05, ring: 0.07 },
  s5: { wood: 0.08, spring: 0.05, circle: 0.08 }, s6: { wood: 0.1, spring: 0.05, circle: 0.08, ring: 0.07 }, s7: { wood: 0.06, spring: 0.05, circle: 0.1 }, s8: { wood: 0.1, ring: 0.08 },
  s9: { wood: 0.16, spring: 0.05, circle: 0.1 }, s10: { wood: 0.08, spring: 0.05, ring: 0.07 }, s11: { skulls: 0.18, holy: 0.14 }, s12: { wood: 0.14, circle: 0.06 }, s13: { circle: 0.07 },
  s14: { wood: 0.1, circle: 0.05, ring: 0.08 }, s15: { spring: 0.06 }, s16: { spring: 0.06, circle: 0.1 }, s17: { wood: 0.18, spring: 0.07, circle: 0.07, ring: 0.06 }, s18: { circle: 0.07 },
  s19: { wood: 0.1, spring: 0.09, ring: 0.07 }, s20: { wood: 0.12, circle: 0.07, ring: 0.07 }, s21: { spring: 0.1, ring: 0.1 }, s22: { wood: 0.12, spring: 0.05, ring: 0.07 },
  s23: { wood: 0.06, spring: 0.05, circle: 0.08 }, s24: { circle: 0.12 }, s25: { spring: 0.1 }, s26: { wood: 0.3, spring: 0.05, ring: 0.08 }, s27: { spring: 0.05, circle: 0.1 }, s28: { circle: 0.08 }, s29: { wood: 0.14, spring: 0.07, circle: 0.08 },
  m1: { spring: 0.05, ring: 0.08 }, m2: { wood: 0.12, spring: 0.05, ring: 0.07 }, m3: { circle: 0.07 }, m4: { ring: 0.08 }, m5: { wood: 0.1, spring: 0.1, ring: 0.08 },
  r1: { skulls: 0.2, circle: 0.08 }, r2: { wood: 0.2, circle: 0.07, ring: 0.06 }, r3: { wood: 0.08, spring: 0.05, circle: 0.07 }, r4: { wood: 0.1, circle: 0.07 }, r5: { circle: 0.1 },
};
export const ROADS = ['s1', 's4', 's5', 's6', 's8', 's15', 's17', 's19', 's20', 's23', 's29', 'r2', 'r3'];   // the maps people walk through: two bands of roads, one every 660 px each way
// a map with a lay of its own instead of the noise hills: a river valley (the y range `low`), a plain, and one mountain (its top x, y and its radius). The last boss waits on the top.
export const RISE = { s29: { x: 110, y: -1156, r: 420, low: [-460, -230] } };
const terrainOf = (id) => { const [pool, n, hill] = TERRAIN[id]; return { pool, ...POOLS[pool], n, hill, road: ROADS.includes(id), clear: id === 's19' ? 380 : 200, sites: Object.entries(SITES[id]), ...(RISE[id] && { rise: RISE[id] }) }; };   // clear: no site or road this near the start (s19: past its thorn hedges)
// the map events (shared/events.js) by the theme of the map, in the order they come: a run has room for four.
// Under a roof (crypt, ossuary, caves, abyss) rocks fall in the place of the bolts, and there is neither a moon nor a star; no event that doubles the map's own
// mechanic (fog s17, lightning s23), no star where the water or the thorns bar the way. The team maps have only what lets a hero hold a shrine, the raids none.
export const EVENTS = {
  s1: ['star', 'storm', 'hunt', 'moon'], s2: ['fog', 'hunt', 'rocks'], s3: ['rocks', 'moon', 'hunt'], s4: ['hunt', 'fog', 'moon', 'star'],
  s5: ['storm', 'moon', 'star', 'hunt'], s6: ['moon', 'star', 'storm', 'fog'], s7: ['storm', 'star', 'hunt', 'fog'], s8: ['fog', 'moon', 'hunt'],
  s9: ['star', 'fog', 'storm', 'hunt'], s10: ['fog', 'star', 'moon', 'hunt'], s11: ['rocks', 'hunt', 'fog'], s12: ['hunt', 'star', 'fog'],
  s13: ['moon', 'storm', 'hunt'], s14: ['fog', 'moon', 'star'], s15: ['storm', 'hunt', 'moon', 'star'], s16: ['star', 'storm', 'fog'],
  s17: ['hunt', 'star', 'moon'], s18: ['rocks', 'moon', 'hunt'], s19: ['moon', 'fog', 'hunt'], s20: ['star', 'moon', 'hunt'], s21: ['rocks', 'fog', 'hunt'],
  s22: ['storm', 'moon', 'hunt'], s23: ['star', 'hunt', 'moon'], s24: ['rocks', 'hunt', 'fog'], s25: ['fog', 'star', 'moon'], s26: ['fog', 'hunt', 'moon'],
  s27: ['star', 'storm', 'moon'], s28: ['rocks', 'storm', 'hunt'], s29: ['star', 'hunt', 'moon', 'storm'],
  m1: ['fog', 'hunt'], m2: ['moon', 'fog'], m3: ['hunt', 'fog'], m4: ['fog', 'hunt'], m5: ['moon', 'fog'], r1: [], r2: [], r3: [], r4: [], r5: [],
};
const dun = (o) => ({ ...(o.mode === 'multi' ? { secs: TEAM_SECONDS, stages: TEAM_STAGES, shrines: 3, pace: 0.9, spawn: 1.2, hit: 1.5 } : { secs: RUN_SECONDS, stages: BOSS_STAGES, shrines: 0, pace: PACE, spawn: 1.25, hit: 1.5 }), ...o, arena: { ...ARENA, ...(o.arena || {}) }, terrain: terrainOf(o.id), events: EVENTS[o.id] });
export const DUNGEONS = {
  single: [
    dun({ id: 's1', mode: 'single', cs: 'Louka', en: 'Meadow', diff: 1.7, xp: 1, bg: ['#3d7a3a', '#356d33', '#4f8f45', '#2d5e2b'], deco: 'grass',
      roster: [['slime', ['#6fd45a', '#2c7a22', '#fff'], 0, 6], ['caterpillar', ['#7ad04a', '#2e6a1e', '#ff6'], 40, 3], ['mole', ['#8b6a4a', '#4a3520', '#f8a'], 100, 3], ['zmok', ['#9a7040', '#4a2e12', '#fff'], 190, 2], ['ogre', ['#6a9a5a', '#2d4a24', '#ee5'], 280, 1]],
      elite: ['ogre', ['#c05a3a', '#5a2a1a', '#ff0']], boss: { arch: 'ogre', pal: ['#d4a017', '#6b4a05', '#f33'], names: ['Bořivoj', 'Spytihněv', 'Vratislav'], designs: ['fox', 'boar', 'tur'], hp: 1650, moves: [[['fan', { col: 0 }]], [['charge', { col: 1 }]], [['charge', { col: 1 }], ['slam', { col: 1 }]]] } }),
    dun({ id: 's2', mode: 'single', cs: 'Krypta', en: 'Crypt', diff: 1.28, xp: 1.3, bg: ['#3a3548', '#322d40', '#46405a', '#2a2636'], deco: 'bones',
      roster: [['skel', ['#e8e4d0', '#8a8670', '#e33'], 0, 6], ['revenant', ['#a8c0a0', '#44543e', '#f33'], 30, 3], ['vlkodlak_pup', ['#9aa6b0', '#3e4650', '#fff'], 90, 3], ['brood', ['#6a4a8a', '#2a1a3a', '#c8f'], 170, 2], ['mumie', ['#e6dcc0', '#6a5a3a', '#e33'], 270, 1]],
      elite: ['ogre', ['#6a6a8a', '#2a2a4a', '#ff0']], boss: { arch: 'kostlivy_kral', pal: ['#e8e0c8', '#5a5040', '#ffd23f'], names: ['Kostislav', 'Kostěnek', 'Kostimír'], designs: ['kostlivy_kral', 'kostlivy_kral', 'kostlivy_kral'], hp: 2300, scale: 3, moves: [[['fan', { n: 10, cd: 4, col: 0 }]], [['trail', { col: 3 }]], [['rain', { n: 9, cd: 6, col: 1 }], ['gapring', { col: 4 }]]] } }),
    dun({ id: 's3', mode: 'single', cs: 'Sopka', en: 'Volcano', diff: 1.5, xp: 1.7, bg: ['#452720', '#3a1e17', '#562f25', '#2b1611'], deco: 'lava',
      roster: [['imp', ['#e8502a', '#7a1a0a', '#ff0'], 0, 6], ['mudman', ['#8a5a2a', '#3a2008', '#ffa030'], 30, 3], ['bomb', ['#4a4a4a', '#151515', '#f60'], 90, 3], ['drak_maly', ['#d8502a', '#6a1a0a', '#ffd040'], 170, 2], ['ogre', ['#5a3a3a', '#1a0f0f', '#f60'], 260, 1]],
      elite: ['ogre', ['#e8502a', '#5a1005', '#ff0']], boss: { arch: 'ogre', pal: ['#f0a020', '#7a2005', '#fff'], names: ['Bohuslav', 'Václav', 'Jindřich'], designs: ['mlok', 'kohout', 'zarptak'], hp: 3100, scale: 2.6, moves: [[['slam', { col: 1 }]], [['fan', { n: 10, cd: 4, col: 0 }], ['mines', { col: 4 }]], [['rain', { n: 9, cd: 6, col: 1 }], ['leap', { col: 0 }]]] } }),
    dun({ id: 's4', mode: 'single', cs: 'Černý les', en: 'Black Forest', diff: 2.0, xp: 2.2, hit: 1.2, bg: ['#1a3a1a', '#102a10', '#2a4a2a', '#0a1a0a'], deco: 'forest',
      roster: [['wolf', ['#4a4a5a', '#20202a', '#ee5'], 0, 5], ['brood', ['#3a5a2a', '#14200e', '#ee3'], 40, 3], ['hejkal', ['#2a2a36', '#0e0e16', '#ffd060'], 90, 3], ['werewolf', ['#6a5040', '#2a1a10', '#ffd040'], 170, 2], ['baba_jaga_hut', ['#7a5a3a', '#3a2a18', '#ffd060'], 260, 1.5]],
      elite: ['ogre', ['#2a7a4a', '#0a3a1a', '#ff0']], boss: { arch: 'ogre', pal: ['#2a6a2a', '#0a3a0a', '#f33'], names: ['Hynek', 'Vladimír', 'Oldřich'], designs: ['jelen', 'rosomak', 'zubr'], hp: 5600, scale: 2.8, moves: [[['charge', { col: 0 }]], [['trail', { col: 3 }], ['fan', { col: 0 }]], [['leap', { col: 0 }], ['mines', { col: 3 }]]] } }),
    dun({ id: 's5', mode: 'single', cs: 'Hradiště', en: 'Hill Fort', diff: 4.1, xp: 2.7, hit: 1.98, bg: ['#3a3a3a', '#2a2a2a', '#4a3a2a', '#1a1a1a'], deco: 'ruins',
      roster: [['skel', ['#c8c8b0', '#7a7a6a', '#e33'], 0, 5], ['vampyr_maly', ['#e8e0f0', '#3a1a3a', '#e33'], 30, 3], ['bomb', ['#8a8a7a', '#3a3a30', '#fa0'], 80, 3], ['knight', ['#9aa6b8', '#4a5468', '#ffcc33'], 160, 2.5], ['ogre', ['#5a5a6a', '#1a1a2a', '#ee5'], 250, 1.5]],
      elite: ['ogre', ['#4a4a5a', '#1a1a2a', '#ff0']], boss: { arch: 'ogre', pal: ['#7a5a3a', '#2a1a10', '#f33'], names: ['Jaromír', 'Miloslav', 'Radomír'], designs: ['orel', 'pes', 'bazilisek'], hp: 7000, scale: 3.0, moves: [[['fan', { n: 10, cd: 4, col: 0 }], ['blink', { col: 2 }]], [['charge', { dist: 143, cd: 6, col: 1 }], ['gapring', { col: 4 }]], [['vortex', { col: 2 }], ['rain', { n: 9, cd: 6, col: 1 }]]] } }),
    // s6 and s7 were added after the raid existed: they only extend the single list, so every earlier index stays put
    dun({ id: 's6', mode: 'single', cs: 'Žitné lány', en: 'Rye Fields', diff: 3.6, xp: 3.2, hit: 1.75, bg: ['#403a1e', '#383219', '#4a4224', '#2e2914'], deco: 'wheat',
      roster: [['skrat', ['#7aa35a', '#2e4a22', '#e0403a'], 0, 5], ['svatojansky_brouk', ['#e8f070', '#4a5a1a', '#fffb8a'], 30, 4], ['frostwolf', ['#cfeaff', '#5a8ab0', '#3ff'], 80, 3], ['mole', ['#a8844a', '#5a4020', '#fff'], 160, 2.5], ['ogre', ['#c8a850', '#6a5a20', '#e33'], 250, 1.8]],
      elite: ['ogre', ['#8a3a2a', '#3a1008', '#ff0']], boss: { arch: 'ogre', pal: ['#e0c040', '#6a5010', '#f33'], names: ['Neklan', 'Mojmír', 'Svatopluk'], designs: ['vrana', 'zajic', 'strasak'], hp: 6100, scale: 3.0, moves: [[['fan', { n: 12, cd: 4, arc: 1.2, col: 0 }], ['mines', { n: 6, col: 3 }]], [['charge', { dist: 150, cd: 6, col: 1 }], ['spiral', { arms: 3, dur: 3, col: 3 }]], [['vortex', { pull: 32, col: 2 }], ['rain', { n: 10, cd: 6, col: 1 }], ['leap', { r: 26, col: 0 }]]] } }),
    dun({ id: 's7', mode: 'single', cs: 'Bouřná hora', en: 'Thunder Peak', diff: 3.9, xp: 3.8, hit: 1.9, bg: ['#2e3550', '#262c44', '#3a4262', '#1e2338'], deco: 'storm',
      roster: [['imp', ['#6a9aff', '#1a2a7a', '#ff0'], 0, 5], ['vichrice', ['#dfe8f4', '#5a6e88', '#fff'], 30, 4], ['kamenny_obr', ['#8a8c84', '#3a3c36', '#ee5'], 80, 3], ['strzyga', ['#5a5a7a', '#22223a', '#8ef'], 150, 2.5], ['ogre', ['#7a8098', '#2a3048', '#ff0'], 240, 1.8]],
      elite: ['ogre', ['#4a6ad8', '#1a2a6a', '#ff0']], boss: { arch: 'zmej', pal: ['#dfe8ff', '#3a4a8a', '#ff3'], names: ['Tříhlav', 'Zmejomír', 'Hromomír'], designs: ['zmej', 'zmej', 'zmej'], hp: 6800, scale: 3.2, moves: [[['heads', { cd: 4, speed: 60, col: 0 }], ['mines', { col: 4 }]], [['charge', { dist: 160, cd: 5, col: 2 }], ['blink', { dist: 80, cd: 7, col: 2 }]], [['slam', { r: 60, fuse: 1.0, cd: 4, f: 1.6, col: 1 }], ['vortex', { col: 2 }], ['rain', { n: 9, cd: 6, col: 1 }]]] } }),
    dun({ id: 's8', mode: 'single', cs: 'Zapomenutý hřbitov', en: 'Forgotten Graveyard', diff: 4.2, xp: 4.2, hit: 1.95, bg: ['#2c2a34', '#24222c', '#383542', '#1a1920'], deco: 'graves',
      roster: [['skel', ['#d8d4c0', '#7a7668', '#e33'], 0, 5], ['umrlec', ['#8a9a8a', '#3a4238', '#e33'], 30, 4], ['hrobnik', ['#7a5a3a', '#3a2a1a', '#ffd060'], 70, 3], ['leshyspawn', ['#4a3a5a', '#160e20', '#ee3'], 150, 2.5], ['ogre', ['#6a6a78', '#22222e', '#ee5'], 240, 1.8]],
      elite: ['ogre', ['#8a8aa0', '#2a2a3a', '#ff0']], boss: { arch: 'ogre', pal: ['#c8c0d8', '#3a3250', '#f6f'], names: ['Dobroslav', 'Svatoboj', 'Přemysl'], designs: ['lasice', 'jezek', 'kuna'], hp: 7400, scale: 3.1, moves: [[['spiral', { arms: 2, dur: 4, col: 2 }], ['mines', { n: 8, col: 0 }]], [['trail', { dur: 5, col: 3 }], ['charge', { dist: 130, cd: 5, col: 0 }], ['gapring', { col: 1 }]], [['slam', { r: 55, fuse: 1.2, cd: 4, col: 3 }], ['vortex', { pull: 36, col: 4 }], ['blink', { dist: 90, cd: 6, col: 2 }], ['fan', { n: 14, cd: 5, arc: 2, col: 1 }]]] } }),
    dun({ id: 's9', mode: 'single', cs: 'Šumavské hřebeny', en: 'Šumava Peaks', diff: 4.6, xp: 4.8, hit: 2.0, bg: ['#4a5a6a', '#3e4e5e', '#5a6a7a', '#2e3c4a'], deco: 'peaks',
      roster: [['wolf', ['#dce8f4', '#7a8a9a', '#8ef'], 0, 5], ['lebka_leta', ['#e8e4d0', '#5a5640', '#fff'], 30, 4], ['mrazik', ['#9ee0ff', '#2a6a9a', '#fff'], 70, 3], ['rusalka', ['#7a7a8a', '#2a2a3a', '#fff'], 140, 2.5], ['ogre', ['#aab8c8', '#4a5a6a', '#8ef'], 230, 2]],
      elite: ['ogre', ['#7ab0e0', '#1a3a6a', '#fff']], boss: { arch: 'ogre', pal: ['#eaf6ff', '#4a6a9a', '#8ef'], names: ['Větroslav', 'Mrazimír', 'Šumislav'], designs: ['kamzicek', 'rys2', 'orlice'], hp: 8000, scale: 3.3, moves: [[['fan', { n: 12, cd: 3, speed: 70, col: 2 }], ['blink', { dist: 100, cd: 6, col: 2 }]], [['charge', { dist: 170, cd: 5, col: 4 }], ['trail', { dur: 4, r: 13, col: 2 }]], [['vortex', { pull: 40, col: 4 }], ['rain', { n: 12, cd: 5, col: 2 }], ['leap', { r: 30, col: 4 }]]] } }),

    // s10 (Nov 2026 plan): peat pools slow the players inside them (mech 'peat'); fog is the client's vignette
    dun({ id: 's10', mode: 'single', cs: 'Rašeliniště', en: 'Rasel Peat Bog', diff: 4.8, xp: 5.0, hit: 2.05, spawn: 1.25, mech: 'peat', bg: ['#3b3a22', '#33321d', '#4a4a2e', '#22210f'], deco: 'peat',
      roster: [['slime', ['#5a7a3a', '#2a3a10', '#ff0'], 0, 4], ['bludicka', ['#6ab8ff', '#1a3a8a', '#fff'], 30, 4], ['vodyanoy', ['#4a4a2a', '#1a1a0a', '#ee3'], 60, 3], ['hastrman_elder', ['#3a8a7a', '#15352e', '#ffd23f'], 120, 3], ['ogre', ['#5a5a3a', '#22220f', '#ee5'], 220, 1.5]],
      elite: ['ogre', ['#4a6a3a', '#1a2a10', '#ff0']], boss: { arch: 'ogre', pal: ['#8a9a50', '#3a4a1a', '#f33'], names: ['Blažej', 'Ondřej', 'Matouš'], designs: ['volavka', 'los', 'bobr'], hp: 8600, scale: 3.4, moves: [[['fan', { n: 8, cd: 4, col: 0 }], ['blink', { dist: 60, col: 2 }]], [['charge', { dist: 130, cd: 6, col: 1 }], ['trail', { dur: 4, r: 10, col: 3 }]], [['mines', { n: 6, r: 11, col: 3 }], ['vortex', { pull: 30, col: 2 }]]] } }),
    // s11 (Nov 2026 plan): bone piles may raise a skel where a monster fell (mech 'piles')
    dun({ id: 's11', mode: 'single', cs: 'Kostnice Sedlec', en: 'Sedlec Ossuary', diff: 5.0, xp: 5.4, hit: 2.1, spawn: 1.25, mech: 'piles', bg: ['#2e2a26', '#26221f', '#3a342e', '#1c1917'], deco: 'skulls',
      roster: [['skel', ['#e8e0c8', '#8a8270', '#e33'], 0, 5], ['kostlivec_lucistnik', ['#f2ecd6', '#6e6650', '#ffb020'], 30, 3], ['rakev', ['#6a4a30', '#2a1a10', '#e33'], 60, 3], ['strzyga', ['#5a5048', '#1e1a16', '#e3e'], 140, 2.5], ['ogre', ['#8a8070', '#2a261e', '#ee5'], 230, 1.8]],
      elite: ['ogre', ['#c0b8a0', '#4a4438', '#ff0']], boss: { arch: 'skel', pal: ['#f0e8d0', '#5a5040', '#f33'], names: ['Lubomír', 'Vilém', 'Mikuláš'], designs: ['lebka', 'kostrec', 'kostnik'], hp: 9200, scale: 3.0, moves: [[['spiral', { arms: 3, dur: 3, col: 4 }]], [['gapring', { n: 24, gap: 0.6, cd: 5, col: 4 }], ['charge', { dist: 120, cd: 7, col: 0 }]], [['rain', { n: 8, cd: 7, col: 1 }], ['leap', { r: 24, col: 0 }]]] } }),
    // s12 (Nov 2026 plan): a gust every 9 s pushes the players and the enemy bullets (mech 'gust')
    dun({ id: 's12', mode: 'single', cs: 'Krakonošova vánice', en: "Krakonoš's Blizzard", diff: 4.7, xp: 5.8, hit: 2.15, spawn: 1.25, mech: 'gust', bg: ['#5a6e7e', '#4c5f6e', '#6c8090', '#3a4a58'], deco: 'snow',
      roster: [['wolf', ['#e8f0f8', '#6a7f90', '#38f'], 0, 4], ['troll_most', ['#5e8f3e', '#2a4a1e', '#ffd34a'], 30, 3], ['snezny_muz', ['#f4f8fc', '#8a9aac', '#e33'], 60, 3], ['leshyspawn', ['#dfe8f0', '#6a7e90', '#fff'], 130, 2.5], ['ogre', ['#b8cce0', '#48607a', '#8ef'], 230, 1.8]],
      elite: ['ogre', ['#4a7ab0', '#1a3a6a', '#fff']], boss: { arch: 'morena', pal: ['#f4fbff', '#5a7a9a', '#8ef'], names: ['Morana', 'Marzana', 'Zimana'], designs: ['morena', 'morena', 'morena'], hp: 9800, scale: 3.2, moves: [[['sweep', { cd: 5 }], ['fan', { n: 9, arc: 1.0, cd: 5, col: 2 }]], [['sweep', { cd: 5 }], ['slam', { r: 40, ring: 12, cd: 6, col: 2 }], ['rain', { n: 7, cd: 7, col: 2 }]], [['sweep', { cd: 4 }], ['gapring', { n: 26, gap: 0.5, speed: 45, cd: 5, col: 2 }], ['vortex', { pull: 34, col: 2 }]]] } }),
    // s13 (Nov 2026 plan): two hell gates; a player through one comes out of the other, and half the spawns come out of a gate (mech 'gates')
    dun({ id: 's13', mode: 'single', cs: 'Houska', en: 'Houska Hell Gate', diff: 5.5, xp: 6.2, hit: 2.2, spawn: 1.25, mech: 'gates', bg: ['#3a1a1a', '#2e1414', '#4a2222', '#1e0c0c'], deco: 'castle',
      roster: [['imp', ['#e8502a', '#7a1a0a', '#ff0'], 0, 6], ['kostej_pul', ['#d8c8a0', '#4a3a1a', '#ffcc33'], 30, 4], ['bazilisek', ['#5a9a4a', '#22401c', '#e8402a'], 80, 3], ['cert_pekelnik', ['#c83a2a', '#5a1208', '#ffd34a'], 160, 2.5], ['ogre', ['#6a3a2a', '#24120a', '#f80'], 240, 2]],
      elite: ['golem', ['#b8a078', '#4a3a24', '#ffe27a']], boss: { arch: 'dracula', pal: ['#8a1a2a', '#2a0508', '#ff3030'], names: ['Drákula', 'Nosferatu', 'Čert'], designs: ['dracula', 'dracula', 'certoun'], hp: 10500, scale: 3.4, moves: [[['bats', {}], ['flame', {}]], [['bats', { n: 7, cd: 4 }], ['flame', { cd: 7 }]], [['pour', {}], ['fan', { n: 5, arc: 1.1, cd: 5, col: 1 }], ['gapring', { n: 16, gap: 0.6, speed: 44, cd: 9, col: 1 }]]] } }),
    // s14 (Dec 2026 plan): mud patches slow the players and the monsters inside them, never hurt (mech 'mud')
    dun({ id: 's14', mode: 'single', cs: 'Lysá bažina', en: 'Lysa Mire', diff: 5.8, xp: 6.6, hit: 2.25, spawn: 1.25, mech: 'mud', bg: ['#2e3a22', '#263119', '#3a4a2a', '#1a2214'], deco: 'peat',
      roster: [['slime', ['#6a8a3a', '#2a3a10', '#ff0'], 0, 5], ['ghost', ['#a8c8a0', '#3a5a40', '#fff'], 30, 4], ['bahnak', ['#6a5a3a', '#2a2214', '#9ad03a'], 70, 3], ['kikimora', ['#5a6a3a', '#222a14', '#c8f060'], 150, 2.5], ['ogre', ['#4a5a3a', '#1a2210', '#ee5'], 240, 2]],
      elite: ['ogre', ['#5a6a3a', '#1e2a10', '#ff0']], boss: { arch: 'slime', pal: ['#8a7a3a', '#3a3010', '#f33'], names: ['Dalibor', 'Lumír', 'Vodník'], designs: ['bahnik', 'kachna', 'vodnik'], hp: 11000, scale: 3.4, moves: [[['sink', {}], ['leap', { r: 22, col: 0 }]], [['trail', { dur: 6, r: 10, cd: 10, col: 3 }], ['fan', { n: 8, cd: 5, col: 3 }]], [['flood', {}], ['sink', { cd: 8 }], ['fan', { n: 9, arc: 1.1, cd: 5, col: 2 }]]] } }),
    // s15 (Dec 2026 plan): every 8 s the bell rings a shockwave ring round the tower; it hurts the players inside the ring only (mech 'bell')
    dun({ id: 's15', mode: 'single', cs: 'Zvonice', en: 'Bell Tower', diff: 6.1, xp: 7.0, hit: 2.3, spawn: 1.25, mech: 'bell', bg: ['#3e3e4e', '#36364a', '#46465a', '#2a2a38'], deco: 'castle',
      roster: [['skel', ['#d8d0b8', '#6a6250', '#e33'], 0, 5], ['bat', ['#5a5a6a', '#22222e', '#ff8'], 30, 4], ['strasidlo_helma', ['#8a8a96', '#34343e', '#ffd060'], 70, 3], ['cernoknaznik', ['#3a2a5a', '#14101e', '#7fe0ff'], 140, 2.5], ['cernokneznik_faust', ['#3a3a48', '#14141c', '#e8402a'], 240, 2]],
      elite: ['frankenstein', ['#5a9a4a', '#1e3a18', '#ffe84a']], boss: { arch: 'ogre', pal: ['#c8a040', '#5a4418', '#f33'], names: ['Radim', 'Zikmund', 'Prokop'], designs: ['holub', 'zvon', 'vrabec'], hp: 11500, scale: 3.4, moves: [[['toll', {}], ['charge', { dist: 120, cd: 7, col: 1 }]], [['gapring', { n: 22, gap: 0.6, speed: 42, cd: 6, col: 4 }], ['toll', { cd: 8 }]], [['toll', { cd: 6 }], ['slam', { r: 45, fuse: 1.1, cd: 6, col: 1 }], ['rain', { n: 7, cd: 8, col: 1 }]]] } }),
    // s16 (Dec 2026 plan): a shard lands near a random player every 3 s (mech 'shards'); the boss's mirror bolts bounce once off the arena wall
    dun({ id: 's16', mode: 'single', cs: 'Skleněná hora', en: 'Glass Mountain', diff: 6.4, xp: 7.4, hit: 2.35, spawn: 1.25, mech: 'shards', bg: ['#4a5a68', '#3e4c58', '#5c6e7c', '#2a3640'], deco: 'peaks',
      roster: [['wolf', ['#c8e0f0', '#5a7a90', '#8ef'], 0, 5], ['jeskynni_netopyr', ['#9ab8d0', '#3a5068', '#8ef'], 30, 4], ['trpaslik_zly', ['#c8603a', '#4a2a14', '#fff'], 70, 3], ['ledova_panna', ['#cfeeff', '#4a7aa0', '#8ef'], 140, 2.5], ['ogre', ['#a8c8e0', '#40607a', '#8ef'], 240, 2]],
      elite: ['ogre', ['#6aa0d0', '#1a3a5a', '#fff']], boss: { arch: 'ogre', pal: ['#d8f0ff', '#5a7a9a', '#8ef'], names: ['Vítek', 'Miroslav', 'Hostimil'], designs: ['krystal', 'kozorozec', 'liska'], hp: 12000, scale: 3.5, moves: [[['mirror', {}], ['blink', { dist: 70, cd: 7, col: 2 }]], [['fan', { n: 9, cd: 5, col: 2 }], ['mirror', { cd: 6 }]], [['mirror', { n: 5, cd: 5 }], ['vortex', { pull: 34, col: 2 }], ['slam', { r: 45, fuse: 1.1, cd: 6, col: 2 }]]] } }),
    // s17 (Dec 2026 plan): a murk disc drifts over the field; monsters inside it are hidden beyond 130 px of a hero (mech 'fog')
    dun({ id: 's17', mode: 'single', cs: 'Mlžné údolí', en: 'Misty Valley', diff: 6.7, xp: 7.8, hit: 2.4, spawn: 1.25, mech: 'fog', bg: ['#4a5550', '#3e4844', '#56635e', '#2a3230'], deco: 'forest',
      roster: [['wolf', ['#8a9a90', '#2a3530', '#fff'], 0, 5], ['medved_kouzelny', ['#6a4a1a', '#2a1a08', '#ffd23f'], 30, 4], ['lesni_pani', ['#3f6e3a', '#16301a', '#e8d070'], 70, 3], ['polednice_m', ['#4a8a5a', '#1a3a22', '#ff6aa0'], 140, 2.5], ['bubak', ['#5a6a5a', '#1e2820', '#ffd23f'], 240, 2]],
      elite: ['ogre', ['#6a7a6a', '#222e26', '#fff']], boss: { arch: 'ogre', pal: ['#c8d8d0', '#3a4a44', '#fff'], names: ['Mlhomír', 'Šeptal', 'Oldroš'], designs: ['netopyr', 'rys', 'medved'], hp: 12500, scale: 3.5, moves: [[['fan', { n: 8, cd: 5, col: 2 }], ['blink', { dist: 70, cd: 7, col: 2 }]], [['spiral', { arms: 2, dur: 3, col: 2 }], ['charge', { dist: 110, cd: 8, col: 1 }]], [['vortex', { pull: 30, col: 2 }], ['rain', { n: 6, cd: 8, col: 2 }], ['mines', { n: 6, cd: 9, col: 2 }]]] } }),
    // s18 (Dec 2026 plan): a crack opens near a player every 4 s, 1 s telegraph, then 3 s of lava that hurts (mech 'lava')
    dun({ id: 's18', mode: 'single', cs: 'Lávové praskliny', en: 'Lava Cracks', diff: 6.9, xp: 8.2, hit: 2.45, spawn: 1.25, mech: 'lava', bg: ['#3a1808', '#2c1206', '#4a200c', '#1a0a04'], deco: 'lava',
      roster: [['imp', ['#e8502a', '#7a1a0a', '#ff0'], 0, 5], ['prelud', ['#4a3a5a', '#1a1428', '#c8f0ff'], 30, 3], ['cerveny_kohout', ['#e8401c', '#5a1408', '#ffd21e'], 70, 4], ['salamandr', ['#f07a20', '#6a2a0a', '#ff0'], 140, 2.5], ['revenant', ['#6a5a4a', '#221a12', '#f80'], 240, 2]],
      elite: ['ogre', ['#a03a1a', '#4a1408', '#ff0']], boss: { arch: 'ogre', pal: ['#ff7a20', '#5a1a05', '#fff'], names: ['Pálivec', 'Žhavka', 'Hořan'], designs: ['kocour', 'sova', 'drak'], hp: 13000, scale: 3.5, moves: [[['slam', { r: 44, fuse: 1.2, cd: 6, col: 1 }], ['leap', { r: 22, cd: 10, col: 1 }]], [['trail', { dur: 6, r: 10, cd: 9, col: 1 }], ['fan', { n: 8, cd: 5, col: 1 }]], [['rain', { n: 7, cd: 7, col: 1 }], ['mines', { n: 6, cd: 9, col: 1 }], ['slam', { r: 40, fuse: 1.1, cd: 7, col: 1 }]]] } }),
    // s19 (Dec 2026 plan): thorn bushes block the way; within 40 px of one a hero is slowed 40 % and hurt (mech 'thorns')
    dun({ id: 's19', mode: 'single', cs: 'Trnová stezka', en: 'Thorn Path', diff: 7.1, xp: 8.6, hit: 2.5, spawn: 1.25, mech: 'thorns', bg: ['#2a3a1e', '#22301a', '#34462a', '#16200e'], deco: 'grass',
      roster: [['spider', ['#3a5a2a', '#14200a', '#ee3'], 0, 5], ['duch_dama', ['#e8ecf4', '#7a86a0', '#8ef'], 30, 3], ['ohnivy_pes', ['#ff9a30', '#8a2a10', '#ffe84a'], 70, 4], ['strasak', ['#e0c060', '#6a4a18', '#222'], 140, 2.5], ['ogre', ['#4a6a2a', '#1a2a10', '#ee5'], 240, 2]],
      elite: ['ogre', ['#5a7a3a', '#1e2a10', '#ff0']], boss: { arch: 'ogre', pal: ['#7a9a4a', '#2a3a14', '#f33'], names: ['Trnka', 'Ostropich', 'Bodlák'], designs: ['jezevec', 'krysa', 'krtek'], hp: 13500, scale: 3.5, moves: [[['sink', {}], ['charge', { dist: 120, cd: 8, col: 1 }]], [['gapring', { n: 24, gap: 0.55, speed: 42, cd: 6, col: 3 }], ['fan', { n: 7, cd: 5, col: 3 }]], [['trail', { dur: 6, r: 10, cd: 9, col: 3 }], ['mines', { n: 6, col: 3 }], ['slam', { r: 44, fuse: 1.1, cd: 7, col: 3 }]]] } }),
    // s20 (Dec 2026 plan): night; only the lantern circle is lit (client), and every monster spawned is tougher (mech 'night')
    dun({ id: 's20', mode: 'single', cs: 'Noční Blaník', en: 'Blaník at Night', diff: 7.4, xp: 9.0, hit: 2.6, spawn: 1.25, mech: 'night', bg: ['#141828', '#0e1220', '#1c2236', '#080a12'], deco: 'graves',
      roster: [['bat', ['#3a3a5a', '#14142a', '#ff8'], 0, 4], ['ohnivy_muz', ['#c85a1a', '#5a2208', '#ffd23f'], 30, 4], ['morous', ['#3a3048', '#120e1a', '#f33'], 70, 4], ['zombie_horda', ['#6a9a4a', '#2e4a22', '#e8e0c0'], 140, 2.5], ['mara', ['#9aa0c8', '#2e3050', '#ff5a7a'], 240, 2]],
      elite: ['knight', ['#5a5a6a', '#1e1e2a', '#fff']], boss: { arch: 'ogre', pal: ['#9aa8e0', '#2a2e50', '#fff'], names: ['Ctibořek', 'Záviš', 'Hodan'], designs: ['lebka', 'kostrec', 'kostnik'], hp: 14000, scale: 3.6, moves: [[['mirror', { n: 4, cd: 6, col: 2 }], ['leap', { r: 22, cd: 10, col: 2 }]], [['spiral', { arms: 3, dur: 3, col: 2 }], ['blink', { dist: 70, cd: 7, col: 2 }]], [['gapring', { n: 26, gap: 0.5, speed: 44, cd: 6, col: 2 }], ['vortex', { pull: 30, col: 2 }], ['slam', { r: 44, fuse: 1.1, cd: 7, col: 2 }]]] } }),
    // s21 (Dec 2026 plan): every monster spawned echoes: a copy at half hp comes 3 s later on the same spot (mech 'echo')
    dun({ id: 's21', mode: 'single', cs: 'Ozvěnná sluj', en: 'Echo Cave', diff: 7.7, xp: 9.4, hit: 2.7, spawn: 1.25, mech: 'echo', bg: ['#1c1a34', '#16142a', '#262248', '#0c0a18'], deco: 'crystals',
      roster: [['bat', ['#5a4a8a', '#1e1834', '#fff'], 0, 4], ['ghost', ['#b8b0e0', '#4a4680', '#fff'], 30, 4], ['shubin', ['#c49a6c', '#5a3c28', '#ffd86a'], 70, 4], ['werewolf', ['#5a4a7a', '#201a34', '#c8f'], 140, 2.5], ['revenant', ['#6a5a8a', '#241e3a', '#c8f'], 240, 2]],
      elite: ['knight', ['#6a5a9a', '#24203a', '#fff']], boss: { arch: 'ogre', pal: ['#c8b0ff', '#3a2a6a', '#fff'], names: ['Ratibor', 'Slavomír', 'Vlastibor'], designs: ['netopyr', 'sova', 'krystal'], hp: 14500, scale: 3.6, moves: [[['mirror', { n: 4, cd: 4 }], ['blink', { dist: 80, cd: 8, col: 2 }]], [['spiral', { arms: 3, dur: 2.5, col: 2 }], ['fan', { n: 6, cd: 6, col: 2 }]], [['gapring', { n: 18, gap: 0.6, speed: 46, cd: 7, col: 2 }], ['vortex', { pull: 26, col: 2 }], ['mines', { n: 5, cd: 9, col: 2 }]]] } }),
    // s22 (Dec 2026 plan): the water rises from the shore (its line falls 2.5 px/s from 900 to 300 px); outside it a hero is slowed and pushed back (mech 'flood')
    dun({ id: 's22', mode: 'single', cs: 'Záplavy', en: 'Rising Flood', diff: 8.0, xp: 9.8, hit: 2.8, spawn: 1.25, mech: 'flood', bg: ['#1a2c3a', '#15252f', '#22394a', '#0e1a24'], deco: 'lake',
      roster: [['rusalka', ['#5ad0c0', '#1a4a4a', '#fff'], 0, 5], ['navka', ['#cfeee4', '#1f6a54', '#ffe27a'], 30, 4], ['kikimora', ['#4a6a5a', '#1a2a20', '#8ef'], 70, 4], ['ghost', ['#c8f0ff', '#4a7a8a', '#fff'], 140, 2.5], ['ogre', ['#3a6a7a', '#1a3040', '#8ef'], 240, 2]],
      elite: ['ogre', ['#2a8aa0', '#0e3040', '#fff']], boss: { arch: 'ogre', pal: ['#8ad0e8', '#1e4a60', '#fff'], names: ['Ladislav', 'Gorazd', 'Vojslav'], designs: ['vydra', 'stika', 'zaba'], hp: 15000, scale: 3.7, moves: [[['charge', { dist: 130, cd: 7, col: 3 }], ['leap', { r: 24, cd: 9, col: 3 }]], [['rain', { n: 8, cd: 6, col: 3 }], ['trail', { dur: 5, r: 11, cd: 8, col: 3 }]], [['gapring', { n: 22, gap: 0.5, speed: 40, cd: 6, col: 3 }], ['slam', { r: 46, fuse: 1.1, cd: 7, col: 3 }], ['vortex', { pull: 32, col: 3 }]]] } }),
    // s23 (Dec 2026 plan): telegraphed lightning: every 2.5 s a bolt marks a spot near a random hero and strikes 1 s later; a hero hit is stunned 0.5 s (mech 'storm')
    dun({ id: 's23', mode: 'single', cs: 'Blesková step', en: 'Lightning Steppe', diff: 8.3, xp: 10.2, hit: 2.9, spawn: 1.25, mech: 'storm', bg: ['#2a2e48', '#22263c', '#343a58', '#161a2a'], deco: 'storm',
      roster: [['vichrice', ['#dfe8f4', '#5a6e88', '#fff'], 0, 5], ['imp', ['#6a9aff', '#1a2a7a', '#ff0'], 30, 4], ['strzyga', ['#5a5a7a', '#22223a', '#8ef'], 70, 4], ['drak_maly', ['#d8e8ff', '#4a5a8a', '#ffd040'], 140, 2.5], ['frankenstein', ['#5a9a4a', '#1e3a18', '#ffe84a'], 240, 2]],
      elite: ['knight', ['#7a86a8', '#262c40', '#fff']], boss: { arch: 'ogre', pal: ['#b8d0ff', '#3a4a8a', '#fff'], names: ['Bleskomír', 'Hromovít', 'Perunoslav'], designs: ['orel', 'orlice', 'drak'], hp: 15500, scale: 3.7, moves: [[['mirror', { n: 4, cd: 5 }], ['blink', { dist: 90, cd: 8, col: 2 }]], [['spiral', { arms: 4, dur: 2.5, col: 2 }], ['fan', { n: 7, cd: 5, col: 2 }]], [['gapring', { n: 20, gap: 0.55, speed: 46, cd: 6, col: 2 }], ['rain', { n: 9, cd: 6, col: 2 }], ['vortex', { pull: 28, col: 2 }]]] } }),
    // s24 (Dec 2026 plan): two gravity wells drift round the middle; they pull the heroes and the monsters in (not the boss) (mech 'gravity')
    dun({ id: 's24', mode: 'single', cs: 'Závratná propast', en: 'Dizzy Abyss', diff: 8.6, xp: 10.6, hit: 3.0, spawn: 1.25, mech: 'gravity', bg: ['#1c1420', '#150f19', '#2a1e2c', '#0a060c'], deco: 'ruins',
      roster: [['vodyanoy', ['#4a4a2a', '#1a1a0a', '#ee3'], 0, 5], ['duch_dama', ['#e8ecf4', '#7a86a0', '#8ef'], 30, 4], ['kostej_pul', ['#d8c8a0', '#4a3a1a', '#ffcc33'], 70, 4], ['kikimora', ['#5a6a3a', '#222a14', '#c8f060'], 140, 2.5], ['cernoknaznik', ['#3a2a5a', '#14101e', '#7fe0ff'], 240, 2]],
      elite: ['golem', ['#8a7a6a', '#3a2e22', '#ffe27a']], boss: { arch: 'ogre', pal: ['#c8a0ff', '#3a1a5a', '#fff'], names: ['Závratomír', 'Propadan', 'Tíživoj'], designs: ['liska', 'kozorozec', 'los'], hp: 16000, scale: 3.8, moves: [[['vortex', { pull: 30, col: 2 }], ['fan', { n: 8, cd: 5, col: 2 }]], [['trail', { dur: 5, r: 12, cd: 8, col: 2 }], ['vortex', { pull: 34, col: 2 }]], [['sink', { cd: 7 }], ['gapring', { n: 20, gap: 0.5, speed: 44, cd: 6, col: 4 }], ['rain', { n: 8, cd: 7, col: 2 }]]] } }),
    // s25 (Dec 2026 plan): four vents round the valley; every 3 s one erupts after a 1 s telegraph, hurts a hero inside and throws him out (mech 'geyser')
    dun({ id: 's25', mode: 'single', cs: 'Vřídelní údolí', en: 'Geyser Vale', diff: 8.9, xp: 10.8, hit: 3.1, spawn: 1.25, mech: 'geyser', bg: ['#3a2a22', '#2e211a', '#4a3428', '#1a120e'], deco: 'rocks',
      roster: [['boar', ['#8a6a4a', '#3a2a1a', '#ffe0a0'], 0, 5], ['kostej_pul', ['#c8b890', '#4a3a1a', '#ffcc33'], 30, 4], ['golem', ['#8a7a6a', '#3a2e22', '#ffe27a'], 70, 4], ['imp', ['#e07a3a', '#5a2a10', '#ff0'], 140, 2.5], ['strzyga', ['#5a5a7a', '#22223a', '#8ef'], 240, 2]],
      elite: ['ogre', ['#c0643a', '#4a2010', '#ffd0a0']], boss: { arch: 'ogre', pal: ['#ffb070', '#6a2a10', '#fff'], names: ['Vřídomil', 'Kypřen', 'Parovit'], designs: ['zubr', 'medved', 'bazilisek'], hp: 16500, scale: 3.8, moves: [[['slam', { r: 44, cd: 7, col: 1 }], ['fan', { n: 6, cd: 5, col: 1 }]], [['mines', { n: 6, cd: 9, col: 1 }], ['charge', { dist: 120, cd: 8, col: 1 }]], [['rain', { n: 9, cd: 6, col: 1 }], ['gapring', { n: 20, gap: 0.55, speed: 44, cd: 6, col: 1 }]]] } }),
    // s26 (Dec 2026 plan): thicket zones grow near the heroes every 4 s: slow, and they prick (at most three alive) (mech 'thicket')
    dun({ id: 's26', mode: 'single', cs: 'Hustý háj', en: 'Thicket Grove', diff: 9.2, xp: 11.2, hit: 3.2, spawn: 1.25, mech: 'thicket', bg: ['#1e2e1a', '#17240f', '#2a3c22', '#0c140a'], deco: 'forest',
      roster: [['wolf', ['#4a5a3a', '#1e2a14', '#ee5'], 0, 5], ['lesovik', ['#6a8a3a', '#4a3420', '#b4cc70'], 30, 4], ['kikimora', ['#4a6a4a', '#1a2a1a', '#8ef'], 70, 4], ['ghost', ['#c8f0d0', '#4a7a5a', '#fff'], 140, 2.5], ['ogre', ['#4a6a3a', '#1a2a14', '#cf8'], 240, 2]],
      elite: ['ogre', ['#3a7a3a', '#10301a', '#dfffd0']], boss: { arch: 'ogre', pal: ['#9ad08a', '#1e4a24', '#fff'], names: ['Hustomil', 'Zarostlík', 'Trnoslav'], designs: ['orlice', 'kozorozec', 'liska'], hp: 17000, scale: 3.9, moves: [[['trail', { dur: 4, r: 10, cd: 9, col: 3 }], ['fan', { n: 7, cd: 5, col: 3 }]], [['blink', { dist: 70, cd: 8, col: 3 }], ['spiral', { arms: 3, dur: 2.5, col: 3 }]], [['vortex', { pull: 30, col: 3 }], ['gapring', { n: 18, gap: 0.6, speed: 40, cd: 6, col: 3 }]]] } }),
    // s27 (Dec 2026 plan): a sun-wheel with four arms turns round the centre at 0.4 rad/s; a hero an arm touches takes 4 (mech 'spoke')
    dun({ id: 's27', mode: 'single', cs: 'Kolovratova dráha', en: 'Kolovrat Track', diff: 9.5, xp: 11.6, hit: 3.3, spawn: 1.25, mech: 'spoke', bg: ['#1a2a36', '#142230', '#22384a', '#0a1218'], deco: 'ruins',
      roster: [['wolf', ['#dce8f4', '#7a8a9a', '#8ef'], 0, 5], ['fext', ['#c9c2b0', '#4a5260', '#bfefff'], 30, 3], ['mrazik', ['#9ee0ff', '#2a6a9a', '#fff'], 70, 3], ['rusalka', ['#7a7a8a', '#2a2a3a', '#fff'], 140, 2.5], ['ogre', ['#aab8c8', '#4a5a6a', '#8ef'], 230, 2]],
      elite: ['ogre', ['#7ab0e0', '#1a3a6a', '#fff']], boss: { arch: 'ogre', pal: ['#f0d080', '#5a4a1a', '#fff'], names: ['Svantovít', 'Rujevít', 'Čtyřhlav'], designs: ['jelen', 'orel', 'rosomak'], hp: 17500, scale: 3.9, moves: [[['fan', { n: 8, cd: 4, col: 2 }], ['spiral', { arms: 3, dur: 2.5, col: 2 }]], [['charge', { dist: 140, cd: 6, col: 4 }], ['gapring', { n: 20, gap: 0.5, speed: 44, cd: 6, col: 2 }]], [['vortex', { pull: 34, col: 4 }], ['mines', { n: 7, cd: 8, col: 2 }], ['rain', { n: 8, cd: 6, col: 2 }]]] } }),
    // s28 (Dec 2026 plan): every 5 s a fissure opens near a hero: five telegraph circles in a line, 6 damage and a short stun (mech 'quake')
    dun({ id: 's28', mode: 'single', cs: 'Rozštěpená skála', en: 'Split Crag', diff: 9.8, xp: 12.0, hit: 3.4, spawn: 1.25, mech: 'quake', bg: ['#3a3a40', '#303036', '#46464e', '#1c1c22'], deco: 'rocks',
      roster: [['skel', ['#d8d0b8', '#6a6250', '#e33'], 0, 5], ['plivnik', ['#d8602a', '#5a2410', '#ffe060'], 60, 2], ['strasidlo_helma', ['#8a8a96', '#34343e', '#ffd060'], 70, 3], ['cernoknaznik', ['#3a2a5a', '#14101e', '#7fe0ff'], 140, 2.5], ['cernokneznik_faust', ['#3a3a48', '#14141c', '#e8402a'], 240, 2]],
      elite: ['frankenstein', ['#5a9a4a', '#1e3a18', '#ffe84a']], boss: { arch: 'ogre', pal: ['#b8a890', '#4a4234', '#fff'], names: ['Trhoslav', 'Zemomil', 'Hlubovid'], designs: ['krtek', 'medved', 'kamzik'], hp: 18000, scale: 4.0, moves: [[['slam', { r: 40, cd: 6, col: 1 }], ['mines', { n: 5, cd: 8, col: 1 }]], [['trail', { dur: 3, r: 12, cd: 7, col: 1 }], ['charge', { dist: 150, cd: 7, col: 4 }]], [['rain', { n: 8, cd: 5, col: 1 }], ['gapring', { n: 18, gap: 0.6, speed: 42, cd: 6, col: 4 }]]] } }),
    // s29 (Dec 2026): the legend of forefather Čech: from the start over the river valley and the plain up the mountain (RISE); the last boss waits on its top until a hero climbs it
    dun({ id: 's29', mode: 'single', cs: 'Říp', en: 'Mount Říp', diff: 9.0, xp: 12.4, hit: 3.0, spawn: 1.25, bg: ['#34482a', '#2c3e23', '#3f5633', '#202e19'], deco: 'grass',
      roster: [['boar', ['#7a5a3a', '#33220f', '#ffe0a0'], 0, 5], ['svatojansky_brouk', ['#e8f070', '#4a5a1a', '#fffb8a'], 30, 4], ['sotek', ['#b0583a', '#4a2a18', '#f0d060'], 70, 4], ['polednice_m', ['#f4ecd8', '#8a7a4a', '#ffd040'], 140, 2.5], ['kamenny_obr', ['#6a6e76', '#26282e', '#ffb050'], 240, 2]],
      elite: ['golem', ['#5a5e68', '#1e2026', '#ffb050']], boss: { arch: 'ogre', pal: ['#8a8e9a', '#2a2c34', '#ffb050'], names: ['Labimír', 'Polan', 'Řípomil'], designs: ['bobr', 'tur', 'orlice'], hp: 13000, scale: 3.9, moves: [[['sink', { r: 24, cd: 7, col: 3 }], ['fan', { n: 7, cd: 5, col: 2 }]], [['charge', { dist: 150, cd: 6, col: 4 }], ['mines', { n: 6, cd: 9, col: 1 }]], [['slam', { r: 48, cd: 6, col: 1 }], ['rain', { n: 9, cd: 6, col: 4 }], ['leap', { r: 26, cd: 9, col: 1 }]]] } }),
  ],
   multi: [
    dun({ id: 'm1', mode: 'multi', cs: 'Jeskyně', en: 'Cave', diff: 1.03, xp: 1.2, hit: 1.6, bg: ['#453c34', '#3a322c', '#51473d', '#2c2722'], deco: 'rocks',
      roster: [['slime', ['#c8a050', '#6a4a1a', '#fff'], 0, 6], ['bat', ['#6a5a7a', '#2a2038', '#f66'], 20, 4], ['spider', ['#3a3a3a', '#111', '#f33'], 70, 3], ['wolf', ['#7a6a5a', '#3a2f26', '#ee5'], 140, 3], ['ogre', ['#8a7a6a', '#3a2a1a', '#ee5'], 240, 1.5]],
      elite: ['ogre', ['#7a5a3a', '#2a1a0a', '#ff0']], boss: { arch: 'spider', pal: ['#7a6a8a', '#2a1a3a', '#f33'], names: ['Vojtěch', 'Jaroslav', 'Josef'], designs: ['netopyr', 'rys', 'medved'], hp: 2900, scale: 3.4, moves: [[['sink', { cd: 6 }]], [['charge', { dist: 143, cd: 6, col: 1 }]], [['slam', { r: 49, cd: 5, col: 1 }], ['mines', { col: 4 }]]] } }),
    dun({ id: 'm2', mode: 'multi', cs: 'Bažina', en: 'Swamp', diff: 1.36, xp: 1.5, bg: ['#3a4a2e', '#324027', '#465a37', '#2a3820'], deco: 'reeds',
      roster: [['slime', ['#7a9a3a', '#2a4a10', '#ff0'], 0, 6], ['ghost', ['#a0e0a0', '#4a8a5a', '#fff'], 30, 3], ['spider', ['#4a6a3a', '#1a2a10', '#ee3'], 80, 3], ['boar', ['#5a6a3a', '#2a3a1a', '#fff'], 150, 2.5], ['ogre', ['#4a6a4a', '#1a2a1a', '#ee5'], 250, 1.5]],
      elite: ['ogre', ['#3a8a6a', '#0a3a2a', '#ff0']], boss: { arch: 'slime', pal: ['#5ad07a', '#106a2a', '#f33'], names: ['František', 'Antonín', 'Karel'], designs: ['zaba', 'vydra', 'stika'], hp: 4150, scale: 3.6, moves: [[['leap', { col: 0 }]], [['trail', { dur: 6, r: 11, cd: 9, col: 3 }]], [['vortex', { col: 2 }], ['rain', { col: 1 }]]] } }),
    dun({ id: 'm3', mode: 'multi', cs: 'Ledovec', en: 'Glacier', diff: 1.53, xp: 2, hit: 2.1, spawn: 1.4, bg: ['#79909b', '#6e8692', '#849aa4', '#627986'], deco: 'ice',
      roster: [['imp', ['#6ac8f0', '#1a5a8a', '#fff'], 0, 6], ['wolf', ['#e8f0f8', '#8aa0b0', '#38f'], 25, 4], ['ghost', ['#d0e8ff', '#7a9ac0', '#fff'], 80, 3], ['boar', ['#b8d0e0', '#5a7a90', '#fff'], 150, 2.5], ['ogre', ['#9ac0d8', '#3a5a78', '#fff'], 240, 1.5]],
      elite: ['ogre', ['#6aa0d8', '#1a3a6a', '#ff0']], boss: { arch: 'ogre', pal: ['#ffffff', '#5a8ab0', '#38f'], names: ['Emil', 'Jiří', 'Pavel'], designs: ['hranostaj', 'vlk', 'mamut'], hp: 11500, scale: 2.8, moves: [[['fan', { n: 10, cd: 4, speed: 60, col: 0 }]], [['charge', { dist: 143, cd: 6, col: 1 }], ['blink', { dist: 71, cd: 7, col: 2 }]], [['slam', { r: 55, fuse: 1.0, cd: 4, f: 1.6, col: 1 }], ['gapring', { n: 26, cd: 5, f: 0.9, col: 4 }]]] } }),
    dun({ id: 'm4', mode: 'multi', cs: 'Důl', en: 'Mine', diff: 1.88, xp: 2.4, hit: 2.5, spawn: 1.5, bg: ['#3a2a1a', '#2a1a10', '#4a3a2a', '#1a0a0a'], deco: 'crystals',
      roster: [['spider', ['#4a3a4a', '#1a101a', '#e3e'], 0, 5], ['bat', ['#5a4a6a', '#20102a', '#8ef'], 25, 4], ['slime', ['#6a9a4a', '#203a10', '#fff'], 70, 3], ['boar', ['#5a3a2a', '#20100a', '#ff0'], 150, 2.5], ['ogre', ['#4a4a3a', '#1a1a10', '#ee5'], 240, 1.5]],
      elite: ['ogre', ['#3a5a3a', '#102010', '#ff0']], boss: { arch: 'ogre', pal: ['#5a3a2a', '#1a100a', '#f33'], names: ['Bohumil', 'Ctirad', 'Dobromil'], designs: ['jezevec', 'krysa', 'krtek'], hp: 24000, scale: 3.2, moves: [[['mirror', { n: 3, cd: 5, col: 2 }]], [['trail', { dur: 6, r: 11, cd: 9, col: 3 }], ['blink', { col: 2 }]], [['slam', { r: 49, cd: 5, col: 1 }], ['rain', { n: 9, cd: 6, col: 1 }], ['vortex', { col: 2 }]]] } }),
    // the raid: shaped like a multiplayer dungeon, several times harder (stronger enemies, faster waves, four shrines); open once Glacier is cleared
    dun({ id: 'r1', mode: 'multi', raid: true, cs: 'Navia', en: 'Navia', diff: 1.6, xp: 4, spawn: 1.55, hit: 2.5, pace: 1.0, shrines: 4, bg: ['#2a1f3a', '#241a32', '#34274a', '#1a1226'], deco: 'bones',
      roster: [['ghost', ['#c8a8ff', '#5a3a8a', '#fff'], 0, 5], ['imp', ['#9a3ad8', '#3a0a5a', '#ff0'], 0, 4], ['wolf', ['#3a2a4a', '#0e0816', '#f3f'], 40, 3], ['spider', ['#5a2a6a', '#1a0a22', '#f6f'], 90, 3], ['boar', ['#4a2a5a', '#160a1e', '#fff'], 150, 2.5], ['ogre', ['#6a3a8a', '#1e0a2e', '#fd0'], 220, 1.5]],
      elite: ['ogre', ['#8a3ac8', '#2a0a44', '#ff0']], boss: { arch: 'ogre', pal: ['#b020f0', '#2a0640', '#ff3'], names: ['Martin', 'Tomáš', 'Jakub'], designs: ['kocour', 'sova', 'drak'], hp: 25600, scale: 3.4, moves: [[['blink', { col: 0 }], ['spiral', { arms: 3, dur: 3, col: 1 }]], [['vortex', { col: 2 }], ['fan', { n: 10, cd: 4, arc: 0.7, f: 0.9, col: 0 }]], [['leap', { r: 32, cd: 6, f: 1.8, col: 0 }], ['rain', { n: 12, r: 16, spread: 90, cd: 4, f: 1.5, col: 1 }], ['gapring', { n: 30, cd: 3, f: 0.9, col: 4 }]]] } }),
    // m5 (Nov 2026 plan): the lake shore breathes (R = 600 + 280 cos), outside it is water (mech 'tide'); 3 shrines, 10 minutes
    dun({ id: 'm5', mode: 'multi', cs: 'Rusalčí jezero', en: 'Rusalka Lake', diff: 2.7, xp: 2.7, hit: 2.6, spawn: 1.5, mech: 'tide', bg: ['#2a4a5a', '#22404e', '#33596a', '#1a303c'], deco: 'lake',
      roster: [['slime', ['#5ad0c0', '#1a6a6a', '#fff'], 0, 5], ['ghost', ['#c8f0ff', '#4a8aa8', '#fff'], 25, 4], ['skel', ['#b8c8c8', '#4a6a6a', '#8ef'], 60, 3], ['boar', ['#4a6a6a', '#1a3a3a', '#fff'], 150, 2.5], ['ogre', ['#3a6a7a', '#102a34', '#8ef'], 240, 1.5]],
      elite: ['ogre', ['#2a8aa0', '#0a3a4a', '#ff0']], boss: { arch: 'slime', pal: ['#7ae0d0', '#1a6a6a', '#f33'], names: ['Radovan', 'Ctislav', 'Zbyněk'], designs: ['lin', 'labut', 'uhor'], hp: 11900, scale: 3.4, moves: [[['vortex', { pull: 26, dur: 1.4, col: 2 }], ['fan', { n: 6, cd: 5, col: 0 }]], [['gapring', { n: 20, gap: 0.7, speed: 38, cd: 6, col: 2 }], ['leap', { r: 20, cd: 9, col: 0 }]], [['spiral', { arms: 3, dur: 3, speed: 35, cd: 9, col: 3 }], ['trail', { dur: 7, r: 12, cd: 11, col: 3 }]]] } }),
    // r2 Wild Hunt (raid, Nov 2026 plan): the horn marks one player for 6 s every 20 s; hounds come for the marked one (mech 'mark')
    dun({ id: 'r2', mode: 'multi', raid: true, cs: 'Divoký lov', en: 'Wild Hunt', diff: 2.38, xp: 4.6, spawn: 1.6, hit: 2.7, pace: 1.0, shrines: 4, mech: 'mark', bg: ['#2c2a3e', '#24223a', '#3a3650', '#1a1828'], deco: 'hunt',
      roster: [['wolf', ['#4a4a5a', '#20202a', '#ee5'], 0, 5], ['ghost', ['#b0b8d8', '#4a5278', '#fff'], 40, 3], ['boar', ['#5a4a3a', '#25190e', '#f80'], 90, 3], ['skel', ['#c0c0c8', '#5a5a66', '#f33'], 150, 3], ['ogre', ['#5a4a6a', '#1e1428', '#ff0'], 220, 2]],
      elite: ['ogre', ['#6a5a9a', '#241a40', '#ff3']], boss: { arch: 'ogre', pal: ['#c8c0e8', '#3a3260', '#f33'], names: ['Hubert', 'Eustach', 'Vlastimil'], designs: ['hon', 'kanec', 'vlkodlak'], hp: 28000, scale: 3.4, moves: [[['charge', { dist: 150, spd: 3.6, cd: 5, col: 0 }], ['mines', { n: 6, cd: 8, col: 3 }]], [['fan', { n: 12, arc: 1.1, speed: 65, cd: 4, col: 0 }], ['blink', { dist: 80, cd: 6, col: 2 }]], [['slam', { r: 52, fuse: 1.0, cd: 4, f: 1.7, col: 1 }], ['gapring', { n: 28, gap: 0.45, cd: 3, col: 4 }]]] } }),
    // r3 Four Crosses (raid, Dec 2026 plan): four shrines that must all be held at the same moment, one player on each; the shield drops only while every free shrine is occupied (mech 'quad')
    dun({ id: 'r3', mode: 'multi', raid: true, cs: 'Čtyři kříže', en: 'Four Crosses', diff: 2.45, xp: 4.8, spawn: 1.6, hit: 2.75, pace: 1.0, shrines: 4, mech: 'quad', bg: ['#3a2a22', '#33241c', '#4a3828', '#22180f'], deco: 'castle',
      roster: [['ghost', ['#e8c8a8', '#7a5a3a', '#fff'], 0, 5], ['imp', ['#c05a2a', '#5a2a10', '#ff0'], 0, 4], ['wolf', ['#5a4030', '#20140a', '#f80'], 40, 3], ['spider', ['#6a3a2a', '#24140c', '#fa0'], 90, 3], ['boar', ['#5a4030', '#20140a', '#fff'], 150, 2.5], ['ogre', ['#7a5a3a', '#2a1a0a', '#fd0'], 220, 1.5]],
      elite: ['ogre', ['#9a6a3a', '#3a2410', '#ff0']], boss: { arch: 'ogre', pal: ['#e0a060', '#5a3010', '#fff'], names: ['Lubor', 'Jarmil', 'Bořek'], designs: ['tetrev', 'sysel', 'srna'], hp: 25500, scale: 3.4, moves: [[['trail', { dur: 5, r: 9, col: 3 }], ['fan', { n: 8, arc: 0.8, cd: 5, f: 0.7, col: 0 }]], [['vortex', { pull: 28, col: 2 }], ['spiral', { arms: 2, dur: 3, col: 1 }]], [['leap', { r: 30, cd: 7, col: 0 }], ['rain', { n: 10, cd: 5, col: 1 }], ['gapring', { n: 26, cd: 4, col: 4 }]]] } }),
    // r4 Morana's shackles (raid, Dec 2026 plan): every 30 s a chain links two heroes for 8 s; a pair more than 120 px apart is pulled back to 120 px (mech 'chain')
    dun({ id: 'r4', mode: 'multi', raid: true, cs: 'Moraniny okovy', en: "Morana's Shackles", diff: 2.58, xp: 5, spawn: 1.62, hit: 2.8, pace: 1.0, shrines: 4, mech: 'chain', bg: ['#2a2e36', '#22262e', '#363c48', '#171a20'], deco: 'graves',
      roster: [['skel', ['#c8d0d8', '#4a5260', '#8ef'], 0, 5], ['ghost', ['#b8c0d0', '#3a4250', '#fff'], 0, 4], ['wolf', ['#5a6070', '#20242c', '#8ef'], 40, 3], ['spider', ['#4a5060', '#181c24', '#bdf'], 90, 3], ['boar', ['#5a6070', '#20242c', '#fff'], 150, 2.5], ['ogre', ['#6a7080', '#262a36', '#ff0'], 220, 1.5]],
      elite: ['ogre', ['#7a8090', '#2a2e3a', '#ff0']], boss: { arch: 'ogre', pal: ['#c8d0e0', '#343a4a', '#8ef'], names: ['Okovan', 'Mrazomil', 'Svorad'], designs: ['kostnik', 'vlk', 'zmej'], hp: 26000, scale: 3.5, moves: [[['gapring', { n: 24, gap: 0.55, speed: 42, cd: 5, col: 4 }], ['blink', { dist: 90, cd: 8, col: 2 }]], [['vortex', { pull: 30, dur: 1.6, col: 2 }], ['fan', { n: 9, arc: 0.9, cd: 4, speed: 60, col: 0 }]], [['mines', { n: 7, cd: 7, col: 3 }], ['leap', { r: 26, cd: 8, f: 1.7, col: 0 }], ['rain', { n: 14, r: 14, spread: 110, cd: 5, f: 1.4, col: 1 }]]] } }),
    // r5 Dažbogův kruh (raid, Dec 2026 plan): no field mechanic; the boss sweeps a sun-ray that burns the heroes in its line (boss move 'beam').
    // cap 0.5: the ordinary spawn cap is halved here only (the shared formula is unchanged for every other dungeon)
    dun({ id: 'r5', mode: 'multi', raid: true, cs: 'Dažbogův kruh', en: "Dazhbog's Wheel", diff: 1.8, xp: 5.3, spawn: 1.65, cap: 0.5, hit: 1.7, pace: 1.0, shrines: 4, bg: ['#3e3420', '#372e1b', '#4f4228', '#221c0f'], deco: 'castle',
      roster: [['ghost', ['#f0d890', '#7a5a20', '#fff'], 0, 5], ['imp', ['#d08a2a', '#5a3010', '#ff0'], 0, 4], ['wolf', ['#7a5a30', '#2a1a08', '#fd0'], 40, 3], ['spider', ['#8a6a2a', '#2a1c08', '#fc0'], 90, 3], ['boar', ['#7a5a30', '#2a1a08', '#fff'], 150, 2.5], ['ogre', ['#8a6a3a', '#3a2a10', '#ff0'], 220, 1.5]],
      elite: ['ogre', ['#a0782a', '#4a3010', '#ff0']], boss: { arch: 'ogre', pal: ['#f8e0a0', '#5a4010', '#ff0'], names: ['Světozar', 'Velimír', 'Bolemír'], designs: ['medved', 'orel', 'zmije'], hp: 26000, scale: 3.6, moves: [[['gapring', { n: 28, gap: 0.5, speed: 46, cd: 4, col: 4 }], ['mines', { n: 5, cd: 9, col: 3 }]], [['beam', { fuse: 1.0, dur: 4, len: 260, w: 12, om: 0.9, cd: 9, f: 0.8, col: 2 }], ['fan', { n: 11, arc: 1.0, cd: 4, speed: 62, col: 0 }]], [['rain', { n: 10, r: 16, spread: 90, cd: 6, f: 1.2, col: 1 }], ['leap', { r: 30, cd: 9, f: 1.5, col: 0 }]]] } }),
  ],
};
export const DUNGEON = Object.fromEntries([...DUNGEONS.single, ...DUNGEONS.multi].map((d) => [d.id, d]));
// each dungeon's elite has one modifier, by its place in the list (single s1..s24 first, then the team dungeons): 24 modifiers, one per single dungeon, in this order
export const ELITE_MODS = ['shield', 'summon', 'enrage', 'teleport', 'reflect', 'pack', 'regen', 'vampire', 'splitter', 'plague', 'pull', 'stun', 'haste', 'armour', 'bounty', 'dash', 'guard', 'healer', 'rage', 'ghost', 'thorn', 'spitter', 'storm', 'frost'];
// the bestiary lore of each elite modifier (the names are the i18n keys elite_<mod>)
export const ELITE_LORE = {
  shield: { cs: 'Štít z ledové mlhy pohltí první čtvrtinu jejího života. Dokud drží, kolem ní svítí modrý kruh.', en: 'A veil of frost soaks up the first quarter of its life. While it holds, a blue ring glows around it.' },
  summon: { cs: 'Každých sedm vteřin zavolá dva pomocníky po stranách. Naráz jich žije nejvýš šest.', en: 'Every seven seconds it calls two helpers to its sides. At most six are alive at once.' },
  enrage: { cs: 'Pod třetinou životů zuří: běhá o třetinu rychleji a bije silněji.', en: 'Below a third of its life it rages: faster and harder-hitting.' },
  teleport: { cs: 'Každých devět vteřin se přesune na místo 150 px od tebe.', en: 'Every nine seconds it blinks to a spot 150 px from you.' },
  reflect: { cs: 'Třicet procent každé rány vrací zpět tomu, kdo ji zasadil.', en: 'Thirty percent of every hit it takes goes back to whoever struck it.' },
  pack: { cs: 'Pod polovinou životů zavolá celou smečku: čtyři pomocníky naráz.', en: 'Below half its life it calls the whole pack: four helpers at once.' },
  regen: { cs: 'Když tři vteřiny nikdo nezasáhne, každou vteřinu se léčí o dvě procenta životů.', en: 'If nobody hits it for three seconds, it heals two percent of its life each second.' },
  vampire: { cs: 'Pětinu toho, co ti ubere, si přidá zpět k vlastním životům.', en: 'A fifth of what it bites off you goes back into its own life.' },
  splitter: { cs: 'Když padne, rozpadne se na dva roje, každý s čtvrtinou sil.', en: 'When it falls it breaks into two swarms, each with a quarter of its strength.' },
  plague: { cs: 'Při pádu zanechá morovou louži: čtyři vteřiny jedu pro každého, kdo v ní stojí.', en: 'Leaves a plague pool when it falls: four seconds of poison for anyone standing in it.' },
  pull: { cs: 'Každých šest vteřin tě háčkem přitáhne o kus blíž k sobě.', en: 'Every six seconds it hooks you and pulls you a step closer.' },
  stun: { cs: 'Každých sedm vteřin udeří hromem do okolí. Kdo ho schytá, na půl vteřiny stojí.', en: 'Every seven seconds it strikes a ring around it. Whoever is hit stands still for half a second.' },
  haste: { cs: 'Má o čtvrtinu méně životů, ale běhá o polovinu rychleji.', en: 'A quarter less life, but half again as fast.' },
  armour: { cs: 'Dokud má víc než polovinu životů, bere o polovinu menší rány.', en: 'While it has more than half its life, it takes half damage.' },
  bounty: { cs: 'Za padlou elitu tři krát víc zkušeností. Na tvoje krystaly má oko.', en: 'Three times the experience when it falls. It has its eye on your gems.' },
  dash: { cs: 'Každých šest vteřin se na půl vteřiny rozběhne na tebe třikrát rychleji.', en: 'Every six seconds it charges at you three times faster for half a second.' },
  guard: { cs: 'Má-li kolem sebe dva a víc příšer, bere polovinu zásahů.', en: 'With two or more monsters around it, it takes half damage.' },
  healer: { cs: 'Léčí každou příšeru v okruhu 120 px o jedno procento životů za vteřinu.', en: 'Heals every monster within 120 px by one percent of its life per second.' },
  rage: { cs: 'Každý zásah ji zrychlí o čtyři procenta, nejvíc o šedesát.', en: 'Every hit speeds it up by four percent, up to sixty.' },
  ghost: { cs: 'Každý třetí zásah jí projde skrz.', en: 'Every third hit passes right through it.' },
  thorn: { cs: 'Kdo stojí blízko, dostává každou půl vteřinu bodec.', en: 'Whoever stands close gets a thorn jab every half second.' },
  spitter: { cs: 'Každé čtyři vteřiny vychrlí kolem sebe šest plivanců.', en: 'Every four seconds it spits six blobs all around.' },
  storm: { cs: 'Každých pět vteřin přivolá blesk na místo, kde stojíš.', en: 'Every five seconds it calls lightning on the spot where you stand.' },
  frost: { cs: 'Každých šest vteřin zmrazí zem pod tebou na tři vteřiny a zpomalí tě na polovinu.', en: 'Every six seconds it freezes the ground under you for three seconds: half speed.' },
};
// mini-bosses: a tougher roster monster at fixed times between the stage bosses (single: 1:30 and 3:30 between 1:00/3:00/5:00; team: 3:45 and 7:15 between 2:00/5:30/9:00); its death drops a chest
export const MINI_AT = { single: [90, 210], team: [225, 435] };
// the 24 single dungeons (s1..s24, first in the list) each get their own modifier; the team dungeons (m1..m5, r1..r4) cycle through the same list [guess]
// s25 and s26 were added to the single list later: they take their own mod and are not counted, so no older dungeon (multi ones included) changes its mod
const EM_LATE = { s25: 'summon', s26: 'shield', s27: 'pull', s28: 'plague', s29: 'guard' };   // [guess] taste picks for the late dungeons
let emOld = 0;
[...DUNGEONS.single, ...DUNGEONS.multi].forEach((d) => { d.em = EM_LATE[d.id] ?? ELITE_MODS[emOld++ % ELITE_MODS.length]; d.mini = d.stages === BOSS_STAGES ? MINI_AT.single : MINI_AT.team; });

// ---- boss moves ----
// catalog id -> default params; a dungeon's boss.moves holds [id, {param overrides}] per stage.
// f = damage as a factor of the boss dmg, col = bullet colour id (0 normal, 1 fire, 2 ice, 3 poison, 4 gold)
export const BOSS_MOVES = {
  fan:     { n: 7, arc: 0.9, speed: 55, cd: 5, f: 0.6, col: 0 },
  sink:    { r: 22, fuse: 1.0, cd: 7, f: 0.9, col: 3 },            // s14: an aoe on the player, and a slowing mud patch under the boss
  toll:    { r: 110, inner: 94, fuse: 1.2, cd: 8, f: 1.0, col: 2 },  // s15: a bell ring round the boss; only the band hurts
  mirror:  { n: 3, arc: 0.5, speed: 60, cd: 6, f: 0.6, col: 2 },    // s16: aimed bolts, each bounces once off the arena wall
  spiral:  { arms: 2, dur: 3, speed: 40, cd: 9, f: 0.6, col: 1 },
  charge:  { windup: 0.9, dist: 110, spd: 3.2, cd: 8, f: 0, col: 1 },
  slam:    { r: 38, fuse: 1.0, ring: 10, cd: 7, f: 1.2, col: 0 },
  rain:    { n: 6, r: 14, fuse: 1.0, spread: 70, cd: 8, f: 1.0, col: 0 },
  leap:    { r: 22, fuse: 1.1, cd: 10, f: 1.2, col: 0 },
  vortex:  { pull: 28, dur: 1.6, r: 120, cd: 12, f: 1.2, col: 2 },
  trail:   { dur: 5, r: 9, life: 4, tick: 0.5, cd: 12, f: 0.5, col: 3 },
  blink:   { fuse: 0.6, dist: 55, cd: 9, f: 0.6, col: 0 },
  beam:    { fuse: 1.0, dur: 4, len: 260, w: 12, om: 0.9, cd: 9, f: 0.8, col: 2 },   // r5: a sun-ray from the boss, sweeping at 0.9 rad/s for 4 s
  mines:   { n: 5, r: 10, fuse: 2.5, cd: 10, f: 1.0, col: 3 },
  gapring: { n: 22, gap: 0.55, speed: 42, cd: 6, f: 0.6, col: 4 },
  heads:   { n: 3, arc: 0.5, speed: 58, cd: 4, f: 0.6, col: 1 },      // wave G: zmej, three heads fire at once (a fan of three)
  sweep:   { r: 46, off: 50, fuse: 0.9, cd: 6, f: 1.0 },              // wave G: morena, a scythe sweep: an aoe 50 px in front of her, toward the nearest hero
  bats:    { n: 5, arc: 1.2, speed: 52, cd: 5, f: 0.6, col: 0 },      // wave G batch 3: dracula turns into five bats, a fan of five at the nearest hero
  flood:   { r: 44, grow: 4, life: 14, n: 5, cd: 6, f: 0, col: 2 },   // B8: Vodník, a natural pool of the arena swells or water rises under the hero (r, spreads in `grow` s, at most n at once; terrain.js)
  pour:    { windup: 0.9, dist: 150, spd: 2.8, off: 60, r: 20, grow: 2, life: 9, n: 16, tick: 0.5, cd: 9, f: 0, col: 1 },   // B8: Čert, a charge past the hero (`off` px beside him) that leaves a patch of lava every `tick` s
  flame:   { r: 40, life: 4, cd: 9, f: 0.25 },                       // wave G batch 3: dracula's fire aura under him for 4 s (heroes inside hurt, he is slowed inside)
};


// ---- equipment ----
export const SLOTS = ['armor', 'ring', 'boots'];      // the weapon slot is the armory below
export const MAX_EQUIP = 20;

// ---- held weapons (the armory): 19 kinds x 4 tiers = 76. Each character owns some, holds one, and upgrades each to +9 ----
export const MAX_PLUS = 9;
// type: dmg factor, perk stat (hp | spd | cd | magnet | null), mat = what the blade is made of (sprite palette)
export const ARM_TYPES = {
  sword:  { dmg: 1.04, perk: 'hp',     mat: 'metal' },  dagger: { dmg: 1.00, perk: 'spd',    mat: 'metal' },
  axe:    { dmg: 1.10, perk: null,     mat: 'metal' },  hammer: { dmg: 1.10, perk: 'hp',     mat: 'metal' },
  mace:   { dmg: 1.06, perk: 'magnet', mat: 'metal' },  spear:  { dmg: 1.02, perk: 'magnet', mat: 'metal' },
  staff:  { dmg: 1.00, perk: 'cd',     mat: 'wood' },   wand:   { dmg: 1.00, perk: 'cd',     mat: 'wood' },
  scythe: { dmg: 1.08, perk: 'magnet', mat: 'metal' },  club:   { dmg: 1.06, perk: 'hp',     mat: 'wood' },
  bow:    { dmg: 1.02, perk: 'spd',    mat: 'wood' },   flail:  { dmg: 1.04, perk: 'spd',    mat: 'metal' },
  sabre:  { dmg: 1.07, perk: 'spd',    mat: 'metal' },  halberd:{ dmg: 1.12, perk: 'hp',     mat: 'metal' },
  gusle:  { dmg: 1.00, perk: 'cd',     mat: 'wood' },   whip:   { dmg: 1.03, perk: 'magnet', mat: 'wood' },
  trident:{ dmg: 1.08, perk: 'magnet', mat: 'metal' },  pick:   { dmg: 1.09, perk: 'hp',     mat: 'metal' },
  glaive: { dmg: 1.10, perk: 'spd',    mat: 'metal' },
  javelin: { dmg: 1.06, perk: 'spd', mat: 'wood' },    // r2 Wild Hunt: the 20th armory type (appended)
};
// tier: base damage, character level needed, price (coins), perk strength
export const ARM_TIERS = [
  { dmg: 1.00, need: 1,  price: 120,  perk: 0.02 },
  { dmg: 1.20, need: 8,  price: 600,  perk: 0.035 },
  { dmg: 1.45, need: 20, price: 2200, perk: 0.05 },
  { dmg: 1.75, need: 40, price: 6000, perk: 0.07 },
];
const ARM_NAMES = {      // [cs, en] for tiers 1..4
  sword:  [['Rezavý meč', 'Rusty Sword'], ['Ocelový meč', 'Steel Sword'], ['Meč bohatýra', "Hero's Blade"], ['Svatovítův meč', "Svantevit's Blade"]],
  dagger: [['Kuchyňský nůž', 'Kitchen Knife'], ['Zbojnická dýka', "Brigand's Dagger"], ['Stříbrný stylet', 'Silver Stiletto'], ['Dýka Černoboha', "Chernobog's Dagger"]],
  axe:    [['Sekyrka', 'Hatchet'], ['Valaška', 'Valaška'], ['Bradatice', 'Bearded Axe'], ['Perunova sekera', "Perun's Axe"]],
  hammer: [['Kovářské kladivo', "Smith's Hammer"], ['Perlík', 'War Pick'], ['Bitevní kladivo', 'Battle Hammer'], ['Svarožího kladivo', "Svarog's Hammer"]],
  mace:   [['Dřevěná bulava', 'Wooden Mace'], ['Železná bulava', 'Iron Mace'], ['Ostnatá bulava', 'Spiked Mace'], ['Hetmanská bulava', "Hetman's Mace"]],
  spear:  [['Vidle', 'Pitchfork'], ['Kopí', 'Spear'], ['Partyzána', 'Partisan'], ['Čertův trojzubec', "Devil's Trident"]],
  staff:  [['Dřevěná hůl', 'Wooden Staff'], ['Poutnická hůl', "Pilgrim's Staff"], ['Krakonošova hůl', "Krakonos' Staff"], ['Mořanina hůl', "Morana's Staff"]],
  wand:   [['Lískový proutek', 'Hazel Twig'], ['Kouzelná hůlka', 'Magic Wand'], ['Čarodějná hůlka', "Witch's Wand"], ['Hůlka Živy', "Živa's Wand"]],
  scythe: [['Srp', 'Sickle'], ['Kosa', 'Scythe'], ['Kosa polednice', "Noon Witch's Scythe"], ['Kosa Smrtky', "Death's Scythe"]],
  club:   [['Dřevěný kyj', 'Wooden Cudgel'], ['Okovaný kyj', 'Studded Cudgel'], ['Dubový kyj', 'Oak Cudgel'], ['Obrův kyj', "Giant's Club"]],
  bow:    [['Jednoduchý luk', 'Simple Bow'], ['Lovecký luk', 'Hunting Bow'], ['Tisový luk', 'Yew Bow'], ['Zlatý luk', 'Golden Bow']],
  flail:  [['Hrubý cep', "Thresher's Flail"], ['Bojový cep', 'War Flail'], ['Husitský řemdih', 'Hussite Flail'], ['Hromový cep', 'Thunder Flail']],
  sabre:  [['Sedlácká šavle', 'Peasant Sabre'], ['Husitská šavle', 'Hussite Sabre'], ['Knížecí šavle', 'Princely Sabre'], ['Perunova šavle', "Perun's Sabre"]],
  halberd: [['Selská halapartna', 'Village Halberd'], ['Válečnická halapartna', "Warrior's Halberd"], ['Družinná halapartna', 'Druzhina Halberd'], ['Svarožičova halapartna', "Svarozic's Halberd"]],
  gusle:  [['Jednostruná gusle', 'One-String Gusle'], ['Poutníkovy gusle', "Pilgrim's Gusle"], ['Rapsodovy gusle', "Rhapsode's Gusle"], ['Velesovy gusle', "Veles' Gusle"]],
  whip:   [['Kožený bič', 'Leather Whip'], ['Pastýřský bič', "Shepherd's Whip"], ['Bohatýrský bič', "Hero's Whip"], ['Moranin bič', "Morana's Whip"]],
  trident:[['Rybářský trojzubec', "Fisherman's Trident"], ['Vodnický trojzubec', "Water Goblin's Trident"], ['Vodyanoyův trojzubec', "Vodyanoy's Trident"], ['Trojzubec mořského vládce', "Sea Lord's Trident"]],
  pick:   [['Rolnický čekan', "Farmer's Pick"], ['Valašský čekan', 'Highland Pick'], ['Bojový čekan', 'War Pick'], ['Čekan Svatovíta', "Svantevit's Pick"]],
  glaive: [['Kosa na tyči', 'Pole Scythe'], ['Horalský glejt', 'Highlander Glaive'], ['Rytířský glejt', "Knight's Glaive"], ['Glejt Svarožiče', "Svarozic's Glaive"]],  javelin: [['Pastýřský oštěp', "Shepherd's Javelin"], ['Lovecký oštěp', 'Hunting Javelin'], ['Hajného oštěp', "Gamekeeper's Javelin"], ['Hromový oštěp', 'Thunder Javelin']],
};
export const ARMS = Object.entries(ARM_NAMES).flatMap(([type, names]) => names.map(([cs, en], i) => {
  const T = ARM_TIERS[i], Y = ARM_TYPES[type];
  return { id: type + (i + 1), type, tier: i + 1, cs, en, dmg: T.dmg * Y.dmg, perk: Y.perk, perkVal: T.perk, need: T.need, price: T.price };
}));
// ---- legendary weapons: one per dungeon, found only in that dungeon's end chest (never in the armory shop). id = type + '5' ----
// [dungeon, type, damage, perk strength, price (a sale pays a quarter), cs, en]
const LEGENDS = [
  ['s1', 'club',   2.05, 0.09, 6000,  'Palice Lesního obra', "Forest Giant's Club"],
  ['s2', 'sword',  2.10, 0.09, 6500,  'Meč Kostěného knížete', "Bone Prince's Sword"],
  ['s3', 'hammer', 2.15, 0.09, 7000,  'Kladivo Ohnivého Golema', "Fire Golem's Hammer"],
  ['m1', 'spear',  2.25, 0.11, 9000,  'Žihadlo Jeskynní matky', "Cave Mother's Stinger"],
  ['m2', 'wand',   2.30, 0.11, 9500,  'Hůlka Bahenního krále', "Bog King's Wand"],
  ['m3', 'bow',    2.35, 0.11, 10000, 'Luk Zimní královny', "Winter Queen's Bow"],
  ['s4', 'axe',    2.40, 0.11, 10500, 'Sekera Lesního ducha', "Forest Spirit's Axe"],
  ['s5', 'flail',  2.45, 0.11, 11000, 'Řemdih Hradišťáků', "Hill Fort Flail"],
  ['m4', 'dagger', 2.50, 0.12, 11500, 'Dýka Důlních hlubin', "Mine Depths Dagger"],
  ['r1', 'scythe', 2.90, 0.14, 15000, 'Kosa Černoboha', "Chernobog's Scythe"],
  ['s6', 'whip',   2.60, 0.12, 12000, 'Bič Polednice', "Noon Witch's Whip"],
  ['s7', 'mace',   2.70, 0.13, 13000, 'Perunova bulava', "Perun's Mace"],
  ['s8', 'pick',   2.80, 0.13, 14000, 'Čekan Mrtvého krále', "Dead King's Pick"],
  ['s9', 'glaive', 2.95, 0.14, 15500, 'Glejt Větrníka', "Windlord's Glaive"],
  ['s10', 'gusle', 2.70, 0.12, 12500, 'Gusle bludiček', "Will-o'-the-Wisp Gusle"],
  ['s11', 'halberd', 2.80, 0.12, 13500, 'Kostěná halapartna', "Ossuary Halberd"],
  ['s12', 'staff', 2.90, 0.13, 14500, 'Krakonošova zimní hůl', "Krakonoš's Winter Staff"],
  ['s13', 'sabre', 3.00, 0.13, 16000, 'Šavle pekelné brány', 'Hellgate Sabre'],
  ['m5', 'trident', 3.05, 0.14, 17000, 'Rusalčin trojzubec', "Rusalka's Trident"],
  ['r2', 'javelin', 3.25, 0.15, 22000, 'Oštěp Divokého lovce', "Wild Hunter's Javelin"],
  ['r3', 'spear', 3.40, 0.14, 24000, 'Kopí Čtyř křížů', "Spear of the Four Crosses", 6],
  ['s14', 'club', 3.10, 0.14, 16500, 'Kyj strážce bažiny', "Mire Warden's Club", 6],
  ['s15', 'hammer', 3.15, 0.14, 17000, 'Kladivo zvonaře', "Bell Ringer's Hammer", 6],
  ['s16', 'sword', 3.20, 0.15, 18000, 'Střep skleněné hory', 'Glass Mountain Shard', 6],
  ['s17', 'bow', 3.45, 0.14, 19000, 'Luk Mlžného údolí', "Misty Valley's Bow", 6],
  ['s18', 'axe', 3.50, 0.14, 19500, 'Sekera z lávových trhlin', 'Lava Rift Axe', 6],
  ['s19', 'whip', 3.55, 0.15, 20000, 'Trnový bič', 'Thorn Whip', 6],
  ['s20', 'dagger', 3.60, 0.15, 21000, 'Dýka z Blaníku', "Blaník Dagger", 6],
  ['s21', 'gusle', 3.65, 0.15, 21500, 'Gusle ozvěny', "Echo's Gusle", 6],
  ['s22', 'trident', 3.70, 0.16, 22000, 'Trojzubec záplavy', "Flood Trident", 6],
  ['s23', 'hammer', 3.75, 0.16, 22500, 'Kladivo bouřkového mraku', 'Storm Cloud Hammer', 7],
  ['s24', 'sword', 3.80, 0.16, 23000, 'Čepel závratné propasti', 'Vertigo Abyss Blade', 7],
  ['s25', 'glaive', 3.95, 0.17, 24500, 'Glejt geyzírů', 'Geyser Glaive', 7],
  ['s26', 'bow', 4.00, 0.17, 25000, 'Luk hustého háje', 'Thicket Grove Bow', 7],
  ['s27', 'spear', 4.05, 0.17, 25500, 'Kopí Svantovítovo', "Svantovit's Spear", 7],
  ['s28', 'scythe', 4.10, 0.17, 26000, 'Kosa štěrbin', 'Rift Scythe', 7],
  ['r4', 'whip', 3.85, 0.16, 23500, 'Bič Moraniných okovů', "Morana's Shackle Whip", 7],
  ['r5', 'pick', 3.90, 0.16, 24000, 'Slunečný krumpáč Dažboga', "Dazhbog's Sun Pick", 7],
  ['s29', 'staff', 4.15, 0.17, 26500, 'Hůl praotce Čecha', "Forefather Čech's Staff", 6],
];
// the id digit is the sprite slot: 5 for the first legend of a type, 6 when a type already has one (s14-16 reuse club, hammer, sword); tier stays 5 for cost and need
for (const [dun, type, dmg, perkVal, price, cs, en, slot = 5] of LEGENDS) ARMS.push({ id: type + slot, type, tier: 5, legend: dun, cs, en, dmg, perk: ARM_TYPES[type].perk, perkVal, need: 1, price });
export const ARM = Object.fromEntries(ARMS.map((w) => [w.id, w]));
export const LEGEND_OF = Object.fromEntries(ARMS.filter((w) => w.legend).map((w) => [w.legend, w.id]));
// every character starts with the free tier-1 weapon of its class (a tank does not begin with a wooden staff)
export const starterOf = (cls) => (CLASS[cls]?.arm || 'staff') + '1';

// ---- run curses: opt-in handicaps for a single run; each multiplies enemy stats (the sim's mods) and adds a coin bonus ----
export const CURSES = [
  { id: 'hp',    mods: { hp: 1.5 },    bonus: 0.20 },
  { id: 'dmg',   mods: { dmg: 1.5 },   bonus: 0.25 },
  { id: 'spd',   mods: { spd: 1.3 },   bonus: 0.15 },
  { id: 'spawn', mods: { spawn: 1.5 }, bonus: 0.25 },
  { id: 'bez_leceni', mods: { noHeal: true }, bonus: 0.15 },   // no heart drops
  { id: 'krehky', mods: { php: 0.7 }, bonus: 0.15 },          // hero max HP -30 %
];
export const MAX_CURSES = 3;   // picked curses per run; the bonuses add up

// relics: rare passives dropped by an elite (25 %) or a mini-boss (the first one of a run is sure); per run, per hero, no duplicates.
// The effect sizes live in shared/sim.js and server-rs/src/sim.rs (the same numbers); names and descriptions in i18n.js (relic_<id>, relic_<id>_d).
export const RELICS = [
  { id: 'ember', col: '#e4572e', g: '✹' },        // +8 % hero damage
  { id: 'swift', col: '#4fb3e8', g: '➤' },        // +10 % move speed
  { id: 'lodestone', col: '#c9a227', g: '◎' },    // +30 % pickup radius
  { id: 'bulwark', col: '#8e9aaf', g: '⛨' },      // one hit absorbed; a new charge each minute while none is up
  { id: 'keen', col: '#e8e8e8', g: '✧' },         // +8 % critical chance
  { id: 'leech', col: '#b5294e', g: '♥' },        // 0.05 % of the damage dealt comes back as hp [guess]
  { id: 'quick', col: '#7bc96f', g: '⌛' },        // −8 % weapon cooldown
  { id: 'scholar', col: '#9b6dd6', g: '✎' },      // +10 % xp
  { id: 'domovoj', col: '#a0724a', g: '⌂' },      // +10 % max hp
  { id: 'zlatovlas', col: '#f2c94c', g: '❂' },    // +20 % coins picked up
  { id: 'perun', col: '#5b6ee1', g: '⚡' },        // critical hits deal 2.5x instead of 2x
  { id: 'kikimora', col: '#3d3d4f', g: '◈' },     // -8 % damage taken
  { id: 'rusalka', col: '#2ec4b6', g: '≈' },      // +0.5 hp per second
  { id: 'mora', col: '#6b2d5c', g: '☾' },         // +12 % damage to elites, mini-bosses and bosses
  { id: 'vila', col: '#f48fb1', g: '❀' },         // hearts drop 1.5x as often
  { id: 'bludicka', col: '#a8e6a1', g: '✦' },     // each hit of the hero slows the monster 15 % for 1 s
  { id: 'vodnik', col: '#2f7fb8', g: '∿' },       // hero shots fly 20 % faster
  { id: 'hastrman', col: '#4b6b5a', g: '⇑' },     // +20 % move speed below half hp
  { id: 'zmok', col: '#7d8fa6', g: '✚' },         // every 10th kill heals 3 hp
  { id: 'vlkodlak', col: '#7a5c8a', g: '✱' },     // +15 % hero damage below 30 % hp
  { id: 'lektvar', col: '#8bb84a', g: '❖' },      // +0.5 % damage per second without a hit taken, up to +15 %
  { id: 'skritek', col: '#c77d3a', g: '⚑' },      // one more level-up reroll for the run
  { id: 'dub', col: '#6e8b3d', g: '♣' },         // each elite or mini-boss kill heals 10 % max hp
  { id: 'vrana', col: '#2b2d42', g: '✜' },       // hearts heal 1.5x
  { id: 'meluzina', col: '#b8d8e8', g: '↻' },    // a hit taken blows the monsters within 60 px away, at most every 5 s
  { id: 'klekanice', col: '#b39ddb', g: '♪' },   // standing still for 2 s rings the evening bell: monsters within 80 px are stunned 1.5 s (bosses not), then 30 s of rest
  { id: 'sudicka', col: '#e8c66a', g: '✂' },      // a hit that leaves the hero under 30 % hp: for 2 s no hit hurts him, at most every 60 s
  { id: 'rarasek', col: '#7fbf8e', g: '✦' },      // every fifth hit the hero lands deals double damage (a counter, no rnd)
  { id: 'jezinka', col: '#d98cc4', g: '◑' },      // +25 % damage to a monster nobody has hurt yet (full hp; no rnd)
  { id: 'permonik', col: '#e0a050', g: '⚒' },       // every 20 s the xp gems and coins within 160 px fly to the hero (no rnd)
  { id: 'vesna', col: '#9fd3ff', g: '✺' },        // every tenth hit the hero lands deals triple damage (a counter, no rnd; [guess] a sibling of rarasek)
  { id: 'zora', col: '#ff9e7a', g: '☼' },        // +20 % damage to a monster farther than 80 px from the hero (no rnd; name and numbers [guess])
  { id: 'smrtka', col: '#b8c4a0', g: '†' },      // +30 % damage to a monster below a quarter of its hp (no rnd; name and numbers [guess])
  { id: 'radegast', col: '#e8b04a', g: '♜' },    // +20 % damage to a monster closer than 40 px to the hero (no rnd; name and numbers [guess])
  { id: 'jarovit', col: '#d9705a', g: '❈' },     // +2 % damage per living monster within 80 px of the hero, up to +20 % (no rnd; name and numbers [guess])
  { id: 'kupala', col: '#f0c75e', g: '✿' },     // +0.4 hp per second while no living monster is within 120 px of the hero (no rnd; name and numbers [guess])
  { id: 'dola', col: '#b7a6e8', g: '◈' },       // +15 % damage while the hero's hp is full (no rnd; name and numbers [guess])
  { id: 'lada', col: '#e88fb4', g: '❁' },       // +0.5 % damage per hero level, up to +15 % (no rnd; name and numbers [guess])
  { id: 'koren', col: '#c2b45a', g: '♠' },      // Bludný kořen: +10 % damage while the hero is walking (a direction is held; no rnd; name and numbers [guess])
  { id: 'jitrenka', col: '#f5e6a3', g: '✧' },   // Jitřenka: +15 % hero damage for 8 s after each level-up (no rnd; name and numbers [guess])
  { id: 'mokos', col: '#c8e6c9', g: '❦' },      // Mokoš: +1 % hero damage per kill in the last 10 s, up to +10 % (no rnd; name and numbers [guess])
  { id: 'triglav', col: '#a9b4e8', g: '▲' },   // Triglav: +2 % hero damage per weapon carried besides the main hand (no rnd; name and numbers [guess])
  { id: 'berehyne', col: '#9ed6b5', g: '☘' },  // Berehyně: -20 % damage taken while the hero's hp is under 35 % (no rnd; name and numbers [guess])
  { id: 'hospodaricek', col: '#c9d66b', g: '¤' },  // Hospodáříček (the house snake that guards the money): each coin pile picked up heals 1 hp (no rnd; name and number [guess])
];
export const MAX_RELICS = 3;   // held relics per hero
// the amulet slot: one per hero per run, from a special chest (pickup tier 7); the chest's v is the index here (server-rs/src/sim.rs AMULETS)
export const AMULETS = ['zivena', 'ostnak', 'svarog', 'kosciej', 'veles'];
// the artifact slot: one per hero per run, from the boss chest (pickup tier 7 with v 5..7 = ARTIFACTS[v - 5]); server-rs/src/sim.rs ARTIFACTS
export const ARTIFACTS = ['zivy_kmen', 'kohout', 'perunuv_hrom'];

// weekly mutator: one global modifier for the daily dungeon, the same for everyone in a UTC week (shared/meta.js weeklyMutator)
// mods are sim multipliers (as curses); xp is a reward multiplier only (the sim does not read it)
export const MUTATORS = [
  { id: 'fast',  mods: { spd: 2 } },                    // enemies move twice as fast
  { id: 'glass', mods: { pdmg: 2, php: 0.5 } },        // glass cannon: hero damage x2, max hp x0.5
  { id: 'nohl',  mods: { noHeal: true } },             // no heart drops
  { id: 'slow',  mods: {}, xp: 0.5 },                  // half XP (the coins stay)
  // appended in v1.1 (the order above keeps the old weeks): the cycle is now 8 weeks
  { id: 'hejno', mods: { spawn: 2, hp: 0.9 } },         // Hejno: twice as many monsters, 90 % hp (bosses too)
  { id: 'upir',  mods: { noHeal: true, kHeal: 0.02 } }, // Upír: 2 % max hp back per kill, no heart drops
  { id: 'lehka', mods: { pspd: 1.6 } },                 // Lehké střely: hero shots fly 1.6x faster (and so reach 1.6x farther)
  { id: 'elitni', mods: { eliteRush: true } },          // Elitní příval: no ordinary monsters, elites (and their relic chests) come in their place
  // appended in v1.2: the cycle is now 11 weeks
  { id: 'zlatokop', mods: { php: 0.8 }, coins: 1.6 },   // Zlatokop: hero max hp x0.8 (fragile), coins paid x1.6 (reward only)
  { id: 'obrnenci', mods: { spd: 0.8, hp: 1.2 } },      // Obrněnci: enemies move at 0.8x speed, with 1.2x hp (bosses too)
  { id: 'mekke',   mods: { dmg: 0.75 } },               // Měkké rány: enemy hits deal 0.75x damage
  // appended in v1.3: the cycle is now 13 weeks
  { id: 'dvoji',  mods: {}, xp: 2 },                     // Dvojí zkušenost: hero XP x2 (reward only, the fight is the same)
  { id: 'vlci',   mods: { spawn: 1.5, dmg: 1.2 } },      // Vlčí smečka: 1.5x monsters, enemy hits 1.2x damage
];

// ---- weapon evolutions: a chest offers level MAX_ITEM_LVL + 1 for a maxed weapon whose partner passive is owned ----
// one pair per in-run weapon kind (orbit, proj, chain, sweep, bomb, pulse x2, zone, boomerang, turret, homing)
export const EVOLUTIONS = [
  { w: 'kosa', p: 'magnet' },     // Žatva (sweep)
  { w: 'valaska', p: 'sila' },    // Křoví (proj)
  { w: 'hul', p: 'srdce' },       // Duch (orbit)
  { w: 'blesk', p: 'spech' },     // Bouře (chain)
  { w: 'peklo', p: 'sila' },      // Žhavý popel (bomb)
  { w: 'kyj', p: 'srdce' },       // Hromobití (pulse)
  { w: 'jed', p: 'moudrost' },    // Mor (zone)
  { w: 'cepice', p: 'boty' },     // Vichr (boomerang)
  { w: 'chaloupka', p: 'magnet' },// Baba Jaga (turret)
  { w: 'duch', p: 'spech' },      // Běsnící duše (homing)
  { w: 'zvon', p: 'moudrost' },   // Umíráček (pulse)
  { w: 'led', p: 'boty' },        // Morozko (proj)
];

// evolution config per weapon: level at which it evolves, visual tint, and name suffix (cs, en)
export const EVOLUTION_CONFIG = {
  kosa:      { level: MAX_ITEM_LVL + 1, tint: '#8b0000', nameSuffix: ': Žatva', nameSuffixEn: ': Harvest' },          // dark red
  valaska:   { level: MAX_ITEM_LVL + 1, tint: '#ff4500', nameSuffix: ': Křoví', nameSuffixEn: ': Thicket' },         // orange red
  hul:       { level: MAX_ITEM_LVL + 1, tint: '#4b0082', nameSuffix: ': Duch', nameSuffixEn: ': Spirit' },           // indigo
  blesk:     { level: MAX_ITEM_LVL + 1, tint: '#ffff00', nameSuffix: ': Bouře', nameSuffixEn: ': Storm' },           // yellow
  peklo:     { level: MAX_ITEM_LVL + 1, tint: '#ff5a1f', nameSuffix: ': Žhavý popel', nameSuffixEn: ': Hot ash' },    // ember orange
  kyj:       { level: MAX_ITEM_LVL + 1, tint: '#7a8ea6', nameSuffix: ': Hromobití', nameSuffixEn: ': Thunderclap' },  // steel blue
  jed:       { level: MAX_ITEM_LVL + 1, tint: '#3f9b2a', nameSuffix: ': Mor', nameSuffixEn: ': Plague' },            // sick green
  cepice:    { level: MAX_ITEM_LVL + 1, tint: '#c2a0ff', nameSuffix: ': Vichr', nameSuffixEn: ': Whirlwind' },       // lavender
  chaloupka: { level: MAX_ITEM_LVL + 1, tint: '#4a3b2a', nameSuffix: ': Baba Jaga', nameSuffixEn: ': Baba Yaga' },    // hut brown
  duch:      { level: MAX_ITEM_LVL + 1, tint: '#7fd4ff', nameSuffix: ': Běsnící duše', nameSuffixEn: ': Wild souls' }, // pale blue
  zvon:      { level: MAX_ITEM_LVL + 1, tint: '#d4af37', nameSuffix: ': Umíráček', nameSuffixEn: ': Death knell' },    // gold
  led:       { level: MAX_ITEM_LVL + 1, tint: '#bfe9ff', nameSuffix: ': Morozko', nameSuffixEn: ': Morozko' },         // frost white
};

// ---- shrine talents: account-wide perks bought with coins (the late-coin sink). Three branches of four nodes; a node
// needs the node before it in its branch at level 1+. Each level adds `per` to the effect `fx`; cost of level L is TALENT_COST * tier * L^2 ----
export const TALENT_COST = 150;
export const TALENTS = [
  { id: 'p1', br: 'power', tier: 1, fx: 'dmg', per: 0.03, max: 3 },
  { id: 'p2', br: 'power', tier: 2, fx: 'cd', per: 0.02, max: 3 },        // cd: weapon cooldown
  { id: 'p3', br: 'power', tier: 3, fx: 'dmg', per: 0.03, max: 3 },
  { id: 'p4', br: 'power', tier: 4, fx: 'dmg', per: 0.04, max: 2 },
  { id: 'u1', br: 'utility', tier: 1, fx: 'magnet', per: 0.15, max: 3 },
  { id: 'u2', br: 'utility', tier: 2, fx: 'reroll', per: 1, max: 2 },     // extra rerolls per run
  { id: 'u3', br: 'utility', tier: 3, fx: 'magnet', per: 0.10, max: 3 },
  { id: 'u4', br: 'utility', tier: 4, fx: 'spd', per: 0.02, max: 3 },
  { id: 's1', br: 'survival', tier: 1, fx: 'hp', per: 0.03, max: 3 },
  { id: 's2', br: 'survival', tier: 2, fx: 'hp', per: 0.04, max: 3 },
  { id: 's3', br: 'survival', tier: 3, fx: 'hp', per: 0.05, max: 3 },
  { id: 's4', br: 'survival', tier: 4, fx: 'hp', per: 0.06, max: 2 },
];
export const TALENT = Object.fromEntries(TALENTS.map((n) => [n.id, n]));

// ---- Ascension (prestige): a hero at MAX_LEVEL can Ascend (back to level 1) and the account earns one point. Points buy these
// nodes, one point per level, max 3 each. The levels are kept in profile.talents under the a_* ids, so the sims read them like
// shrine talents (talentFx). Not in TALENTS: the shrine list and its coin price do not change ----
export const ASCENSION = [
  { id: 'a_dmg', br: 'asc', tier: 1, fx: 'dmg', per: 0.03, max: 3 },
  { id: 'a_hp', br: 'asc', tier: 1, fx: 'hp', per: 0.03, max: 3 },
  { id: 'a_spd', br: 'asc', tier: 1, fx: 'spd', per: 0.015, max: 3 },
  { id: 'a_magnet', br: 'asc', tier: 1, fx: 'magnet', per: 0.10, max: 3 },
  { id: 'a_coin', br: 'asc', tier: 1, fx: 'coin', per: 0.05, max: 3 },
  { id: 'a_xp', br: 'asc', tier: 1, fx: 'xp', per: 0.05, max: 3 },     // hero xp only (applyRun); no sim effect
];
export const ASC = Object.fromEntries(ASCENSION.map((n) => [n.id, n]));

// ---- companions: a small pet that follows the hero; the account picks one active companion. Unlocked by clearing
// the dungeon `dun`. `fx` is added to the hero's stat like a talent (the same effects) ----
export const COMPANIONS = [
  { id: 'domovoj', dun: 's1', cs: 'Domovoj', en: 'Domovoj', fx: 'hp', per: 0.06, cs_d: '+6 % max HP. Hlídá dům.', en_d: '+6 % max HP. Keeps the house.' },
  { id: 'cerna_kocka', dun: 's3', cs: 'Černá kočka', en: 'Black cat', fx: 'coin', per: 0.10, cs_d: '+10 % mincí z pickupů.', en_d: '+10 % coins from pickups.' },
  { id: 'bludicka', dun: 's5', cs: 'Bludička', en: "Will-o'-wisp", fx: 'magnet', per: 0.15, cs_d: '+15 % dosah sběru.', en_d: '+15 % pickup range.' },
];
export const COMPANION = Object.fromEntries(COMPANIONS.map((c) => [c.id, c]));

// ---- hero skins: cosmetic tunic colours (client only, no sim effect). A skin is unlocked by its achievement (`ach`)
// or bought for `coins` (0 = no purchase, achievement only). The default look (no skin) is always free. ----
export const SKINS = [
  { id: 'zlaty', tint: '#e0b43c', coins: 400, ach: '', cs: 'Zlatý', en: 'Golden', cs_d: 'Zlatá tunika. Koupíš za 400 mincí.', en_d: 'Golden tunic. Buy for 400 coins.' },
  { id: 'mesicni', tint: '#8fa6e0', coins: 0, ach: 'kills_1000', cs: 'Měsíční', en: 'Moon', cs_d: 'Měsíční modř. Odemkne se achievementem Tisícovka.', en_d: 'Moon blue. Unlocks with the Thousand achievement.' },
  { id: 'ohnivy', tint: '#e0572a', coins: 0, ach: 'evolve', cs: 'Ohnivý', en: 'Fiery', cs_d: 'Ohnivá oranžová. Odemkne se achievementem Vývoj.', en_d: 'Fiery orange. Unlocks with the Evolution achievement.' },
  { id: 'lesni', tint: '#3f9a4a', coins: 0, ach: 'runs_50', cs: 'Lesní', en: 'Forest', cs_d: 'Lesní zelená. Odemkne se achievementem Poutník.', en_d: 'Forest green. Unlocks with the Pilgrim achievement.' },
];
export const SKIN = Object.fromEntries(SKINS.map((s) => [s.id, s]));

// ---- bestiary: the kill counters are per account; a monster or boss shows its name and lore after its first kill ----
// monsters: the enemy archetypes (ARCH keys); the elites and the boss helpers count under their archetype
export const BESTIARY = {
  slime:  { cs: 'Šlem', en: 'Shlem', lore: { cs: 'Hloupý zelený hlt, který se plazí za každým, kdo mu přijde do cesty.', en: 'A dim green blob that creeps after anything that comes close.' } },
  bat:    { cs: 'Netopýr Upír', en: 'Vampire Bat', lore: { cs: 'Vrhne se z tmy a krouží kolem tebe, dokud ho neuděláš.', en: 'Swoops out of the dark and loops around you until you strike.' } },
  skel:   { cs: 'Kostěj', en: 'Kostej', lore: { cs: 'Kosti, které si pamatují, jak se kdysi chodilo. Pomalu, ale vytrvale.', en: 'Bones that still remember how to walk. Slow, but never tired.' } },
  wolf:   { cs: 'Vlkodlačí smečka', en: 'Werewolf Pack', lore: { cs: 'Hladový lovec ze smečky. Kdo uteče, je na řadě jako další.', en: 'A hungry hunter of the pack. Whoever runs is next.' } },
  spider: { cs: 'Křižák', en: 'Orb Weaver', lore: { cs: 'Chrlí lepkavá vlákna z bezpečné vzdálenosti.', en: 'Spits sticky thread from a safe distance.' } },
  ghost:  { cs: 'Bludný duch', en: 'Wandering Spirit', lore: { cs: 'Prochází zdmi a šeptá jména těch, kdo zabloudili.', en: 'Passes through walls and whispers the names of those who got lost.' } },
  boar:   { cs: 'Divoký kanec', en: 'Wild Boar', lore: { cs: 'Rozběhne se jako vlak a nezastaví se, dokud do něčeho nenarazí.', en: 'Charges like a train and does not stop until something gives way.' } },
  imp:    { cs: 'Čertík', en: 'Imp', lore: { cs: 'Drzý pekelný skřítek, který rád metá ohnivé kuličky.', en: 'A cheeky hell sprite who loves throwing fireballs.' } },
  ogre:   { cs: 'Zlobr', en: 'Zlobr', lore: { cs: 'Těžký a pomalý, ale jedna jeho rána rozbije kámen.', en: 'Heavy and slow, but one blow can break a stone.' } },
  mole:   { cs: 'Podzemník', en: 'Underling', lore: { cs: 'Prokope se pod zemí až k tobě a vynoří se přímo vedle tebe. Pod zemí ho nezasáhneš.', en: 'Digs under the ground up to you and pops up right beside you. You cannot hit it underground.' } },
  brood:  { cs: 'Roj', en: 'Swarm', lore: { cs: 'Každý kus, který zasáhneš, se rozpadne na dva menší a každý táhne dál sám.', en: 'Every piece you hit splits into two smaller ones, and each keeps coming on its own.' } },
  bomb:   { cs: 'Svatojánský ohník', en: 'Ember Wisp', lore: { cs: 'Hořící pojistka a vražda na dosah. Kdo se k němu přiblíží, dostane výbuch.', en: 'A burning fuse and murder at arm\'s length. Whoever gets too close gets the blast.' } },
  caterpillar: { cs: 'Housenka', en: 'Caterpillar', lore: { cs: 'Pomalu se plazí a okusuje všechno, co jí přijde do cesty. Rozseknutá se rozpadne na dvě menší.', en: 'Crawls slowly and gnaws at everything in its way. Cut in two, it splits into two smaller ones.' } },
  revenant: { cs: 'Upír z hrobu', en: 'Revenant', lore: { cs: 'Když padne, propadne se do země a vstane znovu, s polovinou sil. Podruhé už nevstane.', en: 'When it falls it sinks into the earth and rises again at half strength. It rises only once.' } },
  mudman: { cs: 'Blatník', en: 'Mudman', lore: { cs: 'Kráčí a za sebou nechává lepkavé louže, které zpomalí každého, kdo do nich šlápne.', en: 'Walks and leaves sticky puddles behind that slow whoever steps in them.' } },
  werewolf: { cs: 'Vlkodlak', en: 'Werewolf', lore: { cs: 'Přikrčí se a skočí na tebe jedním obřím skokem. Kdo stojí přímo v dopadu, dostane víc.', en: 'Crouches and pounces in one huge leap. Whoever stands where it lands takes more.' } },
  knight: { cs: 'Rytíř se štítem', en: 'Shield Knight', lore: { cs: 'Drží štít před sebou. Zepředu ho téměř nezraníš, zezadu ano, a na zbytek se musíš obejít.', en: 'Holds a shield in front of him. Hard to hurt from the front, easy from behind, so go round him.' } },
  frostwolf: { cs: 'Mrazivý vlk', en: 'Frost Wolf', lore: { cs: 'Drží odstup a vypálí tři rampouchy v jednom vějíři. Dostaneš je, dokud se k němu nedostaneš.', en: 'Keeps its distance and fires three icicles in a fan. You take them until you reach it.' } },
  vodyanoy: { cs: 'Vodník', en: 'Vodyanoy', lore: { cs: 'Stojí u vody a kolem sebe táhne studený vodní kruh. Kdo mu vstoupí do dosahu, dostává se pod hladinu.', en: 'Stands by the water and drags a cold ring of it around himself. Whoever comes within reach is pulled under the surface.' } },
  strzyga: { cs: 'Strzyga', en: 'Strzyga', lore: { cs: 'Rychlá a nevypočitatelná. Přeskakuje z místa na místo a z každého svého úderu si bere život zpět.', en: 'Fast and unpredictable. It hops from place to place and takes back the life of every bite it lands.' } },
  leshyspawn: { cs: 'Leshyho výhonek', en: 'Leshy Spawn', lore: { cs: 'Zakořeněný v zemi, sotva se pohne. Jeho kořeny ti podrazí nohy tam, kde zrovna stojíš.', en: 'Rooted in the ground and barely moves. Its roots trip you up right where you stand.' } },
  rusalka: { cs: 'Rusalka', en: 'Rusalka', lore: { cs: 'Zpívá u břehu a drží se stranou. Její píseň tě přitáhne blíž, dokud nejsi v dosahu jejího pohledu.', en: 'Sings from the shore and keeps its distance. Its song draws you closer until you are within reach of it.' } },
  hejkal: { cs: 'Hejkal', en: 'Hejkal', lore: { cs: 'Vysoký a hubený stín s parohy a žhnoucíma očima. Zmizí a o kus blíž se znovu objeví u tebe; když je na dosah, udeří.', en: 'A tall thin shadow with antlers and glowing eyes. It vanishes and reappears a little closer to you, and strikes when it is in reach.' } },
  ohnivy_muz: { cs: 'Ohnivý muž', en: 'Fire Man', lore: { cs: 'Chodící pochodeň v temné noci. Za sebou nechává plameny, které na zemi hoří a chvíli pálí.', en: 'A walking torch in the dark night. It leaves flames on the ground that burn for a while and hurt whoever stands in them.' } },
  lesni_pani: { cs: 'Divá lovkyně', en: 'Wild Huntress', lore: { cs: 'Bledá lučištnice v plášti z listí. Střílí jednotlivé šípy z dálky, ale když se k ní přiblížíš, uteče.', en: 'A pale archer in a cloak of leaves. She shoots single arrows from afar, but runs off when you come close.' } },
  zmok: { cs: 'Žmolek', en: 'Zmok', lore: { cs: 'Hnědý chlupatý klubíčko se dvěma nožkami. Když padne, rozpadne se na dva drobné žmolky.', en: 'A brown fuzzy ball on two legs. When it falls, it splits into two tiny ones.' } },
  vlkodlak_pup: { cs: 'Vlčí mládě', en: 'Wolf Cub', lore: { cs: 'Malý šedý vlček, který běhá po pěti. Jakmile se objeví, vyrazí k tobě jedním prudkým výpadem.', en: 'A small grey wolf cub that runs in packs of five. As soon as it appears, it lunges at you in one fast dash.' } },
  bahnak: { cs: 'Bahňák', en: 'Bog Lump', lore: { cs: 'Hlinitý shluk s rákosem na hlavě. Kam jde, nechává za sebou jedovaté louže, které pálí každého, kdo v nich stojí.', en: 'A mud blob with reeds on its head. Wherever it walks it leaves poison puddles that burn whoever stands in them.' } },
  hastrman_elder: { cs: 'Hastrman starý', en: 'Old Hastrman', lore: { cs: 'Modrozelený rybí muž s hrncem duší. Každých osm vteřin z hrnce vyskočí dva slizáci.', en: 'A blue-green fish-man with a pot of souls. Every eight seconds two slimes jump out of the pot.' } },
  kostlivec_lucistnik: { cs: 'Kostěný lučištník', en: 'Bone Archer', lore: { cs: 'Kostra s lukem v rukou. Drží si odstup a z dálky vystřelí šíp, ale když se k ní přiblížíš, couvne.', en: 'A skeleton with a bow. It keeps its distance and shoots arrows from afar, but backs away when you come close.' } },
  umrlec: { cs: 'Umrlec', en: 'Deadman', lore: { cs: 'Šedý mrtvý v rozedraném rubáši, ruce natažené dopředu. Jde pomalu, ale je tlustý a každou vteřinu se trochu zahojí.', en: 'A grey corpse in a torn shroud, arms stretched forward. It walks slowly, but it is tough and heals a little every second.' } },
  vampyr_maly: { cs: 'Upír', en: 'Vampire', lore: { cs: 'Bledý šlechtic v černém plášti. Vrhne se na tebe jako netopýr, pokousá tě a z tvé krve se léčí. Pak uletí, aby se vrátil.', en: 'A pale noble in a black cape. He dives at you like a bat, bites, and heals on your blood. Then he flies off to come back.' } },
  strasidlo_helma: { cs: 'Prázdná zbroj', en: 'Empty Armour', lore: { cs: 'Prázdné brnění bez těla a nad ním se vznáší helma. Zepředu tě štít odrazí, ale zezadu ho zasáhneš snadno.', en: 'An empty suit of armour with a helmet floating above it. Its shield turns your hits from the front; from behind it is weak.' } },
  morous: { cs: 'Morous', en: 'Morous', lore: { cs: 'Tmavá postava v kapuci, jezdec bez koně. Každé čtyři vteřiny na chvíli zastaví a pak se rozběhne rovnou na tebe. Uhni mimo jeho přímku.', en: 'A dark hooded rider without a horse. Every four seconds it stops for a moment, then charges straight at you. Step out of its line.' } },
  kostej_pul: { cs: 'Kostějův sluha', en: 'Bone Servant', lore: { cs: 'Vysoký hubený kostlivec se zlatou korunou. Když padne poprvé, vstane zpět s třetinou sil.', en: 'A tall thin skeleton with a golden crown. When it falls the first time, it gets up again with a third of its strength.' } },
  lebka_leta: { cs: 'Létající lebka', en: 'Flying Skull', lore: { cs: 'Lebka se vznáší a kolem tebe krouží s otevřenou čelistí. Pak se na tebe vrhne jako kámen.', en: 'A floating skull that circles you with its jaw open, then rams you like a stone.' } },
  duch_dama: { cs: 'Bílá paní', en: 'White Lady', lore: { cs: 'Bílá dáma v dlouhých šatech, které se za ní vlní. Pomalu k tobě pluje a prochází zdmi i keři, takže se jí nedá schovat za překážku.', en: 'A white lady in a long dress that trails behind her. She drifts slowly toward you and passes through walls and bushes, so no obstacle hides you from her.' } },
  snezny_muz: { cs: 'Sněžný muž', en: 'Snow Yeti', lore: { cs: 'Bílý, obrovský jeti s dlouhými pažemi. Každé čtyři vteřiny se zastaví a udeří do země. Kolem jeho nohou se rozlétne rázová vlna a kruh bodců.', en: 'A huge white yeti with long arms. Every four seconds it stops and slams the ground. A shockwave ring of spikes bursts out around its feet.' } },
  mrazik: { cs: 'Mrazík', en: 'Frost Sprite', lore: { cs: 'Malý ledový dědeček s holí. Kde se ho dotkneš, mráz zpomalí každého, kdo stojí poblíž.', en: 'A little icy old man with a staff. Where you hit him, the frost slows everyone standing close by.' } },
  ledova_panna: { cs: 'Ledová panna', en: 'Ice Maiden', lore: { cs: 'Skleněná dáma, kolem které se vznášejí ledové střepy. Když se k ní přiblížíš, couvne, a pak každé tři vteřiny vystřelí tři střepy do vějíře.', en: 'A glassy lady with ice shards floating around her. Come close and she backs away; every three seconds she fires three shards in a fan.' } },
  jeskynni_netopyr: { cs: 'Skalní netopýr', en: 'Cave Bat', lore: { cs: 'Velký tmavý netopýr, jehož uši nepřestávají cukat. Z tmy se vrhne přímo přes tebe, jako by přiletěl z kraje obrazovky. Uhni mu z přímky.', en: 'A big dark bat whose ears never stop twitching. It swoops out of the dark in a straight line, from the edge of the screen right through you. Step out of its path.' } },
  trpaslik_zly: { cs: 'Zlý trpaslík', en: 'Evil Dwarf', lore: { cs: 'Trpaslík s rudou bradou a krumpáčem. Zmizí pod zemí a za chvíli vyskočí přímo pod tebou. Když se země zachvěje, uskoč.', en: 'A red-bearded dwarf with a pickaxe. He vanishes underground and pops up right under you. When the ground shakes, step aside.' } },
  kamenny_obr: { cs: 'Kamenný obr', en: 'Stone Giant', lore: { cs: 'Mechový golem ze skály. Jde velmi pomalu, ale má obrovské zdraví. Každých sedm vteřin hodí balvan, který k tobě doletí z dálky.', en: 'A mossy rock golem. Very slow, with a huge amount of hp. Every seven seconds it throws a boulder that flies at you from afar.' } },
  salamandr: { cs: 'Salamandr', en: 'Salamander', lore: { cs: 'Oranžová ještěrka na rozpálených kamenech. Pomalu se plazí za tebou a každé dvě a půl vteřiny plivne ohnivou kouli, která dopadne tam, kde jsi stál.', en: 'An orange lizard on hot rocks. It crawls after you slowly and every two and a half seconds spits a fireball that lands where you stood.' } },
  troll_most: { cs: 'Mostní troll', en: 'Bridge Troll', lore: { cs: 'Obrovský zelený troll, který střeží úzké průchody a horské mosty. Těla má tak velká, že zatarasí celou cestu. Pomalu se blíží a pak švihne kyjem do široka: kdo stojí před ním, dostane ránu.', en: 'A huge green troll that guards narrow passes and mountain bridges. His body is so big he blocks the whole path. He walks in slowly, then swings his club wide: whoever stands in front of him gets hit.' } },
  vichrice: { cs: 'Vichřice', en: 'Whirlwind', lore: { cs: 'Vír listí a sněhu s dvěma tvářemi, které se střídavě mračí. Nikomu nic nevezme, jen se drží na dosah. Každé dva a půl vteřiny z ní vyrazí náraz větru, který tě odhodí pryč.', en: 'A whirl of leaves and snow with two faces that scowl in turns. It does little harm, but it keeps its distance. Every two and a half seconds a gust bursts out of it and blows you away.' } },
  drak_maly: { cs: 'Dráček', en: 'Little Dragon', lore: { cs: 'Malý sopečný drak s rohy a špičatým ocasem. Když jsi blízko, zastaví se a na jednu vteřinu vychrlí proud ohně přímo na tebe. Uhni mu z přímky.', en: 'A little volcano dragon with horns and a spiked tail. When you are close it stops and for one second breathes a stream of fire straight at you. Step out of its line.' } },
  cernoknaznik: { cs: 'Černokněžník', en: 'Dark Mage', lore: { cs: 'Temný mág s otevřenou knihou. Kolem sebe točí tři světelné koule a každá, která se k tobě přiblíží, tě zasáhne. Drž se od něj dál, ale ne moc blízko.', en: 'A dark mage with an open book. He circles three glowing orbs around himself, and each one that comes near you hits you. Keep your distance from him, but not too far.' } },
  cert_pekelnik: { cs: 'Čert', en: 'Devil', lore: { cs: 'Červený čert s pytlem a řetězy. Když jsi poblíž, hodí řetěz a přitáhne tě k sobě o kus. Dělá to každé čtyři vteřiny. Nenech se vtáhnout do jeho dosahu.', en: 'A red devil with a sack and chains. When you are near him, he casts a chain and drags you a bit toward himself. He does this every four seconds. Do not let him pull you into reach.' } },
  baba_jaga_hut: { cs: 'Chaloupka na kuřích nohách', en: 'Hut on Chicken Legs', lore: { cs: 'Baba Jaga v chaloupce, která se shání po lese na kuřích nohách a dupe. Každé čtyři vteřiny, když jsi blízko, dupne a vyskočí z ní dva čertíci. Drž se od jejího dupnutí dál.', en: 'Baba Yaga\'s hut walks the forest on two chicken legs. Every four seconds, when you are near, it stomps and two imps jump out of it. Stay away from the stomp.' } },
  morena: { cs: 'Morana', en: 'Morana', lore: { cs: 'Bledá královna zimy v černobílém rouchu s kosou. Kolem ní je chlad: kdo je blízko, zpomalí. Každých pár vteřin se kosou rozmáchne do oblouku před sebe.', en: 'The pale queen of winter in black and white robes, with a scythe. The cold around her slows whoever is near. Every few seconds she sweeps the scythe in an arc in front of her.' } },
  zmej: { cs: 'Zmej', en: 'Zmey', lore: { cs: 'Zelený tříhlavý had-drak z hor. Všechny tři hlavy chrlí najednou, každá na jiný kus cesty, a při pohybu se kývají.', en: 'A green three-headed serpent-dragon of the mountains. All three heads spit at once, each along its own line, and they bob as it moves.' } },
  svatojansky_brouk: { cs: 'Světluška', en: 'Firefly', lore: { cs: 'Obří noční světluška, která se u tebe vznáší. Jakmile se přiblíží, rozsvítí se a za tři vteřiny vybuchne světlem do okolí. Dej si pozor, dokud je jasná.', en: 'A giant night firefly that hovers near you. Once close, it lights up, and three seconds later it bursts into light all around. Stay out of its reach while it glows.' } },
  frankenstein: { cs: 'Frankenstein', en: 'Frankenstein', lore: { cs: 'Zelený obr s hranatou hlavou a šrouby na krku. Jde pomalu a je těžké ho porazit. Každých šest vteřin z něj přeskočí blesk, který na chvíli zastaví každého, kdo stojí v jeho dosahu.', en: 'A green giant with a square head and bolts in his neck. He walks slowly and is very hard to bring down. Every six seconds lightning jumps out of him and freezes for a moment whoever stands in reach.' } },
  mumie: { cs: 'Mumie', en: 'Mummy', lore: { cs: 'Obalená v rozpadávajících se pruzích. Jde pomalu a kam šlápne, zůstane po ní prokletý písek. Kdo v něm stojí, pohybuje se těžce. Drž se mimo její stopy.', en: 'Wrapped in crumbling bandages. She walks slowly, and wherever she steps cursed sand stays behind. Whoever stands in it moves heavily. Keep out of her tracks.' } },
  dracula: { cs: 'Drákula', en: 'Dracula', lore: { cs: 'Bledý hrabě s vysokým límcem a pláštěm a rudýma očima. Každých pár vteřin se rozpadne na pět netopýrů, kteří se na tebe vrhnou. Každé kousnutí ho zase léčí. Stojí-li v ohni, je pomalý.', en: 'A pale count with a high collar, a cape and red eyes. Every few seconds he breaks into five bats that fly at you. Every bite heals him. Stand in fire and he is slow.' } },
  kostlivy_kral: { cs: 'Kostěný král', en: 'Bone King', lore: { cs: 'Velká korunovaná kostra, která chodí jako trůn. Při sedmdesáti a čtyřiceti procentech jeho síly se ze země zvednou čtyři kostlivci a brání ho.', en: 'A big crowned skeleton. At seventy and at forty per cent of his strength, four skeletons rise from the ground to guard him.' } },
  golem: { cs: 'Golem', en: 'Golem', lore: { cs: 'Hliněný obr s rozžhnutým slovem na čele. Jde velmi pomalu a má obrovské životy. Zezadu je zranitelný: slovo na jeho zádech bere každý úder zezadu o polovinu víc. Obejdi ho a udeř mu do zad.', en: 'A clay giant with a glowing word on his forehead. He walks very slowly and has enormous health. His back is weak: the word on it takes half again as much from a blow dealt from behind. Circle round him and strike his back.' } },
  cernokneznik_faust: { cs: 'Doktor Faust', en: 'Doctor Faust', lore: { cs: 'Hubený muž v černém s červeným svitkem smlouvy. Komu věnuje pozornost, ten dostane podepsanou smlouvu. Označený hrdina dostává o třicet procent víc zranění, dokud nezemře.', en: 'A thin man in black with a red scroll of contract. Whoever he sets his eye on gets a signed contract. A marked hero takes thirty per cent more damage until he dies.' } },
  strasak: { cs: 'Strašák', en: 'Scarecrow', lore: { cs: 'Slaměný strašák na tyči, který stojí v poli. Dokud k němu nepřijdeš dost blízko, nehýbe se. Pak se probudí a každé tři vteřiny vypustí tři vrány, které se za tebou otáčejí.', en: 'A straw scarecrow on a pole standing in the field. He does not move until you come close. Then he wakes and every few seconds lets fly three crows that turn after you.' } },
  medved_kouzelny: { cs: 'Zakletý medvěd', en: 'Enchanted Bear', lore: { cs: 'Velký medvěd se zlatým obojkem, kterého kdysi zakletí a dodnes nosí jeho kouzlo. Když tě zahlédne, chvíli se připraví a pak se rozběhne rovně na tebe. Běž do strany, až se nadechne.', en: 'A big bear with a golden collar, once bewitched and still bound by the spell. When he sees you he readies himself for a moment and then charges straight at you. Step aside when he takes a breath.' } },
  mara: { cs: 'Můra', en: 'Mara', lore: { cs: 'Ztrápená babka v bílém, sedí na hrudi spícího hrdiny. Kolem ní je kruh, a kdo v něm stojí, každou vteřinu přichází o zkušenosti. Sama skoro neublíží, jen tě vysaje. Drž se mimo kruh.', en: 'A worn-out old woman in white, sitting on the chest of a sleeper. Whoever stands in her circle loses a little experience every second. She hardly hurts, she only drains you. Keep out of the circle.' } },
  bubak: { cs: 'Bubák', en: 'Bogeyman', lore: { cs: 'Dlouhý tmavý pytlák se žhnoucíma očima z lesních pohádek. Chvíli je vidět, pak se ve vzduchu rozplyne a objeví se blíž. Kouše jen tehdy, když ho vidíš.', en: 'A long dark sack-man with glowing eyes from the forest tales. He is seen for a moment, then fades into the air and shows up closer. He bites only while you can see him.' } },
  zombie_horda: { cs: 'Zombie', en: 'Zombie', lore: { cs: 'Zelený šourající se mrtvý. Chodí pomalu, ale v hordách po osmi. Když jedné odpadne ruka, jde dál. Jedna rána nestačí, osm ano.', en: 'A green shambling corpse. It walks slowly, but in hordes of eight. When an arm falls off it keeps coming. One blow is not enough, eight are.' } },
  polednice_m: { cs: 'Divoženka', en: 'Forest Maiden', lore: { cs: 'Zelenovlasá lesní žena s pytlíkem trnů. Každé tři vteřiny kolem sebe hodí kruh šesti trnů a mezi nimi musíš najít mezeru.', en: 'A green-haired forest woman with a bundle of thorns. Every three seconds she throws a ring of six thorns around her, and you have to find a gap between them.' } },
  kikimora: { cs: 'Kikimora', en: 'Kikimora', lore: { cs: 'Shrbená bažinná bába se sítí. Každých šest vteřin po tobě hodí háček a přitáhne tě o kousek blíž.', en: 'A hunched bog hag with a net. Every six seconds she casts a hook and drags you a little closer.' } },
  prelud: { cs: 'Přelud', en: 'Apparition', lore: { cs: 'Noční přízrak, který sedá na spící a tiskne jim dech. Žene se za tebou a nedá ti vydechnout.', en: 'A night apparition that sits on sleepers and presses the breath out of them. It rushes after you and gives you no time to breathe.' } },
  plivnik: { cs: 'Plivník', en: 'Plivnik', lore: { cs: 'Skřet z vejce černé slepice. Hospodáři nosí obilí, tobě jen plivne oheň pod nohy: uhni z kruhu dřív, než dopadne.', en: "An imp hatched from a black hen's egg. It carries grain to its master, but for you it only spits fire at your feet: step out of the circle before it lands." } },
  fext: { cs: 'Fext', en: 'Fext', lore: { cs: 'Voják, na kterého prý neplatí olovo ani železo, jen skleněná kulka. Jde pomalu, ale hodně vydrží.', en: 'A soldier said to shrug off lead and iron; only a glass bullet could stop him. He walks slowly but takes a lot of beating.' } },
  shubin: { cs: 'Šubin', en: 'Shubin', lore: { cs: 'Starý důlní duch v ovčím kožichu a s kahanem. Bloudí slujemi, zaklepe na strop a jde neúnavně za tebou.', en: 'An old mine spirit in a sheepskin coat, carrying a lamp. He wanders the caverns, knocks on the roof and walks after you without tiring.' } },
  lesovik: { cs: 'Lesovík', en: 'Lesovik', lore: { cs: 'Stařík z hustého háje, zarostlý mechem a s větvičkami ve vlasech. Kdo mu vleze do lesa, toho vytrvale pronásleduje.', en: 'A little old man of the thick grove, grown over with moss, with twigs in his hair. Whoever walks into his wood, he follows and does not give up.' } },
  navka: { cs: 'Navka', en: 'Navka', lore: { cs: 'Duše utopené dívky s dlouhými zelenými vlasy. Vyplouvá se záplavou a táhne se za živými, aby nebyla ve vodě sama.', en: 'The soul of a drowned girl with long green hair. She rises with the flood and trails after the living so as not to be alone in the water.' } },
  ohnivy_pes: { cs: 'Ohnivý pes', en: 'Fire Hound', lore: { cs: 'Pes se srstí jako řeřavé uhlí, který prý hlídá zakopané poklady. V noci vybíhá z trní a žene pocestné pryč.', en: 'A dog with a coat like glowing embers, said to guard buried treasure. At night it bursts out of the thorns and chases travellers away.' } },
  bazilisek: { cs: 'Bazilišek', en: 'Basilisk', lore: { cs: 'Ještěr s kohoutím hřebínkem, vylíhlý prý z vejce, které snesl starý kohout. Vylézá z děr pod Houskou a jde pomalu, ale neuhne.', en: 'A lizard with a cockscomb, said to hatch from an egg laid by an old rooster. It crawls out of the holes under Houska, slow, and never turns aside.' } },
  cerveny_kohout: { cs: 'Červený kohout', en: 'Red Rooster', lore: { cs: 'Když hořelo, říkalo se, že na střeše sedí červený kohout. Tenhle vylezl z praskliny, peří mu doutná a klove do všeho, co se hýbe.', en: 'When a house burned, folk said a red rooster sat on the roof. This one climbed out of a crack, feathers smouldering, and pecks at all that moves.' } },
  sotek: { cs: 'Šotek', en: 'Shotek', lore: { cs: 'Drobný rozpustilý šotek v placaté čepici. Doma přehazuje věci, na Řípu ti skáče pod nohy: je rychlý, ale moc nevydrží.', en: 'A tiny mischievous sprite in a flat cap. At home he muddles your things, on Mount Říp he darts under your feet: quick, but he cannot take much.' } },
  skrat: { cs: 'Škrat', en: 'Goblin', lore: { cs: 'Malý zlomyslný škrat s červenou čepičkou. Běhá po žitném poli rychle a kousne jen lehce, ale v houfu zdrží.', en: 'A small mischievous goblin in a red cap. It runs quickly through the rye and bites only lightly, but in a crowd it holds you up.' } },
  rakev: { cs: 'Rakev', en: 'Coffin', lore: { cs: 'Stojí zavřená a nehýbe se. Když se k ní přiblížíš, víko se otevře a z něj vylétnou kosti ve vějíři.', en: 'Stands shut and does not move. When you come near, the lid opens and bones fly out in a fan.' } },
  hrobnik: { cs: 'Hrobník', en: 'Gravedigger', lore: { cs: 'Jde za tebou s lopatou a lampou. Každé čtyři vteřiny pod sebou vykope hrob, ze kterého se za tři vteřiny zvedne kostlivec.', en: 'Follows you with a shovel and a lamp. Every four seconds he digs a grave under his feet, and a skeleton climbs out of it after three seconds.' } },
  bludicka: { cs: 'Bludička', en: 'Will-o-wisp', lore: { cs: 'Modrý plamének s malou lucerničkou těká sem a tam. Za sebou nechává zářivé louže, v nichž se pomaleji hýbeš.', en: 'A blue flame with a tiny lantern flits about. It leaves glowing puddles behind, and you move slower in them.' } },
};
// bosses: one per dungeon (the three stage bosses share its lore); the kill key is 'b:' + dungeon id
export const BOSS_LORE = {
  s1:  { cs: 'Ogr, který si myslel, že louka patří jemu. Pár poutníků ho přesvědčilo o opaku. Střeží cestu k prvnímu hradu a bere si každého, kdo se mu připlete pod nohy.', en: 'The ogre who thought the meadow was his. A few travellers corrected him. He guards the road to the first castle and takes anyone who gets under his feet.' },
  s2:  { cs: 'Rytíř, který vstal z hrobu a slib střežit krypty nesložil. Krypta si pamatuje jeho jméno a žádný hrob ho nedrží déle než jednu noc.', en: 'A knight who rose from his tomb and never gave up his oath to guard the crypt. The crypt remembers his name, and no grave holds him for longer than a night.' },
  s3:  { cs: 'Ohnivý obr, který se koupe v lávě. Pod kůží mu žhnou uhlí a z očí mu sálá vztek sopky.', en: 'A fire ogre who bathes in lava. Coals glow under his hide and the rage of the volcano shines from his eyes.' },
  s4:  { cs: 'Lesní pán, který nosí stromy jako brnění. Kdo vstoupí do lesa bez světla, z něj nevyjde.', en: 'The lord of the forest wears trees as armour. Whoever enters the forest without a light never walks out.' },
  s5:  { cs: 'Strážce opuštěného hradiště, který dál brání zdi, jež už nikdo nedrží.', en: 'The guardian of an abandoned hill fort, still defending walls that no one holds anymore.' },
  s6:  { cs: 'Pán obilí, který o žních pokosí všechno, co se mu přiblíží.', en: 'The lord of the grain, who mows down everything that comes near at harvest.' },
  s7:  { cs: 'Bouřný duch hory, který přivolává blesky. Kolem něj se točí hřmění.', en: 'The storm spirit of the mountain, calling down lightning. Thunder circles around him.' },
  s8:  { cs: 'Ten, na jehož hrob nikdo nezapomněl, a přesto leží bez jména.', en: 'The one whose grave nobody forgot, and yet he lies there without a name.' },
  s9:  { cs: 'Horský vítr, který víří po hřbetech a odnáší každého, kdo stojí moc vysoko.', en: 'The mountain wind that swirls over the ridges and carries away whoever stands too high.' },
  s10: { cs: 'Bažinný přízrak z hlubokých rašelin. Kdo se do nich ponoří, už nevyplave.', en: 'A bog spectre from the deep peat. Whoever sinks in does not float back up.' },
  s11: { cs: 'Kostnice v Sedlci: kosti tisíců mrtvých složené do oltáře. Jedna z nich se probudila hladová.', en: 'The Sedlec ossuary: the bones of thousands of dead stacked into an altar. One of them woke up hungry.' },
  s12: { cs: 'Poslíček Krakonošovy vánice, který nese mráz a odhání každého z hor.', en: "Herald of Krakonoš's blizzard, carrying frost and driving everyone off the mountain." },
  s13: { cs: 'Strážce pekelné brány, který hlídá obě vrata a nikoho nepustí dál. Nakonec přijde sám Čert: rozběhne se, nechává za sebou lávu a probouzí i tu vychladlou. Na kopec láva nevyteče.', en: 'The keeper of the hell gate, watching both doors and letting no one through. At the end the Devil himself comes: he charges, leaves lava behind and wakes even the cold one. Lava does not climb hills.' },
  s14: { cs: 'Strážce bažiny, který tahá do kalu každého, kdo šlápne mimo stezku. Poslední je Vodník: zvedá hladinu kaluží i pod tvýma nohama. Kdo v hluboké vodě stojí déle, topí se; lávky a kopce zůstanou suché.', en: 'The keeper of the mire, dragging into the mud anyone who steps off the path. The last one is Vodník, the water goblin: he raises the pools, also under your feet. Whoever stands in deep water too long drowns; footbridges and hills stay dry.' },
  s15: { cs: 'Zvoník ze zvonice, jehož zvon otřásá zemí a bije do všeho kolem.', en: 'The bell-ringer of the tower, whose toll shakes the ground and strikes everything around.' },
  s16: { cs: 'Duch Skleněné hory, který láme světlo na střepy a odráží každou ránu zpět.', en: 'The spirit of the Glass Mountain, breaking light into shards and throwing every blow back.' },
  s17: { cs: 'Duch mlhy, který skrývá nepřátele v šedé tmě a ukáže se jen zblízka.', en: 'A spirit of the mist that hides the foes in grey gloom and shows itself only up close.' },
  s18: { cs: 'Žhavý strážce lávových trhlin, který do země posílá praskliny plné ohně.', en: 'The fiery keeper of the lava rifts, sending cracks full of fire into the ground.' },
  s19: { cs: 'Hlídač trnové stezky, který zarůstá cesty; kdo se probije skrz, krvácí.', en: 'The guardian of the thorn path, overgrowing the way; whoever pushes through bleeds.' },
  s20: { cs: 'Rytíř z Blaníku, který se v noci probouzí a vede kostlivé vojsko.', en: 'A knight of Blaník who wakes at night and leads the bony host.' },
  s21: { cs: 'Pán ozvěny, jehož hlas se vrací ze stěn a vždy o chvíli později. Každý výkřik přijde dvakrát.', en: 'The lord of the echo, whose voice comes back from the walls a little later. Every cry comes twice.' },
  s22: { cs: 'Vodní kníže, který zvedá hladinu krok za krokem a tlačí každého zpět na břeh.', en: 'The water prince, who raises the flood step by step and pushes everyone back to the shore.' },
  s23: { cs: 'Pán bouří, jehož blesky udeří tam, kde právě stojíš. Nejdřív se ukáže znamení, pak přijde rána.', en: 'The lord of storms, whose lightning strikes where you stand. First a sign shows, then the bolt comes.' },
  s25: { cs: 'Vřídelní pán, jehož gejzíry vyšlehnou tam, kde právě stojíš. Nejdřív puká země, pak přijde pára a vrhne tě ven.', en: 'The geyser lord, whose vents erupt right where you stand. First the ground cracks, then the steam throws you out.' },
  s26: { cs: 'Lesní pán, jehož houští roste kolem hrdinů a pichá jako trní. Kdo stojí v něm dlouho, zarůstá.', en: 'The lord of the thicket, whose brambles grow round the heroes and prick. Whoever stands in them long enough gets overgrown.' },
  s27: { cs: 'Pán kola, jehož čtyři ramena se točí kolem středu a dotknou se každého, kdo stojí dost blízko. Kolovrat se nezastaví.', en: 'The lord of the wheel, whose four arms turn round the centre and touch everyone standing close enough. The wheel does not stop.' },
  s28: { cs: 'Pán skály, který rozštípne zem pod nohama hrdinů. Nejdřív se objeví puklina, pak přijde otřes.', en: 'The lord of the rock, who splits the ground under the heroes\' feet. First a crack shows, then the tremor comes.' },
  s29: { cs: 'Strážce hory, na kterou praotec Čech vyvedl svůj lid. Dolů nejde: kdo ho chce potkat, musí přes řeku a pláň až nahoru.', en: 'The keeper of the mountain where forefather Čech led his people. He does not come down: to meet him you must cross the river and the plain and climb to the top.' },
  s24: { cs: 'Pán propasti, jehož gravitační víry táhnou hrdiny i nestvůry dolů do středu. Každý pád je pomalý, ale neúprosný.', en: 'The lord of the abyss, whose gravity wells drag heroes and monsters down to the centre. Every fall is slow, but it never lets go.' },
  m1:  { cs: 'Pán jeskyní, který vidí ve tmě a slyší každý krok nad sebou.', en: 'The lord of the caves sees in the dark and hears every step above him.' },
  m2:  { cs: 'Bažinný král se svou družinou žab, vodních ptáků a pijavic.', en: 'The swamp king with his court of frogs, waterbirds and leeches.' },
  m3:  { cs: 'Mamutí kníže z ledovce. Kdo ho porazí společně, přežije zimu.', en: 'The mammoth prince of the glacier. Those who defeat him together survive the winter.' },
  m4:  { cs: 'Krystalový horník, který brání své žíly a každého vetřelce bere jako rudu.', en: 'A crystal miner guarding his veins, treating every intruder as ore.' },
  m5:  { cs: 'Vodní kníže z hlubin jezera. Dýchá s pobřežím a vlny jsou jeho.', en: 'The water prince from the depths of the lake. He breathes with the shore, and the waves are his.' },
  r1:  { cs: 'Pán Navie, který sedí na trůnu z kostí. Padne, až padnou všechny svatyně.', en: 'The lord of Navia, seated on a throne of bones. He falls only when all the shrines have fallen.' },
  r2:  { cs: 'Vůdce Divokého lovu na černém koni. Žene svou kořist až do konce.', en: 'The leader of the Wild Hunt on a black horse. He chases his prey to the very end.' },
  r4:  { cs: 'Pán okovů, který váže hrdiny řetězem. Kdo se od svého druha vzdálí příliš, ten je strhnut zpět.', en: 'The lord of the shackles, who binds the heroes with a chain. Whoever strays too far from his partner is dragged back.' },
  r5:  { cs: 'Dažbog, bůh slunce, jehož kruh se otáčí nad bojištěm. Jeho paprsek pálí každého, kdo stojí v jeho dráze.', en: 'Dazhbog, the sun god whose wheel turns over the battlefield. His ray burns whoever stands in its path.' },
  r3:  { cs: 'Pán čtyř křížů. Štít padá jen tehdy, když všechny čtyři svatyně drží čtyři hráči najednou.', en: 'The lord of the four crosses. His shield falls only when four players hold all four shrines at the same moment.' },
};
// terrain and events in the bestiary: an entry opens the first time the hero is on that ground or lives through a moment of that event.
export const LAND_LORE = {
  hill: { cs: 'Kopec', en: 'Hill', lore: { cs: 'Z kopce dostřelíš o 25 % dál a na nepřítele pod sebou udeříš silněji. Do kopce se jde pomalu.', en: 'From a hill you shoot 25 % farther and hit foes below harder. Walking uphill is slow.' } },
  hollow: { cs: 'Úvoz', en: 'Hollow', lore: { cs: 'Nízko položená zem. Kdo stojí výš, udeří do úvozu silněji, a cesta ven vede do kopce.', en: 'Low ground. Whoever stands higher hits harder into it, and the way out is uphill.' } },
  water: { cs: 'Voda', en: 'Water', lore: { cs: 'Kaluž zpomaluje hrdinu i příšery. Kdo v ní stojí déle než 2 s, topí se. Blesk ve vodě bolí příšery víc.', en: 'A pool slows heroes and monsters alike. Stand in it over 2 s and you drown. Lightning hurts monsters more in water.' } },
  lava: { cs: 'Láva', en: 'Lava', lore: { cs: 'Pálí hrdinu i příšery a zbroj proti ní nepomůže. Po příšerách v horké lávě nezbude dlouho nic.', en: 'It burns heroes and monsters, and no armour helps. A monster left in hot lava does not last.' } },
  ice: { cs: 'Led', en: 'Ice', lore: { cs: 'Na ledě se jde pomalu a po 1,5 s přijdou omrzliny. Rány zblízka na něm víc bolí.', en: 'Walking on ice is slow, and after 1.5 s frostbite sets in. Close blows hurt more on it.' } },
  bog: { cs: 'Bažina', en: 'Bog', lore: { cs: 'Husté bláto, které drží za nohy. Zpomaluje ze všech vod nejvíc a po vteřině tě otráví.', en: 'Thick mud that holds your feet. No water slows you as much, and after a second it poisons you.' } },
  tar: { cs: 'Dehet', en: 'Tar', lore: { cs: 'Černá lepkavá louže. Kdo do ní šlápne, sotva se vleče a po vteřině se dusí.', en: 'A black sticky puddle. Whoever steps in can barely drag himself along and chokes after a second.' } },
  bones: { cs: 'Kosti', en: 'Bone field', lore: { cs: 'Rozsypané kosti zpomalují tebe, ale příšery ještě víc. Po vteřině tě začnou drápat kostlivé ruce.', en: 'Scattered bones slow you, and monsters even more. After a second bony hands start to claw at you.' } },
  bridge: { cs: 'Lávka', en: 'Footbridge', lore: { cs: 'Prkna přes širokou vodu. Po lávce přejdeš suchou nohou a blesk tu nemá výhodu.', en: 'Planks over wide water. You cross dry, and lightning gets no bonus here.' } },
  wood: { cs: 'Les', en: 'Wood', lore: { cs: 'Stromy zastaví střely příšer, ale brzdí tě. Po několika ranách strom padne.', en: 'Trees stop monster shots but slow you down. A few hits fell a tree.' } },
  skulls: { cs: 'Hromada lebek', en: 'Skull heap', lore: { cs: 'Kryje před střelami a brzdí v chůzi. Po dost ranách se celá rozsype.', en: 'It shields from shots and slows your walk. Enough hits bring the whole heap down.' } },
  spring: { cs: 'Pramen', en: 'Spring', lore: { cs: 'Živá voda léčí toho, kdo v ní stojí, ale jen do poloviny zdraví.', en: 'Living water heals whoever stands in it, but only up to half health.' } },
  circle: { cs: 'Kamenný kruh', en: 'Stone circle', lore: { cs: 'Staré kameny dávají sílu: uvnitř kruhu působíš o 20 % větší poškození.', en: 'Old stones lend strength: inside the circle you deal 20 % more damage.' } },
  ring: { cs: 'Houbový kruh', en: 'Witch ring', lore: { cs: 'Kruh hub, kde tančí víly. Drahokamy sebrané uvnitř dají o 30 % víc zkušeností.', en: 'A ring of mushrooms where fairies dance. Gems picked up inside give 30 % more experience.' } },
  holy: { cs: 'Svatá půda', en: 'Holy ground', lore: { cs: 'Posvěcené místo pálí nemrtvé, kteří na něj vkročí.', en: 'Consecrated soil burns the undead that step on it.' } },
  road: { cs: 'Cesta', en: 'Road', lore: { cs: 'Vyšlapaná cesta: hrdina po ní jde o 20 % rychleji.', en: 'A trodden road: a hero walks 20 % faster on it.' } },
};
export const EVENT_LORE = {
  storm: { cs: 'Perunova bouře', en: 'Perun\'s Storm', lore: { cs: 'Perun metá blesky. Nejdřív se na zemi ukáže kruh, pak udeří. Příšery zasáhne tvrději než tebe.', en: 'Perun hurls lightning. A circle shows on the ground first, then it strikes. It hits monsters harder than you.' } },
  rocks: { cs: 'Padající kamení', en: 'Falling Rocks', lore: { cs: 'Pod zemí se sype strop. Kruh ukáže, kam kámen dopadne.', en: 'Under a roof the ceiling gives way. A circle shows where the rock will land.' } },
  hunt: { cs: 'Divoký hon', en: 'Wild Hunt', lore: { cs: 'Přízrační jezdci se ženou v pruzích napříč krajem. Pruh se ukáže předem.', en: 'Ghostly riders race across the land in lanes. Each lane shows before they come.' } },
  moon: { cs: 'Krvavý měsíc', en: 'Blood Moon', lore: { cs: 'Příšery jsou o pětinu rychlejší, ale jejich drahokamy mají o polovinu víc.', en: 'Monsters move a fifth faster, but their gems are worth half as much again.' } },
  fog: { cs: 'Mlha', en: 'Fog', lore: { cs: 'Není vidět daleko. Vzdálené příšery v mlze nestřílejí.', en: 'You cannot see far. Distant monsters do not shoot in the fog.' } },
  star: { cs: 'Padající hvězdy', en: 'Falling Stars', lore: { cs: 'Z nebe spadne hvězda. Kdo u ní chvíli postojí, získá zdraví a zkušenosti.', en: 'A star falls from the sky. Stand by it for a while to gain health and experience.' } },
};
// every mark the sim can give a hero in a run (profile.stats.seen keeps them): the ground he was on, ev_ = an event met, x_ = a footbridge crossed,
// a tree felled, a skull heap broken, sv_ = an event lived through to its end, b_ = a terrain boss beaten
export const SEEN_KEYS = [...Object.keys(LAND_LORE), ...Object.keys(EVENT_LORE).flatMap((k) => ['ev_' + k, 'sv_' + k]), 'x_bridge', 'x_wood', 'x_skulls', 'b_flood', 'b_pour'];
export const TERRA_KEYS = Object.keys(LAND_LORE).map((k) => (['bridge', 'wood', 'skulls'].includes(k) ? 'x_' + k : k));   // the 16 marks of the terrain achievements
// achievements: `need` is checked against the account's stats (shared/achievements.js achStats); each one grants `coins` once
export const ACHIEVEMENTS = [
  { id: 'first_kill',  coins: 50,   need: { kills: 1 },     cs: 'První krev', en: 'First blood', cs_d: 'Zabij první příšeru.', en_d: 'Kill your first monster.' },
  { id: 'kills_100',   coins: 100,  need: { kills: 100 },   cs: 'Stovka', en: 'Hundred', cs_d: 'Zabij 100 příšer.', en_d: 'Kill 100 monsters.' },
  { id: 'kills_1000',  coins: 300,  need: { kills: 1000 },  cs: 'Tisícovka', en: 'Thousand', cs_d: 'Zabij 1 000 příšer.', en_d: 'Kill 1 000 monsters.' },
  { id: 'kills_10000', coins: 1000, need: { kills: 10000 }, cs: 'Zkáza', en: 'Ruin', cs_d: 'Zabij 10 000 příšer.', en_d: 'Kill 10 000 monsters.' },
  { id: 'boss_first',  coins: 150,  need: { bosses: 1 },    cs: 'První boss', en: 'First boss', cs_d: 'Poraz prvního bosse.', en_d: 'Defeat your first boss.' },
  { id: 'boss_all',    coins: 1000, need: { boss_all: 1 },  cs: 'Lovec bossů', en: 'Boss hunter', cs_d: 'Poraz každého bosse ve hře.', en_d: 'Defeat every boss in the game.' },
  { id: 'clear',       coins: 150,  need: { clears: 1 },    cs: 'Vyčištěno', en: 'Cleared', cs_d: 'Vyčisti jeden dungeon.', en_d: 'Clear a dungeon.' },
  { id: 'level_10',    coins: 100,  need: { level: 10 },    cs: 'Zkušený', en: 'Seasoned', cs_d: 'Dosáhni úrovně 10 s některou postavou.', en_d: 'Reach level 10 with any character.' },
  { id: 'level_30',    coins: 400,  need: { level: 30 },    cs: 'Veterán', en: 'Veteran', cs_d: 'Dosáhni úrovně 30 s některou postavou.', en_d: 'Reach level 30 with any character.' },
  { id: 'evolve',      coins: 200,  need: { evo: 1 },       cs: 'Vývoj', en: 'Evolution', cs_d: 'Vyvinul jsi zbraň do druhé formy.', en_d: 'Evolve a weapon into its second form.' },
  { id: 'talent',      coins: 100,  need: { talent: 1 },    cs: 'Vyvolený', en: 'Chosen', cs_d: 'Kup si první trvalé vylepšení ve svatyni.', en_d: 'Buy your first permanent upgrade in the shrine.' },
  { id: 'companion',   coins: 100,  need: { companion: 1 }, cs: 'Přítel', en: 'Companion', cs_d: 'Vyber si společníka.', en_d: 'Adopt a companion.' },
  { id: 'mon_first',   coins: 150,  need: { types: 1 },    cs: 'První stovka', en: 'First century', cs_d: 'Zabij 100krát jeden typ příšery.', en_d: 'Kill one monster type 100 times.' },
  { id: 'mon_10',      coins: 500,  need: { types: 10 },   cs: 'Deset typů', en: 'Ten kinds', cs_d: 'Zabij 100krát deset různých typů příšer.', en_d: 'Kill 10 different monster types 100 times each.' },
  { id: 'biome_all',   coins: 400,  need: { biome: 1 },    cs: 'Pán kraje', en: 'Lord of the land', cs_d: 'Zabij 100krát každou příšeru jednoho dungeonu.', en_d: 'Kill every monster of one dungeon 100 times each.' },
  { id: 'runs_50',     coins: 250,  need: { runs: 50 },     cs: 'Poutník', en: 'Pilgrim', cs_d: 'Dokonči 50 výprav.', en_d: 'Finish 50 runs.' },
  { id: 'coop_1',      coins: 100,  need: { coop: 1 },      cs: 'Družina', en: 'Fellowship', cs_d: 'Dokonči jednu výpravu ve společné hře.', en_d: 'Finish one co-op run.' },
  { id: 'coop_10',     coins: 300,  need: { coop: 10 },     cs: 'Pobratimové', en: 'Sworn kin', cs_d: 'Dokonči 10 výprav ve společné hře.', en_d: 'Finish 10 co-op runs.' },
  { id: 'evo_5',       coins: 300,  need: { evos: 5 },      cs: 'Kovářova ruka', en: "Smith's hand", cs_d: 'Vyvinej zbraně do druhé formy pětkrát.', en_d: 'Evolve weapons into their second form 5 times.' },
  { id: 'classes_17',  coins: 300,  need: { classes: 17 },  cs: 'Sedmnáct tváří', en: 'Seventeen faces', cs_d: 'Odemkni sedmnáct tříd (šest se odemyká hrou nebo mincemi).', en_d: 'Unlock seventeen classes (six need play or coins).' },
  { id: 'classes_all', coins: 1000, need: { classes: 20 },  cs: 'Všechny rody', en: 'All kin', cs_d: 'Odemkni všechny třídy.', en_d: 'Unlock every class.' },
  { id: 'boss_5',      coins: 250,  need: { bosses: 5 },    cs: 'Lovec pěti bestií', en: 'Five beasts', cs_d: 'Poraz pět bossů.', en_d: 'Defeat five bosses.' },
  { id: 'boss_15',     coins: 600,  need: { bosses: 15 },   cs: 'Zkrotitel bestií', en: 'Beast tamer', cs_d: 'Poraz patnáct bossů.', en_d: 'Defeat fifteen bosses.' },
  // relics (RELICS below): counted from the run's held relics; stats.relics = distinct relics found, relic3 = runs ending with 3 worn, relic3clear = clears with 3 worn
  { id: 'relic_1',     coins: 30,   need: { relics: 1 },      cs: 'První relikvie', en: 'First relic', cs_d: 'Najdi první relikvii.', en_d: 'Find your first relic.' },
  { id: 'relic_5',     coins: 120,  need: { relics: 5 },      cs: 'Sběratel relikvií', en: 'Relic collector', cs_d: 'Najdi pět různých relikvií.', en_d: 'Find five different relics.' },
  { id: 'relic_all',   coins: 400,  need: { relics: 44 },     cs: 'Muzeum pověr', en: 'Museum of lore', cs_d: 'Najdi všech 44 relikvií.', en_d: 'Find all 44 relics.' },
  { id: 'relic_wear3', coins: 150,  need: { relic3: 1 },      cs: 'Plná výbava', en: 'Full kit', cs_d: 'Dokonči run se třemi relikviemi nasazenými zároveň.', en_d: 'Finish a run wearing three relics at once.' },
  { id: 'relic_clear3', coins: 200, need: { relic3clear: 1 }, cs: 'Tři amulety', en: 'Three amulets', cs_d: 'Vyčisti dungeon se třemi relikviemi.', en_d: 'Clear a dungeon wearing three relics.' },
  // terrain, events and the two bosses that use the terrain: read from the marks of SEEN_KEYS; terra = terrain marks of TERRA_KEYS, survived = events lived through
  { id: 'ter_hill', coins: 30, need: { hill: 1 }, cs: 'Na temeni', en: 'On the crest', cs_d: 'Vystup na kopec.', en_d: 'Climb a hill.' },
  { id: 'ter_hollow', coins: 30, need: { hollow: 1 }, cs: 'Na dně', en: 'Rock bottom', cs_d: 'Sejdi do úvozu.', en_d: 'Walk down into a hollow.' },
  { id: 'ter_water', coins: 30, need: { water: 1 }, cs: 'Mokré nohy', en: 'Wet feet', cs_d: 'Vstup do vody.', en_d: 'Step into water.' },
  { id: 'ter_lava', coins: 30, need: { lava: 1 }, cs: 'Horká půda', en: 'Hot ground', cs_d: 'Vstup do lávy.', en_d: 'Step into lava.' },
  { id: 'ter_ice', coins: 30, need: { ice: 1 }, cs: 'Tenký led', en: 'Thin ice', cs_d: 'Vstup na led.', en_d: 'Step onto ice.' },
  { id: 'ter_bog', coins: 30, need: { bog: 1 }, cs: 'V bahně', en: 'In the mire', cs_d: 'Vstup do bažiny.', en_d: 'Step into a bog.' },
  { id: 'ter_tar', coins: 30, need: { tar: 1 }, cs: 'Smolař', en: 'Tarred', cs_d: 'Vstup do dehtu.', en_d: 'Step into tar.' },
  { id: 'ter_bones', coins: 30, need: { bones: 1 }, cs: 'Po kostech', en: 'Over the bones', cs_d: 'Vstup na kostiště.', en_d: 'Step into a bone field.' },
  { id: 'ter_bridge', coins: 40, need: { x_bridge: 1 }, cs: 'Suchou nohou', en: 'Dry feet', cs_d: 'Přejdi po lávce přes vodu.', en_d: 'Cross a footbridge over water.' },
  { id: 'ter_wood', coins: 40, need: { x_wood: 1 }, cs: 'Dřevorubec', en: 'Woodcutter', cs_d: 'Poraz strom.', en_d: 'Fell a tree.' },
  { id: 'ter_skulls', coins: 40, need: { x_skulls: 1 }, cs: 'Lamač lebek', en: 'Skull breaker', cs_d: 'Rozbij hromadu lebek.', en_d: 'Break a skull heap.' },
  { id: 'ter_spring', coins: 30, need: { spring: 1 }, cs: 'Živá voda', en: 'Living water', cs_d: 'Postav se k prameni.', en_d: 'Stand in a spring.' },
  { id: 'ter_circle', coins: 30, need: { circle: 1 }, cs: 'Mezi kameny', en: 'Among the stones', cs_d: 'Vstup do kamenného kruhu.', en_d: 'Enter a stone circle.' },
  { id: 'ter_ring', coins: 30, need: { ring: 1 }, cs: 'Vílí tanec', en: 'Fairy dance', cs_d: 'Vstup do houbového kruhu.', en_d: 'Enter a witch ring.' },
  { id: 'ter_holy', coins: 30, need: { holy: 1 }, cs: 'Pod ochranou', en: 'Sheltered', cs_d: 'Vstup na svatou půdu.', en_d: 'Step onto holy ground.' },
  { id: 'ter_road', coins: 30, need: { road: 1 }, cs: 'Pocestný', en: 'Wayfarer', cs_d: 'Vydej se po cestě.', en_d: 'Walk a road.' },
  { id: 'ev_storm', coins: 50, need: { sv_storm: 1 }, cs: 'Perunův hněv přečkán', en: 'Weathered Perun', cs_d: 'Přečkej Perunovu bouři.', en_d: 'Survive Perun\'s Storm.' },
  { id: 'ev_rocks', coins: 50, need: { sv_rocks: 1 }, cs: 'Tvrdá hlava', en: 'Hard head', cs_d: 'Přečkej padající kamení.', en_d: 'Survive the falling rocks.' },
  { id: 'ev_hunt', coins: 50, need: { sv_hunt: 1 }, cs: 'Hon minul', en: 'The Hunt passed by', cs_d: 'Přečkej Divoký hon.', en_d: 'Survive the Wild Hunt.' },
  { id: 'ev_moon', coins: 50, need: { sv_moon: 1 }, cs: 'Krvavá noc', en: 'Bloody night', cs_d: 'Přečkej krvavý měsíc.', en_d: 'Survive a blood moon.' },
  { id: 'ev_fog', coins: 50, need: { sv_fog: 1 }, cs: 'Z mlhy ven', en: 'Out of the fog', cs_d: 'Přečkej mlhu.', en_d: 'Survive the fog.' },
  { id: 'ev_star', coins: 50, need: { sv_star: 1 }, cs: 'Přání', en: 'A wish', cs_d: 'Přečkej noc padajících hvězd.', en_d: 'Survive a night of falling stars.' },
  { id: 'boss_vodnik', coins: 200, need: { b_flood: 1 }, cs: 'Vodník na suchu', en: 'Vodník run dry', cs_d: 'Poraz Vodníka, pána povodně v Lysé bažině.', en_d: 'Defeat Vodník, lord of the flood in the mire.' },
  { id: 'boss_cert', coins: 200, need: { b_pour: 1 }, cs: 'Ošálil Čerta', en: 'Cheated the Devil', cs_d: 'Doveď do konce boj s Čertem na Houské.', en_d: 'Finish the fight with Čert at Houska.' },
  { id: 'terra_8', coins: 100, need: { terra: 8 }, cs: 'Zvěd', en: 'Scout', cs_d: 'Splň osm různých terénních úspěchů.', en_d: 'Earn eight different terrain achievements.' },
  { id: 'terra_all', coins: 400, need: { terra: 16 }, cs: 'Znalec krajiny', en: 'Master of the land', cs_d: 'Splň všechny terénní úspěchy.', en_d: 'Earn every terrain achievement.' },
  { id: 'events_all', coins: 300, need: { survived: 6 }, cs: 'Nic mě nesmete', en: 'Nothing sweeps me away', cs_d: 'Přečkej každou událost.', en_d: 'Survive every event.' },
];

// weekly goals: 3 per ISO-UTC week (shared/weekly.js picks them), pool of 12. kind = what a finished run adds to the goal:
// kills | clears (any dungeon) | clear (dun) | fast (clear under sec) | level (max level reached) | coins (coins paid) |
// bosses (boss kills in the run) | coop (co-op runs) | coopclear | runs | types (most monster kinds in one run). coins = reward.
export const WEEKLY = [
  { id: 'kills150', kind: 'kills', target: 150, coins: 60, cs: 'Zabij 150 příšer', en: 'Kill 150 monsters' },
  { id: 'clears3', kind: 'clears', target: 3, coins: 80, cs: 'Vyčisti 3 dungeony', en: 'Clear 3 dungeons' },
  { id: 'clear_s3', kind: 'clear', dun: 's3', target: 1, coins: 60, cs: 'Vyčisti Sopku', en: 'Clear the Volcano' },
  { id: 'fast8', kind: 'fast', sec: 480, target: 1, coins: 90, cs: 'Vyčisti dungeon do 8 minut', en: 'Clear a dungeon in under 8 minutes' },
  { id: 'level10', kind: 'level', target: 10, coins: 60, cs: 'Dosáhni úrovně 10', en: 'Reach level 10' },
  { id: 'level20', kind: 'level', target: 20, coins: 100, cs: 'Dosáhni úrovně 20', en: 'Reach level 20' },
  { id: 'coins1500', kind: 'coins', target: 1500, coins: 60, cs: 'Vydělej 1 500 mincí v runech', en: 'Earn 1 500 coins in runs' },
  { id: 'bosses3', kind: 'bosses', target: 3, coins: 80, cs: 'Poraz 3 bossy', en: 'Defeat 3 bosses' },
  { id: 'coop2', kind: 'coop', target: 2, coins: 90, cs: 'Dokonči 2 výpravy ve společné hře', en: 'Finish 2 co-op runs' },
  { id: 'coopclear', kind: 'coopclear', target: 1, coins: 120, cs: 'Vyčisti dungeon ve společné hře', en: 'Clear a dungeon in co-op' },
  { id: 'runs5', kind: 'runs', target: 5, coins: 50, cs: 'Dokonči 5 výprav', en: 'Finish 5 runs' },
  { id: 'types6', kind: 'types', target: 6, coins: 70, cs: 'Zabij 6 druhů příšer v jednom runu', en: 'Kill 6 monster kinds in one run' },
];
