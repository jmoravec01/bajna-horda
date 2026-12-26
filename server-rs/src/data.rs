// Game data shared with the browser: loaded from data.json (generated from shared/data.js by tools/gen-data.mjs).
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;

#[derive(Deserialize, Debug)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub struct Consts {
    pub dt: f64,
    pub max_chars: usize,
    pub max_players: usize,
    #[allow(dead_code)]   // serde-only: loaded from data.json
    pub run_seconds: f64,
    pub max_level: u32,
    #[serde(default)]
    pub water_dmg: f64,   // m5 Rusalka Lake: damage per 0.5 s in the water
    pub max_kinds: usize,
    pub max_item_lvl: u32,
    pub max_equip: u32,
    pub max_plus: u32,
    #[allow(dead_code)]   // serde-only: loaded from data.json
    pub team_seconds: f64,
}

#[derive(Deserialize, Debug)]
pub struct BossStage {
    pub at: f64,
    pub hp: f64,
    pub dmg: f64,
    pub size: f64,
    pub ring: usize,
    pub minions: usize,
    pub every: f64,
}

#[derive(Deserialize, Debug)]
pub struct Arm {
    pub id: String,
    pub tier: u32,
    pub dmg: f64,
    pub perk: Option<String>,
    pub perk_val: f64,
    pub need: u32,
    pub price: i64,
    pub legend: Option<String>,   // the dungeon whose chest drops it
}

// Class traits: a missing trait is 0, which behaves like the JS `cl.x || default`.
#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Class {
    pub id: String,
    pub weapon: String,
    pub arm: String,
    pub hp: f64,
    pub spd: f64,
    pub dmg: f64,
    pub armor: f64,
    pub crit: f64,
    pub heal_aura: f64,
    pub magnet: f64,
    pub burn: f64,
    pub xp: f64,
    pub regen: f64,
    pub heart_luck: f64,
    pub zone_slow: f64,
    pub swim: f64,
    pub ramp: f64,
    pub knock: f64,
    pub dodge: f64,
    pub coins: f64,
    pub blink: f64,
    pub freeze: f64,
    pub extra: f64,
    pub aura: f64,
    pub bless: f64,
    pub need: Option<Need>,
    pub minion: Option<MinionCfg>,   // Utopenec: a summoned drowned kid (see Sim::update_minions)
    pub lure: Option<LureCfg>,       // Hejkal: calls the foes near him toward him every `every` s
    pub song: Option<SongCfg>,       // Šumař: his song (own share, and the share of the allies within r), see Sim::song_mul
    pub anvil: Option<AnvilCfg>,     // Svarožič: a ring round him hurts and knocks back the foes inside, every `every` s
    pub mark: Option<MarkCfg>,       // Leší: marks the nearest foe within r for dur s; hits on a marked foe take +f
    pub mend: Option<MendCfg>,       // Mokoš: every `every` s the hero's thread mends every hero within r by f of max hp
    pub brew: Option<BrewCfg>,       // Ježibaba: every `every` s a poison pool (area, dur, tick, dmg) under the nearest non-boss foe within r
}

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct AnvilCfg { pub every: f64, pub r: f64, pub dmg: f64, pub knock: f64 }

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct MarkCfg { pub every: f64, pub r: f64, pub dur: f64, pub f: f64 }

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct MendCfg { pub every: f64, pub r: f64, pub f: f64 }

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct BrewCfg { pub every: f64, pub r: f64, pub area: f64, pub dur: f64, pub tick: f64, pub dmg: f64 }

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct SongCfg { pub r: f64, pub f: f64, #[serde(rename = "self")] pub own: f64 }

#[derive(Deserialize, Debug, Default)]
pub struct Need {
    pub dun: String,
    pub coins: f64,
}

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MinionCfg { pub hp: f64, pub dmg: f64, pub cd: f64, pub range: f64, pub speed: f64, pub bite: f64, pub respawn: f64 }

#[derive(Deserialize, Debug, Clone, Copy, Default)]
#[serde(default)]
pub struct LureCfg { pub every: f64, pub r: f64, pub pull: f64 }

#[derive(Deserialize, Debug, Default)]
#[serde(default)]
pub struct Weapon {
    pub id: String,
    pub kind: String,
    pub dmg: f64,
    pub cd: f64,
    pub count: f64,
    pub area: f64,
    pub speed: f64,
    pub dur: f64,
    pub pierce: f64,
    pub knock: f64,
    pub stun: f64,
    pub slow: f64,
    pub burn: f64,
    pub tick: f64,
    pub rate: f64,
    #[serde(default)]
    pub held: bool,        // main-hand attack of an armory type: never offered at level-up, takes no build slot
    pub vs: String,        // the enemy kind it hits harder: swarm|big|boss|hurt|full|slowed
    pub vsm: f64,
    #[serde(rename = "procN")]
    pub proc_n: u32,       // every Nth hit: crit|bleed|stun|heal
    pub proc: String,
    pub grow: Vec<String>,
}

#[derive(Deserialize, Debug)]
pub struct Arch {
    pub hp: f64,
    pub dmg: f64,
    pub spd: f64,
    pub r: f64,
    pub xp: f64,
    pub beh: String,
    #[serde(default)]
    pub fly: bool,   // a flier or a ghost: slopes and pools do not touch it (terrain.rs)
    #[serde(default)]
    pub undead: bool,   // holy ground burns it (terrain.rs)
}

#[derive(Deserialize, Debug)]
pub struct RosterEntry {
    pub arch: String,
    pub at: f64,
    pub weight: f64,
}

#[derive(Deserialize, Debug)]
pub struct BossDef {
    pub arch: String,
    pub designs: Vec<String>,   // the look of each stage
    pub hp: f64,
    pub scale: f64,
    pub moves: Vec<Vec<(String, Value)>>,   // [stage][ [move id, param overrides] ]
}

/// Boss phase 2 (BOSS_PHASE in shared/data.js): below `at` of max hp the moves fire `cd` times as often and `burst` joins them.
#[derive(Deserialize, Debug)]
pub struct BossPhase {
    pub at: f64,
    pub cd: f64,
    pub burst: (String, Value),
}

/// Boss move params (BOSS_MOVES in shared/data.js). Every field is optional: a missing one is 0.
#[derive(Deserialize, Debug, Default, Clone, Copy)]
#[serde(default)]
pub struct MoveParams {
    pub n: f64, pub arc: f64, pub speed: f64, pub cd: f64, pub f: f64, pub col: f64,
    pub arms: f64, pub dur: f64, pub windup: f64, pub dist: f64, pub spd: f64,
    pub r: f64, pub fuse: f64, pub ring: f64, pub spread: f64, pub pull: f64,
    pub life: f64, pub tick: f64, pub gap: f64, pub inner: f64, pub off: f64,
    pub grow: f64,   // flood and pour: s until a pool has its full radius
    pub len: f64, pub w: f64, pub om: f64,   // r5 beam: the sun-ray length and half-width, its sweep speed (rad/s)
}

/// Boss arena numbers (ARENA in shared/data.js, a dungeon may override any key): radius r, grow s, grace s, base/slope/cap per second.
#[derive(Deserialize, Debug, Clone, Copy)]
pub struct ArenaCfg { pub r: f64, pub grow: f64, pub grace: f64, pub base: f64, pub slope: f64, pub cap: f64 }

/// The terrain numbers of a dungeon (TERRAIN and POOLS in shared/data.js): n = the share of cells with a pool, hill = the height threshold,
/// pool = the kind of its pools (water, lava, ice, bog, tar, bones), slow (a hero), foe (a monster), dmg (> 0: hot lava), harm (hp a hero loses every 0.5 s) and after (s until it starts) = what they do;
/// sites = what else lies in the cells (kind, share), road = it has roads, clear = no site or road this near the start.
#[derive(Deserialize, Debug, Clone)]
pub struct TerrainCfg { pub pool: String, pub n: f64, pub hill: f64, pub slow: f64, pub foe: f64, pub dmg: f64, pub harm: f64, pub after: f64, pub road: bool, pub clear: f64, pub sites: Vec<(String, f64)>, #[serde(default)] pub rise: Option<Rise> }

/// A map with a valley, a plain and a mountain (RISE in shared/data.js): its top (x, y), its radius and the y range of the valley. The last boss waits on the top.
#[derive(Deserialize, Debug, Clone)]
pub struct Rise { pub x: f64, pub y: f64, pub r: f64, pub low: (f64, f64) }

fn one() -> f64 { 1.0 }   // serde default for Dungeon.cap

#[derive(Deserialize, Debug)]
pub struct Dungeon {
    pub id: String,
    /// the two mini-boss times in seconds (shared/data.js MINI_AT); read from data.json
    #[serde(default)]
    pub mini: Vec<f64>,
    /// the elite's modifier (shield, summon, enrage); set by shared/data.js, read from data.json
    #[serde(default)]
    pub em: String,
    pub mode: String,
    pub diff: f64,
    pub xp: f64,
    #[allow(dead_code)]   // serde-only: loaded from data.json
    pub secs: f64,
    pub shrines: usize,
    pub pace: f64,
    pub spawn: f64,
    /// the dungeon's multiplier on the ordinary spawn cap (shared/data.js `cap`, default 1); read from data.json
    #[serde(default = "one")]
    pub cap: f64,
    pub hit: f64,
    pub raid: bool,
    pub stages: String,
    #[serde(default)]
    pub mech: String,   // the signature mechanic of the dungeon: "" = none
    pub arena: ArenaCfg,
    pub terrain: TerrainCfg,
    /// the map events in the order they come (EVENTS in shared/data.js)
    #[serde(default)]
    pub events: Vec<String>,
    pub roster: Vec<RosterEntry>,
    pub elite: String,
    pub boss: BossDef,
}

/// Shrine talent node (TALENTS in shared/data.js): each level adds `per` to effect `fx`.
#[derive(Deserialize, Debug)]
pub struct Talent {
    pub id: String,
    pub br: String,
    pub tier: u32,
    pub fx: String,
    pub per: f64,
    pub max: u32,
}

/// Achievement (ACHIEVEMENTS in shared/data.js): `need` is checked against the account's stats (meta.rs ach_stats); `coins` is granted once.
#[derive(Deserialize, Debug)]
pub struct Achievement {
    pub id: String,
    pub coins: i64,
    pub need: std::collections::BTreeMap<String, u32>,
}

/// Weekly goal (WEEKLY in shared/data.js): 3 per week are picked by meta.rs week_goals; `kind` decides what a run adds.
#[derive(Deserialize, Debug)]
pub struct WeeklyGoal {
    pub id: String,
    pub kind: String,
    pub target: i64,
    pub coins: i64,
    #[serde(default)]
    pub dun: String,
    #[serde(default)]
    pub sec: f64,
}

/// Hero skin (SKINS in shared/data.js): a tunic palette; unlocked by the achievement `ach`, or bought for `coins` (0 = achievement only).
#[derive(Deserialize, Debug)]
pub struct Skin {
    pub id: String,
    #[allow(dead_code)]   // serde-only: the browser draws the tint, the server only checks the price
    pub tint: String,
    pub coins: i64,
    pub ach: String,
}

/// Companion (COMPANIONS in shared/data.js): picked on the shrine screen, unlocked by clearing `dun`; `fx` adds `per`.
#[derive(Deserialize, Debug)]
pub struct Companion {
    pub id: String,
    pub dun: String,
    pub fx: String,
    pub per: f64,
}

#[derive(Deserialize, Debug)]
pub struct Data {
    pub consts: Consts,
    pub classes: Vec<Class>,
    pub weapons: Vec<Weapon>,
    pub passives: Vec<String>,
    pub arch: HashMap<String, Arch>,
    pub dungeons: Vec<Dungeon>,
    pub boss_moves: HashMap<String, Value>,   // move id -> default params
    pub boss_phase: BossPhase,
    #[allow(dead_code)]   // serde-only: loaded from data.json
    pub slots: Vec<String>,
    pub boss_stages: HashMap<String, Vec<BossStage>>,
    pub legend_of: HashMap<String, String>,
    pub arms: Vec<Arm>,
    pub curses: Vec<Curse>,
    pub relics: Vec<Relic>,
    pub max_relics: usize,
    pub mutators: Vec<Mutator>,
    pub evolutions: Vec<Evolution>,
    pub evolution_configs: HashMap<String, EvolutionConfig>,
    pub talents: Vec<Talent>,
    pub talent_cost: i64,
    pub ascension: Vec<Talent>,   // Ascension nodes (ASCENSION in shared/data.js): bought with points, same effects
    pub companions: Vec<Companion>,
    pub skins: Vec<Skin>,
    pub achievements: Vec<Achievement>,
    pub seen_keys: Vec<String>,    // every mark a run can give (SEEN_KEYS)
    pub terra_keys: Vec<String>,   // the marks of the terrain achievements (TERRA_KEYS)
    pub weekly: Vec<WeeklyGoal>,
}

pub fn data() -> &'static Data {
    static D: OnceLock<Data> = OnceLock::new();
    D.get_or_init(|| serde_json::from_str(include_str!("../data.json")).expect("data.json"))
}

pub fn class(id: &str) -> Option<&'static Class> {
    data().classes.iter().find(|c| c.id == id)
}
/// The free tier-1 weapon every character of this class starts with.
pub fn starter_of(cls: &str) -> String { format!("{}1", class(cls).map_or("staff", |c| c.arm.as_str())) }
pub fn arm(id: &str) -> Option<&'static Arm> {
    data().arms.iter().find(|a| a.id == id)
}
pub fn dungeon(id: &str) -> Option<&'static Dungeon> {
    data().dungeons.iter().find(|d| d.id == id)
}
pub fn talent(id: &str) -> Option<&'static Talent> {
    data().talents.iter().find(|t| t.id == id)
}
pub fn skin(id: &str) -> Option<&'static Skin> {
    data().skins.iter().find(|s| s.id == id)
}
pub fn companion(id: &str) -> Option<&'static Companion> {
    data().companions.iter().find(|c| c.id == id)
}
pub fn weapon_idx(id: &str) -> usize {
    data().weapons.iter().position(|w| w.id == id).expect("weapon id")
}
/// Position of a dungeon inside its own mode ("single" / "multi").
pub fn dungeon_index(d: &Dungeon) -> usize {
    data().dungeons.iter().filter(|x| x.mode == d.mode).position(|x| x.id == d.id).unwrap_or(0)
}
pub fn mode_len(mode: &str) -> usize {
    data().dungeons.iter().filter(|x| x.mode == mode).count()
}
impl Dungeon {
    pub fn stages(&self) -> &'static [BossStage] { &data().boss_stages[&self.stages] }
}
pub fn or1(x: f64) -> f64 {
    if x == 0.0 { 1.0 } else { x }
}
/// The params of a boss move: the catalog defaults with the dungeon's overrides on top.
pub fn move_params(id: &str, ov: &Value) -> MoveParams {
    let mut merged = data().boss_moves.get(id).cloned().unwrap_or(Value::Object(Default::default()));
    if let (Value::Object(base), Value::Object(o)) = (&mut merged, ov) { for (k, v) in o { base.insert(k.clone(), v.clone()); } }
    serde_json::from_value(merged).unwrap_or_default()
}

#[derive(Deserialize, Debug)]
pub struct CurseMods { pub hp: Option<f64>, pub dmg: Option<f64>, pub spd: Option<f64>, pub spawn: Option<f64>, pub php: Option<f64>, pub pdmg: Option<f64>, #[serde(rename = "noHeal")] pub no_heal: Option<bool>, pub pspd: Option<f64>, #[serde(rename = "kHeal")] pub k_heal: Option<f64>, #[serde(rename = "eliteRush")] pub elite_rush: Option<bool> }
#[derive(Deserialize, Debug)]
pub struct Curse { pub id: String, pub mods: CurseMods, pub bonus: f64 }
#[derive(Deserialize, Debug)]
pub struct Relic { pub id: String }   // shared/data.js RELICS (the effects are in sim.rs)

/// The weekly mutator (shared/data.js MUTATORS): sim mods and an optional reward multiplier (xp and coins only).
#[derive(Deserialize, Debug)]
pub struct Mutator { pub id: String, pub mods: CurseMods, pub xp: Option<f64>, pub coins: Option<f64> }
#[derive(Deserialize, Debug)]
pub struct Evolution { pub w: String, pub p: String }
#[derive(Deserialize, Debug)]
#[allow(dead_code)]   // read by apply_evolution (sim.rs), which the binary currently only reaches through tests
pub struct EvolutionConfig { pub level: u32, pub tint: String, pub name_suffix: String, pub name_suffix_en: String }
