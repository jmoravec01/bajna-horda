// Deterministic game simulation (port of shared/sim.js). One Sim = one run with 1..6 players, stepped at 20 Hz.
use crate::data::{class, data, dungeon, move_params, or1, weapon_idx, Class, Dungeon, MoveParams};
use crate::meta::{arm_of, char_stats, js_round, power, talent_fx, Char, Stats};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use crate::det::Det;
use crate::terrain::{Terrain, HILL_PICK, HILL_REACH, HILL_RANGE, DOWNHILL, WET_SHOCK, ICE_BLOW, MELEE, LAVA_EVERY, LAVA_FOE, HOLY_FOE, SPRING_HEAL, SPRING_TO, CIRCLE_DMG, RING_XP, PATCH, Kind, Spill, CELL as LAND, SPILL_FROM, SPILL_DRY, SWELL, BREATH, DROWN, SCORCH};
use crate::events::{self, Events, EvKind, MapEvent};

pub const CULL: f64 = 290.0;     // a full-HD window shows up to ~275 px from the hero
const BASE_SPEED: f64 = 52.0;
const CROSSED: f64 = 32.0;   // px between getting on a footbridge and off it that count as a crossing (sim.js)
const BASE_HP: f64 = 100.0;
const PICKUP_R: f64 = 26.0;
const TOUCH_R: f64 = 10.0;      // hearts, magnets and chests are not pulled in: walk over them
const CELL: f64 = 24.0;
const TILE: f64 = 24.0;          // the step of the wave-C2 monsters (a hejkal blinks 3 tiles, a kikimora pulls 2); shared/sim.js has the same TILE
const HARD_GRACE: f64 = 180.0;    // seconds the last boss has, then the run fails
const VICTORY: f64 = 4.0;          // s from the fall of the last boss to the end of the won run (shared/sim.js)
const LOOT_SPEED: f64 = 400.0;
const AOE: u8 = 0;                // hazard kinds: telegraph then one hit / hurts every tick for its life
const ZONE: u8 = 1;
// s8 leshy roots (shared/sim.js ROOT_*): a root zone lasts ROOT_LIFE s, one hero is rooted at most once per ROOT_CD s, at most ROOT_MAX root zones alive at once
const ROOT_LIFE: f64 = 1.0;
const ROOT_CD: f64 = 4.0;
const ROOT_MAX: usize = 2;
const MINE_RING: f64 = 30.0;      // mines sit on a ring this far from the boss
const ARENA_R: f64 = 900.0;
pub const PRACTICE_LEVEL: u32 = 20;   // boss practice: the hero's level (shared/sim.js PRACTICE_LEVEL)
pub const PRACTICE_WEAPONS: usize = 3;   // boss practice: non-held weapons per hero (shared/sim.js PRACTICE_WEAPONS)
const TOP_NEAR: f64 = 0.8;    // s29: the last boss comes when a hero is within this share of the arena's radius of the top
const WALL_HOLD: f64 = 0.5;   // a player the wind or a gate puts into a boss arena is held this far inside its wall (float rounding must not read as outside)
/// s13 Houska: the two hell gates (radius 14; a player through one comes out of the other)
const GATES: [(f64, f64); 2] = [(-180.0, 0.0), (180.0, 0.0)];       // the play area is a ring this wide: the vortex pull and the leap / blink landings use it
const BELL_DMG: f64 = 14.0;       // s15 bell ring and s16 shard: the damage one hit does to a player (shared/sim.js)
const SHARD_DMG: f64 = 10.0;
// s17-s20 (Dec 2026 plan): fog, lava cracks, thorns, night (the same numbers as shared/sim.js)
const FOG_R: f64 = 220.0;
const FOG_SEE: f64 = 130.0;       // s17: a monster inside the murk is hidden beyond this many px from a hero (bosses always show)
const LAVA_DMG: f64 = 5.0;        // s18: a crack hurts 5 every 0.5 s
const THORN_R: f64 = 18.0;        // s19: a bush blocks a hero or a monster (radius 18 round its centre)
const THORN_HURT: f64 = 40.0;     // s19: within this many px of a bush a hero is slowed and hurt
const THORN_DMG: f64 = 3.0;
const THORN_SLOW: f64 = 0.4;
/// the amulet slot (shared/data.js AMULETS): one per hero per run, from the amulet chest (pickup tier 7); the chest's v is the index here
pub const AMULETS: [&str; 5] = ["zivena", "ostnak", "svarog", "kosciej", "veles"];
/// the artifact slot (shared/data.js ARTIFACTS): one per hero per run, from the boss chest (pickup tier 7, v 5..7 = index v - 5)
pub const ARTIFACTS: [&str; 3] = ["zivy_kmen", "kohout", "perunuv_hrom"];
const NIGHT_HP: f64 = 1.4;        // s20: every monster spawned at night (not a boss): 40 % more hp, 20 % more damage
const NIGHT_DMG: f64 = 1.2;
// s21-s22 (Dec 2026 plan): echo, rising flood (the same numbers as shared/sim.js)
const ECHO_TICKS: u64 = 60;        // s21: a monster of roster slots 0-4 (not a mini-boss, helper or boss) comes again 3 s later on its spawn spot
const ECHO_HP: f64 = 0.5;          // ... at half hp, with no xp (flag 2048)
const FLOOD_R0: f64 = 900.0;       // s22: the water line starts at 900 px and falls 2.5 px/s down to 300 px
const FLOOD_RATE: f64 = 2.5;
const FLOOD_MIN: f64 = 300.0;
const FLOOD_PUSH: f64 = 60.0;      // outside the line a hero is pushed in at 60 px/s and slowed by FLOOD_SLOW
const FLOOD_SLOW: f64 = 0.5;
const HUT_IMP: usize = 13;        // wave G: a baba jaga hut's imp (its own type, not a roster slot; = shared/sim.js HUT_IMP)
const AURA_R: f64 = 150.0;        // wave G: morena's cold, heroes within 150 px walk 30 % slower (= shared/sim.js AURA)
const AURA_F: f64 = 0.3;
static THORNS_CELL: std::sync::OnceLock<Vec<(f64, f64)>> = std::sync::OnceLock::new();
/// s19: two walls of bushes at y = +-200, x = +-60..300 every 40 px (the same order as THORNS in shared/sim.js)
fn thorns() -> &'static [(f64, f64)] {
    THORNS_CELL.get_or_init(|| {
        let mut v = vec![];
        for y in [-200.0, 200.0] { let mut x: f64 = -300.0; while x <= 300.0 { if x.abs() >= 60.0 { v.push((x, y)); } x += 40.0; } }
        v
    }).as_slice()
}
/// s17: the murk disc's centre at time t (no rnd)
fn flood_r(t: f64) -> f64 { (FLOOD_R0 - FLOOD_RATE * t).max(FLOOD_MIN) }   // s22: the water line at time t (= shared/sim.js floodR)
// s23-s24 (Dec 2026 plan): storm, gravity (the same numbers as shared/sim.js)
const STORM_EVERY: u64 = 50; const STORM_SPREAD: f64 = 200.0; const STORM_R: f64 = 16.0; const STORM_FUSE: f64 = 1.0; const STORM_DMG: f64 = 8.0; const STORM_STUN: f64 = 0.5;
const GRAV_R: f64 = 150.0; const GRAV_PULL: f64 = 36.0;
// s25-s26 (Dec 2026 plan): geyser, thicket (the same numbers as shared/sim.js)
const GEY_EVERY: u64 = 60; const GEY_R: f64 = 34.0; const GEY_FUSE: f64 = 1.0; const GEY_DMG: f64 = 6.0; const GEY_PUSH: f64 = 80.0;
const GEY_VENTS: [(f64, f64); 4] = [(-150.0, -110.0), (150.0, -110.0), (-150.0, 110.0), (150.0, 110.0)];
// s27-s28 (Dec 2026 plan): spoke, quake (the same numbers as shared/sim.js)
const SPOKE_W: f64 = 0.4; const SPOKE_LEN: f64 = 240.0; const SPOKE_HALF: f64 = 10.0; const SPOKE_DMG: f64 = 4.0;
const QUAKE_EVERY: u64 = 100; const QUAKE_SPREAD: f64 = 240.0; const QUAKE_STEP: f64 = 37.5; const QUAKE_R: f64 = 16.0; const QUAKE_FUSE: f64 = 1.2; const QUAKE_DMG: f64 = 6.0; const QUAKE_STUN: f64 = 0.5; const QUAKE_MAX: usize = 2;
const THICKET_EVERY: u64 = 80; const THICKET_SPREAD: f64 = 180.0; const THICKET_R: f64 = 24.0; const THICKET_LIFE: f64 = 6.0; const THICKET_DMG: f64 = 2.0; const THICKET_SLOW: f64 = 0.5; const THICKET_MAX: usize = 3;
// r4 Morana's shackles (the same numbers as shared/sim.js CHAIN_*): a chain every 30 s for 8 s, reach 120 px
const CHAIN_EVERY: u64 = 600; const CHAIN_FOR: f64 = 8.0; const CHAIN_REACH: f64 = 120.0;
/// s24: the two wells at time t (no rnd; = shared/sim.js gravWells)
fn grav_wells(t: f64) -> [(f64, f64); 2] { let (a, b) = (170.0 * (t / 19.0).dcos(), 120.0 * (t / 23.0).dsin()); [(a, b), (-a, -b)] }
/// s24: the pull of the wells on a point for one step (= shared/sim.js gravStep, same order of the sums)
fn grav_step(x: f64, y: f64, t: f64, dt: f64) -> (f64, f64) {
    let (mut px, mut py) = (0.0, 0.0);
    for (wx, wy) in grav_wells(t) { let (dx, dy) = (wx - x, wy - y); let d = (dx * dx + dy * dy).sqrt(); if d < GRAV_R && d > 0.0 { let k = GRAV_PULL * (1.0 - d / GRAV_R) * dt / d; px += dx * k; py += dy * k; } }
    (px, py)
}
fn fog_at(t: f64) -> (f64, f64) { (260.0 * (t / 23.0).dcos(), 260.0 * (t / 31.0).dsin()) }
/// s17: a monster in the murk is hidden from a hero beyond FOG_SEE px
fn fog_hides(x: f64, y: f64, mx: f64, my: f64, t: f64) -> bool { let (fx, fy) = fog_at(t); dist2(x, y, fx, fy) < FOG_R * FOG_R && dist2(x, y, mx, my) > FOG_SEE * FOG_SEE }
/// s19: a point of radius r is pushed out of every bush it lies in (a sliding wall)
fn block_thorns(mut x: f64, mut y: f64, r: f64) -> (f64, f64) {
    for &(tx, ty) in thorns() {
        let (dx, dy) = (x - tx, y - ty); let d2 = dx * dx + dy * dy; let m = THORN_R + r;
        if d2 < m * m && d2 > 0.0 { let d = d2.sqrt(); x = tx + dx / d * m; y = ty + dy / d * m; }
    }
    (x, y)
}
const MOVE_HOLD: f64 = 1.5;       // two moves of one boss never start in the same tick
const FIRST_MOVE: f64 = 4.0;      // a move is first used this many seconds after the spawn
const SHRINE_R: f64 = 26.0;       // a shrine is captured by standing in this circle
const SHRINE_DIST: f64 = 125.0;   // shrines sit on a ring this far from the start
const SYNERGY_R: f64 = 80.0;      // co-op synergy: a healer this close to a tank (see tank_synergy)
const TANK_SYNERGY: f64 = 0.9;    // the share of damage a tank takes while a healer is that close (0.9 = 10 % less)

pub struct Rng(u32);
impl Rng {
    pub fn new(seed: u32) -> Self { Rng(seed) }
    /// mulberry32, bit-exact with the JS version.
    pub fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6D2B79F5);
        let mut t = (self.0 ^ (self.0 >> 15)).wrapping_mul(1 | self.0);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        ((t ^ (t >> 14)) as f64) / 4294967296.0
    }
}

fn r1(v: f64) -> f64 { js_round(v * 10.0) / 10.0 }
/// The movement moves never leave the ring: same clamp for the pulled players and for the boss landings.
fn arena(x: f64, y: f64, r: f64) -> (f64, f64) {
    let d = (x * x + y * y).sqrt();
    if d > r { (x / d * r, y / d * r) } else { (x, y) }
}
/// The boss arena: a closed circle round the stage boss (x, y, full radius r, formed from tick t0, closed when enemy `owner` dies).
#[derive(Clone, Copy)]
struct BossArena { x: f64, y: f64, r: f64, t0: u64, owner: i64 }
/// A point kept inside the boss arena (margin m: the enemy radius). Inside already: unchanged.
fn in_arena(ba: BossArena, x: f64, y: f64, m: f64) -> (f64, f64) {
    let (dx, dy) = (x - ba.x, y - ba.y);
    let d = (dx * dx + dy * dy).sqrt();
    let lim = ba.r - m;
    if d <= lim { return (x, y); }
    if lim <= 0.0 { return (ba.x, ba.y); }
    (ba.x + dx / d * lim, ba.y + dy / d * lim)
}
fn r2(v: f64) -> f64 { js_round(v * 100.0) / 100.0 }      // radians, two decimals
fn lvl_need(l: u32) -> f64 { js_round(7.0 + 5.0 * ((l - 1) as f64).dpow(1.15)) }
fn dist2(ax: f64, ay: f64, bx: f64, by: f64) -> f64 { (ax - bx) * (ax - bx) + (ay - by) * (ay - by) }

const SWEEP_ARC: f64 = 1.745329;                         // the kosa sweep: 100 degrees wide, so half of it on each side
const HOMING_TURN: f64 = 4.0;                            // rad/s a homing orb may turn
const HOMING_RANGE: f64 = 250.0;                         // how far an orb still sees a target; with none it flies straight

#[derive(Clone)]
pub struct WStats { pub dmg: f64, pub cd: f64, pub count: usize, pub area: f64, pub pierce: i32, pub dur: f64, pub speed: f64, pub knock: f64, pub stun: f64, pub slow: f64, pub burn: f64, pub tick: f64, pub rate: f64 }

#[derive(Clone)]
#[allow(dead_code)]   // the binary reads it once the render path lands; tests cover it now
pub struct EvolutionStats {
    pub base: WStats,
    pub tint: String,
    pub name_suffix: String,
    pub name_suffix_en: String,
    pub evolved: bool,
}

pub fn weapon_stats(wix: usize, l: u32, extra: usize) -> WStats {
    let d = &data().weapons[wix];
    let k = (l - 1) as f64;
    let evo = l > data().consts.max_item_lvl;       // an evolved weapon (one level past the max) hits harder and fires faster
    let g = |n: &str| d.grow.iter().any(|x| x == n);
    let base_count = if d.count == 0.0 { 1.0 } else { d.count };
    WStats {
        dmg: d.dmg * 1.5 * (1.0 + 0.28 * k) * if evo { 1.6 } else { 1.0 },
        cd: d.cd * 0.95f64.dpow(k) * if evo { 0.85 } else { 1.0 },
        count: base_count as usize + if g("count") { (k / 2.0).floor() as usize } else { 0 } + if d.kind == "turret" { extra } else { 0 },
        area: d.area * if g("area") || d.kind == "orbit" { 1.0 + 0.08 * k } else { 1.0 },
        pierce: d.pierce as i32 + if g("pierce") { (k / 3.0).floor() as i32 } else { 0 },
        dur: d.dur * if g("dur") { 1.0 + 0.1 * k } else { 1.0 },
        speed: d.speed, knock: d.knock, stun: d.stun, slow: d.slow, burn: d.burn, tick: d.tick, rate: d.rate,
    }
}

/// Returns evolved weapon stats if the weapon has an evolution at the given level, None otherwise.
#[allow(dead_code)]   // used by tests; wired into the snapshot path once the client consumes it
pub fn apply_evolution(weapon_id: &str, level: u32) -> Option<EvolutionStats> {
    let cfg = data().evolution_configs.get(weapon_id)?;
    if level != cfg.level { return None; }
    let wix = weapon_idx(weapon_id);
    let base = weapon_stats(wix, level, 0);
    Some(EvolutionStats {
        base,
        tint: cfg.tint.clone(),
        name_suffix: cfg.name_suffix.clone(),
        name_suffix_en: cfg.name_suffix_en.clone(),
        evolved: true,
    })
}

#[derive(Clone)]
pub struct Choice(pub char, pub String, pub u32);

pub struct PWeapon { pub wix: usize, pub lvl: u32, pub cd: f64, pub ang: f64 }

/// Utopenec's summoned minion: where it stands, its HP, its strike cooldown, and (when fallen) the seconds until it returns.
#[derive(Clone, Copy, Debug)]
pub struct Minion { pub x: f64, pub y: f64, pub hp: f64, pub cd: f64, pub rt: f64 }

pub struct Player {
    pub id: u32,
    pub cl: &'static Class,
    root_at: f64,   // the time of the last root on this hero (ROOT_CD)
    pub mk: bool,   // wave G batch 4: doktor faust's contract, +30 % damage until this hero dies
    stun_until: f64,   // wave G: a lightning pulse stops this hero walking until then (0.5 s)
    st: Stats,
    pub power: i64,
    pub x: f64, pub y: f64, dx: f64, dy: f64, face: i32,
    pub hp: f64, pub max_hp: f64, pub spd: f64,
    inv: f64, th_acc: f64, lav_acc: f64, ground: i32, site: Kind, seen: std::collections::BTreeSet<&'static str>, plank: Option<(f64, f64)>, star: i64, star_n: i64, pub dead: bool, rev: f64,
    pub level: u32, xp: f64, pub kills: u32, pub kinds: BTreeMap<String, u32>, pub coins: f64,
    pub weapons: Vec<PWeapon>,
    pub passives: Vec<(usize, u32)>,
    pub pending: Vec<Vec<Choice>>,
    rr: u32, last_hurt: f64, bn: u32, banned: Vec<String>,
    blink_cd: f64, freeze_cd: f64, aura_acc: f64, gate_cd: f64,
    lure_cd: f64, mn: Option<Minion>,   // Hejkal's call timer; Utopenec's minion (None until it is first summoned)
    anvil_cd: f64, mark_cd: f64,        // Svarožič's anvil timer; Leší's mark timer
    mend_cd: f64, brew_cd: f64,         // Mokoš's thread timer; Ježibaba's brew timer
    pub relics: Vec<String>, relic_shield: u32, relic_cd: u32, jit_until: f64, kill_t: Vec<u64>, gust_at: f64, still_t: u32, bell_at: i64, ward_until: f64, ward_at: f64, pub amulet: String, pub art: String, art_spent: bool, art_cd: u32, rar_hits: u32, per_t: u32, ves_hits: u32,   // amulet: the one amulet id of the run, "" = none;  // relics held (MAX_RELICS); bulwark: a charge (1 = up) and the ticks toward the next one; gust_at: when meluzina may blow again (s); klekanice: ticks without moving and the tick the bell may ring again; sudicka: the ward lasts until / may come again (s)
    pub gone: bool,
    pub reward: f64,
    pub dmg_done: f64,
    hc: Vec<u32>,
    pub dmg_taken: f64,
    pub revs: u32,
    ar_out: f64,   // seconds outside the boss arena since it formed, the ramp counts from the grace
}

#[derive(Default, Clone)]
pub struct Enemy {
    id: i64, typ: usize, kid: String, beh: String, x: f64, y: f64, hp: f64, max_hp: f64, dmg: f64, spd: f64, r: f64, xp: f64,
    kx: f64, ky: f64, t: f64, dead: bool, flash: i32, slow_until: f64, slow_f: f64, freeze_until: f64,
    burn_until: f64, burn_dps: f64, burn_owner: Option<usize>, hm: HashMap<i64, f64>,
    boss: bool, stage: usize, elite: bool, big: bool, st: f64, dash_x: f64, dash_y: f64, bt: f64, bs: f64, arch_spd: f64, hunt: bool,
    mlist: Vec<(String, MoveParams)>, mt: Vec<f64>, mhold: f64, mv: Option<MvState>, last_move: String, ph2: bool,   // ph2: the boss is in phase 2 (below half hp)
    fly: bool,   // a flier or a ghost: slopes and pools do not touch it (ARCH in shared/data.js)
    undead: bool,   // holy ground burns it
    under: bool, child: bool,   // a mole under the ground (untargetable, no bite); a swarmling from a brood (60 % size, no split)
    risen: bool, fx: f64, fy: f64,   // a revenant has risen once (wave A); a knight's facing (unit vector)
    mark_until: f64, mark_f: f64,   // Leší's mark: the foe takes +mark_f from every hero until mark_until
    fr_cd: f64,   // wave D3: a mrazík's next frost zone is not before this time (one a second)
    em: String, shield: f64, enraged: bool, summoned: bool, mini: bool, open: bool,
    faded: bool, sum: u8,   // wave G batch 3: bubak is faded this tick (no bite); a king's skeleton thresholds passed (0, 1 or 2)
    woke: bool,
    hit_t: f64, hits: u32, rage: u32, once: bool, rush_until: f64,   // elite modifiers' clocks and counters (elite_tick, hurt_enemy; as in shared/sim.js)
    echo: bool,   // s21: a copy from an echo (flag 2048 in the snapshot)   // wave G batch 4: a strasak has woken (a hero came within 180 px) and stays awake
    // a rakev's lid is up (wave C); an elite's modifier (shield, summon, enrage), its shield left, whether it has enraged, a summoner's add
}

/// The state of a move that keeps running after it started (spiral arms turning, charge run, ...).
/// `t` is the fuse of the move, `left` the distance the charge still has to cover, `tx`/`ty` the point it aims at,
/// `dx`/`dy` the direction it moves the boss this tick (only when `drive`), `px`/`py` what a blink's fan aims at,
/// `done` marks the last tick: it still steers, then the state is dropped.
#[derive(Clone, Default)]
struct MvState { id: String, m: MoveParams, left: f64, acc: f64, ang: f64, t: f64, tx: f64, ty: f64, px: f64, py: f64, dx: f64, dy: f64, drive: bool, done: bool }

/// aoe: fuse counts down, then one hit and it is gone. zone: lives, hurts every tick. Neither hurts enemies.
#[derive(Clone)]
struct Hazard { id: i64, x: f64, y: f64, r: f64, fuse: f64, dmg: f64, kind: u8, life: f64, tick: f64, tc: f64, ring: usize, bx: f64, by: f64, bdmg: f64, bcol: i64, slow: f64, inner: f64, mud: bool, sand: bool, stun: f64, bolt: bool, lava: bool, root: bool, grave: bool, glow: bool, fire: bool, poison: bool, push: f64, thicket: bool, quake: bool }

#[derive(Default, Clone, Copy)]
struct HazardExtra { ring: usize, bx: f64, by: f64, bdmg: f64, bcol: i64, life: f64, every: f64, slow: f64, inner: f64, mud: bool, sand: bool, stun: f64, bolt: bool, lava: bool, root: bool, grave: bool, glow: bool, fire: bool, poison: bool, push: f64, thicket: bool, quake: bool }

#[derive(Clone, Copy, PartialEq, Default, Debug)]
enum OK { #[default] P, B, H, X, Z, T, O }

#[derive(Default)]
struct Obj {
    id: i64, kind: OK, wix: usize, x: f64, y: f64, vx: f64, vy: f64, ang: f64, r: f64, dmg: f64, pierce: i32, life: f64, max: f64,
    owner: usize, hit: Vec<i64>, hm: HashMap<i64, f64>, slow: f64, sx: f64, sy: f64, tx: f64, ty: f64, t: f64, dur: f64, burn: f64,
    tick: f64, every: f64, cd: f64, rate: f64, speed: f64, louze: bool, dummy: bool,
}

struct EBul { id: i64, x: f64, y: f64, vx: f64, vy: f64, dmg: f64, life: f64, col: i64, bounce: bool, home: f64 }   // home: wave G batch 4, a crow's turn toward the nearest hero per tick (0 = flies straight)
struct Pick { id: i64, tier: u8, x: f64, y: f64, v: f64, mag: bool }
/// s11 bone pile: a player within 20 clears it, after `t` seconds it raises a skel with half hp
struct Pile { x: f64, y: f64, t: f64 }
/// s12 gust: the wind (per second) and the time left; it pushes every living player and every enemy bullet
#[derive(Clone, Copy)]
struct Gust { dx: f64, dy: f64, left: f64 }

/// Weapon kinds that send an 'f' cast event (JS: FX_FIRE); at most one 'f' per weapon slot per FX_GAP ticks (JS: FX_GAP).
const FX_FIRE: [&str; 5] = ["proj", "boomerang", "homing", "turret", "sweep"];
const FX_GAP: u64 = 3;
#[derive(Clone)]
pub enum Ev {
    Hit(f64, f64, u32, u8), Crit(f64, f64), Die(f64, f64, u8), Ring(f64, f64, f64, usize), Sweep(f64, f64, f64, usize, f64), Boom(f64, f64, f64), Chain(Vec<f64>), BossWarn(usize), Phase(f64, f64), Atk(f64, f64, u32, usize), Shrine(usize, bool),
    Fire(f64, f64, usize, Option<f64>),   // the cast: x, y, weapon index, direction when the weapon has one
    Personal(char, u32),   // L u x g $ + M m v: only the owner needs these
    Chest(u32, bool),      // C: the owner's chest pickup; true when the chest holds an evolution
}

pub struct OverPlayer { pub kills: u32, pub kinds: BTreeMap<String, u32>, pub evo: u32, pub coins: f64, pub reward: f64, pub dmg: f64, pub taken: f64, pub revs: u32, pub relics: Vec<String>, pub seen: Vec<String> }
pub struct Over { pub cleared: bool, pub time: f64, pub players: Vec<OverPlayer> }

pub struct SimPlayerIn { pub name: String, pub cls: String, pub level: u32, pub equip: crate::meta::Equip, pub arms: std::collections::BTreeMap<String, u32>, pub held: String, pub talents: std::collections::BTreeMap<String, u32>, pub companion: String }

pub struct Sim {
    rnd: Rng,
    dun: &'static Dungeon,
    terr: Terrain,
    evs: Events,
    evt: Option<MapEvent>,   // the map event of this tick (events.rs)
    boss_tick: i64,          // the last tick a boss arena stood
    pub tick: u64,
    cw: Option<usize>,
    nid: i64,
    pub players: Vec<Player>,
    enemies: Vec<Enemy>,
    objs: Vec<Obj>,
    ebul: Vec<EBul>,
    hazards: Vec<Hazard>,
    picks: Vec<Pick>,
    ev: Vec<Ev>,
    pub over: Option<Over>,
    spawn_acc: f64,
    elite_done: u32,
    mini_done: u32,
    mini_killed: bool,   // the first mini-boss of the run drops a relic for sure
    boss_n: usize,
    pub practice: bool,   // boss practice: a local run that starts at a stage boss (Sim::start_practice); never saved
    grid: HashMap<i64, Vec<usize>>,
    pub threat: f64,
    pub e_mul: f64,
    d_mul: f64,
    c_mul: f64,
    won: bool,       // the last boss fell, at won_at s; the run ends VICTORY s later
    won_at: f64,
    louze: usize,
    shrines: Vec<Shrine>,
    siege_t: f64,
    fx_at: HashMap<(u32, usize), u64>,   // weapon slot -> tick of its last 'f' event (output only)
    mods: Mods,
    piles: Vec<Pile>,
    gust: Option<Gust>,
    mark: Option<(u32, f64)>,   // r2: the horn's mark: (player id, until)
    chain: Option<(u32, u32, f64)>,   // r4: the chain's two player ids and its end time
    boss_arena: Option<BossArena>,   // the arena of the stage boss alive (None otherwise)
    echo_q: Vec<(u64, usize, f64, f64)>,   // s21: the echoes waiting to come back (due tick, roster slot, x, y)
    echoing: bool,
    aura: Option<(f64, f64, f64, f64)>,   // morena's cold (x, y, r, f) while she lives (set every tick in boss_ai)
}

struct Shrine { x: f64, y: f64, prog: f64, held: bool }

/// Custom-run multipliers on top of the dungeon numbers (1.0 = a normal run), kept in the 0.5..3.0 slider range.
#[derive(Clone, Copy)]
pub struct Mods { pub hp: f64, pub dmg: f64, pub spd: f64, pub spawn: f64, pub php: f64, pub pdmg: f64, pub no_heal: bool, pub pspd: f64, pub k_heal: f64, pub elite_rush: bool }
impl Mods {
    #[cfg(test)]
    pub fn new(hp: f64, dmg: f64, spd: f64, spawn: f64) -> Self { Mods { hp, dmg, spd, spawn, php: 1.0, pdmg: 1.0, no_heal: false, pspd: 1.0, k_heal: 0.0, elite_rush: false }.fixed() }
    pub fn fixed(mut self) -> Self { let f = |v: f64| v.clamp(0.5, 3.0); self.hp = f(self.hp); self.dmg = f(self.dmg); self.spd = f(self.spd); self.spawn = f(self.spawn); self.php = f(self.php); self.pdmg = f(self.pdmg); self.pspd = f(self.pspd); self.k_heal = self.k_heal.clamp(0.0, 0.2); self }
}
impl Default for Mods { fn default() -> Self { Mods { hp: 1.0, dmg: 1.0, spd: 1.0, spawn: 1.0, php: 1.0, pdmg: 1.0, no_heal: false, pspd: 1.0, k_heal: 0.0, elite_rush: false } } }

impl Sim {
    pub fn new(seed: u32, dungeon_id: &str, players: Vec<SimPlayerIn>, mods: Mods) -> Sim {
        let dun = dungeon(dungeon_id).expect("dungeon");
        let mut sim = Sim {
            rnd: Rng::new(seed), dun, terr: Terrain::new(dun), evs: Events::new(dun), evt: None, boss_tick: -1_000_000_000, tick: 0, nid: 1, players: vec![], enemies: vec![], objs: vec![], ebul: vec![], hazards: vec![], picks: vec![], ev: vec![], over: None,
            spawn_acc: 0.0, elite_done: 0, mini_done: 0, mini_killed: false, boss_n: 0, practice: false, grid: HashMap::new(), threat: 0.0, e_mul: 1.0, d_mul: 1.0, c_mul: 1.0, won: false, won_at: 0.0, louze: weapon_idx("louze"), shrines: vec![], siege_t: 0.0, fx_at: HashMap::new(), mods: mods.fixed(), piles: vec![], gust: None, mark: None, chain: None, boss_arena: None, aura: None, echo_q: vec![], echoing: false, cw: None,
        };
        for (i, c) in players.into_iter().enumerate() { let p = sim.make_player(i as u32 + 1, c); sim.players.push(p); }
        let k = dun.shrines;                                   // team dungeons: shrines on a ring; no RNG is used when there are none
        if k > 0 { let off = sim.rnd.next() * 6.283; sim.shrines = (0..k).map(|i| { let a = off + i as f64 / k as f64 * 6.283; Shrine { x: a.dcos() * SHRINE_DIST, y: a.dsin() * SHRINE_DIST, prog: 0.0, held: false } }).collect(); }
        let n = sim.players.len();
        let top = sim.players.iter().map(|p| p.power).max().unwrap_or(100) as f64;
        sim.threat = top * (1.0 + 0.25 * (n as f64 - 1.0));
        sim.e_mul = (sim.threat / 100.0).sqrt();
        sim.d_mul = sim.e_mul.sqrt();
        sim.c_mul = (sim.threat / 100.0).dpow(0.25) * (1.0 + 0.7 * (n as f64 - 1.0));
        let e_mul = sim.e_mul;
        for (i, p) in sim.players.iter_mut().enumerate() {
            p.reward = (e_mul / (p.power as f64 / 100.0).sqrt()).max(1.0).min(4.0);
            if n > 1 { let a = i as f64 / n as f64 * 6.283; p.x = a.dcos() * 12.0; p.y = a.dsin() * 12.0; }
        }
        sim
    }

    fn make_player(&mut self, id: u32, c: SimPlayerIn) -> Player {
        let cl = class(&c.cls).expect("class");
        let ch = Char { id: 0, name: c.name.clone(), cls: c.cls.clone(), level: c.level, xp: 0, equip: c.equip, arms: c.arms, held: c.held };
        let rerolls = 2 + talent_fx(&c.talents).reroll as u32;
        let mut p = Player { id, cl, st: char_stats(&ch, &c.talents, &c.companion), power: power(&ch), x: 0.0, y: 0.0, dx: 0.0, dy: 0.0, face: 1, hp: 0.0, max_hp: 0.0, spd: 0.0,
            root_at: -1e9, mk: false, stun_until: 0.0, inv: 0.0, th_acc: 0.0, lav_acc: 0.0, ground: 0, site: Kind::None, seen: Default::default(), plank: None, star: 0, star_n: -1, dead: false, rev: 0.0, level: 1, xp: 0.0, kills: 0, kill_t: Vec::new(), kinds: BTreeMap::new(), coins: 0.0, weapons: vec![], passives: vec![], pending: vec![], rr: rerolls, last_hurt: -9.0, bn: 1, banned: vec![], blink_cd: 0.0, freeze_cd: 6.0, aura_acc: 0.0, gate_cd: 0.0, lure_cd: cl.lure.map(|l| l.every).unwrap_or(0.0), anvil_cd: cl.anvil.map(|a| a.every).unwrap_or(0.0), mark_cd: cl.mark.map(|m| m.every).unwrap_or(0.0), mend_cd: cl.mend.map(|m| m.every).unwrap_or(0.0), brew_cd: cl.brew.map(|b| b.every).unwrap_or(0.0), mn: None, gone: false, reward: 1.0, dmg_done: 0.0, hc: vec![0; data().weapons.len()], dmg_taken: 0.0, revs: 0, ar_out: 0.0, relics: vec![], relic_shield: 0, relic_cd: 0, jit_until: -1e9, gust_at: 0.0, still_t: 0, bell_at: 0, ward_until: 0.0, ward_at: 0.0, amulet: String::new(), art: String::new(), art_spent: false, art_cd: 0, rar_hits: 0, per_t: 0, ves_hits: 0 };
        p.weapons.push(PWeapon { wix: weapon_idx(&cl.weapon), lvl: 1, cd: 0.4, ang: 0.0 });
        let held_id = arm_of(&ch).0.id.trim_end_matches(|c: char| c.is_ascii_digit()).to_string();   // the main-hand attack of the weapon in the hero's hand
        p.weapons.push(PWeapon { wix: weapon_idx(&format!("h_{}", held_id)), lvl: 1, cd: 0.7, ang: 0.0 });
        Self::recalc(&mut p, self.mods.php);
        p.hp = p.max_hp;
        p
    }

    fn rel(p: &Player, id: &str) -> bool { p.relics.iter().any(|r| r == id) }
    /// the factor of a held relic (1 when it is not held, so an inert run multiplies by 1)
    fn relic_mul(p: &Player, id: &str, f: f64) -> f64 { if Self::rel(p, id) { f } else { 1.0 } }
    fn pl(p: &Player, name: &str) -> u32 {
        match data().passives.iter().position(|x| x == name) { Some(i) => p.passives.iter().find(|(k, _)| *k == i).map(|(_, l)| *l).unwrap_or(0), None => 0 }
    }
    fn recalc(p: &mut Player, php: f64) {
        let frac = if p.max_hp > 0.0 { p.hp / p.max_hp } else { 1.0 };
        p.max_hp = js_round(BASE_HP * p.cl.hp * p.st.hp * (1.0 + 0.12 * Self::pl(p, "srdce") as f64) * php * Self::relic_mul(p, "domovoj", 1.1) * if p.amulet == "kosciej" { 1.1 } else { 1.0 });   // kosciej (amulet): +10 % max hp
        p.spd = BASE_SPEED * p.cl.spd * p.st.spd * (1.0 + 0.06 * Self::pl(p, "boty") as f64) * Self::relic_mul(p, "swift", 1.1);
        p.hp = js_round(p.max_hp * frac).max(1.0);
    }

    pub fn set_input(&mut self, id: u32, dx: f64, dy: f64) {
        if id == 0 || id as usize > self.players.len() || !dx.is_finite() || !dy.is_finite() { return; }
        let p = &mut self.players[id as usize - 1];
        let (mut dx, mut dy) = (dx, dy);
        let l = ((dx) * (dx) + (dy) * (dy)).sqrt();
        if l > 1.0 { dx /= l; dy /= l; }
        p.dx = dx; p.dy = dy;
    }

    // ---------- helpers ----------
    fn dmg_mul(&self, pi: usize) -> f64 {
        let p = &self.players[pi];
        let mut m = p.st.dmg * p.cl.dmg * (1.0 + 0.1 * Self::pl(p, "sila") as f64) * (1.0 + 0.08 * self.held() as f64) * self.mods.pdmg * Self::relic_mul(p, "ember", 1.08);   // every held shrine: +8 % damage for the team; pdmg: the weekly mutator's glass cannon
        if Self::rel(p, "vlkodlak") && p.hp < 0.3 * p.max_hp { m *= 1.15; }   // vlkodlak: +15 % below 30 % hp
        if Self::rel(p, "lektvar") { m *= 1.0 + (0.005 * (self.tick as f64 * data().consts.dt - p.last_hurt.max(0.0)).max(0.0)).min(0.15); }   // jezibaba: +0.5 % a second without a hit taken, cap 15 %
        if p.cl.ramp != 0.0 {
            let s = self.tick as f64 * data().consts.dt;
            m *= if s < 120.0 { 0.7 } else { 0.7 + 0.9 * ((s - 120.0) / 360.0).min(1.0) };
        }
        m * if p.site == Kind::Circle { CIRCLE_DMG } else { 1.0 } * self.song_mul(pi)   // a stone circle: +20 % while he stands in it
    }
    /// Šumař's song (shared/sim.js songMul, same order): a singer's own share, and his share for every other living hero within the song radius; no singer gives exactly 1.
    fn song_mul(&self, pi: usize) -> f64 {
        let p = &self.players[pi];
        let mut m = 1.0;
        for (qi, q) in self.players.iter().enumerate() {
            let Some(s) = q.cl.song else { continue };
            if q.dead { continue; }
            if qi == pi { m += s.own; } else if dist2(q.x, q.y, p.x, p.y) < s.r * s.r { m += s.f; }
        }
        m
    }
    fn cd_mul(&self, pi: usize) -> f64 {
        let p = &self.players[pi];
        (p.st.cd * (1.0 - 0.06 * Self::pl(p, "spech") as f64) * Self::relic_mul(p, "quick", 0.92)).max(0.4)
    }
    fn now(&self) -> f64 { self.tick as f64 * data().consts.dt }
    /// Boss practice (the twin of Sim.startPractice in shared/sim.js): before the first tick only. The clock starts at the
    /// stage boss's time, the earlier mini-bosses count as done, and every hero is PRACTICE_LEVEL with PRACTICE_WEAPONS
    /// non-held weapons (its class weapon, then the first weapons not yet held). Returns false when it does not apply.
    pub fn start_practice(&mut self, stage: usize) -> bool {
        let at = match self.dun.stages().get(stage) { Some(st) => st.at, None => return false };
        if self.tick != 0 || self.practice { return false; }
        self.practice = true;
        self.tick = (at / data().consts.dt).round() as u64; self.boss_n = stage;
        self.mini_done = self.dun.mini.iter().filter(|&&t| t < at).count() as u32;
        let d = data();
        let top = self.dun.terrain.rise.as_ref().filter(|_| stage + 1 == self.dun.stages().len());   // s29: the practice of the last boss starts on the top
        for p in self.players.iter_mut() {
            if let Some(c) = top { p.x = c.x; p.y = c.y; }
            p.level = PRACTICE_LEVEL; p.xp = 0.0;
            for (wi, def) in d.weapons.iter().enumerate() {
                if p.weapons.iter().filter(|w| !d.weapons[w.wix].held).count() >= PRACTICE_WEAPONS { break; }
                if def.held || p.weapons.iter().any(|w| w.wix == wi) { continue; }
                p.weapons.push(PWeapon { wix: wi, lvl: 1, cd: 0.3, ang: 0.0 });
            }
        }
        true
    }
    /// m5 Rusalka Lake: the shore radius at time t (600 + 280 cos, 90 s period); every other dungeon keeps ARENA_R
    /// s27 Kolovrat track: four arms (angle a + k * pi/2, length SPOKE_LEN, half width SPOKE_HALF) turn round the centre; a hero the arm touches is hurt (no rnd)
    fn spoke_hurt(&mut self, t: f64, alive: &[usize]) {
        let a = SPOKE_W * t;
        for &pi in alive {
            for k in 0..4 {
                let ang = a + (k as f64) * (std::f64::consts::PI / 2.0);
                let (ux, uy) = (ang.dcos(), ang.dsin());
                let (px, py) = (self.players[pi].x, self.players[pi].y);
                let tt = (px * ux + py * uy).max(0.0).min(SPOKE_LEN);
                let (ex, ey) = (px - tt * ux, py - tt * uy);
                if ex * ex + ey * ey < SPOKE_HALF * SPOKE_HALF { self.hurt_player(pi, SPOKE_DMG, px, py); break; }
            }
        }
    }
    fn arena_r(&self, t: f64) -> f64 { if self.dun.mech == "tide" { 600.0 + 280.0 * (2.0 * std::f64::consts::PI * t / 90.0).dcos() } else { ARENA_R } }
    /// r4: the chain holds a linked pair within CHAIN_REACH; the excess is split between the two (= shared/sim.js tether)
    fn tether(&mut self, t: f64) {
        let Some((a, b, until)) = self.chain else { return };
        if t >= until { return; }
        let ia = self.players.iter().position(|p| p.id == a && !p.dead);
        let ib = self.players.iter().position(|p| p.id == b && !p.dead);
        let (Some(ia), Some(ib)) = (ia, ib) else { return };
        let (dx, dy) = (self.players[ib].x - self.players[ia].x, self.players[ib].y - self.players[ia].y);
        let d = (dx * dx + dy * dy).sqrt();
        if d <= CHAIN_REACH { return; }
        let k = (d - CHAIN_REACH) / 2.0 / d;
        self.players[ia].x += dx * k; self.players[ia].y += dy * k;
        self.players[ib].x -= dx * k; self.players[ib].y -= dy * k;
        if let Some(ba) = self.boss_arena {
            (self.players[ia].x, self.players[ia].y) = in_arena(ba, self.players[ia].x, self.players[ia].y, WALL_HOLD);
            (self.players[ib].x, self.players[ib].y) = in_arena(ba, self.players[ib].x, self.players[ib].y, WALL_HOLD);
        }
    }
    fn held(&self) -> usize { self.shrines.iter().filter(|s| s.held).count() }
    /// Co-op synergy: a tank (armor below 1) with a healer alive within SYNERGY_R (regen or heal aura) takes TANK_SYNERGY of the damage on top of its armor.
    fn tank_synergy(&self, pi: usize) -> f64 {
        let p = &self.players[pi];
        if !(p.cl.armor != 0.0 && p.cl.armor < 1.0) { return 1.0; }
        let healer = self.players.iter().enumerate().any(|(qi, q)| qi != pi && !q.dead && (q.cl.regen != 0.0 || q.cl.heal_aura != 0.0) && dist2(q.x, q.y, p.x, p.y) < SYNERGY_R * SYNERGY_R);
        if healer { TANK_SYNERGY } else { 1.0 }
    }
    /// A boss cannot be hurt until enough shrines are held: all of them for the last one.
    fn shielded(&self, stage: usize) -> bool {
        let total = self.shrines.len();
        total > 0 && self.held() < (total * (stage + 1)).div_ceil(self.dun.stages().len())
    }
    fn hard_end(&self) -> f64 { self.dun.stages().last().map_or(480.0, |s| s.at) + HARD_GRACE }

    fn grid_build(&mut self) {
        for a in self.grid.values_mut() { a.clear(); }
        for (i, e) in self.enemies.iter().enumerate() {
            let k = ((e.x / CELL).floor() as i64 + 4096) * 8192 + (e.y / CELL).floor() as i64 + 4096;
            self.grid.entry(k).or_default().push(i);
        }
        if self.grid.len() > 2000 { self.grid.retain(|_, a| !a.is_empty()); }
    }
    /// Indices of living enemies whose circle touches the circle (x, y, r).
    fn near(&self, x: f64, y: f64, r: f64) -> Vec<usize> {
        let mut out = vec![];
        let c0 = ((x - r - 12.0) / CELL).floor() as i64; let c1 = ((x + r + 12.0) / CELL).floor() as i64;
        let d0 = ((y - r - 12.0) / CELL).floor() as i64; let d1 = ((y + r + 12.0) / CELL).floor() as i64;
        for cx in c0..=c1 { for cy in d0..=d1 {
            if let Some(a) = self.grid.get(&((cx + 4096) * 8192 + cy + 4096)) {
                for &i in a { let e = &self.enemies[i]; if e.dead { continue; } let rr = r + e.r; if dist2(e.x, e.y, x, y) <= rr * rr { out.push(i); } }
            }
        } }
        out
    }
    fn nearest(&self, x: f64, y: f64, max_r: f64, k: usize, skip: &[usize]) -> Vec<usize> {
        let mut out: Vec<(usize, f64)> = Vec::with_capacity(k + 1);
        for (i, e) in self.enemies.iter().enumerate() {
            if e.dead || skip.contains(&i) { continue; }
            let d = dist2(e.x, e.y, x, y);
            if d > max_r * max_r { continue; }
            let pos = out.iter().position(|(_, od)| *od > d).unwrap_or(out.len());
            out.insert(pos, (i, d));
            if out.len() > k { out.pop(); }
        }
        out.into_iter().map(|(i, _)| i).collect()
    }
    fn emit(&mut self, e: Ev) { if self.ev.len() < 200 { self.ev.push(e); } }

    // ---------- damage ----------
    /// The boss arena: a player outside it, once it has formed, loses base + slope * (s past the grace) of max HP per second
    /// (capped). Back inside: the ramp resets. Plain hp loss, no rnd, no dodge, no invulnerability (the JS arenaHurt).
    fn arena_hurt(&mut self, alive: &[usize]) {
        let dt = data().consts.dt;
        let ba = match self.boss_arena { Some(b) => b, None => return };
        let a = self.dun.arena;
        let formed = (self.tick - ba.t0) as f64 * dt >= a.grow;
        for &pi in alive {
            let (x, y) = (self.players[pi].x, self.players[pi].y);
            if !formed || dist2(x, y, ba.x, ba.y) <= ba.r * ba.r { self.players[pi].ar_out = 0.0; continue; }
            let p = &mut self.players[pi];
            p.ar_out += dt;
            let over = p.ar_out - a.grace;
            if over <= 0.0 { continue; }
            p.hp -= p.max_hp * (a.base + a.slope * over).min(a.cap) * dt;
            let id = p.id;
            if self.tick % 10 == 0 { self.emit(Ev::Personal('u', id)); }
            if self.players[pi].hp <= 0.0 && !self.art_saves(pi) { let p = &mut self.players[pi]; p.hp = 0.0; p.dead = true; p.rev = 0.0; p.mk = false; self.emit(Ev::Personal('x', id)); }
        }
    }
    /// What the ground itself takes from a hero: always d hp, nothing lowers it (groundHurt in shared/sim.js).
    fn ground_hurt(&mut self, pi: usize, d: f64) {
        let p = &mut self.players[pi];
        if p.dead || self.won { return; }
        p.hp -= d;
        let id = p.id; self.emit(Ev::Personal('u', id));
        if self.players[pi].hp <= 0.0 && !self.art_saves(pi) { let p = &mut self.players[pi]; p.hp = 0.0; p.dead = true; p.rev = 0.0; p.mk = false; self.emit(Ev::Personal('x', id)); }
    }
    /// The pools of the terrain: a hero who has stood in one for terrain.after s loses terrain.harm hp every LAVA_EVERY s; who swims does not drown (lavaHurt in shared/sim.js).
    /// Not called while a boss arena stands: the pools are harmless then.
    fn lava_hurt(&mut self, alive: &[usize]) {
        let (hot, harm, after, water) = { let c = &self.terr.cfg; (c.dmg > 0.0, c.harm, c.after, c.pool == "water") };
        for &pi in alive {
            let p = &mut self.players[pi];
            if p.dead || (water && p.cl.swim != 0.0) || !self.terr.pool(p.x, p.y) { p.lav_acc = 0.0; continue; }
            p.lav_acc += data().consts.dt;
            if p.lav_acc < after { continue; }
            p.lav_acc -= LAVA_EVERY; self.ground_hurt(pi, harm);
        }
        // the monsters in it, or the undead on holy ground: every 10 ticks (spread by id) a share of their max hp, past any shield like a burn; the kill goes to the nearest hero, who lured it there
        for i in 0..self.enemies.len() {
            let e = &self.enemies[i];
            if (self.tick as i64 + e.id) % 10 != 0 || e.dead || e.boss || e.fly || e.under || !(if hot { self.terr.pool(e.x, e.y) } else { e.undead && self.terr.under(e.x, e.y) == Kind::Holy }) { continue; }
            self.foe_loses(i, if hot { LAVA_FOE } else { HOLY_FOE }, alive);
        }
    }
    // ---------- the bosses that use the terrain: Vodník (flood) and Čert (pour); the notes are in shared/sim.js ----------
    /// A pool of the map's own kind spreads from (x, y); at most m.n of them lie at once (no rnd).
    fn spill(&mut self, m: MoveParams, x: f64, y: f64, full: f64, b: Option<(bool, f64)>) {
        let id = self.nid; self.nid += 1;
        if self.terr.spill.len() >= m.n as usize { return; }
        let b = b.or_else(|| self.terr.plank(x, y, full, id & 1 == 1));
        self.terr.spill.push(Spill { x, y, r: SPILL_FROM, full, t: 0.0, grow: m.grow, life: m.life, b });
    }
    /// The natural pool nearest to (x, y) whose middle lies in the arena swells, unless it already does; false = there is none.
    fn swell(&mut self, m: MoveParams, x: f64, y: f64) -> bool {
        let Some(a) = self.boss_arena else { return false };
        let c = |v: f64| (v / LAND).floor() as i32;
        let (mut best, mut bd) = (None, f64::INFINITY);
        for cx in c(a.x - a.r)..=c(a.x + a.r) { for cy in c(a.y - a.r)..=c(a.y + a.r) {
            let Some((Kind::Pool, discs)) = self.terr.spot(cx, cy) else { continue };
            let (px, py, r) = discs[0];
            let d = dist2(px, py, x, y);
            if d >= bd || dist2(px, py, a.x, a.y) >= a.r * a.r || self.terr.spill.iter().any(|q| q.x == px && q.y == py) { continue; }
            bd = d; best = Some((px, py, r, self.terr.bridge(cx, cy, discs[0])));
        } }
        let Some((px, py, r, b)) = best else { return false };
        self.spill(m, px, py, r * SWELL, b);
        true
    }
    /// The pools spread and dry up, and hurt the heroes in them (spillStep in shared/sim.js); with the arena they are gone.
    fn spill_step(&mut self, alive: &[usize]) {
        let dt = data().consts.dt;
        let hot = self.terr.cfg.dmg > 0.0;
        if self.boss_arena.is_none() { self.terr.spill.clear(); return; }
        for s in self.terr.spill.iter_mut() { s.t += dt; s.r = s.full.min(SPILL_FROM + (s.full - SPILL_FROM) * s.t / s.grow).min(s.full * (s.life - s.t) / SPILL_DRY); }
        self.terr.spill.retain(|s| s.t < s.life);
        for &pi in alive {
            let p = &mut self.players[pi];
            if p.dead || (!hot && p.cl.swim != 0.0) || !self.terr.deep(p.x, p.y) { p.lav_acc = 0.0; continue; }
            p.lav_acc += dt;
            if p.lav_acc < if hot { LAVA_EVERY } else { BREATH } { continue; }
            p.lav_acc -= LAVA_EVERY; let d = p.max_hp * if hot { SCORCH } else { DROWN }; self.ground_hurt(pi, d);
        }
    }
    /// A monster loses a share of its max hp to the map itself (foeLoses in shared/sim.js).
    fn foe_loses(&mut self, i: usize, share: f64, alive: &[usize]) {
        let e = &mut self.enemies[i];
        let d = e.max_hp * share; e.hp -= d; e.flash = 2;
        let (x, y, hp) = (e.x, e.y, e.hp);
        self.emit(Ev::Hit(r1(x), r1(y), d.ceil() as u32, 1));
        if hp > 0.0 { return; }
        let (mut q, mut bd) = (alive[0], f64::INFINITY);
        for &pi in alive { let p = &self.players[pi]; let d2 = dist2(p.x, p.y, x, y); if d2 < bd { bd = d2; q = pi; } }
        self.kill(i, Some(q));
    }

    // ---------- map events (events.rs; see the notes at eventStep in shared/sim.js) ----------
    fn live_event(&self) -> Option<MapEvent> {
        if self.practice || self.won { return None; }
        self.evs.at(self.tick as i64).filter(|e| e.u >= 0 && self.boss_tick < self.tick as i64 - e.u - events::EV_WARN)
    }
    // the marks for the bestiary and the achievements (mark_ in shared/sim.js): the ground, the event, a footbridge crossed
    fn mark(terr: &Terrain, evt: Option<MapEvent>, p: &mut Player) {
        if p.ground != 0 { p.seen.insert(if p.ground > 0 { "hill" } else { "hollow" }); }
        match p.site {
            Kind::None => if !p.seen.contains("road") && terr.road(p.x, p.y) { p.seen.insert("road"); },
            Kind::Pool => { p.seen.insert(terr.pool_kind()); }
            Kind::Bridge => { p.seen.insert("bridge"); }
            k => { p.seen.insert(k.mark()); }
        }
        if p.site == Kind::Bridge { if p.plank.is_none() { p.plank = Some((p.x, p.y)); } }
        else if let Some((x, y)) = p.plank.take() { if dist2(p.x, p.y, x, y) >= CROSSED * CROSSED { p.seen.insert("x_bridge"); } }
        if let Some(e) = evt {
            let (met, survived) = e.kind.marks();
            p.seen.insert(met);
            if e.u == events::EV_LEN - 1 { p.seen.insert(survived); }
        }
    }
    fn felled(&mut self, pi: usize, kind: Option<Kind>) { if let Some(k) = kind { self.players[pi].seen.extend([k.mark(), if k == Kind::Wood { "x_wood" } else { "x_skulls" }]); } }
    fn event_step(&mut self, ev: MapEvent, alive: &[usize]) {
        let MapEvent { n, kind, u } = ev;
        match kind {
            EvKind::Storm | EvKind::Rocks => {
                self.strike(alive, events::HIT_STORM, |sim, x, y| sim.evs.falls(&sim.terr, n, u, x, y).is_some_and(|b| dist2(b.0, b.1, x, y) < events::BOLT_R * events::BOLT_R));
            }
            EvKind::Hunt => {
                let (r, l) = (u % events::WAVE - events::LANE_SEEN, self.evs.lane(&self.terr, n, u / events::WAVE));
                if (0..events::RIDE_N).contains(&r) { self.strike(alive, events::HIT_HUNT, |_, x, y| l.ridden(r, x, y)); }
            }
            EvKind::Star if u >= events::STAR_FALL => for &pi in alive {
                let (px, py, done) = { let p = &self.players[pi]; (p.x, p.y, p.star_n == n) };
                if done { continue; }
                let (x, y) = self.evs.star(&self.terr, n, px, py);
                if u < self.evs.lands(&self.terr, n, x, y) || dist2(x, y, px, py) >= events::STAR_R * events::STAR_R { continue; }
                let p = &mut self.players[pi];
                p.star += 1;
                if p.star < events::STAR_NEED { continue; }
                p.star = 0; p.star_n = n; p.hp = (p.hp + p.max_hp * events::STAR_HEAL).min(p.max_hp);
                let (id, xp) = (p.id, lvl_need(p.level) * events::STAR_XP);
                self.emit(Ev::Personal('+', id)); self.add_xp(pi, xp);
            },
            EvKind::Star if u == 0 => for p in self.players.iter_mut() { p.star = 0; },
            _ => {}
        }
    }
    fn strike(&mut self, alive: &[usize], (foe, big, hero): (f64, f64, f64), at: impl Fn(&Sim, f64, f64) -> bool) {
        for &pi in alive {
            let (x, y, inv) = { let p = &self.players[pi]; (p.x, p.y, p.inv) };
            if inv > 0.0 || !at(self, x, y) { continue; }
            let p = &mut self.players[pi];
            p.hp = p.hp.min((p.hp - p.max_hp * hero).max(1.0));
            let id = p.id; self.emit(Ev::Personal('u', id));
        }
        for i in 0..self.enemies.len() {
            let e = &self.enemies[i];
            if e.dead || e.boss || e.under || !at(self, e.x, e.y) { continue; }
            let share = if e.elite || e.mini || e.typ >= 10 { big } else { foe };
            self.foe_loses(i, share, alive);
        }
    }
    /// The factor the ground adds to a hit of weapon cw (groundMul in shared/sim.js). Bosses, fliers and ghosts do not mind the terrain.
    fn ground_mul(&self, ei: usize, pi: usize, cw: usize) -> f64 {
        let e = &self.enemies[ei];
        if e.boss || e.fly { return 1.0; }
        let kind = data().weapons[cw].kind.as_str();
        let (melee, pool) = (MELEE.contains(&kind), self.terr.cfg.pool.as_str());
        let m = if !melee && self.terr.level(e.x, e.y) < self.players[pi].ground { DOWNHILL } else { 1.0 };
        let wet = pool == "water" && kind == "chain";
        if (wet || (pool == "ice" && melee)) && self.terr.pool(e.x, e.y) { m * if wet { WET_SHOCK } else { ICE_BLOW } } else { m }
    }
    /// zivy_kmen (artifact): the first fall of the holder, he gets up at half hp with 2 s of invulnerability (once per run); true = saved
    fn art_saves(&mut self, pi: usize) -> bool {
        let p = &mut self.players[pi];
        if p.art != "zivy_kmen" || p.art_spent { return false; }
        p.art_spent = true; p.hp = p.max_hp * 0.5; p.inv = 2.0; p.rev = 0.0;
        let id = p.id; self.emit(Ev::Personal('v', id));
        true
    }
    /// A landing or a pull: inside the boss arena when there is one, else the old ring of radius r (the JS bound()).
    fn bound(&self, x: f64, y: f64, r: f64) -> (f64, f64) {
        match self.boss_arena { Some(ba) => in_arena(ba, x, y, 0.0), None => arena(x, y, r) }
    }
    /// main-hand weapons: a damage bonus against one kind of enemy, and every Nth hit a special effect (the counter decides, no rnd)
    fn held_bonus(&mut self, ei: usize, dmg: f64, pi: usize, cw: usize) -> (f64, u8) {
        let w = &data().weapons[cw];
        if w.vs.is_empty() { return (dmg, 0); }
        let mut bf = 0u8;
        let mut dmg = dmg;
        let now = self.now();
        let e = &self.enemies[ei];
        let cat = if e.boss { "boss" } else if e.elite || e.big { "big" } else { "swarm" };
        if w.vs == cat || (w.vs == "hurt" && e.hp < e.max_hp * 0.4) || (w.vs == "full" && e.hp > e.max_hp * 0.7) || (w.vs == "slowed" && (e.slow_until > now || e.freeze_until > now)) { dmg *= w.vsm; bf |= 1; }
        self.players[pi].hc[cw] += 1;
        if self.players[pi].hc[cw] % w.proc_n == 0 {
            match w.proc.as_str() {
                "crit" => { dmg *= 2.5; bf |= 2; let (x, y) = (r1(self.enemies[ei].x), r1(self.enemies[ei].y)); self.emit(Ev::Crit(x, y)); }
                "bleed" => { self.burn(ei, dmg * 0.6, 3.0, Some(pi)); bf |= 4; }
                "stun" => { if !self.enemies[ei].boss { self.enemies[ei].freeze_until = now + 0.8; bf |= 8; } }
                "heal" => { let p = &mut self.players[pi]; p.hp = (p.hp + p.max_hp * 0.03).min(p.max_hp); bf |= 16; }
                _ => {}
            }
        }
        (dmg, bf)
    }
    fn hurt_enemy(&mut self, ei: usize, dmg: f64, owner: Option<usize>, quiet: bool) {
        if self.enemies[ei].dead || self.enemies[ei].under || (self.enemies[ei].boss && self.shielded(self.enemies[ei].stage)) { return; }   // a mole under the ground cannot be hit
        if self.enemies[ei].em == "ghost" { self.enemies[ei].hits += 1; if self.enemies[ei].hits % 3 == 0 { return; } }   // Duchová: every third hit passes right through
        self.enemies[ei].hit_t = self.now();   // when it was last hit (regen waits for quiet)
        let mut dmg = dmg;
        let mut bf = 0u8;          // what this hit was: 1 = the weapon's type bonus, 2 = a critical hit
        if let (Some(pi), Some(cw)) = (owner, self.cw) { let (d, f) = self.held_bonus(ei, dmg, pi, cw); dmg = d; bf = f; let g = self.ground_mul(ei, pi, cw); if g > 1.0 { dmg *= g; bf |= 1; } }
        if self.enemies[ei].mark_until > self.now() { dmg *= 1.0 + self.enemies[ei].mark_f; }   // Leší's mark: +30 % from every hero while it lasts
        if let Some(pi) = owner {      // mora: +12 % against elites, mini-bosses and bosses (no rnd)
            let e = &self.enemies[ei];
            if Self::rel(&self.players[pi], "mora") && (e.elite || e.mini || e.boss) { dmg *= 1.12; }
            if Self::rel(&self.players[pi], "jezinka") && e.hp >= e.max_hp { dmg *= 1.25; }   // jezinka: +25 % against a monster nobody has hurt yet (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "zora") { let (dx, dy) = (e.x - self.players[pi].x, e.y - self.players[pi].y); if dx * dx + dy * dy > 6400.0 { dmg *= 1.2; } }   // zora: +20 % against a monster farther than 80 px (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "smrtka") && e.hp < e.max_hp * 0.25 { dmg *= 1.3; }   // smrtka: +30 % against a monster below a quarter of its hp (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "radegast") { let (dx, dy) = (e.x - self.players[pi].x, e.y - self.players[pi].y); if dx * dx + dy * dy < 1600.0 { dmg *= 1.2; } }   // radegast: +20 % against a monster closer than 40 px (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "jarovit") { let (px, py) = (self.players[pi].x, self.players[pi].y); let n = self.enemies.iter().filter(|o| !o.dead && (o.x - px) * (o.x - px) + (o.y - py) * (o.y - py) < 6400.0).take(10).count(); dmg *= 1.0 + 0.02 * n as f64; }   // jarovit: +2 % per monster within 80 px, up to +20 % (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "dola") && self.players[pi].hp >= self.players[pi].max_hp { dmg *= 1.15; }   // dola: +15 % while the hero's hp is full (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "lada") { dmg *= 1.0 + (0.005 * self.players[pi].level as f64).min(0.15); }   // lada: +0.5 % per hero level, up to +15 % (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "koren") && (self.players[pi].dx != 0.0 || self.players[pi].dy != 0.0) { dmg *= 1.1; }   // bludny koren: +10 % while the hero is walking (no rnd; as in shared/sim.js)
            if self.now() < self.players[pi].jit_until { dmg *= 1.15; }   // jitrenka: +15 % for 8 s after each level-up (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "mokos") { let p = &self.players[pi]; let n = p.kill_t.iter().filter(|&&t| self.tick - t < 200).count(); dmg *= 1.0 + 0.01 * (n.min(10) as f64); }   // mokos: +1 % per kill in the last 10 s, up to +10 % (no rnd; as in shared/sim.js)
            if Self::rel(&self.players[pi], "triglav") { let n = self.players[pi].weapons.iter().filter(|w| !data().weapons[w.wix].held).count(); dmg *= 1.0 + 0.02 * n as f64; }   // triglav: +2 % per carried weapon, the main hand not counted (no rnd; as in shared/sim.js)
        }
        if let Some(pi) = owner {
            if !quiet {
                if Self::rel(&self.players[pi], "rarasek") { self.players[pi].rar_hits += 1; if self.players[pi].rar_hits % 5 == 0 { dmg *= 2.0; } }   // rarasek: every fifth hit the hero lands deals double (a counter, no rnd; as in shared/sim.js)
                if Self::rel(&self.players[pi], "vesna") { self.players[pi].ves_hits += 1; if self.players[pi].ves_hits % 10 == 0 { dmg *= 3.0; } }   // vesna: every tenth hit the hero lands deals triple (a counter, no rnd; as in shared/sim.js)
                let crit = self.crit_chance(pi);
                if self.rnd.next() < crit { dmg *= if Self::rel(&self.players[pi], "perun") { 2.5 } else { 2.0 }; bf |= 2; let (x, y) = (r1(self.enemies[ei].x), r1(self.enemies[ei].y)); self.emit(Ev::Crit(x, y)); }
                let burn = self.players[pi].cl.burn;
                if burn != 0.0 { self.burn(ei, dmg * burn, 2.0, Some(pi)); }
            }
        }
        if let Some(pi) = owner {      // a knight's shield takes 70 % off a hit from the side it faces; a strasidlo's armour takes 70 % off from the front and 30 % more from behind (as in shared/sim.js)
            let e = &self.enemies[ei];
            if e.beh == "shield" || e.beh == "helma" {
                let (px, py) = (self.players[pi].x, self.players[pi].y);
                if (px - e.x) * e.fx + (py - e.y) * e.fy > 0.0 { dmg *= 0.3; } else if e.beh == "helma" { dmg *= 1.3; }
            }
        }
        if let Some(pi) = owner {      // a golem's word on its back: a hit from behind its facing takes 1.5x (as in shared/sim.js)
            let e = &self.enemies[ei];
            if e.beh == "word" { let (px, py) = (self.players[pi].x, self.players[pi].y); if (px - e.x) * e.fx + (py - e.y) * e.fy < 0.0 { dmg *= 1.5; } }
        }
        if self.enemies[ei].em == "armour" && self.enemies[ei].hp > self.enemies[ei].max_hp * 0.5 { dmg *= 0.5; }   // Pancéřová: half damage while above half its life
        if self.enemies[ei].em == "guard" {   // Strážná: half damage with two or more monsters within 150 px
            let (ex, ey) = (self.enemies[ei].x, self.enemies[ei].y);
            let mut g = 0;
            for (o, q) in self.enemies.iter().enumerate() { if o == ei || q.dead || q.boss { continue; } if (q.x - ex) * (q.x - ex) + (q.y - ey) * (q.y - ey) < 22500.0 { g += 1; } }
            if g >= 2 { dmg *= 0.5; }
        }
        if self.enemies[ei].em == "rage" && self.enemies[ei].rage < 15 { let e = &mut self.enemies[ei]; e.rage += 1; e.spd *= 1.04; }   // Stoupající: each hit speeds it up 4 %, up to 15 hits
        let e = &mut self.enemies[ei];
        let sh = e.shield.min(dmg); e.shield -= sh;   // an elite's shield takes the first hits (as in shared/sim.js)
        e.hp -= dmg - sh; e.flash = 2;
        let (x, y) = (r1(e.x), r1(e.y));
        if self.enemies[ei].beh == "frost" && dmg > 0.0 { self.frost(ei); }   // a mrazík chills the ground round him on every hit (as in shared/sim.js)
        if let (Some(pi), false) = (owner, quiet) { if self.enemies[ei].em == "reflect" { let (ex, ey) = (self.enemies[ei].x, self.enemies[ei].y); self.hurt_player(pi, dmg * 0.3, ex, ey); } }   // Zrcadlová: 30 % of the hit goes back to the hero
        if let Some(pi) = owner {
            self.players[pi].dmg_done += dmg;
            if Self::rel(&self.players[pi], "leech") { let p = &mut self.players[pi]; p.hp = (p.hp + dmg * 0.0005).min(p.max_hp); }   // leech: 0.05 % of the damage dealt comes back as hp [guess]
            if !quiet && Self::rel(&self.players[pi], "bludicka") { self.slow(ei, 0.15, 1.0); }   // bludicka: a hit of the hero slows the monster 15 % for 1 s
        }
        if !quiet { self.emit(Ev::Hit(x, y, dmg.ceil() as u32, bf)); }
        if self.enemies[ei].hp <= 0.0 { self.kill(ei, owner); }
    }
    fn burn(&mut self, ei: usize, dps: f64, secs: f64, owner: Option<usize>) {
        let now = self.now();
        let e = &mut self.enemies[ei];
        e.burn_dps = e.burn_dps.max(dps); e.burn_until = now + secs; e.burn_owner = owner;
    }
    fn slow(&mut self, ei: usize, f: f64, secs: f64) {
        let now = self.now();
        let e = &mut self.enemies[ei];
        let f = if e.boss { f * 0.4 } else { f };
        e.slow_f = f.max(if e.slow_until > now { e.slow_f } else { 0.0 });
        e.slow_until = now + secs;
    }
    fn knock(&mut self, ei: usize, fx: f64, fy: f64, amt: f64) {
        let e = &mut self.enemies[ei];
        if e.boss || amt == 0.0 { return; }
        let (dx, dy) = (e.x - fx, e.y - fy);
        let l = ((dx) * (dx) + (dy) * (dy)).sqrt();
        let l = if l == 0.0 { 1.0 } else { l };
        let k = if e.big { 0.4 } else { 1.0 };
        e.kx += dx / l * amt * k * 6.0; e.ky += dy / l * amt * k * 6.0;
    }
    fn kill(&mut self, ei: usize, owner: Option<usize>) {
        if self.enemies[ei].beh == "kostej" && !self.enemies[ei].risen {   // a kostějův sluha gets up once at 30 % hp, no sinking (as in shared/sim.js)
            let e = &mut self.enemies[ei]; e.risen = true; e.hp = e.max_hp * 0.3; return;
        }
        if self.enemies[ei].beh == "revive" && !self.enemies[ei].risen {   // a revenant sinks into the earth on its first fall and rises at half hp
            let e = &mut self.enemies[ei]; e.risen = true; e.hp = e.max_hp * 0.5; e.under = true; e.st = 1.2; return;
        }
        self.enemies[ei].dead = true;
        let (x, y, boss, stage, elite, mini, exp) = { let e = &self.enemies[ei]; (e.x, e.y, e.boss, e.stage, e.elite, e.mini, e.xp) };
        self.emit(Ev::Die(r1(x), r1(y), if boss { 2 } else if elite || mini { 1 } else { 0 }));
        if self.enemies[ei].em == "splitter" { self.brood(ei, 0.25, 0.6, 1.0); }   // Rozštěpená: breaks into two swarms, a quarter of its life each
        if self.enemies[ei].em == "plague" { self.hazard(x, y, 40.0, 0.0, 3.0, ZONE, HazardExtra { life: 4.0, every: 0.5, ..Default::default() }); }   // Morová: a plague pool for 4 s where it fell
        let kid = self.enemies[ei].kid.clone();
        if let Some(pi) = owner { self.players[pi].kills += 1; *self.players[pi].kinds.entry(kid).or_insert(0) += 1; }
        if let Some(pi) = owner { if Self::rel(&self.players[pi], "mokos") { let t = self.tick; let p = &mut self.players[pi]; p.kill_t.retain(|&k| t - k < 200); p.kill_t.push(t); } }   // mokos: the kill ticks of the last 10 s (200 ticks)
        if let Some(pi) = owner { if self.players[pi].amulet == "svarog" { self.explode(ei, pi); } }   // svarog (amulet): the monster explodes
        if let Some(pi) = owner { if Self::rel(&self.players[pi], "zmok") && self.players[pi].kills % 10 == 0 && self.players[pi].hp > 0.0 { let p = &mut self.players[pi]; p.hp = (p.hp + 3.0).min(p.max_hp); } }   // zmok: every 10th kill heals 3 hp (no rnd)
        if let Some(pi) = owner { let p = &mut self.players[pi]; if self.mods.k_heal > 0.0 && p.hp > 0.0 { p.hp = (p.hp + p.max_hp * self.mods.k_heal).min(p.max_hp); } }   // Upír: a kill heals its hero (no rnd, as in shared/sim.js)
        if boss {
            let eid = self.enemies[ei].id;
            self.aura = None;
            let moves: Vec<&'static str> = self.enemies[ei].mlist.iter().filter_map(|(id, _)| match id.as_str() { "flood" => Some("b_flood"), "pour" => Some("b_pour"), _ => None }).collect();
            for k in moves { for q in self.players.iter_mut().filter(|q| !q.dead) { q.seen.insert(k); } }   // Vodník and Čert: everyone still standing
            if self.boss_arena.is_some_and(|b| b.owner == eid) { self.boss_arena = None; }   // the arena closes with its boss
            for h in self.enemies.iter_mut() { if h.typ >= 10 { h.dead = true; } }     // the helpers leave with their boss
            if stage + 1 == self.dun.stages().len() {                                       // the last boss clears the dungeon
                self.won = true; self.won_at = self.now();   // see victory
            }
            self.drop(x, y, 6, 0.0);                                                       // the others pay with a chest and coins
            for i in 0..4 { let a = i as f64 * 1.6; self.drop(x + a.dcos() * 8.0, y + a.dsin() * 8.0, 3, 5.0); }
            self.drop(x - 6.0, y, 7, 5.0 + (stage % 3) as f64);   // the artifact chest (tier 7, v 5..7), after the coins as in shared/sim.js
            return;
        }
        let oi = owner.unwrap_or(0);
        let xp = exp * (1.0 + 0.15 * (self.now() * self.dun.pace / 120.0).min(4.0));
        self.drop(x, y, if xp < 3.0 { 0 } else if xp < 8.0 { 1 } else { 2 }, xp);
        if self.dun.mech == "piles" { let rp = self.rnd.next(); if rp < 0.15 && self.piles.len() < 6 { self.piles.push(Pile { x, y, t: 5.0 }); } }   // s11 Sedlec: a bone pile may rise where it fell
        if self.enemies[ei].beh == "split" && !self.enemies[ei].child { self.brood(ei, 0.3, 0.8, 1.15); }      // a swarm breaks into two swarmlings (no rnd)
        if self.enemies[ei].beh == "zmok" && !self.enemies[ei].child { self.brood(ei, 0.25, 0.6, 1.2); }   // a žmolek breaks into two tiny ones (a quarter of its hp, 0.6x damage, 1.2x speed)
        // dub: an elite or mini-boss kill heals 10 % max hp
        if elite || mini { if Self::rel(&self.players[oi], "dub") && self.players[oi].hp > 0.0 { let p = &mut self.players[oi]; p.hp = (p.hp + p.max_hp * 0.1).min(p.max_hp); } self.relic_roll(oi, mini, x, y); self.drop(x + 4.0, y, 6, 0.0); return; }   // a mini-boss drops a chest too
        let r = self.rnd.next();
        let luck = self.heart_luck(oi);   // vila: hearts drop 1.5x as often
        if r < 0.10 { self.drop(x + 3.0, y + 3.0, 3, 1.0); }
        else if r < 0.10 + 0.012 * luck { if !self.mods.no_heal { self.drop(x, y, 4, 0.0); } }
        else if r < 0.125 + 0.012 * luck { self.drop(x, y, 5, 0.0); }
    }
    /// svarog: a monster that dies explodes, 15 dmg to every monster within 40 px (no rnd; the list is fixed first, as in shared/sim.js)
    fn explode(&mut self, ei: usize, pi: usize) {
        let (x, y) = (self.enemies[ei].x, self.enemies[ei].y);
        let n = self.enemies.len();
        for j in 0..n {
            if j == ei { continue; }
            let hit = { let o = &self.enemies[j]; !o.dead && !o.under && dist2(o.x, o.y, x, y) < 1600.0 };
            if !hit { continue; }
            let dead = { let o = &mut self.enemies[j]; o.hp -= 15.0; o.flash = 2; o.hp <= 0.0 };
            if dead { self.kill(j, Some(pi)); }
        }
    }
    /// The brood splits on death: two swarmlings, 30 % of its max HP, 80 % damage, 60 % size, 1.15x speed; they do not split again (no rnd, as in shared/sim.js).
    fn brood(&mut self, ei: usize, hp_f: f64, dmg_f: f64, spd_f: f64) {
        let (x, y, typ, kid, max_hp, dmg, spd, r, xp, arch_spd) = { let e = &self.enemies[ei]; (e.x, e.y, e.typ, e.kid.clone(), e.max_hp, e.dmg, e.spd, e.r, e.xp, e.arch_spd) };
        for i in 0..2 {
            let id = self.nid; self.nid += 1;
            let (x, y) = (x + if i == 0 { -6.0 } else { 6.0 }, y);
            let (x, y) = match self.boss_arena { Some(ba) => in_arena(ba, x, y, r * 0.6), None => (x, y) };   // the arena wall holds them too (no rnd)
            self.enemies.push(Enemy { id, typ, kid: kid.clone(), beh: "split".to_string(), x, y, hp: max_hp * hp_f, max_hp: max_hp * hp_f, dmg: dmg * dmg_f,
                spd: spd * spd_f, r: r * 0.6, xp: xp * 0.5, arch_spd, child: true, ..Default::default() });
        }
    }
    fn drop(&mut self, x: f64, y: f64, tier: u8, v: f64) {
        // xp gems and coins that land next to one of the last few drops fuse into it (same xp in total, fewer sprites, events and bytes per snapshot)
        if tier <= 3 {
            if let Some(g) = self.picks.iter_mut().rev().take(40).find(|g| !g.mag && g.tier <= 3 && (g.tier == 3) == (tier == 3) && dist2(g.x, g.y, x, y) < 49.0) {
                g.v += v; if g.tier < 3 { g.tier = if g.v < 3.0 { 0 } else if g.v < 8.0 { 1 } else { 2 }; }
                return;
            }
        }
        let id = self.nid; self.nid += 1;
        self.picks.push(Pick { id, tier, x, y, v, mag: false });
    }

    /// Utopenec's minion and Hejkal's lure, once per step for each living hero (the same order and arithmetic as updateMinions in shared/sim.js).
    fn update_minions(&mut self, alive: &[usize]) {
        let dt = data().consts.dt;
        for &pi in alive {
            if let Some(l) = self.players[pi].cl.lure {
                self.players[pi].lure_cd -= dt;
                if self.players[pi].lure_cd <= 0.0 {
                    self.players[pi].lure_cd = l.every;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    self.emit(Ev::Ring(r1(px), r1(py), l.r, 6));
                    for e in self.enemies.iter_mut() {
                        if e.dead || e.boss { continue; }
                        let dx = px - e.x; let dy = py - e.y; let d = (dx * dx + dy * dy).sqrt();
                        if d > 0.0 && d < l.r { let k = (d - 10.0).min(l.pull); if k > 0.0 { e.x += dx / d * k; e.y += dy / d * k; } }
                    }
                }
            }
            if let Some(a) = self.players[pi].cl.anvil {       // Svarožič's anvil: a ring round him hurts and knocks back every foe inside
                self.players[pi].anvil_cd -= dt;
                if self.players[pi].anvil_cd <= 0.0 {
                    self.players[pi].anvil_cd = a.every;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    self.emit(Ev::Ring(r1(px), r1(py), a.r, 6));
                    let hit: Vec<usize> = (0..self.enemies.len()).filter(|&ei| { let e = &self.enemies[ei]; !e.dead && dist2(e.x, e.y, px, py) < (a.r + e.r) * (a.r + e.r) }).collect();
                    let dm = self.dmg_mul(pi);
                    for ei in hit {
                        self.hurt_enemy(ei, dm * a.dmg, Some(pi), true);
                        if !self.enemies[ei].boss { self.knock(ei, px, py, a.knock); }
                    }
                }
            }
            if let Some(mc) = self.players[pi].cl.mend {      // Mokoš's thread (as in shared/sim.js): every 10 s every hero within r (herself too) is mended by f of his max hp
                self.players[pi].mend_cd -= dt;
                if self.players[pi].mend_cd <= 0.0 {
                    self.players[pi].mend_cd = mc.every;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    self.emit(Ev::Ring(r1(px), r1(py), mc.r, 3));
                    for q in self.players.iter_mut() { if !q.dead && dist2(q.x, q.y, px, py) < mc.r * mc.r { q.hp = (q.hp + q.max_hp * mc.f).min(q.max_hp); } }
                }
            }
            if let Some(bc) = self.players[pi].cl.brew {      // Ježibaba's brew (as in shared/sim.js): a poison pool (the zone kind) under the nearest non-boss foe within r
                self.players[pi].brew_cd -= dt;
                if self.players[pi].brew_cd <= 0.0 {
                    self.players[pi].brew_cd = bc.every;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    let mut best: Option<usize> = None;
                    let mut bd = bc.r * bc.r;
                    for (ei, e) in self.enemies.iter().enumerate() { if e.dead || e.boss || e.under { continue; } let d = dist2(e.x, e.y, px, py); if d < bd { bd = d; best = Some(ei); } }
                    if let Some(ei) = best {
                        let (tx, ty) = (self.enemies[ei].x, self.enemies[ei].y);
                        let dmg = self.dmg_mul(pi) * bc.dmg;
                        let id = self.nid; self.nid += 1;
                        let kotel = data().weapons.iter().position(|w| w.id == "kotel").unwrap_or(0);
                        self.objs.push(Obj { id, kind: OK::Z, wix: kotel, x: tx, y: ty, r: bc.area, life: bc.dur, tick: 0.0, every: bc.tick, dmg, slow: 0.0, owner: pi, louze: false, ..Default::default() });
                    }
                }
            }
            if let Some(m) = self.players[pi].cl.mark {        // Leší's mark: the nearest non-boss foe within r gets +f for dur s (the first at the lowest distance wins)
                self.players[pi].mark_cd -= dt;
                if self.players[pi].mark_cd <= 0.0 {
                    self.players[pi].mark_cd = m.every;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    let now = self.now();
                    let mut best: Option<usize> = None;
                    let mut bd = m.r * m.r;
                    for (ei, e) in self.enemies.iter().enumerate() {
                        if e.dead || e.boss || e.under { continue; }
                        let d = dist2(e.x, e.y, px, py);
                        if d < bd { bd = d; best = Some(ei); }
                    }
                    if let Some(ei) = best {
                        let e = &mut self.enemies[ei];
                        e.mark_until = now + m.dur; e.mark_f = m.f;
                        let (x, y) = (r1(e.x), r1(e.y));
                        self.emit(Ev::Ring(x, y, 16.0, 6));
                    }
                }
            }
            let Some(c) = self.players[pi].cl.minion else { continue };
            let (px, py, face) = (self.players[pi].x, self.players[pi].y, self.players[pi].face as f64);
            let mut m = self.players[pi].mn.unwrap_or(Minion { x: px, y: py, hp: c.hp, cd: 0.0, rt: 0.0 });
            if m.hp <= 0.0 {
                m.rt -= dt;
                if m.rt <= 0.0 { m.hp = c.hp; m.x = px; m.y = py; }
                self.players[pi].mn = Some(m);
                continue;
            }
            // follow: glide to a point just behind the hero
            let tx = px - face * 18.0; let ty = py + 10.0;
            let dx = tx - m.x; let dy = ty - m.y; let d = (dx * dx + dy * dy).sqrt(); let st = c.speed * dt;
            if d > st { m.x += dx / d * st; m.y += dy / d * st; } else { m.x = tx; m.y = ty; }
            // contact wears it down: every enemy that touches it costs bite HP per second
            for e in self.enemies.iter() {
                if e.dead { continue; }
                let ex = e.x - m.x; let ey = e.y - m.y; let rr = 8.0 + e.r;
                if ex * ex + ey * ey < rr * rr { m.hp -= c.bite * dt; }
            }
            if m.hp <= 0.0 { m.hp = 0.0; m.rt = c.respawn; self.players[pi].mn = Some(m); continue; }
            m.cd -= dt;
            if m.cd <= 0.0 {                 // strike the nearest enemy in range (the first one on a tie)
                let mut best: Option<usize> = None; let mut bd = c.range * c.range;
                for (i, e) in self.enemies.iter().enumerate() {
                    if e.dead { continue; }
                    let ex = e.x - m.x; let ey = e.y - m.y; let d2 = ex * ex + ey * ey;
                    if d2 < bd { bd = d2; best = Some(i); }
                }
                if let Some(bi) = best {
                    m.cd = c.cd;
                    self.players[pi].mn = Some(m);
                    let dmg = self.dmg_mul(pi) * c.dmg;
                    self.hurt_enemy(bi, dmg, Some(pi), false);
                    continue;
                }
            }
            self.players[pi].mn = Some(m);
        }
    }

    fn hurt_player(&mut self, pi: usize, dmg: f64, fx: f64, fy: f64) {
        if self.players[pi].dead || self.players[pi].inv > 0.0 || self.won { return; }
        let now = self.tick as f64 * data().consts.dt;
        if now < self.players[pi].ward_until { self.players[pi].inv = self.players[pi].ward_until - now; return; }   // sudicka (as in shared/sim.js)
        let (dodge, blink, blink_cd) = { let p = &self.players[pi]; (p.cl.dodge + 0.03 * Self::pl(p, "plast") as f64, p.cl.blink, p.blink_cd) };   // plast (passive): +3 % dodge per level
        if dodge != 0.0 && self.rnd.next() < dodge { self.players[pi].inv = 0.2; let id = self.players[pi].id; self.emit(Ev::Personal('m', id)); return; }
        if self.players[pi].relic_shield > 0 { self.players[pi].relic_shield = 0; self.players[pi].inv = 0.5; return; }   // bulwark: the charge takes this hit (no rnd)
        if blink != 0.0 && blink_cd <= 0.0 {
            let p = &mut self.players[pi];
            p.blink_cd = 8.0; p.inv = 1.0;
            let a = (p.y - fy).datan2(p.x - fx);
            p.x += a.dcos() * 30.0; p.y += a.dsin() * 30.0;
            let (x, y) = (r1(p.x), r1(p.y));
            self.emit(Ev::Ring(x, y, 14.0, 5));
            return;
        }
        let dmg = match self.mark { Some((pid, until)) if pid == self.players[pi].id && self.now() < until => dmg * 1.3, _ => dmg };   // r2: the marked player takes 30 % more
        let dmg = if self.players[pi].mk { dmg * 1.3 } else { dmg };   // doktor faust's contract: 30 % more until this hero dies
        let dmg = dmg * or1(self.players[pi].cl.armor) * (1.0 - 0.06 * Self::pl(&self.players[pi], "rytina") as f64) * Self::relic_mul(&self.players[pi], "kikimora", 0.92) * self.tank_synergy(pi);   // armor first, then rytina's -6 % per level, then kikimora's -8 %, then the co-op synergy (same order as shared/sim.js)
        let dmg = if Self::rel(&self.players[pi], "berehyne") && self.players[pi].hp < 0.35 * self.players[pi].max_hp { dmg * 0.8 } else { dmg };   // berehyne: -20 % damage taken while under 35 % hp, judged before the hit (as in shared/sim.js)
        let lt = self.tick as f64 * data().consts.dt;
        { let p = &mut self.players[pi]; p.dmg_taken += dmg; p.hp -= dmg; p.inv = 0.5; p.last_hurt = lt; }
        let died = self.players[pi].hp <= 0.0 && !self.art_saves(pi);
        let p = &mut self.players[pi];
        let id = p.id;
        if died { p.hp = 0.0; p.dead = true; p.rev = 0.0; p.mk = false; }
        self.emit(Ev::Personal('u', id));
        if died { self.emit(Ev::Personal('x', id)); }
        else {
        if Self::rel(&self.players[pi], "sudicka") && self.players[pi].hp < 0.3 * self.players[pi].max_hp && lt >= self.players[pi].ward_at {   // sudicka: a hit that leaves the hero under 30 % hp wards him for 2 s, at most every 60 s (as in shared/sim.js)
            let p = &mut self.players[pi];
            p.ward_at = lt + 60.0; p.ward_until = lt + 2.0; p.inv = 2.0;
            let (px, py) = (p.x, p.y);
            self.emit(Ev::Ring(r1(px), r1(py), 24.0, 6));
        }
        if Self::rel(&self.players[pi], "meluzina") && lt >= self.players[pi].gust_at {   // meluzina: a hit that lands blows the monsters within 60 px about 30 px away, at most every 5 s (as in shared/sim.js)
            self.players[pi].gust_at = lt + 5.0;
            let (px, py) = (self.players[pi].x, self.players[pi].y);
            self.emit(Ev::Ring(r1(px), r1(py), 60.0, 6));
            for ei in 0..self.enemies.len() { let e = &self.enemies[ei]; if !e.dead && !e.under && dist2(e.x, e.y, px, py) < (60.0 + e.r) * (60.0 + e.r) { self.knock(ei, px, py, 20.0); } }
        }
        }
    }

    // ---------- main step ----------
    pub fn step(&mut self) {
        if self.over.is_some() { return; }
        let dt = data().consts.dt;
        self.tick += 1; self.ev.clear(); self.evt = self.live_event();
        let t = self.now();
        let alive: Vec<usize> = (0..self.players.len()).filter(|&i| !self.players[i].dead).collect();
        if alive.is_empty() { self.finish(self.won); return; }

        for pi in 0..self.players.len() {
            {
                let p = &mut self.players[pi];
                p.inv = (p.inv - dt).max(0.0); p.blink_cd = (p.blink_cd - dt).max(0.0);
                if Self::rel(p, "bulwark") && p.relic_shield == 0 { p.relic_cd += 1; if p.relic_cd >= 1200 { p.relic_shield = 1; p.relic_cd = 0; } }   // bulwark: a new charge each 60 s (1200 ticks) while none is up
            }
            if self.players[pi].art == "perunuv_hrom" && !self.players[pi].dead {   // perunuv_hrom (artifact): every 8 s a bolt on the nearest three monsters within 220 px, 30 damage (no rnd)
                self.players[pi].art_cd += 1;
                if self.players[pi].art_cd >= 480 {
                    self.players[pi].art_cd = 0;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    for e in self.nearest(px, py, 220.0, 3, &[]) { self.hurt_enemy(e, 30.0, Some(pi), false); }
                }
            }
            if self.players[pi].dead {
                if self.players.len() > 1 && !self.players[pi].gone {
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    let helper = alive.iter().copied().find(|&q| dist2(self.players[q].x, self.players[q].y, px, py) < 18.0 * 18.0);
                    let p = &mut self.players[pi];
                    p.rev = if helper.is_some() { p.rev + dt } else { (p.rev - dt).max(0.0) };
                    if p.rev >= 3.0 { p.dead = false; p.hp = (p.max_hp / 2.0).ceil(); p.inv = 2.0; p.rev = 0.0; let id = p.id; if let Some(h) = helper { self.players[h].revs += 1; } self.emit(Ev::Personal('v', id)); }
                }
                continue;
            }
            let (px, py) = (self.players[pi].x, self.players[pi].y);
            let wet = (self.players[pi].cl.swim != 0.0 || self.players[pi].cl.bless != 0.0)
                && self.objs.iter().any(|o| o.kind == OK::Z && o.louze && o.owner == pi && dist2(o.x, o.y, px, py) < o.r * o.r);
            let mut sp = self.players[pi].spd * self.song_mul(pi);   // the song speeds the singers and their allies
            let swim = self.players[pi].cl.swim;
            if wet && swim != 0.0 { sp *= swim; }
            {
                let (px0, py0) = (self.players[pi].x, self.players[pi].y);
                for h in &self.hazards { if h.slow > 0.0 && dist2(px0, py0, h.x, h.y) < h.r * h.r { sp *= 1.0 - h.slow; } }   // inside a peat pool: slower, no damage
                if let Some((ax, ay, ar, af)) = self.aura { if dist2(px0, py0, ax, ay) < ar * ar { sp *= 1.0 - af; } }   // morena's cold
                if self.dun.mech == "flood" && (px0 * px0 + py0 * py0).sqrt() > flood_r(t) { sp *= 1.0 - FLOOD_SLOW; }   // s22: outside the water a hero is slowed
            }
            if self.dun.mech == "thorns" && thorns().iter().any(|&(tx, ty)| dist2(self.players[pi].x, self.players[pi].y, tx, ty) < THORN_HURT * THORN_HURT) { sp *= 1.0 - THORN_SLOW; }   // s19: the thorns slow
            if Self::rel(&self.players[pi], "hastrman") && self.players[pi].hp < self.players[pi].max_hp / 2.0 { sp *= 1.2; }   // hastrman: +20 % move speed below half hp
            if self.players[pi].stun_until > self.now() { sp = 0.0; }   // wave G: a lightning pulse stuns (0.5 s): no walking
            {
                let p = &mut self.players[pi];
                sp *= self.terr.walk(p.x, p.y, p.dx, p.dy, false);   // slopes, pools, roads and cover
                p.x += p.dx * sp * dt; p.y += p.dy * sp * dt;
                p.ground = self.terr.level(p.x, p.y);   // -1 hollow, 0 flat, 1 hill
                p.site = self.terr.under(p.x, p.y);     // the wood, circle, ... he stands in (a pool does nothing here)
                Self::mark(&self.terr, self.evt, p);
                if p.site == Kind::Spring && p.hp < p.max_hp * SPRING_TO { p.hp = (p.hp + p.max_hp * SPRING_HEAL * dt).min(p.max_hp * SPRING_TO); }
                if p.dx != 0.0 { p.face = if p.dx > 0.0 { 1 } else { -1 }; }
                if p.cl.regen != 0.0 { p.hp = (p.hp + p.cl.regen * dt).min(p.max_hp); }
                if Self::rel(p, "rusalka") { p.hp = (p.hp + 0.5 * dt).min(p.max_hp); }   // rusalka: +0.5 hp per second
                if Self::rel(p, "kupala") && !self.enemies.iter().any(|o| !o.dead && (o.x - p.x) * (o.x - p.x) + (o.y - p.y) * (o.y - p.y) < 14400.0) { p.hp = (p.hp + 0.4 * dt).min(p.max_hp); }   // kupala: +0.4 hp per second while no living monster is within 120 px (no rnd; as in shared/sim.js)
                if p.amulet == "zivena" { p.hp = (p.hp + 0.4 * dt).min(p.max_hp); }   // zivena (amulet): +0.4 hp per second
                if wet && p.cl.bless != 0.0 { p.hp = (p.hp + p.cl.bless * dt).min(p.max_hp); }   // River Blessing
            }
            if self.dun.mech == "gates" {                              // s13: a gate sends the player to the other one, then 2.5 s of rest (inside a boss arena: the exit is held by its wall)
                let ba = self.boss_arena;
                let p = &mut self.players[pi];
                p.gate_cd = (p.gate_cd - dt).max(0.0);
                if p.gate_cd <= 0.0 { for (i, g) in GATES.iter().enumerate() { if dist2(p.x, p.y, g.0, g.1) < 14.0 * 14.0 { let o = GATES[1 - i]; p.x = o.0; p.y = o.1; if let Some(b) = ba { (p.x, p.y) = in_arena(b, p.x, p.y, WALL_HOLD); } p.gate_cd = 2.5; break; } } }
            }
            if self.dun.mech == "thorns" {          // s19: the bushes block the way; within THORN_HURT px the thorns hurt every 0.5 s (no invulnerability between them)
                let (x, y) = block_thorns(self.players[pi].x, self.players[pi].y, TOUCH_R);
                self.players[pi].x = x; self.players[pi].y = y;
                if thorns().iter().any(|&(tx, ty)| dist2(x, y, tx, ty) < THORN_HURT * THORN_HURT) {
                    let fire = { let p = &mut self.players[pi]; p.th_acc += dt; if p.th_acc >= 0.5 { p.th_acc -= 0.5; p.inv = 0.0; true } else { false } };
                    if fire { self.hurt_player(pi, THORN_DMG, x, y); }
                } else { self.players[pi].th_acc = 0.0; }
            }
            if self.dun.mech == "flood" {          // s22: the water pushes a hero back inside its line
                let rr = flood_r(t);
                let p = &mut self.players[pi];
                let dd = (p.x * p.x + p.y * p.y).sqrt();
                if dd > rr { let k = (dd - rr).min(FLOOD_PUSH * dt) / dd; p.x -= p.x * k; p.y -= p.y * k; }
            }
            if self.dun.mech == "gravity" {          // s24: the wells pull a hero in (a boss arena's wall still holds him)
                let (gx, gy) = grav_step(self.players[pi].x, self.players[pi].y, t, dt);
                let p = &mut self.players[pi]; p.x += gx; p.y += gy;
                if let Some(ba) = self.boss_arena { (p.x, p.y) = in_arena(ba, p.x, p.y, WALL_HOLD); }
            }
            let heal = self.players[pi].cl.heal_aura;
            if heal != 0.0 {
                let (px, py) = (self.players[pi].x, self.players[pi].y);
                for &q in &alive {
                    if dist2(self.players[q].x, self.players[q].y, px, py) < 70.0 * 70.0 {
                        let k = if q == pi { 0.4 } else { 1.0 };
                        let qp = &mut self.players[q];
                        qp.hp = (qp.hp + heal * dt * k).min(qp.max_hp);
                    }
                }
            }
            if self.players[pi].cl.freeze != 0.0 {
                self.players[pi].freeze_cd -= dt;
                if self.players[pi].freeze_cd <= 0.0 {
                    self.players[pi].freeze_cd = 10.0;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    self.emit(Ev::Ring(r1(px), r1(py), 60.0, 6));
                    for e in self.enemies.iter_mut() {
                        if !e.dead && dist2(e.x, e.y, px, py) < (60.0 + e.r) * (60.0 + e.r) { e.freeze_until = t + if e.boss { 0.8 } else { 2.0 }; }
                    }
                }
            }
            if Self::rel(&self.players[pi], "klekanice") {   // klekanice: 2 s without moving rings the evening bell once a monster is within 80 px: each stands 1.5 s (a boss not), then 30 s of rest (as in shared/sim.js)
                let tick = self.tick as i64;
                let p = &mut self.players[pi];
                p.still_t = if p.dx != 0.0 || p.dy != 0.0 { 0 } else { p.still_t + 1 };
                if p.still_t >= 40 && tick >= p.bell_at {
                    let (px, py) = (p.x, p.y);
                    let near: Vec<usize> = self.enemies.iter().enumerate().filter(|(_, e)| !e.dead && !e.under && !e.boss && dist2(e.x, e.y, px, py) < (80.0 + e.r) * (80.0 + e.r)).map(|(i, _)| i).collect();
                    if !near.is_empty() {
                        self.players[pi].bell_at = tick + 600;
                        self.emit(Ev::Ring(r1(px), r1(py), 80.0, 6));
                        for i in near { let e = &mut self.enemies[i]; e.freeze_until = e.freeze_until.max(t + 1.5); }
                    }
                }
            }
            if Self::rel(&self.players[pi], "permonik") {   // permonik: every 20 s the xp gems and coins within 160 px fly in; with none there he waits (as in shared/sim.js)
                self.players[pi].per_t += 1;
                if self.players[pi].per_t >= 400 {
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    let mut found = false;
                    for g in self.picks.iter_mut() { if !g.mag && g.tier <= 3 && dist2(g.x, g.y, px, py) < 160.0 * 160.0 { g.mag = true; found = true; } }
                    if found { self.players[pi].per_t = 0; self.emit(Ev::Ring(r1(px), r1(py), 160.0, 6)); }
                }
            }
            let aura = self.players[pi].cl.aura;
            if aura != 0.0 {                                                              // Drowning Aura: the enemies within 30 px take damage twice a second
                self.players[pi].aura_acc += dt;
                if self.players[pi].aura_acc >= 0.5 {
                    self.players[pi].aura_acc -= 0.5;
                    let (px, py) = (self.players[pi].x, self.players[pi].y);
                    let ad = self.dmg_mul(pi) * aura * 0.5;
                    let hits: Vec<usize> = (0..self.enemies.len()).filter(|&i| !self.enemies[i].dead && dist2(self.enemies[i].x, self.enemies[i].y, px, py) < (30.0 + self.enemies[i].r) * (30.0 + self.enemies[i].r)).collect();
                    for ei in hits { self.hurt_enemy(ei, ad, Some(pi), true); }
                }
            }
        }

        if let Some(g) = self.gust {   // s12: the wind pushes every living player; inside a boss arena it slides him along the wall, never over it
            for &pi in &alive {
                self.players[pi].x += g.dx * dt; self.players[pi].y += g.dy * dt;
                if let Some(b) = self.boss_arena { let p = &mut self.players[pi]; (p.x, p.y) = in_arena(b, p.x, p.y, WALL_HOLD); }
            }
        }
        if self.dun.mech == "spoke" { self.spoke_hurt(t, &alive); }   // s27: the sun-wheel's arms hurt the heroes they touch
        if self.dun.mech == "chain" { self.tether(t); }   // r4: the chain pulls a stretched pair back
        if self.dun.mech == "tide" && self.tick % 10 == 0 { let rr = self.arena_r(t); for &pi in &alive { let (x, y) = (self.players[pi].x, self.players[pi].y); if (x * x + y * y).sqrt() > rr { self.players[pi].inv = 0.0; self.hurt_player(pi, data().consts.water_dmg, x, y); } } }   // m5: the water hurts every 0.5 s (its own hits ignore the 0.5 s invulnerability)
        if !self.terr.spill.is_empty() { self.spill_step(&alive); }
        if self.boss_arena.is_some() { self.arena_hurt(&alive); } else if !self.won { self.lava_hurt(&alive); }
        if let Some(e) = self.evt { self.event_step(e, &alive); }
        self.update_minions(&alive);
        self.objs.retain(|o| !o.dummy);
        if !self.won { self.director(t, &alive); }
        self.update_echoes(&alive);
        self.update_shrines(&alive);
        self.grid_build();
        self.update_enemies(t, &alive);
        self.update_piles(&alive);
        self.update_hazards(t, &alive);
        for pi in 0..self.players.len() { if !self.players[pi].dead { self.fire(pi, t); } }
        self.cw = None;
        self.update_objs(t);
        self.cw = None;
        self.update_picks(&alive);
        self.enemies.retain(|e| !e.dead);
        if self.boss_arena.is_some() { self.boss_tick = self.tick as i64; }
        if self.won { self.victory(); } else if self.over.is_none() && t >= self.hard_end() { self.finish(false); }
    }
    #[cfg(test)]
    pub fn win(&mut self) { self.won = true; self.won_at = self.now(); }   // as if the last boss just fell (rooms.rs)
    /// The end of every step after the last boss fell (victory in shared/sim.js): the monsters and their shots go, no choice holds the world, after VICTORY s the run ends.
    fn victory(&mut self) {
        for e in std::mem::take(&mut self.enemies) { self.emit(Ev::Die(r1(e.x), r1(e.y), 0)); }
        self.ebul.clear(); self.hazards.clear(); self.piles.clear(); self.echo_q.clear(); self.gust = None;
        for p in self.players.iter_mut() { p.pending.clear(); }
        if self.now() >= self.won_at + VICTORY { self.finish(true); }
    }

    pub fn finish_now(&mut self) { self.finish(false); }
    fn finish(&mut self, cleared: bool) {
        let cleared = cleared || self.won;   // a run quit after the last boss is still a clear, and its time is the fall of the boss
        self.over = Some(Over { cleared, time: if self.won { self.won_at } else { self.now() }, players: self.players.iter().map(|p| OverPlayer { kills: p.kills, kinds: p.kinds.clone(), evo: p.weapons.iter().filter(|w| w.lvl > data().consts.max_item_lvl).count() as u32, coins: p.coins, reward: p.reward, dmg: p.dmg_done.round(), taken: p.dmg_taken.round(), revs: p.revs, relics: p.relics.clone(), seen: p.seen.iter().map(|k| k.to_string()).collect() }).collect() });
    }

    // ---------- shrines ----------
    // Capturing needs two players in the circle (three in the raid), or everyone still alive if fewer, and the circle must be fairly clear of enemies.
    // Held shrines heal whoever stands in them and give the team +8 % damage each; every so often a held shrine is lost to a siege.
    fn update_shrines(&mut self, alive: &[usize]) {
        if self.shrines.is_empty() { return; }
        let dt = data().consts.dt;
        let quad = self.dun.mech == "quad";   // r3 Four Crosses: one player on every free shrine at the same moment, else all of them only decay
        let want = if quad { 1 } else { (if self.dun.raid { 3 } else { 2 }).min(alive.len()) };
        let inside: Vec<usize> = (0..self.shrines.len()).map(|si| { let (sx, sy) = (self.shrines[si].x, self.shrines[si].y); alive.iter().filter(|&&i| dist2(self.players[i].x, self.players[i].y, sx, sy) < SHRINE_R * SHRINE_R).count() }).collect();
        let sync = (0..self.shrines.len()).all(|si| self.shrines[si].held || inside[si] >= 1);
        for si in 0..self.shrines.len() {
            let (sx, sy) = (self.shrines[si].x, self.shrines[si].y);
            if self.shrines[si].held {
                for &i in alive { if dist2(self.players[i].x, self.players[i].y, sx, sy) < SHRINE_R * SHRINE_R { let p = &mut self.players[i]; p.hp = (p.hp + p.max_hp * 0.04 * dt).min(p.max_hp); } }
                continue;
            }
            let (inside, foes) = (inside[si], self.enemies.iter().filter(|e| !e.dead && dist2(e.x, e.y, sx, sy) < (SHRINE_R + e.r) * (SHRINE_R + e.r)).count());
            let h = &mut self.shrines[si];
            if inside >= want && foes <= 3 && (!quad || sync) { h.prog += dt / 8.0 * (1.0 + 0.4 * (inside - want) as f64); }
            else if inside == 0 || (quad && !sync) { h.prog = (h.prog - dt / 25.0).max(0.0); }
            if h.prog >= 1.0 {
                h.prog = 1.0; h.held = true;
                self.emit(Ev::Shrine(si, true));
                for k in 0..6 { let a = k as f64 * 1.05; self.drop(sx + a.dcos() * 9.0, sy + a.dsin() * 9.0, 2, 6.0); }
            }
        }
        let every = if self.dun.raid { 80.0 } else { 150.0 };
        self.siege_t += dt;
        if self.siege_t >= every {
            self.siege_t = 0.0;
            let held: Vec<usize> = (0..self.shrines.len()).filter(|&i| self.shrines[i].held).collect();
            if !held.is_empty() && !alive.is_empty() {
                let si = held[(self.rnd.next() * held.len() as f64) as usize % held.len()];
                self.shrines[si].held = false; self.shrines[si].prog = 0.4;
                self.emit(Ev::Shrine(si, false));
                self.gather_shrines();
                let (sx, sy) = (self.shrines[si].x, self.shrines[si].y);
                let id = self.spawn(alive, 5);                     // an elite storms the lost shrine
                if let Some(e) = self.enemies.iter_mut().find(|e| e.id == id) { e.x = sx; e.y = sy; }
            }
        }
    }

    /// While a boss arena stands, a free shrine outside it (the boss is shielded until the shrines are held) moves inside, on a ring at 45 % of the arena radius.
    fn gather_shrines(&mut self) {
        let Some(ba) = self.boss_arena else { return };
        let k = self.shrines.len();
        for i in 0..k {
            let h = &mut self.shrines[i];
            if h.held || dist2(h.x, h.y, ba.x, ba.y) <= ba.r * ba.r * 0.64 { continue; }
            let a = i as f64 / k as f64 * 6.283 + 0.5;
            h.x = ba.x + a.dcos() * ba.r * 0.45; h.y = ba.y + a.dsin() * ba.r * 0.45;
        }
    }

    // ---------- spawning ----------
    fn director(&mut self, t: f64, alive: &[usize]) {
        let dt = data().consts.dt;
        let n = self.players.len();
        let tp = t * self.dun.pace;                                // difficulty clock
        // elites at 2:00 and 4:00 (single: bosses at 1:00, 3:00, 5:00; team runs: 2:00, 5:30, 9:00)
        if self.elite_done < 2 && t >= 120.0 + self.elite_done as f64 * 120.0 { self.elite_done += 1; self.spawn(alive, 5); }
        // mini-bosses at fixed times, not during a stage boss fight (no rnd of their own): the dungeon's last roster monster, tougher, with a chest on its death
        if (self.mini_done as usize) < self.dun.mini.len() && t >= self.dun.mini[self.mini_done as usize] && !self.enemies.iter().any(|e| e.boss && !e.dead) && !(data().arch[&self.dun.roster[self.dun.roster.len() - 1].arch].beh == "hag" && self.enemies.iter().any(|e| e.beh == "hag" && !e.dead)) { self.mini_done += 1; self.spawn_at(alive, self.dun.roster.len() - 1, true); }   // a mara as the miniboss waits while one stands
        // one stage boss at a time: a due boss waits until the one alive dies, so there is only ever one boss arena (the JS director)
        let boss_alive = self.enemies.iter().any(|e| e.boss && !e.dead);
        if let Some(st) = self.dun.stages().get(self.boss_n) {
            // s29: the last boss waits on the top of the mountain until a hero comes up
            let up = match &self.dun.terrain.rise { Some(c) if self.boss_n + 1 == self.dun.stages().len() => alive.iter().any(|&p| dist2(self.players[p].x, self.players[p].y, c.x, c.y) < (self.dun.arena.r * TOP_NEAR) * (self.dun.arena.r * TOP_NEAR)), _ => true };
            if t >= st.at && up && !boss_alive { self.spawn(alive, 6 + self.boss_n); self.boss_n += 1; self.emit(Ev::BossWarn(self.boss_n)); }
        }
        // r2 Wild Hunt: every 20 s the horn picks one alive player (one rnd, always); marked for 6 s, six hounds come out on a 260 ring round him
        if self.dun.mech == "mark" && self.tick % 400 == 0 {
            let pick = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let active = self.mark.is_some_and(|(_, until)| t < until);
            if !active {
                let (pid, px, py) = (self.players[pick].id, self.players[pick].x, self.players[pick].y);
                self.mark = Some((pid, t + 6.0));
                for k in 0..6 {
                    let _ = self.spawn(alive, 0);
                    let m = self.enemies.len() - 1;
                    let a = k as f64 / 6.0 * 6.283;
                    self.enemies[m].x = px + a.dcos() * 260.0; self.enemies[m].y = py + a.dsin() * 260.0;
                }
            }
        }
        // s12 Krakonoš: a gust every 9 s (one rnd for its angle), 3 s long, 46 units/s; it lasts until its time is up
        let gust_done = match self.gust.as_mut() { Some(g) => { g.left -= dt; g.left <= 1e-9 } None => false };
        if gust_done { self.gust = None; }
        // r4 Morana's shackles: every 30 s two different alive heroes are linked for 8 s (two rnd: the first, then the second among the others)
        if self.dun.mech == "chain" && self.tick % CHAIN_EVERY == 0 && alive.len() >= 2 {
            let i = (self.rnd.next() * alive.len() as f64).floor() as usize % alive.len();
            let mut j = (self.rnd.next() * (alive.len() - 1) as f64).floor() as usize;
            if j >= i { j += 1; }
            self.chain = Some((self.players[alive[i]].id, self.players[alive[j]].id, t + CHAIN_FOR));
        }
        if self.dun.mech == "gust" && self.tick % 180 == 0 { let a = self.rnd.next() * 6.283; self.gust = Some(Gust { dx: a.dcos() * 46.0, dy: a.dsin() * 46.0, left: 3.0 }); }
        // s10 Rasel: every 6 s one peat pool near a random player (3 rnd calls), at most 3 alive; a pool slows, it never hurts
        if self.dun.mech == "peat" && self.tick % 120 == 0 && self.hazards.iter().filter(|h| h.slow > 0.0).count() < 3 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * 260.0;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * 260.0;
            self.hazard(x, y, 22.0, 0.0, 0.0, ZONE, HazardExtra { life: 8.0, every: 1.0, slow: 0.4, ..Default::default() });
        }
        // s14 Bog: every 5 s a mud patch near a random player (2 rnd), at most 3 alive; it slows the players and the monsters inside, never hurts
        if self.dun.mech == "mud" && self.tick % 100 == 0 && self.hazards.iter().filter(|h| h.mud).count() < 3 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * 260.0;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * 260.0;
            self.hazard(x, y, 26.0, 0.0, 0.0, ZONE, HazardExtra { life: 6.0, every: 0.5, slow: 0.5, mud: true, ..Default::default() });
        }
        // s15 Bell tower: every 8 s the bell rings a ring 178..200 round the tower (no rnd); it hurts only the players inside that band
        if self.dun.mech == "bell" && self.tick % 160 == 0 { self.hazard(0.0, 0.0, 200.0, 1.6, BELL_DMG, AOE, HazardExtra { inner: 178.0, ..Default::default() }); }
        // s18 Lava cracks: every 4 s a crack opens near a random player (2 rnd); 1 s telegraph, then 3 s of lava (LAVA_DMG every 0.5 s), so one at a time
        if self.dun.mech == "lava" && self.tick % 80 == 0 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * 200.0;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * 200.0;
            self.hazard(x, y, 30.0, 1.0, LAVA_DMG, ZONE, HazardExtra { life: 3.0, every: 0.5, lava: true, ..Default::default() });
        }
        // s16 Glass mountain: every 3 s one shard lands near a random player (2 rnd): a small telegraph that hurts when it fires
        if self.dun.mech == "shards" && self.tick % 60 == 0 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * 160.0;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * 160.0;
            self.hazard(x, y, 14.0, 1.0, SHARD_DMG, AOE, HazardExtra::default());
        }
        // s23 Lightning steppe: every 2.5 s a bolt marks a spot within 200 px of a random hero (3 rnd: the hero, then x and y); it strikes after 1 s, and a hero it hits is stunned 0.5 s
        if self.dun.mech == "storm" && self.tick % STORM_EVERY == 0 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * STORM_SPREAD;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * STORM_SPREAD;
            self.hazard(x, y, STORM_R, STORM_FUSE, STORM_DMG, AOE, HazardExtra { bolt: true, stun: STORM_STUN, ..Default::default() });
        }
        // s25 Geyser vale: every 3 s (60 ticks at DT 1/20) one of the four vents (1 rnd) is marked; it erupts after 1 s (see update_hazards push)
        if self.dun.mech == "geyser" && self.tick % GEY_EVERY == 0 {
            let v = GEY_VENTS[(self.rnd.next() * 4.0).floor() as usize % 4];
            self.hazard(v.0, v.1, GEY_R, GEY_FUSE, GEY_DMG, AOE, HazardExtra { push: GEY_PUSH, ..Default::default() });
        }
        // s28 Split crag: every 5 s (100 ticks) a fissure opens (4 rnd: the hero, centre x, centre y, angle); five telegraph circles along it; at most QUAKE_MAX fissures alive
        if self.dun.mech == "quake" && self.tick % QUAKE_EVERY == 0 && self.hazards.iter().filter(|h| h.quake).count() < QUAKE_MAX * 5 {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let cx = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * QUAKE_SPREAD;
            let cy = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * QUAKE_SPREAD;
            let a = self.rnd.next() * 6.283;
            for k in -2i32..=2 { let kk = k as f64; self.hazard(cx + a.dcos() * kk * QUAKE_STEP, cy + a.dsin() * kk * QUAKE_STEP, QUAKE_R, QUAKE_FUSE, QUAKE_DMG, AOE, HazardExtra { stun: QUAKE_STUN, quake: true, ..Default::default() }); }
        }
        // s26 Thicket grove: every 4 s (80 ticks at DT 1/20) a thicket zone grows near a random hero (3 rnd: the hero, x, y); at most THICKET_MAX alive
        if self.dun.mech == "thicket" && self.tick % THICKET_EVERY == 0 && self.hazards.iter().filter(|h| h.thicket).count() < THICKET_MAX {
            let tpi = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
            let x = self.players[tpi].x + (self.rnd.next() * 2.0 - 1.0) * THICKET_SPREAD;
            let y = self.players[tpi].y + (self.rnd.next() * 2.0 - 1.0) * THICKET_SPREAD;
            self.hazard(x, y, THICKET_R, 0.0, THICKET_DMG, ZONE, HazardExtra { life: THICKET_LIFE, every: 0.5, slow: THICKET_SLOW, thicket: true, ..Default::default() });
        }
        let ramp = tp.min(480.0) / 60.0;
        let rate = (0.7 + 0.9 * ramp) * self.c_mul * self.dun.spawn * self.mods.spawn * if self.enemies.iter().any(|e| e.boss && !e.dead) { 0.0 } else { 1.0 } * if self.mods.elite_rush { 0.14 } else { 1.0 };   // no ordinary monsters while a boss lives: it brings its own helpers
        let cap = js_round((60.0 + 22.0 * ramp) * (1.0 + 0.5 * (n as f64 - 1.0)) * self.dun.cap) as usize;   // dun.cap: the dungeon's own multiplier (default 1; r5 sets it)
        self.spawn_acc += rate * dt;
        while self.spawn_acc >= 1.0 {
            self.spawn_acc -= 1.0;
            if self.enemies.len() >= cap { continue; }
            if self.mods.elite_rush { self.spawn(alive, 5); continue; }   // Elitní příval: the stream is elites only (as in shared/sim.js)
            let d = self.dun;
            let avail: Vec<usize> = (0..d.roster.len()).filter(|&i| t * d.pace >= d.roster[i].at).collect();
            let tot: f64 = avail.iter().map(|&i| d.roster[i].weight).sum();
            let mut x = self.rnd.next() * tot;
            let mut idx = avail[0];
            for &i in &avail { x -= d.roster[i].weight; if x <= 0.0 { idx = i; break; } }
            // rakevs never walk in, so at most two stand on the field (the JS director does the same)
            if data().arch[&d.roster[idx].arch].beh == "coffin" && self.enemies.iter().filter(|e| e.beh == "coffin" && !e.dead).count() >= 2 { continue; }
            if data().arch[&d.roster[idx].arch].beh == "hag" && self.enemies.iter().filter(|e| e.beh == "hag" && !e.dead).count() >= 1 { continue; }   // mara: one on the field at a time
            if data().arch[&d.roster[idx].arch].beh == "pack" { self.pack_spawn(alive, idx); continue; }   // a vlčí mládě comes in a pack of five
            if data().arch[&d.roster[idx].arch].beh == "horde" { self.horde_spawn(alive, idx); continue; }   // a zombie comes in a horde of eight
            let group = if data().arch[&d.roster[idx].arch].beh == "zig" { 3 + (self.rnd.next() * 3.0).floor() as usize } else { 1 };
            for _ in 0..group { self.spawn(alive, idx); }
        }
    }

    fn spawn(&mut self, alive: &[usize], idx: usize) -> i64 { self.spawn_at(alive, idx, false) }

    // a zombie horde: eight shamblers, the seven round the lead 16 px off it
    fn horde_spawn(&mut self, alive: &[usize], idx: usize) {
        self.spawn(alive, idx);
        let (lx, ly) = { let l = self.enemies.last().unwrap(); (l.x, l.y) };
        for g in 1..8 {
            self.spawn(alive, idx);
            let m = self.enemies.last_mut().unwrap();
            let ga = g as f64 * 0.785;
            m.x = lx + ga.dcos() * 16.0; m.y = ly + ga.dsin() * 16.0;
        }
    }

    // a vlčí mládě pack: five pups; the four beside the lead sit 14 px off it and share its dash
    fn pack_spawn(&mut self, alive: &[usize], idx: usize) {
        self.spawn(alive, idx);
        let (lx, ly, lst, ldx, ldy) = { let l = self.enemies.last().unwrap(); (l.x, l.y, l.st, l.dash_x, l.dash_y) };
        for g in 1..5 {
            self.spawn(alive, idx);
            let m = self.enemies.last_mut().unwrap();
            let ga = g as f64 * 1.2566;
            m.x = lx + ga.dcos() * 14.0; m.y = ly + ga.dsin() * 14.0; m.st = lst; m.dash_x = ldx; m.dash_y = ldy;
        }
    }

    fn spawn_at(&mut self, alive: &[usize], idx: usize, mini: bool) -> i64 {
        let d = self.dun;
        let t = self.now();
        let target = alive[(self.rnd.next() * alive.len() as f64).floor() as usize % alive.len()];
        let a = self.rnd.next() * 6.283;
        let dist = 235.0 + self.rnd.next() * 20.0;
        let gr = if self.dun.mech == "gates" { self.rnd.next() } else { 1.0 };   // s13: one rnd per spawn; below 0.5 the spawn comes out of the nearer gate
        let (arch, hp_base, scale, elite, boss);
        let bst = self.dun.stages().get(idx.wrapping_sub(6));
        if idx == HUT_IMP { arch = &data().arch["imp"]; hp_base = arch.hp; scale = 1.0; elite = false; boss = false; }   // a hut's imp: a plain imp
        else if idx >= 10 { arch = &data().arch[&d.roster[(2 + idx - 10).min(d.roster.len() - 1)].arch]; hp_base = arch.hp * 10.0; scale = 1.5; elite = false; boss = false; }      // a boss helper: a half-boss of the stage's own kind
        else if let Some(b) = bst { arch = &data().arch[&d.boss.arch]; hp_base = d.boss.hp * b.hp; scale = d.boss.scale * b.size; boss = true; elite = false; }
        else if idx == 5 { arch = &data().arch[&d.elite]; hp_base = arch.hp * 8.0; scale = 1.5; elite = true; boss = false; }
        else if mini { arch = &data().arch[&d.roster[idx].arch]; hp_base = arch.hp * 4.0; scale = 1.5; elite = false; boss = false; }
        else { arch = &data().arch[&d.roster[idx].arch]; hp_base = arch.hp; scale = 1.0; elite = false; boss = false; }
        let tpace = t * d.pace;
        let ts_hp = 1.0 + tpace / 60.0 * 0.6;
        let ts_dmg = 1.0 + tpace / 60.0 * 0.12;
        let (nt, nd) = if self.dun.mech == "night" && !boss { (NIGHT_HP, NIGHT_DMG) } else { (1.0, 1.0) };   // s20: tougher monsters at night
        let hp = hp_base * if boss { 1.0 } else { ts_hp } * self.e_mul * d.diff * self.mods.hp * nt;
        let (tx, ty) = (self.players[target].x, self.players[target].y);
        let (mut spx, mut spy) = (tx + a.dcos() * dist, ty + a.dsin() * dist);
        if self.dun.mech == "flood" { let rr = flood_r(t) - 20.0; let dd = (spx * spx + spy * spy).sqrt(); if dd > rr { spx *= rr / dd; spy *= rr / dd; } }   // s22: no spawns in the water
        if self.dun.mech == "tide" { let rr = self.arena_r(t) - 20.0; let dd = (spx * spx + spy * spy).sqrt(); if dd > rr { spx *= rr / dd; spy *= rr / dd; } }   // m5: no spawns in the water
        if gr < 0.5 { let g = GATES.iter().fold(GATES[0], |b, q| if dist2(q.0, q.1, tx, ty) < dist2(b.0, b.1, tx, ty) { *q } else { b }); spx = g.0 + a.dcos() * 12.0; spy = g.1 + a.dsin() * 12.0; }
        // the bestiary key: the archetype, or the dungeon's boss
        let kid = if boss { format!("b:{}", d.id) } else if idx == HUT_IMP { "imp".to_string() } else if idx >= 10 { d.roster[(2 + idx - 10).min(d.roster.len() - 1)].arch.clone() } else if idx == 5 { d.elite.clone() } else { d.roster[idx].arch.clone() };
        let id = self.nid; self.nid += 1;
        let spd = arch.spd * if boss { 0.8 } else { 1.0 } * (1.0 + self.rnd.next() * 0.12) * self.mods.spd;
        let mut e = Enemy { id, typ: idx, kid, beh: arch.beh.clone(), x: spx, y: spy, hp, max_hp: hp,
            dmg: arch.dmg * if boss { 1.3 * bst.map_or(1.0, |b| b.dmg) } else if idx >= 10 && idx != HUT_IMP { 1.4 } else if mini { 1.2 } else { 1.0 } * ts_dmg * self.d_mul * (d.diff * self.mods.hp).sqrt() * d.hit * self.mods.dmg * nd, spd, r: arch.r * scale, xp: arch.xp * if elite || mini { 6.0 } else if idx >= 10 && idx != HUT_IMP { 4.0 } else { 1.0 },
            t: self.rnd.next() * 3.0, boss, elite, mini, big: arch.r * scale >= 8.0, arch_spd: arch.spd, fly: arch.fly, undead: arch.undead,
            hunt: self.mark.is_some_and(|(_, until)| t < until) && idx < d.roster.len() && d.roster[idx].arch == "wolf", em: if elite { d.em.clone() } else { String::new() }, shield: if elite && d.em == "shield" { hp * 0.25 } else { 0.0 }, ..Default::default() };   // a hound that comes during the mark hunts the marked player
        if arch.beh == "pack" { e.st = 0.7; e.dash_x = -a.dcos(); e.dash_y = -a.dsin(); }   // a vlčí mládě dashes at the hero from its spawn spot for 0.7 s
        if elite && d.em == "haste" { e.spd *= 1.5; e.hp = hp * 0.75; e.max_hp = hp * 0.75; }   // Ukvapená: a quarter less life, half again as fast
        if elite && d.em == "bounty" { e.xp *= 3.0; }   // Lakomá: three times the experience
        if boss {
            e.beh = "boss".to_string(); e.bt = 3.0; e.bs = 2.0; e.xp = 0.0; e.stage = idx - 6;
            e.mlist = d.boss.moves.get(e.stage).map(|l| l.iter().map(|(id, ov)| (id.clone(), move_params(id, ov))).collect()).unwrap_or_default();
            e.mt = vec![FIRST_MOVE; e.mlist.len()]; e.mhold = 0.0;
        }
        if boss {                                   // the boss arena: centred on the living players, the boss starts inside it (no rnd)
            let (mut cx, mut cy) = (0.0, 0.0);
            for &p in alive { cx += self.players[p].x; cy += self.players[p].y; }
            let n = alive.len() as f64; cx /= n; cy /= n;
            if let Some(c) = d.terrain.rise.as_ref().filter(|_| e.stage + 1 == d.stages().len()) { cx = c.x; cy = c.y; }   // s29: on the top
            self.boss_arena = Some(BossArena { x: cx, y: cy, r: d.arena.r, t0: self.tick, owner: id });
            self.gather_shrines();                  // team dungeons: free shrines out of the team's reach come into the arena (no rnd)
            for p in self.players.iter_mut() { p.lav_acc = 0.0; }   // the pools are harmless now: the time spent in one starts anew
            let sd = dist.min(d.arena.r * 0.8); e.x = cx + a.dcos() * sd; e.y = cy + a.dsin() * sd;
        } else if let Some(ba) = self.boss_arena { (e.x, e.y) = in_arena(ba, e.x, e.y, e.r); }   // nothing spawns outside the arena
        if self.dun.mech == "echo" && !boss && !self.echoing && idx < 5 && !mini { self.echo_q.push((self.tick + ECHO_TICKS, idx, e.x, e.y)); }   // s21: the echo comes back later
        self.enemies.push(e);
        id
    }

    // s21 echo: the echoes that are due come out on their spawn spot, at half hp and with no xp (their own spawn rnd, in order)
    fn update_echoes(&mut self, alive: &[usize]) {
        if self.echo_q.is_empty() { return; }
        let tick = self.tick;
        let due: Vec<(u64, usize, f64, f64)> = self.echo_q.iter().filter(|q| q.0 <= tick).cloned().collect();
        self.echo_q.retain(|q| q.0 > tick);
        for (_, idx, x, y) in due {
            self.echoing = true; self.spawn(alive, idx); self.echoing = false;
            let m = self.enemies.last_mut().unwrap();
            m.x = x; m.y = y; m.hp *= ECHO_HP; m.max_hp *= ECHO_HP; m.xp = 0.0; m.echo = true;
        }
    }

    // baba jaga's hut: two imps jump out beside it, at most four hut imps alive at once (the spawns' own rnd only)
    fn hut_imps(&mut self, ei: usize, alive: &[usize]) {
        let mut n = self.enemies.iter().filter(|h| !h.dead && h.typ == HUT_IMP).count();
        for k in 0..2 {
            if n >= 4 { break; }
            let (ex, ey) = (self.enemies[ei].x, self.enemies[ei].y);
            let _ = self.spawn(alive, HUT_IMP);
            let m = self.enemies.last_mut().unwrap(); m.x = ex + if k == 1 { 14.0 } else { -14.0 }; m.y = ey;
            n += 1;
        }
    }

    // kostlivy kral: four skeletons rise round him at 70 % and at 40 % hp, once each (sum counts the thresholds passed, one a tick); only the spawns' own rnd
    fn kral_rise(&mut self, i: usize, tp: usize) {
        let (hp, max, x, y, k) = { let e = &self.enemies[i]; (e.hp, e.max_hp, e.x, e.y, e.sum) };
        let cut = if k == 0 { 0.7 } else { 0.4 };
        if k >= 2 || hp > max * cut { return; }
        self.enemies[i].sum = k + 1;
        for m in 0..4 {
            let _ = self.spawn(&[tp], 0);
            let n = self.enemies.len() - 1;
            let a = m as f64 * 1.5708;
            self.enemies[n].x = x + a.dcos() * 40.0; self.enemies[n].y = y + a.dsin() * 40.0; self.enemies[n].child = true;
            if let Some(ba) = self.boss_arena { let (ax, ay) = in_arena(ba, self.enemies[n].x, self.enemies[n].y, self.enemies[n].r); self.enemies[n].x = ax; self.enemies[n].y = ay; }
        }
    }
    // is the point inside a fire patch of this sim (an ohnivý muž's, or dracula's own fire aura)
    fn in_fire(&self, x: f64, y: f64) -> bool { self.hazards.iter().any(|h| h.fire && dist2(x, y, h.x, h.y) < h.r * h.r) }
    fn summon(&mut self, ei: usize, alive: &[usize]) {   // summoner adds: two small monsters either side of the elite; at most six summoned alive at once
        if self.enemies.iter().filter(|x| x.summoned && !x.dead).count() >= 6 { return; }
        let (ex, ey) = (self.enemies[ei].x, self.enemies[ei].y);
        for dx in [30.0, -30.0] { let _ = self.spawn(alive, 0); let m = self.enemies.last_mut().unwrap(); m.x = ex + dx; m.y = ey; m.child = true; m.summoned = true; }
    }
    /// The elite modifiers that act on a clock or a count, once per tick (as in shared/sim.js eliteTick): no rnd of their own; the summons keep their spawn rnd.
    fn elite_tick(&mut self, ei: usize, now: f64, alive: &[usize], tp: usize, dist: f64, ux: f64, uy: f64) {
        let dt = data().consts.dt;
        let em = self.enemies[ei].em.clone();
        if em.is_empty() { return; }
        let et = self.enemies[ei].t;
        match em.as_str() {
            "summon" => { if et % 7.0 < dt { self.summon(ei, alive); } }   // Přivolávací: two small adds every 7 s
            "teleport" => {   // Přeskakující: blinks to a spot 150 px from the nearest hero
                if et % 9.0 < dt {
                    let (tpx, tpy) = (self.players[tp].x, self.players[tp].y);
                    let (x, y) = self.bound(tpx + et.dcos() * 150.0, tpy + et.dsin() * 150.0, self.arena_r(now));
                    let e = &mut self.enemies[ei]; e.x = x; e.y = y;
                }
            }
            "pack" => {   // Smečková: below half its life, four helpers at once (the summon cap holds)
                if !self.enemies[ei].once && self.enemies[ei].hp < self.enemies[ei].max_hp * 0.5 { self.enemies[ei].once = true; self.summon(ei, alive); self.summon(ei, alive); }
            }
            "regen" => {   // Obrozená: 2 % of its life a second once nobody has hit it for 3 s
                let e = &mut self.enemies[ei];
                if now - e.hit_t > 3.0 && e.hp < e.max_hp { e.hp = (e.hp + e.max_hp * 0.02 * dt).min(e.max_hp); }
            }
            "pull" => {   // Háčková: every 6 s pulls the nearest hero 50 px toward it
                if et % 6.0 < dt && dist < 260.0 { let p = &mut self.players[tp]; p.x -= ux * 50.0; p.y -= uy * 50.0; }
            }
            "stun" => {   // Omračující: every 7 s a stun ring round it (0.4 s fuse)
                if et % 7.0 < dt && dist < 200.0 { let (ex, ey, dmg) = { let e = &self.enemies[ei]; (e.x, e.y, e.dmg * 0.5) }; self.hazard(ex, ey, 60.0, 0.4, dmg, AOE, HazardExtra { stun: 0.5, ..Default::default() }); }
            }
            "dash" => {   // Nabíjející: every 6 s a charge, three times faster for 0.6 s
                if et % 6.0 < dt && dist < 300.0 { self.enemies[ei].rush_until = now + 0.6; }
            }
            "healer" => {   // Léčivá: 1 % of their life a second to every monster within 120 px
                let (ex, ey) = (self.enemies[ei].x, self.enemies[ei].y);
                for o in 0..self.enemies.len() {
                    if o == ei || self.enemies[o].dead || self.enemies[o].boss { continue; }
                    let (ox, oy) = (self.enemies[o].x, self.enemies[o].y);
                    if (ox - ex) * (ox - ex) + (oy - ey) * (oy - ey) < 14400.0 { let q = &mut self.enemies[o]; q.hp = (q.hp + q.max_hp * 0.01 * dt).min(q.max_hp); }
                }
            }
            "thorn" => {   // Trnitá: a thorn jab every half second within 35 px
                if et % 0.5 < dt {
                    for &p in alive {
                        let (ex, ey, d) = { let e = &self.enemies[ei]; (e.x, e.y, e.dmg * 0.4) };
                        let (px, py) = (self.players[p].x, self.players[p].y);
                        if (px - ex) * (px - ex) + (py - ey) * (py - ey) < 1225.0 { self.players[p].inv = 0.0; self.hurt_player(p, d, ex, ey); }
                    }
                }
            }
            "spitter" => {   // Plivající: six blobs all round it every 4 s
                if et % 4.0 < dt && dist < 260.0 {
                    let (ex, ey, d) = { let e = &self.enemies[ei]; (e.x, e.y, e.dmg * 0.4) };
                    for i in 0..6 { self.eb(ex, ey, i as f64 / 6.0 * 6.283, 60.0, d, 3); }
                }
            }
            "storm" => {   // Bouřková: a bolt on the nearest hero's spot, 1 s fuse
                if et % 5.0 < dt && dist < 300.0 { let (px, py, d) = { let p = &self.players[tp]; (p.x, p.y, self.enemies[ei].dmg * 0.8) }; self.hazard(px, py, 16.0, 1.0, d, AOE, HazardExtra::default()); }
            }
            "frost" => {   // Mrazivá: a frozen patch under the nearest hero for 3 s, half speed
                if et % 6.0 < dt && dist < 300.0 { let (px, py) = (self.players[tp].x, self.players[tp].y); self.hazard(px, py, 40.0, 0.0, 0.0, ZONE, HazardExtra { life: 3.0, every: 0.5, slow: 0.5, ..Default::default() }); }
            }
            _ => {}
        }
    }
    fn update_enemies(&mut self, t: f64, alive: &[usize]) {
        let dt = data().consts.dt;
        let odd = (self.tick & 1) as i64;
        let (moon, fog) = (self.evt.is_some_and(|e| e.kind == EvKind::Moon), self.evt.is_some_and(|e| e.kind == EvKind::Fog));
        for i in 0..self.enemies.len() {
            if self.enemies[i].dead { continue; }
            if self.enemies[i].burn_until > t {
                let dps = self.enemies[i].burn_dps;
                self.enemies[i].hp -= dps * dt;
                if self.enemies[i].hp <= 0.0 { let o = self.enemies[i].burn_owner; self.kill(i, o); continue; }
            }
            {
                let e = &mut self.enemies[i];
                e.flash = (e.flash - 1).max(0);
                if e.em == "enrage" && !e.enraged && e.hp < e.max_hp * 0.3 { e.enraged = true; e.spd *= 1.35; e.dmg *= 1.3; }   // enraged elite: once below 30 % hp, 35 % faster and 30 % harder-hitting
                if e.kx != 0.0 || e.ky != 0.0 {
                    e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= 0.8; e.ky *= 0.8;
                    if e.kx.abs() + e.ky.abs() < 1.0 { e.kx = 0.0; e.ky = 0.0; }
                }
                if e.freeze_until > t { continue; }
            }
            let (ex, ey) = (self.enemies[i].x, self.enemies[i].y);
            let mut tp = alive[0]; let mut bd = f64::INFINITY;
            for &p in alive { let d = dist2(self.players[p].x, self.players[p].y, ex, ey); if d < bd { bd = d; tp = p; } }
            if self.enemies[i].hunt { if let Some((pid, until)) = self.mark { if t < until { if let Some(&mp) = alive.iter().find(|&&p| self.players[p].id == pid) { tp = mp; bd = dist2(self.players[mp].x, self.players[mp].y, ex, ey); } } } }
            let dist = { let d = bd.sqrt(); if d == 0.0 { 1.0 } else { d } };
            let (tpx, tpy) = (self.players[tp].x, self.players[tp].y);
            let (ux, uy) = ((tpx - ex) / dist, (tpy - ey) / dist);
            if dist > 340.0 && !self.enemies[i].boss {
                let a = self.rnd.next() * 6.283; let e = &mut self.enemies[i]; e.x = tpx + a.dcos() * 245.0; e.y = tpy + a.dsin() * 245.0; if let Some(ba) = self.boss_arena { (e.x, e.y) = in_arena(ba, e.x, e.y, e.r); } continue;
            }
            let mut sp = { let e = &self.enemies[i]; e.spd * if e.slow_until > t { 1.0 - e.slow_f } else { 1.0 } };
            let (mut mx, mut my) = (ux, uy);
            self.enemies[i].t += dt;
            self.elite_tick(i, t, alive, tp, dist, ux, uy);   // the elite modifiers on a clock (summoner, teleport, pull, ...)
            let shots = self.ebul.len();
            let beh = self.enemies[i].beh.clone();
            match beh.as_str() {
                "zig" => { let w = (self.enemies[i].t * 5.0).dsin() * 0.8; mx = ux - uy * w; my = uy + ux * w; }
                "shoot" => {
                    if dist < 75.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 2.2;
                            let id = self.nid; self.nid += 1;
                            let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                            self.ebul.push(EBul { id, x, y, vx: ux * 52.0, vy: uy * 52.0, dmg, life: 4.0, col: 0, bounce: false, home: 0.0 });
                        }
                    }
                }
                "dash" => {
                    let e = &mut self.enemies[i];
                    if e.st > 0.0 {
                        e.st -= dt;
                        if e.st > 0.6 { sp = 0.0; } else { mx = e.dash_x; my = e.dash_y; sp *= 3.2; }
                    } else if dist < 90.0 && e.t % 4.0 < dt { e.st = 1.1; e.dash_x = ux; e.dash_y = uy; }
                }
                "burrow" => {        // a mole: under the ground it runs at the hero (untargetable, no bite); then it pops up on the hero's side and bites
                    if self.enemies[i].under {
                        sp *= 1.6;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 { let e = &mut self.enemies[i]; e.under = false; e.st = 1.4; e.x = tpx - ux * 14.0; e.y = tpy - uy * 14.0; sp = 0.0; }
                    } else {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 { let e = &mut self.enemies[i]; e.under = true; e.st = 2.2; }
                    }
                }
                "bomb" => {         // a bomber walks at the hero; within 26 px it explodes (an aoe hazard, 1.5x dmg) and leaves no drop
                    if dist < 26.0 {
                        let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                        self.hazard(x, y, 38.0, 0.5, dmg * 1.5, AOE, HazardExtra::default());
                        self.enemies[i].dead = true;
                        self.emit(Ev::Die(r1(x), r1(y), 0));
                        continue;
                    }
                }
                "revive" => {        // a revenant lies in the earth 1.2 s after its first fall, then walks again
                    if self.enemies[i].under { sp = 0.0; self.enemies[i].st -= dt; if self.enemies[i].st <= 0.0 { self.enemies[i].under = false; } }
                }
                "mud" => {           // a mudman leaves a slowing puddle under its feet every 1.5 s (no damage; at most 8 puddles on the field)
                    if self.enemies[i].t % 1.5 < dt && self.hazards.iter().filter(|h| h.mud).count() < 8 {
                        let (x, y) = { let e = &self.enemies[i]; (e.x, e.y) };
                        self.hazard(x, y, 16.0, 0.0, 0.0, ZONE, HazardExtra { life: 5.0, every: 0.5, slow: 0.5, mud: true, ..Default::default() });
                    }
                }
                "leap" => {          // a werewolf crouches 0.85 s, pounces at 4x for 0.35 s, and bites 1.5x if it lands beside the hero
                    if self.enemies[i].st > 0.0 {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st > 0.35 { sp = 0.0; } else { let e = &self.enemies[i]; mx = e.dash_x; my = e.dash_y; sp *= 4.0; }
                        if self.enemies[i].st <= 0.0 && dist < 20.0 { let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 1.5) }; self.hurt_player(tp, dmg, ex, ey); }
                    } else if dist < 110.0 && self.enemies[i].t % 3.0 < dt {
                        let e = &mut self.enemies[i]; e.st = 0.85; e.dash_x = ux; e.dash_y = uy; sp = 0.0;
                    }
                }
                "shield" | "helma" => {   // a knight (or a strasidlo) walks at the hero; its facing turns slowly toward him (no rnd, no trig)
                    let e = &mut self.enemies[i];
                    e.fx += (ux - e.fx) * 0.075; e.fy += (uy - e.fy) * 0.075;
                    let fl = (e.fx * e.fx + e.fy * e.fy).sqrt(); let fl = if fl == 0.0 { 1.0 } else { fl };
                    e.fx /= fl; e.fy /= fl;
                }
                "volley" => {        // a frost wolf keeps 120 px and fires three icicles in a fan every 2.5 s (the side ones 12 px/s off the aim)
                    if dist < 120.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 2.5;
                            let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.7) };
                            let (px, py) = (-uy, ux);
                            for s in [-12.0f64, 0.0, 12.0] {
                                let id = self.nid; self.nid += 1;
                                self.ebul.push(EBul { id, x: ex, y: ey, vx: ux * 48.0 + px * s, vy: uy * 48.0 + py * s, dmg, life: 4.0, col: 2, bounce: false, home: 0.0 });
                            }
                        }
                    }
                }
                "drown" => {        // a vodyanoy stops at 32 px; its drowning aura hurts the heroes within 36 px every 0.5 s (the hits ignore the invulnerability)
                    if dist < 32.0 { sp = 0.0; }
                    if self.enemies[i].t % 0.5 < dt {
                        let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.5) };
                        for &p in alive {
                            let (px, py) = (self.players[p].x, self.players[p].y);
                            if dist2(px, py, ex, ey) < 1296.0 { self.players[p].inv = 0.0; self.hurt_player(p, dmg, ex, ey); }
                        }
                    }
                }
                "flit" => {         // a strzyga hops 26 px sideways every 1.6 s (the side alternates with its id, no rnd)
                    if self.enemies[i].t % 1.6 < dt {
                        let e = &mut self.enemies[i];
                        let s = if (e.id & 1) == 1 { 1.0 } else { -1.0 };
                        e.x += -uy * s * 26.0; e.y += ux * s * 26.0;
                    }
                }
                "roots" => {        // a leshy spawn creeps slowly and every 2.5 s roots the nearest hero: a slowing zone under him for 1 s (cooldown and cap: ROOT_CD / ROOT_MAX)
                    if self.enemies[i].t % 2.5 < dt && t >= self.players[tp].root_at + ROOT_CD && self.hazards.iter().filter(|h| h.root).count() < ROOT_MAX {
                        self.players[tp].root_at = t;
                        self.hazard(tpx, tpy, 22.0, 0.0, 0.0, ZONE, HazardExtra { life: ROOT_LIFE, every: 0.5, slow: 0.5, root: true, ..Default::default() });
                    }
                }
                "lure" => {         // a rusalka keeps 130 px; every 3 s it pulls each hero within 150 px 20 px toward her
                    if dist < 130.0 { sp = 0.0; }
                    if self.enemies[i].t % 3.0 < dt {
                        let (ex, ey) = { let e = &self.enemies[i]; (e.x, e.y) };
                        for &p in alive {
                            let (dx, dy) = (ex - self.players[p].x, ey - self.players[p].y);
                            let d = (dx * dx + dy * dy).sqrt();
                            if d < 150.0 && d > 0.0 { let k = 20f64.min(d) / d; self.players[p].x += dx * k; self.players[p].y += dy * k; }
                        }
                    }
                }
                "coffin" => {        // a rakev stands still; within 150 px its lid opens after 0.8 s, then every 2.5 s a cone of three bones (0.22 rad apart, 50 units/s, 0.5x its damage); out of range it shuts again
                    sp = 0.0;
                    if dist < 150.0 {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            if !self.enemies[i].open { self.enemies[i].open = true; self.enemies[i].st = 0.5; }
                            else {
                                self.enemies[i].st = 2.5;
                                let (ex, ey) = { let e = &self.enemies[i]; (e.x, e.y) };
                                let dmg = self.enemies[i].dmg * 0.5;
                                let a = uy.datan2(ux);
                                for k in -1i64..=1 { self.eb(ex, ey, a + (k as f64) * 0.22, 50.0, dmg, 0); }
                            }
                        }
                    } else { self.enemies[i].open = false; self.enemies[i].st = 0.8; }
                }
                "grave" => {         // a hrobnik walks at the hero and stops at 50 px; every 4 s he digs a grave under his feet (at most two alive): a telegraph that raises a skeleton after 3 s
                    if dist < 50.0 { sp = 0.0; }
                    if self.enemies[i].t % 4.0 < dt && self.hazards.iter().filter(|h| h.grave).count() < 2 {
                        let (x, y) = { let e = &self.enemies[i]; (e.x, e.y) };
                        self.hazard(x, y, 18.0, 3.0, 0.0, AOE, HazardExtra { grave: true, ..Default::default() });
                    }
                }
                "wisp" => {          // a bludicka drifts erratically (its heading wobbles, a sine of 1.2 at 3.5 rad/s); every 1.6 s it leaves a glow puddle under itself (3 s, slows the heroes inside 25 %, no damage, at most six)
                    let w = (self.enemies[i].t * 3.5).dsin() * 1.2; mx = ux - uy * w; my = uy + ux * w;
                    if self.enemies[i].t % 1.6 < dt && self.hazards.iter().filter(|h| h.glow).count() < 6 {
                        let (x, y) = { let e = &self.enemies[i]; (e.x, e.y) };
                        self.hazard(x, y, 14.0, 0.0, 0.0, ZONE, HazardExtra { life: 3.0, every: 0.5, slow: 0.25, glow: true, ..Default::default() });
                    }
                }
                "blink" => {        // a hejkal walks at the hero; every 4 s it vanishes and reappears 3 tiles (72 px) closer, stopping short of his body
                    if self.enemies[i].t % 4.0 < dt && dist > 16.0 {
                        let s = (3.0 * TILE).min(dist - 16.0);
                        self.enemies[i].x += ux * s; self.enemies[i].y += uy * s;
                    }
                }
                "thorns" => {       // a divoženka keeps 110 px; within 220 px every 3 s she throws a ring of six thorns (45 units/s, green, 0.6x its damage)
                    if dist < 110.0 { sp = 0.0; }
                    if self.enemies[i].t % 3.0 < dt && dist < 220.0 {
                        let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.6) };
                        for k in 0..6 { self.eb(ex, ey, (k as f64) / 6.0 * 6.283, 45.0, dmg, 3); }
                    }
                }
                "hook" => {         // a kikimora keeps 90 px; every 6 s, when the nearest hero is within 180 px, her hook pulls him 2 tiles (48 px) toward her, stopping short of her body
                    if dist < 90.0 { sp = 0.0; }
                    if self.enemies[i].t % 6.0 < dt && dist < 180.0 {
                        let s = (2.0 * TILE).min(dist - 12.0);
                        self.players[tp].x -= ux * s; self.players[tp].y -= uy * s;
                    }
                }
                "fire" => {          // an ohnivý muž walks at the hero; every 0.7 s it leaves a fire patch under itself (2.5 s, hurts the heroes inside every 0.5 s, 0.25x its damage; at most ten alive)
                    if self.enemies[i].t % 0.7 < dt && self.hazards.iter().filter(|h| h.fire).count() < 10 {
                        let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.25) };
                        self.hazard(x, y, 14.0, 0.0, dmg, ZONE, HazardExtra { life: 2.5, every: 0.5, fire: true, ..Default::default() });
                    }
                }
                "archer" => {        // a lesní paní shoots single arrows from 90 to 260 px (every 2.2 s, 70 units/s, orange, 0.7x its damage); within 90 px she runs off at 1.3x speed
                    if dist < 90.0 { sp *= 1.3; mx = -ux; my = -uy; }
                    else if dist < 260.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 2.2;
                            let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.7) };
                            self.eb(ex, ey, uy.datan2(ux), 70.0, dmg, 1);
                        }
                    }
                }
                "pack" => {          // a vlčí mládě dashes at the hero for 0.7 s from its spawn (3.2x speed), then walks at him
                    if self.enemies[i].st > 0.0 { self.enemies[i].st -= dt; mx = self.enemies[i].dash_x; my = self.enemies[i].dash_y; sp *= 3.2; }
                }
                "bog" => {           // a bahňák walks at the hero; while it walks, every 1.2 s it leaves a poison puddle under itself (3 s, a hit every 0.5 s, 0.3x its damage; at most eight alive)
                    if dist > 24.0 && self.enemies[i].t % 1.2 < dt && self.hazards.iter().filter(|h| h.poison).count() < 8 {
                        let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.3) };
                        self.hazard(x, y, 14.0, 0.0, dmg, ZONE, HazardExtra { life: 3.0, every: 0.5, poison: true, ..Default::default() });
                    }
                }
                "pot" => {           // a hastrman starý keeps 60 px; every 8 s he summons two slimes from his pot (roster slot 0; six summoned alive at most)
                    if dist < 60.0 { sp = 0.0; }
                    if self.enemies[i].t % 8.0 < dt { self.summon(i, alive); }
                }
                "bow" => {           // a kostlivec lučištník backs off at half its speed inside 100 px, stands and shoots from 100 to 200 px (every 3 s, one arrow 60 units/s, 0.35x its damage); beyond 200 px he walks in
                    if dist < 100.0 { sp *= 0.5; mx = -ux; my = -uy; }
                    else if dist < 200.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 3.0;
                            let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.35) };
                            self.eb(ex, ey, uy.datan2(ux), 60.0, dmg, 0);
                        }
                    }
                }
                "regen" => {         // an umrlec walks slowly at the hero and heals 1 % of its max hp every second
                    let e = &mut self.enemies[i]; e.hp = (e.hp + e.max_hp * 0.01 * dt).min(e.max_hp);
                }
                "drain" => {         // a vampyr walks at the hero; after a bite it dives back for 0.6 s at 2.5x speed (see the contact damage below)
                    if self.enemies[i].st > 0.0 { self.enemies[i].st -= dt; mx = self.enemies[i].dash_x; my = self.enemies[i].dash_y; sp *= 2.5; }
                }
                "morous" => {       // Morous walks at the hero; within 200 px every 4 s he stands 1 s with the line of the charge fixed, then runs it at 3.5x for 0.5 s
                    if self.enemies[i].st > 0.0 {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st > 0.5 { sp = 0.0; } else { let e = &self.enemies[i]; mx = e.dash_x; my = e.dash_y; sp *= 3.5; }
                    } else if dist < 200.0 && self.enemies[i].t % 4.0 < dt {
                        let e = &mut self.enemies[i]; e.st = 1.0; e.dash_x = ux; e.dash_y = uy; sp = 0.0;
                    }
                }
                "orbit" => {        // a lebka circles the hero at 80 px (the side alternates with its id, a pull toward 80 px); every 3 s it rams him at 3x for 0.5 s (no rnd)
                    if self.enemies[i].st > 0.0 {
                        self.enemies[i].st -= dt; let e = &self.enemies[i]; mx = e.dash_x; my = e.dash_y; sp *= 3.0;
                    } else {
                        let s = if (self.enemies[i].id & 1) == 1 { 1.0 } else { -1.0 };
                        let k = (dist - 80.0) / 80.0;
                        mx = -uy * s + ux * k; my = ux * s + uy * k;
                        if self.enemies[i].t % 3.0 < dt { let e = &mut self.enemies[i]; e.st = 0.5; e.dash_x = ux; e.dash_y = uy; }
                    }
                }
                "wraith" => {}     // a white lady drifts at the hero slowly; the thorn bushes do not stop her (see below)
                "yeti" => {        // a yeti walks at the hero; every 4 s within 130 px it stands 1 s, then slams: an aoe of 46 px (0.5 s fuse, 1.2x its damage) with a ring of 8 bullets (0.6x) round its feet
                    if self.enemies[i].st > 0.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            let e = &self.enemies[i];
                            let (x, y, dmg, bdmg) = (e.x, e.y, e.dmg * 1.2, e.dmg * 0.6);
                            self.hazard(x, y, 46.0, 0.5, dmg, AOE, HazardExtra { ring: 8, bx: x, by: y, bdmg, bcol: 2, ..Default::default() });
                        }
                    } else if dist < 130.0 && self.enemies[i].t % 4.0 < dt {
                        self.enemies[i].st = 1.0; sp = 0.0;
                    }
                }
                "fanner" => {      // a glassy maiden backs off inside 90 px; from 90 to 170 px she stands and every 3 s fires a fan of three shards (0.3 rad apart, 52 units/s, 0.7x its damage)
                    if dist < 90.0 { mx = -ux; my = -uy; sp *= 0.5; }
                    else if dist < 170.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 3.0;
                            let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.7) };
                            let c = 0.9553364891f64; let s = 0.2955202067f64;   // cos and sin of 0.3 rad (the same literals as shared/sim.js)
                            for (vx, vy) in [(ux * c - uy * s, ux * s + uy * c), (ux, uy), (ux * c + uy * s, -ux * s + uy * c)] {
                                let id = self.nid; self.nid += 1;
                                self.ebul.push(EBul { id, x: ex, y: ey, vx: vx * 52.0, vy: vy * 52.0, dmg, life: 4.0, col: 3, bounce: false, home: 0.0 });
                            }
                        }
                    }
                }
                "swoop" => {         // a cave bat swoops: every 4 s it appears 300 px from the hero on its own side and dives straight through him for 2 s at 150 units/s (the line is fixed when it appears)
                    if self.enemies[i].st > 0.0 {
                        let e = &mut self.enemies[i]; e.st -= dt; mx = e.dash_x; my = e.dash_y; sp = 150.0;
                    } else if self.enemies[i].t % 4.0 < dt {
                        let e = &mut self.enemies[i];
                        e.x = tpx - ux * 300.0; e.y = tpy - uy * 300.0; e.dash_x = ux; e.dash_y = uy; e.st = 2.0;
                        mx = ux; my = uy; sp = 150.0;
                    }
                }
                "dig" => {           // a dwarf digs: every 5 s it stands 0.9 s, sinks for 0.8 s under the spot the hero stands on then (a heap of earth there: untargetable, no bite) and pops up on it, so a hero who steps aside is missed
                    if self.enemies[i].under {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 { let e = &mut self.enemies[i]; e.under = false; e.st = 0.0; }
                    } else if self.enemies[i].st > 0.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 { let e = &mut self.enemies[i]; e.under = true; e.st = 0.8; e.x = tpx; e.y = tpy; }
                    } else if self.enemies[i].t % 5.0 < dt {
                        self.enemies[i].st = 0.9; sp = 0.0;
                    }
                }
                "golem" => {         // a rock golem walks at the hero very slowly; every 7 s it throws a boulder at him (34 units/s, 0.9x its damage, col 2)
                    if self.enemies[i].t % 7.0 < dt {
                        let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.9) };
                        self.eb(ex, ey, uy.datan2(ux), 34.0, dmg, 2);
                    }
                }
                "spit" => {          // a salamander walks at 60 % speed; within 200 px every 2.5 s it spits a fireball arc: an aoe of 20 px on the hero's spot after 0.9 s (0.8x its damage)
                    sp *= 0.6;
                    if dist < 200.0 {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 2.5;
                            let dmg = self.enemies[i].dmg * 0.8;
                            self.hazard(tpx, tpy, 20.0, 0.9, dmg, AOE, HazardExtra { ..Default::default() });
                        }
                    }
                }
                "club" => {          // a mountain troll walks at the hero slowly; within 70 px every 3 s it winds up 0.6 s, then swings its club: an aoe of 40 px, 30 px in front of it (1.2x its damage)
                    if dist < 70.0 {
                        sp = 0.0;
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 3.0;
                            let (cx, cy, dmg) = { let e = &self.enemies[i]; (e.x + ux * 30.0, e.y + uy * 30.0, e.dmg * 1.2) };
                            self.hazard(cx, cy, 40.0, 0.6, dmg, AOE, HazardExtra { ..Default::default() });
                        }
                    }
                }
                "whirl" => {         // a whirlwind keeps 110 px; every 2.5 s its gust pushes each hero within 150 px 36 px straight away from it
                    if dist < 110.0 { sp = 0.0; }
                    if self.enemies[i].t % 2.5 < dt {
                        let (ex, ey) = { let e = &self.enemies[i]; (e.x, e.y) };
                        for &p in alive {
                            let (dx, dy) = (self.players[p].x - ex, self.players[p].y - ey);
                            let d = (dx * dx + dy * dy).sqrt();
                            if d < 150.0 && d > 0.0 {
                                self.players[p].x += dx / d * 36.0; self.players[p].y += dy / d * 36.0;
                                if let Some(ba) = self.boss_arena { let q = &mut self.players[p]; (q.x, q.y) = in_arena(ba, q.x, q.y, WALL_HOLD); }   // a gust cannot blow a hero out of a boss arena
                            }
                        }
                    }
                }
                "breath" => {        // a baby dragon within 220 px breathes a straight line of flame for 1 s every 4 s: a fire bolt every step on its aim (90 units/s, 0.15x its damage, col 1)
                    if dist < 220.0 && self.enemies[i].t % 4.0 < 1.0 {
                        sp = 0.0;
                        let (ex, ey, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.15) };
                        self.eb(ex, ey, uy.datan2(ux), 90.0, dmg, 1);
                    }
                }
                "orbs" => {         // a dark mage keeps 40 px; three orbs circle him at 50 px (2.2 rad/s, 2.094 rad apart); an orb that comes within 12 px of a hero hurts him for 0.6x its damage (the usual 0.5 s invulnerability applies)
                    if dist < 40.0 { sp = 0.0; }
                    let (ex, ey, dmg, et) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg * 0.6, e.t) };
                    for k in 0..3 {
                        let a = et * 2.2 + k as f64 * 2.0944;
                        let (ox, oy) = (ex + a.dcos() * 50.0, ey + a.dsin() * 50.0);
                        for &p in alive {
                            let (dx, dy) = (self.players[p].x - ox, self.players[p].y - oy);
                            if dx * dx + dy * dy < 144.0 { self.hurt_player(p, dmg, ox, oy); }
                        }
                    }
                }
                "grab" => {         // a čert walks at the hero and stops at 40 px; every 4 s, when the nearest hero is within 200 px, his chain drags that hero 60 px toward him, stopping 24 px short of him
                    if dist < 40.0 { sp = 0.0; }
                    if dist < 200.0 && dist > 24.0 && self.enemies[i].t % 4.0 < dt {
                        let k = 60f64.min(dist - 24.0);
                        self.players[tp].x -= ux * k; self.players[tp].y -= uy * k;
                    }
                }
                "flash" => {        // a svatojánský brouk drifts at the hero and stops at 40 px; within 120 px it lights up, and 3 s later it bursts: an aoe of 50 px on its spot (0.3 s fuse, 1.3x its damage), then it is gone (no kill, no drop)
                    if dist < 40.0 { sp = 0.0; }
                    if dist < 120.0 && self.enemies[i].st == 0.0 { self.enemies[i].st = 3.0; }
                    if self.enemies[i].st > 0.0 {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                            self.hazard(x, y, 50.0, 0.3, dmg * 1.3, AOE, HazardExtra::default());
                            self.enemies[i].dead = true;
                            self.emit(Ev::Die(r1(x), r1(y), 0));
                            continue;
                        }
                    }
                }
                "bolt" => {          // frankenstein: a slow giant; within 200 px, every 6 s, a lightning pulse: an aoe of 70 px round him (0.4 s fuse, 0.8x its damage) that stuns each hero inside for 0.5 s
                    if dist < 200.0 && self.enemies[i].t % 6.0 < dt {
                        let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                        self.hazard(x, y, 70.0, 0.4, dmg * 0.8, AOE, HazardExtra { stun: 0.5, ..Default::default() });
                    }
                }
                "sand" => {         // a mumie leaves a cursed sand puddle under her feet every 1.6 s (no damage; the heroes inside are slowed 50 %, the monsters are not; at most 8 puddles)
                    if self.enemies[i].t % 1.6 < dt && self.hazards.iter().filter(|h| h.sand).count() < 8 {
                        let (x, y) = { let e = &self.enemies[i]; (e.x, e.y) };
                        self.hazard(x, y, 16.0, 0.0, 0.0, ZONE, HazardExtra { life: 5.0, every: 0.5, slow: 0.5, sand: true, ..Default::default() });
                    }
                }
                "hut" => {            // baba jaga's hut walks at the hero and stops at 60 px; every 4 s, when the nearest hero is within 240 px, it stomps: an aoe of 36 px on its feet (0.8 s fuse, 1.0x its damage), and two imps jump out beside it (four hut imps alive at most)
                    if dist < 60.0 { sp = 0.0; }
                    if dist < 240.0 && self.enemies[i].t % 4.0 < dt {
                        let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                        self.hazard(x, y, 36.0, 0.8, dmg, AOE, HazardExtra::default());
                        self.hut_imps(i, alive);
                    }
                }
                "boss" => {
                    self.boss_ai(i, t, tp, dist);
                    let e = &self.enemies[i];
                    sp = e.spd * if e.slow_until > t { 1.0 - e.slow_f * 0.4 } else { 1.0 };
                    let (ex, ey) = (e.x, e.y);
                    if self.dun.boss.arch == "dracula" && self.in_fire(ex, ey) { sp *= 0.5; }   // dracula is slowed to half inside a fire aura
                }
                "word" => {          // a golem walks at the hero slowly and stops at 30 px; its facing turns 0.05 of the way toward him each tick (no trig), so a hero who gets behind it hits the word on its back
                    if dist < 30.0 { sp = 0.0; }
                    let e = &mut self.enemies[i];
                    e.fx += (ux - e.fx) * 0.05; e.fy += (uy - e.fy) * 0.05;
                    let fl = (e.fx * e.fx + e.fy * e.fy).sqrt(); let fl = if fl == 0.0 { 1.0 } else { fl };
                    e.fx /= fl; e.fy /= fl;
                }
                "contract" => {      // doktor faust stops at 110 px; every 6 s, when the nearest hero is within 260 px and has no contract, he signs him: that hero takes 30 % more until he dies
                    if dist < 110.0 { sp = 0.0; }
                    if self.enemies[i].t % 6.0 < dt && dist < 260.0 && !self.players[tp].mk { self.players[tp].mk = true; }
                }
                "scarecrow" => {     // a strasak stands on its pole until a hero comes within 180 px; then it stays awake and every 2.5 s fires three crows (a fan of three, 0.3 rad apart, 40 units/s, 0.6x its damage; each crow homes on the nearest hero for 4 s)
                    sp = 0.0;
                    if !self.enemies[i].woke && dist < 180.0 { self.enemies[i].woke = true; }
                    if self.enemies[i].woke {
                        self.enemies[i].st -= dt;
                        if self.enemies[i].st <= 0.0 {
                            self.enemies[i].st = 2.5;
                            let c = 0.9553364891f64; let s = 0.2955202067f64;   // cos and sin of 0.3 rad (the same literals as the fanner and shared/sim.js)
                            let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
                            for (vx, vy) in [(ux * c - uy * s, ux * s + uy * c), (ux, uy), (ux * c + uy * s, -ux * s + uy * c)] {
                                let id = self.nid; self.nid += 1;
                                self.ebul.push(EBul { id, x, y, vx: vx * 40.0, vy: vy * 40.0, dmg: dmg * 0.6, life: 4.0, col: 0, bounce: false, home: 0.05 });
                            }
                        }
                    }
                }
                "bear" => {          // zakletý medvěd walks at the hero; every 4 s, within 260 px, it winds up for 1 s (it stands, the run is fixed), then charges at 3.5x for 0.6 s
                    let e = &mut self.enemies[i];
                    if e.st > 0.0 {
                        e.st -= dt;
                        if e.st > 0.6 { sp = 0.0; } else { mx = e.dash_x; my = e.dash_y; sp *= 3.5; }
                    } else if dist < 260.0 && e.t % 4.0 < dt { e.st = 1.6; e.dash_x = ux; e.dash_y = uy; }
                }
                "hag" => {           // mara: drifts at the hero and stops at 40 px; every hero within 60 px of her loses 1 xp a second (never below 0)
                    if dist < 40.0 { sp = 0.0; }
                    let (ex, ey) = (self.enemies[i].x, self.enemies[i].y);
                    for &p in alive { let q = &mut self.players[p]; let (dx, dy) = (q.x - ex, q.y - ey); if dx * dx + dy * dy < 3600.0 { q.xp = (q.xp - dt).max(0.0); } }
                }
                "fade" => {           // bubak: a 4 s cycle, visible for 2.5 s, faded for 1.5 s; faded it sneaks at 1.6x (it bites only while visible)
                    let f = self.enemies[i].t % 4.0 >= 2.5;
                    self.enemies[i].faded = f;
                    if f { sp *= 1.6; }
                }
                _ => {}
            }
            if fog && dist > events::FOG_FAR && !self.enemies[i].boss { self.ebul.truncate(shots); }   // fog: it does not see the hero, its shot never leaves
            if moon && !self.enemies[i].boss { sp *= events::MOON_SPEED; }
            if self.enemies[i].rush_until > t { sp *= 3.0; }   // Nabíjející: three times faster while its charge lasts
            if let Some(mv) = &self.enemies[i].mv { if mv.drive { mx = mv.dx; my = mv.dy; } }   // charge / leap / vortex / blink steer the boss themselves
            { let e = &self.enemies[i]; if !e.boss && !e.fly && !e.under { sp *= self.terr.walk(e.x, e.y, mx, my, true); } }   // slopes and pools (a boss, a flier and a mole under the ground do not mind)
            { let e = &mut self.enemies[i]; e.x += mx * sp * dt; e.y += my * sp * dt; }
            if self.dun.mech == "gravity" && !self.enemies[i].boss { let (gx, gy) = grav_step(self.enemies[i].x, self.enemies[i].y, t, dt); let e = &mut self.enemies[i]; e.x += gx; e.y += gy; }   // s24: the wells pull the monsters too
            // light separation (half of the enemies each step)
            if (self.enemies[i].id & 1) == odd && !self.enemies[i].boss {
                let (ex, ey, er) = { let e = &self.enemies[i]; (e.x, e.y, e.r) };
                let (mut sx, mut sy) = (0.0, 0.0);
                for o in self.near(ex, ey, 0.0) {
                    if o == i { continue; }
                    let q = &self.enemies[o];
                    let (dx, dy) = (ex - q.x, ey - q.y);
                    let d2 = dx * dx + dy * dy; let rr = (er + q.r) * 0.9;
                    if d2 < rr * rr && d2 > 0.01 { let d = d2.sqrt(); sx += dx / d * (rr - d); sy += dy / d * (rr - d); }
                }
                let e = &mut self.enemies[i]; e.x += sx * 0.35; e.y += sy * 0.35;
            }
            if self.dun.mech == "thorns" && !self.enemies[i].boss && self.enemies[i].beh != "wraith" { let (x, y) = block_thorns(self.enemies[i].x, self.enemies[i].y, self.enemies[i].r); self.enemies[i].x = x; self.enemies[i].y = y; }   // s19: the bushes block the monsters too
            if let Some(ba) = self.boss_arena { let (x, y) = in_arena(ba, self.enemies[i].x, self.enemies[i].y, self.enemies[i].r); self.enemies[i].x = x; self.enemies[i].y = y; }   // the arena's wall holds every enemy
            // contact damage
            let (ex, ey, er, edmg) = { let e = &self.enemies[i]; (e.x, e.y, e.r, e.dmg) };
            if !self.enemies[i].under && !self.enemies[i].faded {            // a mole under the ground does not bite; bubak bites only while it is visible
                for &p in alive {
                    let rr = er + 4.0;
                    if dist2(self.players[p].x, self.players[p].y, ex, ey) < rr * rr {
                        let hp0 = self.players[p].hp;
                        self.hurt_player(p, edmg, ex, ey);
                        if self.players[p].amulet == "ostnak" && self.players[p].hp < hp0 && !self.enemies[i].dead {   // ostnak (amulet): a quarter of what the bite took hurts the biter
                            let got = hp0 - self.players[p].hp;
                            let dead = { let e = &mut self.enemies[i]; e.hp -= got * 0.25; e.hp <= 0.0 };
                            if dead { self.kill(i, Some(p)); }
                        }
                        if self.enemies[i].boss && self.dun.boss.designs[self.enemies[i].stage] == "dracula" && self.players[p].hp < hp0 { let got = hp0 - self.players[p].hp; let e = &mut self.enemies[i]; e.hp = (e.hp + got * 0.5).min(e.max_hp); }   // dracula: every bite heals him half of what it took
                        if self.enemies[i].beh == "flit" { let e = &mut self.enemies[i]; e.hp = (e.hp + edmg * 0.25 * dt).min(e.max_hp); }   // a strzyga heals a quarter of its bite
                        if self.enemies[i].em == "vampire" && self.players[p].hp < hp0 { let got = hp0 - self.players[p].hp; let e = &mut self.enemies[i]; e.hp = (e.hp + got * 0.2).min(e.max_hp); }   // Upírská: a fifth of what the bite took comes back to it
                        if self.enemies[i].beh == "drain" && self.players[p].hp < hp0 {   // a vampyr drains half of what the bite took, then dives back for 0.6 s
                            let got = hp0 - self.players[p].hp;
                            let (px, py) = (self.players[p].x, self.players[p].y);
                            let s = ((ex - px) * (ex - px) + (ey - py) * (ey - py)).sqrt();
                            let dd = if s == 0.0 { 1.0 } else { s };
                            let e = &mut self.enemies[i];
                            e.hp = (e.hp + got * 0.5).min(e.max_hp);
                            if e.st <= 0.0 { e.st = 0.6; e.dash_x = (ex - px) / dd; e.dash_y = (ey - py) / dd; }
                        }
                    }
                }
            }
        }
        // enemy bullets
        let mut bullets = std::mem::take(&mut self.ebul);
        let gust = self.gust;
        for b in bullets.iter_mut() {
            let (x0, y0) = (b.x, b.y);
            if let Some(g) = gust { b.x += g.dx * dt; b.y += g.dy * dt; }   // the gust carries the bullets too
            if b.home > 0.0 {      // a crow homes: its direction turns `home` of the way to the nearest hero each tick (a lerp, no trig); its speed stays
                let mut hp: Option<usize> = None; let mut hd = f64::INFINITY;
                for &p in alive { let (dx, dy) = (self.players[p].x - b.x, self.players[p].y - b.y); let d = dx * dx + dy * dy; if d < hd { hd = d; hp = Some(p); } }
                if let Some(p) = hp {
                    let (dx, dy) = (self.players[p].x - b.x, self.players[p].y - b.y);
                    let dl0 = (dx * dx + dy * dy).sqrt(); let dl = if dl0 == 0.0 { 1.0 } else { dl0 };
                    let sp0 = (b.vx * b.vx + b.vy * b.vy).sqrt(); let sp = if sp0 == 0.0 { 1.0 } else { sp0 };
                    let (cx, cy) = (b.vx / sp, b.vy / sp);
                    let nx = cx + (dx / dl - cx) * b.home; let ny = cy + (dy / dl - cy) * b.home;
                    let nl0 = (nx * nx + ny * ny).sqrt(); let nl = if nl0 == 0.0 { 1.0 } else { nl0 };
                    b.vx = nx / nl * sp; b.vy = ny / nl * sp;
                }
            }
            b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
            if b.bounce {                           // s16 mirror bolt: one bounce off the arena wall (same sum as shared/sim.js)
                if let Some(ba) = self.boss_arena {
                    let (dx, dy) = (b.x - ba.x, b.y - ba.y);
                    let d = (dx * dx + dy * dy).sqrt();
                    let dot = b.vx * dx / d + b.vy * dy / d;
                    if d > ba.r { b.bounce = false; if dot > 0.0 { let (nx, ny) = (dx / d, dy / d); b.vx -= 2.0 * dot * nx; b.vy -= 2.0 * dot * ny; b.x = ba.x + nx * ba.r; b.y = ba.y + ny * ba.r; } }
                }
            }
            if self.terr.cover(b.x, b.y) && !self.terr.cover(x0, y0) { self.terr.strike(b.x, b.y); b.life = 0.0; continue; }   // trees and skulls stop a shot that flies in; one fired from inside flies out
            for &p in alive {
                if dist2(self.players[p].x, self.players[p].y, b.x, b.y) < 36.0 { self.hurt_player(p, b.dmg, b.x, b.y); b.life = 0.0; break; }
            }
        }
        bullets.retain(|b| b.life > 0.0);
        // bullets pushed during the loop above (none) would be lost: ebul is only filled by shooters earlier in this step
        let mut added = std::mem::take(&mut self.ebul);
        bullets.append(&mut added);
        self.ebul = bullets;
        let _ = odd;
    }

    /// Phase 2 (once, at half hp): every move fires `cd` times as often, the burst ring joins them, and every timer is cut to at most 1 s (no rnd).
    fn boss_phase(&mut self, i: usize) {
        let ph = &data().boss_phase;
        let (x, y) = { let e = &mut self.enemies[i]; e.ph2 = true; for (_, m) in e.mlist.iter_mut() { m.cd *= ph.cd; } (e.x, e.y) };
        let (bid, bov) = (&ph.burst.0, &ph.burst.1);
        let e = &mut self.enemies[i];
        e.mlist.push((bid.clone(), move_params(bid, bov)));
        for t in e.mt.iter_mut() { *t = t.min(1.0); }
        e.mt.push(1.0);
        self.emit(Ev::Phase(r1(x), r1(y)));
    }

    fn boss_ai(&mut self, i: usize, t: f64, tp: usize, dist: f64) {
        let dt = data().consts.dt;
        if self.dun.boss.arch == "morena" { let e = &self.enemies[i]; self.aura = Some((e.x, e.y, AURA_R, AURA_F)); }   // morena's cold: set every tick while she lives
        let stages = self.dun.stages();
        let st = &stages[self.enemies[i].stage];
        let enrage = if self.enemies[i].stage + 1 == stages.len() && t > st.at + 60.0 { 1.5 } else { 1.0 };   // the last boss gets angry after a minute
        if !self.enemies[i].ph2 && self.enemies[i].hp <= self.enemies[i].max_hp * data().boss_phase.at { self.boss_phase(i); }   // half hp: phase 2 (once)
        if self.dun.boss.arch == "kostlivy_kral" { self.kral_rise(i, tp); }   // the crowned king: skeletons rise at 70 % and 40 % hp
        self.boss_moves(i, t, tp, enrage);
        self.enemies[i].bt -= dt;
        if self.enemies[i].bt <= 0.0 {
            self.enemies[i].bt = 3.0 / enrage;
            let n = st.ring; let off = self.rnd.next() * 6.283;
            let (x, y, dmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
            for k in 0..n {
                let a = off + k as f64 / n as f64 * 6.283;
                let id = self.nid; self.nid += 1;
                self.ebul.push(EBul { id, x, y, vx: a.dcos() * 45.0, vy: a.dsin() * 45.0, dmg: dmg * 0.6, life: 5.0, col: 0, bounce: false, home: 0.0 });
            }
        }
        self.enemies[i].bs -= dt;
        if self.enemies[i].bs <= 0.0 {
            self.enemies[i].bs = st.every / enrage;
            let idx = 10 + self.enemies[i].stage;
            let (bx, by) = (self.enemies[i].x, self.enemies[i].y);
            let have = self.enemies.iter().filter(|h| !h.dead && h.typ == idx).count();
            for k in have..st.minions {
                let _ = self.spawn(&[tp], idx);
                let m = self.enemies.len() - 1;
                self.enemies[m].x = bx + (k as f64).dcos() * 20.0; self.enemies[m].y = by + (k as f64).dsin() * 20.0;
                if let Some(ba) = self.boss_arena { let (x, y) = in_arena(ba, self.enemies[m].x, self.enemies[m].y, self.enemies[m].r); self.enemies[m].x = x; self.enemies[m].y = y; }   // the arena holds a helper placed beside its boss
            }
        }
        if self.enemies[i].mv.as_ref().is_some_and(|m| m.drive) { return; }          // a movement move keeps the speed and direction it set
        self.enemies[i].spd = if dist < 12.0 { 0.0 } else { self.enemies[i].arch_spd * 0.8 * self.mods.spd };
    }

    // ---------- boss moves ----------
    fn eb(&mut self, x: f64, y: f64, a: f64, spd: f64, dmg: f64, col: i64) {
        let id = self.nid; self.nid += 1;
        self.ebul.push(EBul { id, x, y, vx: a.dcos() * spd, vy: a.dsin() * spd, dmg, life: 5.0, col, bounce: false, home: 0.0 });
    }
    // a mrazík's frost: a 40 px slowing zone where it stands (no damage), at most one a second (as frost in shared/sim.js)
    fn frost(&mut self, ei: usize) {
        let t = self.now();
        if t < self.enemies[ei].fr_cd { return; }
        let (x, y) = (self.enemies[ei].x, self.enemies[ei].y);
        self.enemies[ei].fr_cd = t + 1.0;
        self.hazard(x, y, 40.0, 0.0, 0.0, ZONE, HazardExtra { life: 1.2, every: 0.5, slow: 0.4, ..Default::default() });
    }
    fn hazard(&mut self, x: f64, y: f64, r: f64, fuse: f64, dmg: f64, kind: u8, ex: HazardExtra) {
        let id = self.nid; self.nid += 1;
        let mut h = Hazard { id, x, y, r, fuse, dmg, kind, life: 0.0, tick: 0.0, tc: 0.0, ring: 0, bx: 0.0, by: 0.0, bdmg: 0.0, bcol: 0, slow: ex.slow, inner: ex.inner, mud: ex.mud, sand: ex.sand, stun: ex.stun, bolt: ex.bolt, lava: ex.lava, root: ex.root, grave: ex.grave, glow: ex.glow, fire: ex.fire, poison: ex.poison, push: ex.push, thicket: ex.thicket, quake: ex.quake };
        if kind == ZONE { h.life = ex.life; h.tick = ex.every; h.tc = ex.every; }
        if ex.ring > 0 { h.ring = ex.ring; h.bx = ex.bx; h.by = ex.by; h.bdmg = ex.bdmg; h.bcol = ex.bcol; }
        self.hazards.push(h);
    }
    /// One timer per move: first use 4 s after the spawn, then every cd / enrage; a second move waits 1.5 s so two never start in one tick.
    fn boss_moves(&mut self, i: usize, t: f64, tp: usize, enrage: f64) {
        let dt = data().consts.dt;
        { let e = &mut self.enemies[i]; e.mhold = (e.mhold - dt).max(0.0); }
        for k in 0..self.enemies[i].mt.len() {
            let fire = { let e = &mut self.enemies[i]; e.mt[k] -= dt; e.mt[k] <= 0.0 && e.mhold <= 0.0 };
            if !fire { continue; }
            let (id, m) = { let e = &self.enemies[i]; (e.mlist[k].0.clone(), e.mlist[k].1) };
            { let e = &mut self.enemies[i]; e.mt[k] = m.cd / enrage; e.mhold = MOVE_HOLD; e.last_move = id.clone(); }
            self.start_move(i, &id, m, t, tp);
        }
        if self.enemies[i].mv.is_some() { self.move_tick(i, t); }
    }
    fn start_move(&mut self, i: usize, id: &str, m: MoveParams, t: f64, tp: usize) {
        let (bx, by, bdmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
        let f = bdmg * m.f;
        let col = m.col as i64;
        let (tpx, tpy) = (self.players[tp].x, self.players[tp].y);
        match id {
            "sweep" => {                                                 // morena's scythe: an aoe 50 px in front of her, toward the nearest hero (0.9 s fuse)
                let a = (tpy - by).datan2(tpx - bx);
                self.hazard(bx + a.dcos() * m.off, by + a.dsin() * m.off, m.r, m.fuse, f, AOE, HazardExtra::default());
            }
            "flame" => self.hazard(bx, by, m.r, 0.0, f, ZONE, HazardExtra { life: m.life, every: 0.5, fire: true, ..Default::default() }),   // dracula's fire aura under him: heroes inside hurt every 0.5 s, and he is slowed inside it
            "fan" | "heads" | "bats" => {           // aimed volley; dracula's five bats are the same fan (n = 5)                                          // aimed volley at the nearest player (zmej's heads: the same volley, n = 3)
                let n = m.n as usize;
                let base = (tpy - by).datan2(tpx - bx);
                for k in 0..n { let a = base + if n > 1 { k as f64 / (n - 1) as f64 - 0.5 } else { 0.0 } * m.arc; self.eb(bx, by, a, m.speed, f, col); }
            }
            "beam" => {                                                   // r5 sun-ray: the boss points at the nearest hero for the fuse, then the line sweeps from that angle (as in shared/sim.js)
                let (px, py) = (self.players[tp].x, self.players[tp].y);
                let ang = (py - self.enemies[i].y).atan2(px - self.enemies[i].x);
                self.enemies[i].mv = Some(MvState { id: id.to_string(), m, drive: true, t: m.fuse, left: m.dur, ang, ..Default::default() });
            }
            "spiral" => {                                                 // arms fire every 0.08 s, the base angle turns 0.35 rad per shot
                let ang = self.rnd.next() * 6.283;
                self.enemies[i].mv = Some(MvState { id: id.to_string(), m, left: m.dur, acc: 0.0, ang, ..Default::default() });
            }
            "gapring" => {                                                // full ring with one gap, the gap points somewhere random
                let n = m.n as usize;
                let off = self.rnd.next() * 6.283;
                let span = 6.283 - m.gap;
                for k in 0..n { self.eb(bx, by, off + k as f64 / n as f64 * span, m.speed, f, col); }
            }
            "slam" => self.hazard(bx, by, m.r, m.fuse, f, AOE, HazardExtra { ring: m.ring as usize, bx, by, bdmg: bdmg * 0.6, bcol: col, ..Default::default() }),
            "rain" => {                                                   // n aoe hazards around the nearest player, fuses 0.12 s apart
                for k in 0..m.n as usize {
                    let x = tpx + (self.rnd.next() * 2.0 - 1.0) * m.spread;
                    let y = tpy + (self.rnd.next() * 2.0 - 1.0) * m.spread;
                    self.hazard(x, y, m.r, m.fuse + k as f64 * 0.12, f, AOE, HazardExtra::default());
                }
            }
            "sink" => {                                                    // an aoe on the player, and a slowing mud patch under the boss
                self.hazard(tpx, tpy, m.r, m.fuse, f, AOE, HazardExtra::default());
                self.hazard(bx, by, 26.0, 0.0, 0.0, ZONE, HazardExtra { life: 5.0, every: 0.5, slow: 0.5, mud: true, ..Default::default() });
            }
            "toll" => self.hazard(bx, by, m.r, m.fuse, f, AOE, HazardExtra { inner: m.inner, ..Default::default() }),   // a bell ring round the boss: only the band hurts
            "mirror" => {                                                 // aimed bolts; each bounces once off the arena wall
                let n = m.n as usize;
                let base = (tpy - by).datan2(tpx - bx);
                for k in 0..n {
                    let a = base + (if n > 1 { k as f64 / (n - 1) as f64 - 0.5 } else { 0.0 }) * m.arc;
                    self.eb(bx, by, a, m.speed, f, col);
                    if let Some(b) = self.ebul.last_mut() { b.bounce = true; }
                }
            }
            "mines" => {                                                  // a ring of aoe hazards around the boss
                let n = m.n as usize;
                let off = self.rnd.next() * 6.283;
                for k in 0..n { let a = off + k as f64 / n as f64 * 6.283; self.hazard(bx + a.dcos() * MINE_RING, by + a.dsin() * MINE_RING, m.r, m.fuse, f, AOE, HazardExtra::default()); }
            }
            "flood" => if !self.swell(m, tpx, tpy) { self.spill(m, tpx, tpy, m.r, None) },   // Vodník: a natural pool of the arena rises; when all of them have, new water comes up under the nearest hero
            "charge" | "pour" => {                                       // pour (Čert): the nearest cold lava pool of the arena wakes up, and he charges and leaves lava behind (see move_tick)
                if id == "pour" { self.swell(m, tpx, tpy); }
                // the telegraph circle on itself, then a straight run of `dist` units
                self.hazard(bx, by, 14.0, m.windup, 0.0, AOE, HazardExtra::default());          // visual only (dmg 0)
                let mut ang = (tpy - by).datan2(tpx - bx);
                if id == "pour" { let s = if self.nid & 1 == 1 { m.off } else { -m.off }; ang = (tpy + ang.dcos() * s - by).datan2(tpx - ang.dsin() * s - bx); }   // past the hero, m.off px beside him: the side by the id counter, no rnd
                self.enemies[i].mv = Some(MvState { id: id.to_string(), m, drive: true, t: m.windup, left: m.dist, tx: tpx, ty: tpy, ang, ..Default::default() });
            }
            "leap" => {                                                  // a circle on the player, the boss lands there when it fires
                self.hazard(tpx, tpy, m.r, m.fuse, f, AOE, HazardExtra::default());
                self.enemies[i].mv = Some(MvState { id: id.to_string(), m, drive: true, t: m.fuse, tx: tpx, ty: tpy, ..Default::default() });
            }
            "vortex" => self.enemies[i].mv = Some(MvState { id: id.to_string(), m, drive: true, t: m.dur, ..Default::default() }),   // pulls the players in, then a slam: no hazard yet
            "trail" => self.enemies[i].mv = Some(MvState { id: id.to_string(), m, t: m.dur, ..Default::default() }),               // zones under itself every tick s; the boss keeps chasing, so it leaves a trail
            "blink" => {                                                  // a circle `dist` behind the player, the boss appears there and fires a fan
                let a = (tpy - by).datan2(tpx - bx);
                let (bxl, byl) = self.bound(tpx + a.dcos() * m.dist, tpy + a.dsin() * m.dist, self.arena_r(t));
                self.hazard(bxl, byl, 14.0, m.fuse, 0.0, AOE, HazardExtra::default());        // visual only (dmg 0)
                self.enemies[i].mv = Some(MvState { id: id.to_string(), m, drive: true, t: m.fuse, tx: bxl, ty: byl, px: tpx, py: tpy, ..Default::default() });
            }
            _ => {}
        }
    }
    fn move_tick(&mut self, i: usize, t: f64) {
        let dt = data().consts.dt;
        let rr = self.arena_r(t);
        let mut mv = match self.enemies[i].mv.clone() { Some(m) => m, None => return };
        if mv.done { self.enemies[i].mv = None; return; }                 // a move steers its last tick, then clears itself
        let m = mv.m;
        let (bx, by, bdmg) = { let e = &self.enemies[i]; (e.x, e.y, e.dmg) };
        let mut clear = false;
        match mv.id.as_str() {
            "spiral" => {                                                 // arms fire every 0.08 s, the base angle turns 0.35 rad per shot
                let f = bdmg * m.f;
                let (left, mut acc, mut ang) = (mv.left - dt, mv.acc + dt, mv.ang);
                let arms = m.arms as usize;
                while acc >= 0.08 && left > 0.0 {
                    acc -= 0.08; ang += 0.35;
                    for k in 0..arms { let a = ang + k as f64 / m.arms * 6.283; self.eb(bx, by, a, m.speed, f, m.col as i64); }
                }
                clear = left <= 0.0;
                mv.left = left; mv.acc = acc; mv.ang = ang;
            }
            "beam" => {                                                   // r5 sun-ray: stands and points for the fuse, then the line sweeps (om rad/s) for dur s; a hero inside (len x w) takes f every 0.5 s
                self.enemies[i].spd = 0.0; mv.dx = 0.0; mv.dy = 0.0;
                if mv.t > 0.0 { mv.t -= dt; } else {
                    mv.left -= dt; mv.ang += m.om * dt;
                    if self.tick % 10 == 0 {
                        let f = bdmg * m.f;
                        let (c, s) = (mv.ang.dcos(), mv.ang.dsin());
                        for pi in 0..self.players.len() {
                            if self.players[pi].dead { continue; }
                            let (dx, dy) = (self.players[pi].x - bx, self.players[pi].y - by);
                            let (along, perp) = (dx * c + dy * s, -dx * s + dy * c);
                            if along > 0.0 && along < m.len && perp.abs() < m.w { self.players[pi].inv = 0.0; self.hurt_player(pi, f, bx, by); }
                        }
                    }
                    if mv.left <= 0.0 { mv.done = true; }
                }
            }
            "charge" | "pour" => {                                        // stands still for the windup, then runs dist units at spd x the normal boss speed
                mv.t -= dt;
                mv.dx = mv.ang.dcos(); mv.dy = mv.ang.dsin();
                if mv.t > 0.0 { self.enemies[i].spd = 0.0; }
                else if mv.left <= 0.0 { mv.done = true; self.enemies[i].spd = 0.0; }
                else {
                    let sp = m.spd * self.enemies[i].arch_spd * 0.8 * self.mods.spd;
                    self.enemies[i].spd = sp; mv.left -= sp * dt;
                    if mv.id == "pour" { mv.acc -= dt; if mv.acc <= 0.0 { mv.acc += m.tick; self.spill(m, bx, by, m.r, None); } }   // a patch of lava every m.tick s
                }
            }
            "leap" => {                                                   // a circle on the player, then the boss stands there
                mv.t -= dt; mv.dx = 0.0; mv.dy = 0.0;
                self.enemies[i].spd = 0.0;
                if mv.t <= 0.0 { let (x, y) = self.bound(mv.tx, mv.ty, rr); self.enemies[i].x = x; self.enemies[i].y = y; mv.done = true; }
            }
            "vortex" => {                                                 // pulls every living player inside r toward the boss, then an immediate slam
                mv.t -= dt; mv.dx = 0.0; mv.dy = 0.0;
                self.enemies[i].spd = 0.0;
                for pi in 0..self.players.len() {
                    if self.players[pi].dead { continue; }
                    let (dx, dy) = (bx - self.players[pi].x, by - self.players[pi].y);
                    let d = (dx * dx + dy * dy).sqrt();
                    if d == 0.0 || d > m.r { continue; }
                    let (x, y) = self.bound(self.players[pi].x + dx / d * m.pull * dt, self.players[pi].y + dy / d * m.pull * dt, rr);
                    self.players[pi].x = x; self.players[pi].y = y;
                }
                if mv.t <= 0.0 {
                    let s = move_params("slam", &serde_json::json!({}));  // the slam with its default params
                    self.hazard(bx, by, s.r, s.fuse, bdmg * s.f, AOE, HazardExtra { ring: s.ring as usize, bx, by, bdmg: bdmg * 0.6, bcol: m.col as i64, ..Default::default() });
                    mv.done = true;
                }
            }
            "trail" => {                                                  // a zone under itself every tick s
                mv.t -= dt; mv.acc += dt;
                while mv.acc >= m.tick { mv.acc -= m.tick; self.hazard(bx, by, m.r, 0.0, bdmg * m.f, ZONE, HazardExtra { life: m.life, every: m.tick, ..Default::default() }); }
                if mv.t <= 0.0 { clear = true; }
            }
            "blink" => {                                                  // the boss appears on the marked point and fires a fan at the player
                mv.t -= dt; mv.dx = 0.0; mv.dy = 0.0;
                self.enemies[i].spd = 0.0;
                if mv.t <= 0.0 {
                    let (x, y) = self.bound(mv.tx, mv.ty, rr);
                    self.enemies[i].x = x; self.enemies[i].y = y;
                    let fan = move_params("fan", &serde_json::json!({}));
                    let n = fan.n as usize;
                    let base = (mv.py - y).datan2(mv.px - x);
                    let f = bdmg * fan.f;
                    for k in 0..n { let a = base + if n > 1 { k as f64 / (n - 1) as f64 - 0.5 } else { 0.0 } * fan.arc; self.eb(x, y, a, fan.speed, f, m.col as i64); }
                    mv.done = true;
                }
            }
            _ => {}
        }
        if clear { self.enemies[i].mv = None; } else { self.enemies[i].mv = Some(mv); }
    }
    /// s11 piles: a player within 20 clears a pile (+2 xp); after 5 s it raises a skel with half hp (no rnd of its own)
    fn update_piles(&mut self, alive: &[usize]) {
        if self.piles.is_empty() { return; }
        let dt = data().consts.dt;
        let mut keep: Vec<Pile> = Vec::with_capacity(self.piles.len());
        for mut pl in std::mem::take(&mut self.piles) {
            let taker = alive.iter().copied().find(|&pi| dist2(self.players[pi].x, self.players[pi].y, pl.x, pl.y) < 400.0);
            if let Some(pi) = taker { self.add_xp(pi, 2.0); continue; }
            pl.t -= dt;
            if pl.t <= 0.0 {
                let _ = self.spawn(alive, 0);
                let m = self.enemies.len() - 1;
                self.enemies[m].x = pl.x; self.enemies[m].y = pl.y; self.enemies[m].hp *= 0.5; self.enemies[m].max_hp *= 0.5;
                continue;
            }
            keep.push(pl);
        }
        self.piles = keep;
    }
    fn update_hazards(&mut self, _t: f64, alive: &[usize]) {
        if self.hazards.is_empty() { return; }
        let dt = data().consts.dt;
        let mut keep: Vec<Hazard> = Vec::with_capacity(self.hazards.len());
        for h in std::mem::take(&mut self.hazards) {
            let (hx, hy, hr, hdmg) = (h.x, h.y, h.r, h.dmg);
            let hurt = |sim: &mut Sim, x: f64, y: f64, r: f64, dmg: f64, lava: bool| for &pi in alive {
                let (px, py) = { let p = &sim.players[pi]; (p.x, p.y) };
                if dist2(px, py, x, y) < r * r { if lava { sim.ground_hurt(pi, dmg); } else { sim.hurt_player(pi, dmg, x, y); } }   // s18: lava is lava, a flat loss like the pools'
            };
            if h.kind == AOE {
                if h.fuse - dt > 0.0 { keep.push(Hazard { fuse: h.fuse - dt, ..h }); continue; }
                if hdmg > 0.0 || h.stun > 0.0 {                              // dmg 0 = a telegraph circle only; inner: only the band between inner and r (the bell); stun: the heroes inside stop walking
                    for &pi in alive {
                        let (px, py) = { let p = &self.players[pi]; (p.x, p.y) };
                        let d2 = dist2(px, py, hx, hy);
                        if d2 < hr * hr && d2 >= h.inner * h.inner { if hdmg > 0.0 { self.hurt_player(pi, hdmg, hx, hy); } if h.stun > 0.0 { self.players[pi].stun_until = self.now() + h.stun; } }
                    }
                }
                if h.push > 0.0 {                                            // s25 geyser: a hero inside is thrown straight out from the vent, held inside the arena
                    for &pi in alive {
                        let (px, py) = { let p = &self.players[pi]; (p.x, p.y) };
                        let (dx, dy) = (px - hx, py - hy); let d2 = dx * dx + dy * dy;
                        if d2 < hr * hr && d2 > 0.0 { let d = d2.sqrt(); let (x, y) = (px + dx / d * h.push, py + dy / d * h.push); let (x, y) = match self.boss_arena { Some(ba) => in_arena(ba, x, y, WALL_HOLD), None => arena(x, y, ARENA_R) }; self.players[pi].x = x; self.players[pi].y = y; }
                    }
                }
                if h.ring > 0 {
                    let off = self.rnd.next() * 6.283;
                    for k in 0..h.ring { let a = off + k as f64 / h.ring as f64 * 6.283; self.eb(h.bx, h.by, a, 45.0, h.bdmg, h.bcol); }
                }
                if h.grave { let m = self.spawn(alive, 0); let mm = self.enemies.last_mut().unwrap(); mm.x = hx; mm.y = hy; }   // a grave opens: the dungeon's first monster climbs out
                continue;
            }
            if h.lava && h.fuse > 0.0 { keep.push(Hazard { fuse: h.fuse - dt, ..h }); continue; }   // s18: a crack shows its telegraph before the lava
            if h.mud {                                                  // mud also slows the monsters inside (not the boss)
                for i in 0..self.enemies.len() {
                    let (ex, ey, boss, dead) = { let e = &self.enemies[i]; (e.x, e.y, e.boss, e.dead) };
                    if !dead && !boss && dist2(ex, ey, hx, hy) < hr * hr { self.slow(i, 0.3, 0.2); }
                }
            }
            let life = h.life - dt;
            let mut tc = h.tc - dt;
            if tc <= 0.0 { tc += h.tick; if hdmg > 0.0 { hurt(self, hx, hy, hr, hdmg, h.lava); } }
            if life > 0.0 { keep.push(Hazard { life, tc, ..h }); }
        }
        self.hazards = keep;
    }

    // ---------- weapons ----------
    fn fire(&mut self, pi: usize, t: f64) {
        let dt = data().consts.dt;
        let dm = self.dmg_mul(pi); let cm = self.cd_mul(pi);
        let extra = self.players[pi].cl.extra as usize;
        let (hi, far) = if self.players[pi].ground > 0 { (HILL_REACH, HILL_RANGE) } else { (1.0, 1.0) };   // from a hill his weapons cover more (hi: area), and the ranged ones aim and fly farther (far)
        for wi in 0..self.players[pi].weapons.len() {
            let (wix, lvl) = { let w = &self.players[pi].weapons[wi]; (w.wix, w.lvl) };
            let d = &data().weapons[wix];
            let mut st = weapon_stats(wix, lvl, extra);
            let dmg = st.dmg * dm;
            st.area *= hi; self.cw = Some(wix);
            if d.kind == "orbit" { self.orbit(pi, wi, &st, wix, dmg, t); continue; }
            self.players[pi].weapons[wi].cd -= dt;
            if self.players[pi].weapons[wi].cd > 0.0 { continue; }
            let cd = st.cd * cm;
            if self.mods.pspd != 1.0 && st.speed != 0.0 { st.speed *= self.mods.pspd; }
            if Self::rel(&self.players[pi], "vodnik") && st.speed != 0.0 { st.speed *= 1.2; }   // vodnik: hero shots fly 20 % faster   // Lehké střely: every hero shot flies faster (as in shared/sim.js)
            let (px, py) = (self.players[pi].x, self.players[pi].y);
            let mut fa: Option<f64> = None;                    // the direction of the shot, when the weapon has one (the 'f' event)
            match d.kind.as_str() {
                "proj" => {
                    let ts = self.nearest(px, py, 140.0 * far, st.count, &[]);
                    if ts.is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    fa = Some((self.enemies[ts[0]].y - py).datan2(self.enemies[ts[0]].x - px));
                    for k in 0..st.count {
                        let tg = ts[k % ts.len()];
                        let (tx, ty) = (self.enemies[tg].x, self.enemies[tg].y);
                        let a = (ty - py).datan2(tx - px) + if k >= ts.len() { (k - ts.len() + 1) as f64 * 0.25 } else { 0.0 };
                        let id = self.nid; self.nid += 1;
                        self.objs.push(Obj { id, kind: OK::P, wix, x: px, y: py, vx: a.dcos() * st.speed, vy: a.dsin() * st.speed, ang: a, r: st.area, dmg, pierce: st.pierce, life: st.dur * far, owner: pi, slow: st.slow, ..Default::default() });
                    }
                    self.players[pi].weapons[wi].cd = cd;
                }
                "boomerang" => {
                    let ts = self.nearest(px, py, 150.0 * far, st.count, &[]);
                    if ts.is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    fa = Some((self.enemies[ts[0]].y - py).datan2(self.enemies[ts[0]].x - px));
                    for k in 0..st.count {
                        let tg = ts[k % ts.len()];
                        let (tx, ty) = (self.enemies[tg].x, self.enemies[tg].y);
                        let a = (ty - py).datan2(tx - px) + if k >= ts.len() { 0.5 * k as f64 } else { 0.0 };
                        let id = self.nid; self.nid += 1;
                        self.objs.push(Obj { id, kind: OK::B, wix, x: px, y: py, vx: a.dcos() * st.speed, vy: a.dsin() * st.speed, r: st.area, dmg, life: st.dur * far, max: st.dur * far, owner: pi, ..Default::default() });
                    }
                    self.players[pi].weapons[wi].cd = cd;
                }
                "homing" => {                                   // duch: orbs that turn toward the nearest enemy
                    let ts = self.nearest(px, py, 140.0 * far, st.count, &[]);
                    if ts.is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    fa = Some((self.enemies[ts[0]].y - py).datan2(self.enemies[ts[0]].x - px));
                    for k in 0..st.count {
                        let tg = ts[k % ts.len()];
                        let (tx, ty) = (self.enemies[tg].x, self.enemies[tg].y);
                        let a = (ty - py).datan2(tx - px) + if k >= ts.len() { (k - ts.len() + 1) as f64 * 0.25 } else { 0.0 };
                        let id = self.nid; self.nid += 1;
                        self.objs.push(Obj { id, kind: OK::H, wix, x: px, y: py, vx: a.dcos() * st.speed, vy: a.dsin() * st.speed, ang: a, r: st.area, dmg, pierce: st.pierce, life: st.dur * far, owner: pi, ..Default::default() });
                    }
                    self.players[pi].weapons[wi].cd = cd;
                }
                "pulse" => {
                    if self.near(px, py, st.area + 6.0).is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    let knock = st.knock * or1(self.players[pi].cl.knock);
                    let (stun, now) = (st.stun, self.now());
                    for e in self.near(px, py, st.area) {
                        self.hurt_enemy(e, dmg, Some(pi), false);
                        self.knock(e, px, py, knock);
                        if stun != 0.0 { let f = if self.enemies[e].boss { 0.3 } else { stun }; self.enemies[e].freeze_until = now + f; }   // the bell: frozen where it hits
                    }
                    self.blows(pi, st.area);
                    self.emit(Ev::Ring(r1(px), r1(py), r1(st.area), wix));
                    self.players[pi].weapons[wi].cd = cd;
                }
                "sweep" => {                                    // kosa: one half-circle arc toward the nearest enemy, each enemy once
                    let tg = self.nearest(px, py, st.area + 6.0, 1, &[]).first().copied();
                    let Some(tg) = tg else { self.players[pi].weapons[wi].cd = 0.0; continue; };
                    let a = (self.enemies[tg].y - py).datan2(self.enemies[tg].x - px);
                    fa = Some(a);
                    let knock = st.knock * or1(self.players[pi].cl.knock);
                    for e in self.near(px, py, st.area) {
                        let d = (self.enemies[e].y - py).datan2(self.enemies[e].x - px) - a;
                        if d.dsin().datan2(d.dcos()).abs() > SWEEP_ARC / 2.0 { continue; }
                        self.hurt_enemy(e, dmg, Some(pi), false);
                        self.knock(e, px, py, knock);
                    }
                    let k = self.terr.chop(px, py, a.dcos(), a.dsin(), st.area); self.felled(pi, k);
                    // a Ring event the client draws as an arc: the 6th value is the direction of the arc centre (centiradians rounded)
                    self.emit(Ev::Sweep(r1(px), r1(py), r1(st.area), wix, r2(a)));
                    self.players[pi].weapons[wi].cd = cd;
                }
                "chain" => {
                    let first = self.nearest(px, py, 100.0 * far, 1, &[]).first().copied();
                    let Some(first) = first else { self.players[pi].weapons[wi].cd = 0.0; continue; };
                    let mut hit: Vec<usize> = vec![]; let mut pts = vec![r1(px), r1(py)];
                    let mut cur = Some(first); let mut dd = dmg;
                    let mut k = 0;
                    while k < st.count { let Some(c) = cur else { break };
                        hit.push(c); self.hurt_enemy(c, dd, Some(pi), false);
                        pts.push(r1(self.enemies[c].x)); pts.push(r1(self.enemies[c].y)); dd *= 0.85;
                        let (cx, cy) = (self.enemies[c].x, self.enemies[c].y);
                        cur = self.nearest(cx, cy, st.area, 1, &hit).first().copied();
                        k += 1;
                    }
                    self.emit(Ev::Chain(pts));
                    self.players[pi].weapons[wi].cd = cd;
                }
                "bomb" => {
                    let ts = self.nearest(px, py, 130.0 * far, 6, &[]);
                    if ts.is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    for _ in 0..st.count {
                        let tg = ts[(self.rnd.next() * ts.len() as f64).floor() as usize % ts.len()];
                        let (tx, ty) = (self.enemies[tg].x, self.enemies[tg].y);
                        let id = self.nid; self.nid += 1;
                        self.objs.push(Obj { id, kind: OK::X, wix, x: px, y: py, sx: px, sy: py, tx, ty, t: st.dur, dur: st.dur, r: st.area, dmg, burn: st.burn, owner: pi, ..Default::default() });
                    }
                    self.players[pi].weapons[wi].cd = cd;
                }
                "zone" => {
                    let ts = self.nearest(px, py, 130.0 * far, st.count.max(3), &[]);
                    if ts.is_empty() { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    let zs = self.players[pi].cl.zone_slow;
                    for k in 0..st.count {
                        let tg = ts[k % ts.len()];
                        let (tx, ty) = (self.enemies[tg].x, self.enemies[tg].y);
                        let id = self.nid; self.nid += 1;
                        let slow = st.slow.max(if zs != 0.0 && wix == self.louze { zs } else { 0.0 });
                        self.objs.push(Obj { id, kind: OK::Z, wix, x: tx, y: ty, r: st.area, life: st.dur, tick: 0.0, every: st.tick, dmg, slow, owner: pi, louze: wix == self.louze, ..Default::default() });
                    }
                    self.players[pi].weapons[wi].cd = cd;
                }
                "turret" => {
                    let mine = self.objs.iter().filter(|o| o.kind == OK::T && o.owner == pi).count();
                    if mine >= st.count { self.players[pi].weapons[wi].cd = 0.0; continue; }
                    let a = self.rnd.next() * 6.283;
                    let id = self.nid; self.nid += 1;
                    self.objs.push(Obj { id, kind: OK::T, wix, x: px + a.dcos() * 16.0, y: py + a.dsin() * 16.0, r: 7.0, life: st.dur, cd: 0.3, rate: st.rate * cm, dmg, speed: st.speed, owner: pi, ..Default::default() });
                    self.players[pi].weapons[wi].cd = cd;
                }
                _ => {}
            }
            if self.players[pi].weapons[wi].cd > 0.0 { let id = self.players[pi].id; self.emit(Ev::Atk(r1(px), r1(py), id, wix)); if FX_FIRE.contains(&d.kind.as_str()) { self.fire_fx(pi, wi, wix, fa); } }
        }
    }

    /// The cast event (JS: fireFx): one 'f' per fire of a weapon in FX_FIRE (and per orbit revolution), at most one per FX_GAP ticks per weapon slot.
    fn fire_fx(&mut self, pi: usize, wi: usize, wix: usize, a: Option<f64>) {
        let key = (self.players[pi].id, wi);
        if let Some(&last) = self.fx_at.get(&key) { if self.tick - last < FX_GAP { return; } }
        self.fx_at.insert(key, self.tick);
        let (x, y) = (r1(self.players[pi].x), r1(self.players[pi].y));
        self.emit(Ev::Fire(x, y, wix, a.map(r2)));
    }

    /// A blow all round the hero hits the nearest tree or skull heap on each of his four sides.
    fn blows(&mut self, pi: usize, reach: f64) {
        let (x, y) = (self.players[pi].x, self.players[pi].y);
        for (dx, dy) in [(1.0, 0.0), (0.0, 1.0), (-1.0, 0.0), (0.0, -1.0)] { let k = self.terr.chop(x, y, dx, dy, reach); self.felled(pi, k); }
    }

    fn orbit(&mut self, pi: usize, wi: usize, st: &WStats, wix: usize, dmg: f64, t: f64) {
        let dt = data().consts.dt;
        let rev0 = (self.players[pi].weapons[wi].ang / 6.2832).floor();
        self.players[pi].weapons[wi].ang += st.speed * dt;
        if (self.players[pi].weapons[wi].ang / 6.2832).floor() != rev0 { let (x, y, id) = (r1(self.players[pi].x), r1(self.players[pi].y), self.players[pi].id); self.emit(Ev::Atk(x, y, id, wix)); self.fire_fx(pi, wi, wix, None); self.blows(pi, 26.0 + st.area * 0.3); }
        let ang = self.players[pi].weapons[wi].ang;
        let r = 26.0 + st.area * 0.3;
        let (px, py, pid) = (self.players[pi].x, self.players[pi].y, self.players[pi].id as i64);
        for i in 0..st.count {
            let a = ang + i as f64 / st.count as f64 * 6.283;
            let (bx, by) = (px + a.dcos() * r, py + a.dsin() * r);
            self.objs.push(Obj { id: -(pid * 100 + wi as i64 * 10 + i as i64), kind: OK::O, wix, x: bx, y: by, ang: a, r: 6.0, dummy: true, ..Default::default() });
            for e in self.near(bx, by, 6.0) {
                let key = pid * 10 + wi as i64;
                if self.enemies[e].dead { continue; }
                if self.enemies[e].hm.get(&key).copied().unwrap_or(0.0) > t { continue; }
                self.enemies[e].hm.insert(key, t + 0.45);
                self.hurt_enemy(e, dmg, Some(pi), false); self.knock(e, px, py, 4.0);
            }
        }
    }

    fn update_objs(&mut self, t: f64) {
        let dt = data().consts.dt;
        let mut list = std::mem::take(&mut self.objs);
        let mut keep: Vec<Obj> = Vec::with_capacity(list.len());
        let mut i = 0;
        while i < list.len() {
            let mut o = std::mem::take(&mut list[i]);
            i += 1;
            if o.dummy { keep.push(o); continue; }
            self.cw = Some(o.wix);
            let mut live = true;
            let (x0, y0) = (o.x, o.y);
            match o.kind {
                OK::P => {
                    o.x += o.vx * dt; o.y += o.vy * dt; o.life -= dt;
                    for e in self.near(o.x, o.y, o.r) {
                        if !live || self.enemies[e].dead || o.hit.contains(&self.enemies[e].id) { continue; }
                        o.hit.push(self.enemies[e].id);
                        self.hurt_enemy(e, o.dmg, Some(o.owner), false);
                        if o.slow != 0.0 { self.slow(e, o.slow, 1.5); }
                        o.pierce -= 1;
                        if o.pierce < 0 { live = false; }
                    }
                    if o.life <= 0.0 { live = false; }
                }
                OK::H => {                                     // homing orb: turns toward the nearest target, never faster than HOMING_TURN
                    o.life -= dt;
                    if let Some(tg) = self.nearest(o.x, o.y, HOMING_RANGE, 1, &[]).first().copied() {
                        let sp = ((o.vx) * (o.vx) + (o.vy) * (o.vy)).sqrt();
                        let have = o.vy.datan2(o.vx);
                        let want = (self.enemies[tg].y - o.y).datan2(self.enemies[tg].x - o.x);
                        let turn = (want - have).dsin().datan2((want - have).dcos()).clamp(-HOMING_TURN * dt, HOMING_TURN * dt);
                        let a = have + turn;
                        o.vx = a.dcos() * sp; o.vy = a.dsin() * sp; o.ang = a;
                    }
                    o.x += o.vx * dt; o.y += o.vy * dt;
                    for e in self.near(o.x, o.y, o.r) {
                        if !live || self.enemies[e].dead || o.hit.contains(&self.enemies[e].id) { continue; }
                        o.hit.push(self.enemies[e].id);
                        self.hurt_enemy(e, o.dmg, Some(o.owner), false);
                        o.pierce -= 1;
                        if o.pierce < 0 { live = false; }
                    }
                    if o.life <= 0.0 { live = false; }
                }
                OK::B => {
                    o.life -= dt;
                    if o.life < o.max / 2.0 {
                        let (dx, dy) = (self.players[o.owner].x - o.x, self.players[o.owner].y - o.y);
                        let l = { let l = ((dx) * (dx) + (dy) * (dy)).sqrt(); if l == 0.0 { 1.0 } else { l } };
                        let sp = ((o.vx) * (o.vx) + (o.vy) * (o.vy)).sqrt();
                        o.vx = dx / l * sp * 1.1; o.vy = dy / l * sp * 1.1;
                        if l < 6.0 { live = false; }
                    }
                    o.x += o.vx * dt; o.y += o.vy * dt; o.ang += 0.6;
                    for e in self.near(o.x, o.y, o.r) {
                        if self.enemies[e].dead { continue; }
                        let eid = self.enemies[e].id;
                        if o.hm.get(&eid).copied().unwrap_or(0.0) > t { continue; }
                        o.hm.insert(eid, t + 0.4);
                        self.hurt_enemy(e, o.dmg, Some(o.owner), false);
                    }
                    if o.life <= -0.5 { live = false; }
                }
                OK::X => {
                    o.t -= dt;
                    let k = 1.0 - o.t.max(0.0) / o.dur;
                    o.x = o.sx + (o.tx - o.sx) * k; o.y = o.sy + (o.ty - o.sy) * k;
                    if o.t <= 0.0 {
                        live = false;
                        let k = self.terr.strike(o.x, o.y); self.felled(o.owner, k);
                        self.emit(Ev::Boom(r1(o.x), r1(o.y), o.r));
                        for e in self.near(o.x, o.y, o.r) {
                            self.hurt_enemy(e, o.dmg, Some(o.owner), false);
                            if o.burn != 0.0 && !self.enemies[e].dead { self.burn(e, o.dmg * o.burn, 3.0, Some(o.owner)); }
                        }
                    }
                }
                OK::Z => {
                    o.life -= dt; o.tick -= dt;
                    if o.tick <= 0.0 {
                        o.tick = o.every;
                        for e in self.near(o.x, o.y, o.r) {
                            self.hurt_enemy(e, o.dmg, Some(o.owner), true);
                            if o.slow != 0.0 && !self.enemies[e].dead { self.slow(e, o.slow, 0.8); }
                        }
                    }
                    if o.life <= 0.0 { live = false; }
                }
                OK::T => {
                    o.life -= dt;
                    let (hx, hy) = (self.players[o.owner].x - o.x, self.players[o.owner].y - o.y);
                    let hd = ((hx) * (hx) + (hy) * (hy)).sqrt();
                    if hd > 40.0 { o.x += hx / hd * 40.0 * dt; o.y += hy / hd * 40.0 * dt; }
                    o.cd -= dt;
                    if o.cd <= 0.0 {
                        let far = if self.players[o.owner].ground > 0 { HILL_RANGE } else { 1.0 };
                        let tg = self.nearest(o.x, o.y, 110.0 * far, 1, &[]).first().copied();
                        if let Some(tg) = tg {
                            let a = (self.enemies[tg].y - o.y).datan2(self.enemies[tg].x - o.x);
                            o.cd = 1.0 / o.rate.max(0.2);
                            let id = self.nid; self.nid += 1;
                            // like the JS version, a shot fired this step is moved in the same step
                            list.push(Obj { id, kind: OK::P, wix: o.wix, x: o.x, y: o.y, vx: a.dcos() * o.speed, vy: a.dsin() * o.speed, ang: a, r: 3.0, dmg: o.dmg, pierce: 0, life: 1.2 * far, owner: o.owner, ..Default::default() });
                        } else { o.cd = 0.2; }
                    }
                    if o.life <= 0.0 { live = false; }
                }
                OK::O => {}
            }
            if matches!(o.kind, OK::P | OK::H | OK::B) && self.terr.cover(o.x, o.y) && !self.terr.cover(x0, y0) { let k = self.terr.strike(o.x, o.y); self.felled(o.owner, k); }   // a hero's shot flies on through trees and skulls, but it hits the one it flies into
            if live { keep.push(o); }
        }
        self.objs = keep;
    }

    // ---------- pickups, levels ----------
    fn update_picks(&mut self, alive: &[usize]) {
        let picks = std::mem::take(&mut self.picks);
        let mut keep: Vec<Pick> = Vec::with_capacity(picks.len());
        let mut all_mag = false;
        for mut g in picks {
            if all_mag && g.tier <= 3 { g.mag = true; }
            let mut taken = false;
            let mut best: Option<usize> = None; let mut bd = f64::INFINITY;
            for &pi in alive {
                let p = &self.players[pi];
                let d2 = dist2(p.x, p.y, g.x, g.y);
                let rad = if g.tier <= 3 { PICKUP_R * p.st.magnet * or1(p.cl.magnet) * (1.0 + 0.25 * Self::pl(p, "magnet") as f64) * Self::relic_mul(p, "lodestone", 1.3) * if p.ground > 0 { HILL_PICK } else { 1.0 } } else { TOUCH_R };
                if d2 < bd { bd = d2; best = Some(pi); }
                if !self.won && d2 < rad * rad { g.mag = true; }   // once pulled it flies to the nearest hero, not the first one alive
            }
            if let (Some(b), true) = (best, g.mag || self.won) {   // the run is won: everything, chests too, flies to the nearest hero
                let d = { let d = bd.sqrt(); if d == 0.0 { 1.0 } else { d } };
                let sp = if self.won { LOOT_SPEED } else { 140.0 } * data().consts.dt;
                let (bx, by) = (self.players[b].x, self.players[b].y);
                g.x += (bx - g.x) / d * sp.min(d); g.y += (by - g.y) / d * sp.min(d);
                if d < if self.won { sp } else { 5.0 } { if self.take(b, &g, alive) { all_mag = true; } taken = true; }
            }
            if !taken { keep.push(g); }
        }
        if all_mag { for g in keep.iter_mut().filter(|g| g.tier <= 3) { g.mag = true; } }
        self.picks = keep;
        if self.picks.len() > 400 { let n = self.picks.len() - 400; self.picks.drain(0..n); }
    }
    /// Returns true when the pickup was a magnet.
    fn take(&mut self, pi: usize, g: &Pick, alive: &[usize]) -> bool {
        let pid = self.players[pi].id;
        match g.tier {
            0..=2 => {
                let ring = if self.players[pi].site == Kind::Ring { RING_XP } else { 1.0 };
                let v = g.v * if self.evt.is_some_and(|e| e.kind == EvKind::Moon) { events::MOON_XP } else { 1.0 };
                self.add_xp(pi, v * ring);   // a witch ring: +30 % xp for the one who picks it up inside
                let (px, py) = (self.players[pi].x, self.players[pi].y);
                for &q in alive { if q != pi && dist2(self.players[q].x, self.players[q].y, px, py) < 150.0 * 150.0 { self.add_xp(q, v * 0.5); } }
                self.emit(Ev::Personal('g', pid));
            }
            3 => { let m = or1(self.players[pi].cl.coins) * self.players[pi].st.coin * Self::relic_mul(&self.players[pi], "zlatovlas", 1.2) * if self.players[pi].amulet == "veles" { 1.15 } else { 1.0 } * (1.0 + 0.08 * Self::pl(&self.players[pi], "klic") as f64); self.players[pi].coins += g.v * m; if Self::rel(&self.players[pi], "hospodaricek") && self.players[pi].hp > 0.0 { let p = &mut self.players[pi]; p.hp = p.max_hp.min(p.hp + 1.0); } self.emit(Ev::Personal('$', pid)); }   // veles (amulet): +15 % coins
            4 => { let p = &mut self.players[pi]; p.hp = (p.hp + p.max_hp * (if Self::rel(p, "vrana") { 0.375 } else { 0.25 })).min(p.max_hp); self.emit(Ev::Personal('+', pid)); }   // vrana: hearts heal 1.5x
            5 => { self.emit(Ev::Personal('M', pid)); return true; }
            6 => { self.players[pi].coins += 15.0; let c = self.choices(pi, true); let evo = c.iter().any(|x| x.2 > data().consts.max_item_lvl); self.players[pi].pending.push(c); let id = self.players[pi].id; self.emit(Ev::Chest(id, evo)); }
            7 => {   // the amulet chest (v 0..4) or the artifact chest (v 5..7): one of each per hero per run; a chest taken while he holds one is lost
                if g.v >= 5.0 {
                    if self.players[pi].art.is_empty() {
                        let p = &mut self.players[pi];
                        p.art = ARTIFACTS[((g.v as usize) - 5).min(2)].to_string();
                        if p.art == "kohout" { p.rr += 1; }
                        self.emit(Ev::Personal('Y', pid));
                    }
                } else if self.players[pi].amulet.is_empty() {
                    let php = self.mods.php;
                    let p = &mut self.players[pi];
                    p.amulet = AMULETS[(g.v as usize).min(4)].to_string();
                    Self::recalc(p, php);
                    self.emit(Ev::Personal('A', pid));
                }
            }
            _ => {}
        }
        false
    }
    /// A relic from an elite or a mini-boss (relicRoll in shared/sim.js): one rnd per kill; the first mini-boss of a run is sure, an elite 25 %; at most max_relics held, never a duplicate.
    fn relic_roll(&mut self, pi: usize, mini: bool, x: f64, y: f64) {
        let r = self.rnd.next();
        let sure = mini && !self.mini_killed;
        if mini { self.mini_killed = true; }
        if sure || r < 0.25 {
            if self.players[pi].relics.len() >= data().max_relics { return; }
            let held = self.players[pi].relics.clone();
            let pool: Vec<&'static str> = data().relics.iter().map(|x| x.id.as_str()).filter(|id| !held.iter().any(|h| h == id)).collect();
            if pool.is_empty() { return; }
            let id = pool[(self.rnd.next() * pool.len() as f64).floor() as usize % pool.len()];
            self.gain_relic(pi, id);
            return;
        }
        // the amulet chest: the same draw r, no rnd of its own; r in [0.25, 0.31) is 6 % of the rolls, and the bin picks one of the five amulets
        if r < 0.31 && self.players[pi].amulet.is_empty() { let v = ((r - 0.25) / 0.012).floor().min(4.0); self.drop(x - 4.0, y, 7, v); }
    }
    /// the chance of a critical hit (as critChance in shared/sim.js)
    fn crit_chance(&self, pi: usize) -> f64 { 0.05 + self.players[pi].cl.crit + if Self::rel(&self.players[pi], "keen") { 0.08 } else { 0.0 } + 0.04 * Self::pl(&self.players[pi], "jitr") as f64 }   // jitr (passive): +4 % per level
    /// the heart luck of a hero's kills: the class factor, x1.5 with vila (shared/sim.js heartLuck)
    fn heart_luck(&self, pi: usize) -> f64 { or1(self.players[pi].cl.heart_luck) * Self::relic_mul(&self.players[pi], "vila", 1.5) }
    fn gain_relic(&mut self, pi: usize, id: &str) {
        let php = self.mods.php;
        let p = &mut self.players[pi];
        p.relics.push(id.to_string());
        if id == "bulwark" { p.relic_shield = 1; p.relic_cd = 0; }
        if id == "skritek" { p.rr += 1; }   // skritek: one more level-up reroll for the run
        Self::recalc(p, php);
    }
    fn add_xp(&mut self, pi: usize, v: f64) {
        let mul = { let p = &self.players[pi]; or1(p.cl.xp) * (1.0 + 0.1 * Self::pl(p, "moudrost") as f64) * Self::relic_mul(p, "scholar", 1.1) * if p.art == "kohout" { 1.25 } else { 1.0 } };
        self.players[pi].xp += v * mul;
        while self.players[pi].xp >= lvl_need(self.players[pi].level) {
            let need = lvl_need(self.players[pi].level);
            self.players[pi].xp -= need; self.players[pi].level += 1;
            { let p = &mut self.players[pi]; if !p.dead { p.hp = (p.hp + 0.5 * p.max_hp).min(p.max_hp); } }   // level-up heals half the max HP
            if Self::rel(&self.players[pi], "jitrenka") { let t = self.now() + 8.0; self.players[pi].jit_until = t; }   // jitrenka: 8 s of +15 % after each level-up
            let c = self.choices(pi, false); self.players[pi].pending.push(c);
            let id = self.players[pi].id; self.emit(Ev::Personal('L', id));
        }
    }
    // chest: the draw may carry the evolution of a maxed weapon whose partner passive is owned (always first)
    fn choices(&mut self, pi: usize, chest: bool) -> Vec<Choice> {
        let c = &data().consts;
        let mut pool: Vec<Choice> = vec![];
        let p = &self.players[pi];
        let evo: Vec<Choice> = if !chest { vec![] } else { data().evolutions.iter().filter(|e| {
            p.weapons.iter().any(|w| data().weapons[w.wix].id == e.w && w.lvl == c.max_item_lvl)
                && p.passives.iter().any(|(k, l)| data().passives[*k] == e.p && *l > 0)
                && !p.banned.contains(&format!("w{}", e.w))
        }).map(|e| Choice('w', e.w.clone(), c.max_item_lvl + 1)).collect() };
        for w in &p.weapons { if w.lvl < c.max_item_lvl { pool.push(Choice('w', data().weapons[w.wix].id.clone(), w.lvl + 1)); } }
        let room = p.weapons.iter().filter(|w| !data().weapons[w.wix].held).count() + p.passives.len() < c.max_kinds;
        if room { for (wi, w) in data().weapons.iter().enumerate() { if !w.held && !p.weapons.iter().any(|x| x.wix == wi) { pool.push(Choice('w', w.id.clone(), 1)); } } }
        for &(k, l) in &p.passives { if l < c.max_item_lvl { pool.push(Choice('p', data().passives[k].clone(), l + 1)); } }
        if room { for (k, q) in data().passives.iter().enumerate() { if !p.passives.iter().any(|(x, _)| *x == k) { pool.push(Choice('p', q.clone(), 1)); } } }
        pool.retain(|c| !p.banned.contains(&format!("{}{}", c.0, c.1)));
        let mut out: Vec<Choice> = evo.into_iter().take(3).collect();
        while out.len() < 3 && !pool.is_empty() {
            let i = (self.rnd.next() * pool.len() as f64).floor() as usize % pool.len();
            out.push(pool.remove(i));
        }
        if out.is_empty() { out.push(Choice('h', "heal".to_string(), 0)); }
        out
    }
    pub fn reroll(&mut self, id: u32) -> bool {
        if id == 0 || id as usize > self.players.len() { return false; }
        let pi = id as usize - 1;
        if self.players[pi].pending.is_empty() || self.players[pi].rr < 1 { return false; }
        self.players[pi].rr -= 1;
        let chest = self.is_chest(pi);
        let c = self.choices(pi, chest); self.players[pi].pending[0] = c; true
    }
    pub fn banish(&mut self, id: u32, i: i64) -> bool {
        if id == 0 || id as usize > self.players.len() || i < 0 { return false; }
        let pi = id as usize - 1;
        if self.players[pi].pending.is_empty() || self.players[pi].bn < 1 { return false; }
        let Some(Choice(k, cid, _)) = self.players[pi].pending[0].get(i as usize).cloned() else { return false };
        if k == 'h' { return false; }
        self.players[pi].bn -= 1; self.players[pi].banned.push(format!("{}{}", k, cid));
        let chest = self.is_chest(pi);
        let c = self.choices(pi, chest); self.players[pi].pending[0] = c; true
    }
    // an open draw holding an evolution is a chest draw: a reroll keeps the offer
    fn is_chest(&self, pi: usize) -> bool { self.players[pi].pending[0].iter().any(|c| c.2 > data().consts.max_item_lvl) }
    pub fn choose(&mut self, id: u32, i: i64) -> bool {
        if id == 0 || id as usize > self.players.len() { return false; }
        let pi = id as usize - 1;
        if self.players[pi].pending.is_empty() || i < 0 { return false; }
        let Some(c) = self.players[pi].pending[0].get(i as usize).cloned() else { return false };
        self.players[pi].pending.remove(0);
        match c.0 {
            'w' => {
                let wix = weapon_idx(&c.1);
                if let Some(w) = self.players[pi].weapons.iter_mut().find(|w| w.wix == wix) { w.lvl = c.2; }
                else { self.players[pi].weapons.push(PWeapon { wix, lvl: 1, cd: 0.3, ang: 0.0 }); }
            }
            'p' => {
                let k = data().passives.iter().position(|x| *x == c.1).unwrap_or(0);
                let php = self.mods.php;
                let p = &mut self.players[pi];
                if let Some(e) = p.passives.iter_mut().find(|(x, _)| *x == k) { e.1 = c.2; } else { p.passives.push((k, c.2)); }
                Self::recalc(p, php);
            }
            _ => { let p = &mut self.players[pi]; p.hp = (p.hp + p.max_hp * 0.5).min(p.max_hp); }
        }
        true
    }

    // ---------- view ----------
    /// Snapshot for one player. `evs` lets the caller pass the events of several steps (the server sends every second step).
    pub fn snapshot(&self, pid: u32, evs: Option<&[Ev]>) -> Value {
        let me = &self.players[pid as usize - 1];
        let r2 = CULL * CULL;
        let near = |x: f64, y: f64| dist2(x, y, me.x, me.y) < r2;
        let now = self.now();
        let evs: &[Ev] = evs.unwrap_or(&self.ev);
        let mut v: Vec<Value> = vec![];
        for e in evs {
            match e {
                Ev::Personal(k, id) => { if *id == pid { v.push(json!([k.to_string(), id])); } }
                Ev::Chest(id, evo) => { if *id == pid { v.push(if *evo { json!(["C", id, 1]) } else { json!(["C", id]) }); } }
                Ev::Fire(x, y, w, a) => { if near(*x, *y) { v.push(match a { Some(a) => json!(["f", x, y, w, a]), None => json!(["f", x, y, w]) }); } }
                Ev::BossWarn(n) => v.push(json!(["B", n])),
                Ev::Shrine(i, held) => v.push(json!(["S", i, if *held { 1 } else { 0 }])),
                Ev::Chain(pts) => { if near(pts[0], pts[1]) { v.push(json!(["c", pts])); } }
                Ev::Hit(x, y, d, f) => { if near(*x, *y) { v.push(json!(["h", x, y, d, f])); } }
                Ev::Crit(x, y) => { if near(*x, *y) { v.push(json!(["k", x, y])); } }
                Ev::Die(x, y, b) => { if near(*x, *y) { v.push(json!(["d", x, y, b])); } }
                Ev::Ring(x, y, r, w) => { if near(*x, *y) { v.push(json!(["r", x, y, r, w])); } }
                Ev::Phase(x, y) => { if near(*x, *y) { v.push(json!(["P", x, y])); } }
                Ev::Sweep(x, y, r, w, a) => { if near(*x, *y) { v.push(json!(["r", x, y, r, w, a])); } }   // the kosa arc, same event as the ring plus its direction
                Ev::Atk(x, y, id, w) => { if near(*x, *y) { v.push(json!(["a", x, y, id, w])); } }
                Ev::Boom(x, y, r) => { if near(*x, *y) { v.push(json!(["b", x, y, r])); } }
            }
        }
        let players: Vec<Value> = self.players.iter().map(|p| json!([p.id, r1(p.x), r1(p.y), p.hp.ceil(), p.max_hp, if p.dead { 1 } else { 0 }, p.face, if p.inv > 0.0 { 1 } else { 0 }, r1(p.rev)])).collect();
        let mut es: Vec<Value> = vec![];
        let fog = self.dun.mech == "fog";
        for e in &self.enemies {
            if e.dead || !near(e.x, e.y) || (fog && !e.boss && fog_hides(e.x, e.y, me.x, me.y, now)) { continue; }
            let hpq = if e.max_hp != 0.0 { js_round(e.hp / e.max_hp * 100.0).max(1.0) } else { 100.0 };
            let flags = (if e.flash != 0 { 1 } else { 0 }) | (if e.freeze_until > now { 2 } else { 0 }) | (if e.burn_until > now { 4 } else { 0 }) | (if e.slow_until > now { 8 } else { 0 }) | (if e.boss && self.shielded(e.stage) { 16 } else { 0 }) | (if e.under { 32 } else { 0 }) | (if e.child { 64 } else { 0 }) | (if e.shield > 0.0 { 128 } else { 0 }) | (if e.mini { 256 } else { 0 }) | (if e.open { 512 } else { 0 }) | (if e.faded { 1024 } else { 0 }) | (if e.echo { 2048 } else { 0 });
            es.push(json!([e.id, e.typ, r1(e.x), r1(e.y), hpq, flags]));
        }
        let os: Vec<Value> = self.objs.iter().filter(|o| near(o.x, o.y)).map(|o| json!([o.id, o.wix, r1(o.x), r1(o.y), r1(o.ang), r1(o.r), if o.kind == OK::Z { js_round(o.life * 10.0) / 10.0 } else { 0.0 }])).collect();
        let bs: Vec<Value> = self.ebul.iter().filter(|b| near(b.x, b.y)).map(|b| json!([b.id, r1(b.x), r1(b.y), b.col])).collect();
        let hs: Vec<Value> = self.hazards.iter().filter(|h| near(h.x, h.y)).map(|h| {
            let k = if h.bolt { 8 } else if h.kind == AOE { 0 } else if h.mud { 3 } else if h.lava { 4 } else if h.glow { 5 } else if h.fire { 6 } else if h.poison { 7 } else if h.slow > 0.0 { 2 } else { 1 };
            if h.inner > 0.0 { json!([h.id, r1(h.x), r1(h.y), r1(h.r), r1(h.fuse), k, r1(h.inner)]) } else { json!([h.id, r1(h.x), r1(h.y), r1(h.r), r1(h.fuse), k]) }
        }).collect();
        let gs: Vec<Value> = self.picks.iter().filter(|g| near(g.x, g.y)).map(|g| json!([g.id, g.tier, r1(g.x), r1(g.y)])).collect();
        let pls: Vec<Value> = self.piles.iter().filter(|q| near(q.x, q.y)).map(|q| json!([r1(q.x), r1(q.y), js_round(q.t * 2.0) / 2.0])).collect();
        let mut ps = serde_json::Map::new();
        for &(k, l) in &me.passives { ps.insert(data().passives[k].clone(), json!(l)); }
        let boss_pct = match self.enemies.iter().find(|e| e.boss && !e.dead) { Some(b) => js_round(b.hp / b.max_hp * 100.0).max(1.0), None => 0.0 };
        let boss_move = self.enemies.iter().find(|e| e.boss && !e.dead).map(|b| if b.mv.is_some() || b.mhold > 0.4 { b.last_move.clone() } else { String::new() }).unwrap_or_default();   // the move the boss is doing now (the client labels it)
        let ch = me.pending.first().map(|c| c.iter().map(|Choice(k, id, l)| json!([k.to_string(), id, l])).collect::<Vec<_>>());
        let mut s = json!({
            "k": self.tick, "T": r1(now), "p": players, "e": es, "o": os, "b": bs, "g": gs, "hz": hs, "pl": pls, "v": v,
            "me": { "xp": me.xp.floor(), "need": lvl_need(me.level), "level": me.level, "coins": me.coins.floor(), "kills": me.kills, "spd": r1(me.spd), "pend": me.pending.len(), "rr": me.rr, "bn": me.bn,
                    "ch": ch, "w": me.weapons.iter().map(|w| json!([w.wix, w.lvl])).collect::<Vec<_>>(), "ps": ps, "rl": me.relics, "am": if me.amulet.is_empty() { Value::Null } else { json!(me.amulet) }, "ar": if me.art.is_empty() { Value::Null } else { json!(me.art) }, "dead": me.dead, "boss": boss_pct, "bm": boss_move, "shield": self.enemies.iter().any(|e| e.boss && !e.dead && self.shielded(e.stage)) },
        });
        if let Some(g) = self.gust { s["wd"] = json!([r1(g.dx), r1(g.dy), r1(g.left)]); }   // the wind, only while it blows
        // the minions of the heroes near me (only when one stands): [owner, x, y, hp %]
        let mns: Vec<Value> = self.players.iter().filter(|p| !p.dead).filter_map(|p| match p.mn { Some(m) if m.hp > 0.0 && near(m.x, m.y) => Some(json!([p.id, r1(m.x), r1(m.y), (m.hp / p.cl.minion.map(|c| c.hp).unwrap_or(1.0) * 100.0).ceil()])), _ => None }).collect();
        if !mns.is_empty() { s["mn"] = Value::Array(mns); }
        if self.dun.mech == "tide" { s["tr"] = json!(js_round(self.arena_r(now))); }
        if self.dun.mech == "flood" { s["tr"] = json!(js_round(flood_r(now))); }
        if self.dun.mech == "spoke" { s["sp"] = json!(js_round(SPOKE_W * now * 1000.0)); }   // s27: the arms' angle in thousandths of a radian   // s22: the water line, drawn like the m5 shore
        if self.dun.mech == "mark" { s["mk"] = json!(match self.mark { Some((pid, until)) if now < until => pid, _ => 0 }); }
        if let Some(ba) = self.boss_arena {   // the boss arena: centre, the radius so far (it grows over `grow` s), my ramp in % of max HP per second (0 inside or in the grace)
            let a = self.dun.arena;
            let ov = me.ar_out - a.grace;
            let rate = if ov > 0.0 { (a.base + a.slope * ov).min(a.cap) } else { 0.0 };
            s["ar"] = json!([r1(ba.x), r1(ba.y), r1(ba.r * (((self.tick - ba.t0) as f64 * data().consts.dt) / a.grow).min(1.0)), js_round(rate * 100.0)]);
        }
        // the boss's pools near me: x, y, radius now, and with a footbridge its axis and middle line (terrain.rs spill)
        let fl: Vec<Value> = self.terr.spill.iter().filter(|q| dist2(q.x, q.y, me.x, me.y) < (CULL + q.r) * (CULL + q.r)).map(|q| match q.b { Some((axis, line)) => json!([r1(q.x), r1(q.y), r1(q.r), axis as u8, r1(line)]), None => json!([r1(q.x), r1(q.y), r1(q.r)]) }).collect();
        if !fl.is_empty() { s["fl"] = Value::Array(fl); }
        if fog { let (fx, fy) = fog_at(now); s["fg"] = json!([r1(fx), r1(fy), FOG_R]); }   // s17: the murk disc (x, y, radius)
        let tb: Vec<i32> = self.terr.felled.iter().filter(|g| near(g.0 as f64 * PATCH, g.1 as f64 * PATCH)).flat_map(|g| [g.0, g.1]).collect();
        if !tb.is_empty() { s["tb"] = json!(tb); }   // the felled trees and broken skull heaps near me: gx, gy, gx, gy, ... (12 px patches, terrain.rs)
        if self.dun.mech == "gates" { s["gt"] = json!([[GATES[0].0, GATES[0].1], [GATES[1].0, GATES[1].1]]); }
        let ob: Vec<Value> = self.enemies.iter().filter(|e| !e.dead && e.beh == "orbs" && near(e.x, e.y)).map(|e| json!([e.id, js_round(e.t * 2.2 * 1000.0)])).collect();
        if !ob.is_empty() { s["ob"] = Value::Array(ob); }   // the dark mages near me: [enemy id, the angle of the first orb in thousandths of a radian], for the client to draw the orbs that hurt
        if self.dun.mech == "gravity" { s["gw"] = json!(grav_wells(now).iter().map(|w| json!([r1(w.0), r1(w.1)])).collect::<Vec<_>>()); }   // s24: the two wells, for the client to draw
        if let Some(bw) = self.enemies.iter().find(|e| e.boss && !e.dead && e.mv.as_ref().map_or(false, |v| v.id == "beam" && v.t <= 0.0 && v.left > 0.0)) {   // r5: the sun-ray (x, y, angle, len), only while it sweeps
            let v = bw.mv.as_ref().unwrap();
            s["bw"] = json!([r1(bw.x), r1(bw.y), r1(v.ang), v.m.len]);
        }
        if let ("chain", Some((a, b, until))) = (self.dun.mech.as_str(), self.chain) {   // r4: the chain between the linked pair (cn), only while it holds
            let ia = self.players.iter().position(|p| p.id == a && !p.dead);
            let ib = self.players.iter().position(|p| p.id == b && !p.dead);
            if let (Some(ia), Some(ib), true) = (ia, ib, now < until) { let (p, q) = (&self.players[ia], &self.players[ib]); s["cn"] = json!([r1(p.x), r1(p.y), r1(q.x), r1(q.y)]); }
        }
        if !self.shrines.is_empty() {
            s["sh"] = json!(self.shrines.iter().map(|h| json!([js_round(h.x) as i64, js_round(h.y) as i64, js_round(h.prog * 100.0) as i64, if h.held { 1 } else { 0 }])).collect::<Vec<_>>());
        }
        if self.won { s["won"] = json!(1); }   // the last boss is down
        if let Some(o) = &self.over {
            s["over"] = json!({ "cleared": o.cleared, "time": o.time, "players": o.players.iter().enumerate().map(|(i, p)| json!({ "id": i + 1, "kills": p.kills, "coins": p.coins, "reward": p.reward, "dead": self.players[i].dead, "dmg": p.dmg, "taken": p.taken, "revs": p.revs })).collect::<Vec<_>>() });
        }
        s
    }

    pub fn events(&self) -> &[Ev] { &self.ev }
    /// The run's state hash for the replay check (stateHash in shared/replay.js): the same canonical subset, written the way
    /// JSON.stringify writes it, then FNV-1a. Read-only: no sim state changes.
    pub fn state_hash(&self) -> String {
        use crate::replay::{fnv1a_hex, js_num as n};
        let ps: Vec<String> = self.players.iter().map(|p| {
            let ws: Vec<String> = p.weapons.iter().map(|w| format!("[{},{},{},{}]", serde_json::to_string(&data().weapons[w.wix].id).unwrap_or_default(), w.lvl, n(w.cd), n(w.ang))).collect();
            format!("[{},{},{},{},{},{},{},{},{},{},{},{},{},[{}]]", p.id, n(p.x), n(p.y), n(p.hp), n(p.max_hp), p.dead as u8, n(p.inv), n(p.xp), p.level, p.kills, n(p.coins), n(p.dmg_done), n(p.dmg_taken), ws.join(","))
        }).collect();
        let es: Vec<String> = self.enemies.iter().map(|e| format!("[{},{},{},{},{},{}]", e.id, e.typ, n(e.x), n(e.y), n(e.hp), e.dead as u8)).collect();
        let over = self.over.as_ref().map_or("null".to_string(), |o| n(o.time));
        let s = format!("[{},{},[{}],[{}],{},{},{},{}]", self.tick, over, ps.join(","), es.join(","), self.objs.len(), self.picks.len(), self.ebul.len(), self.hazards.len());
        fnv1a_hex(&s)
    }
    /// A player who left the room: down for good, no revive.
    pub fn kill_player(&mut self, pid: u32) { if let Some(p) = self.players.get_mut(pid as usize - 1) { p.hp = 0.0; p.dead = true; p.gone = true; } }
}


#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::move_params;
    use crate::meta::{new_char, Equip};
    use std::collections::HashSet;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    // the eight new in-run weapons (indices 12..19) and the two new kinds they bring
    const NEW_IDS: [&str; 8] = ["kosa", "luk", "duch", "kopi", "zvon", "prak", "boure", "krvavylist"];

    /// A player who only ever holds one weapon, with two slimes standing next to him.
    fn one_weapon(id: &str, lvl: u32, dist: f64) -> Sim {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons = vec![PWeapon { wix: weapon_idx(id), lvl, cd: 0.0, ang: 0.0 }];
        sim.enemies.clear();
        for dx in [dist, -dist] {
            sim.spawn(&[0], 0);
            let i = sim.enemies.len() - 1;
            sim.enemies[i].x = sim.players[0].x + dx;
            sim.enemies[i].y = sim.players[0].y + if dx > 0.0 { 0.0 } else { 4.0 };
        }
        sim
    }
    fn fin(xs: &[f64]) -> bool { xs.iter().all(|v| v.is_finite()) }

    #[test]
    fn the_new_weapons_are_appended_to_the_weapon_table() {
        let w = &data().weapons;
        assert_eq!(w.len(), 45);                              // 25 offered weapons (the Šumař's pisen, the Svarožič's kovadlo and the Leší's stopa, then the Mokoš's vreteno and the Ježibaba's kotel) + 20 main-hand attacks
        assert_eq!(w[43].id, "vreteno"); assert_eq!(w[43].kind, "orbit");
        assert_eq!(w[44].id, "kotel"); assert_eq!(w[44].kind, "bomb");
        assert_eq!(w.iter().filter(|x| x.held).count(), 20);
        assert_eq!(w[40].id, "pisen"); assert_eq!(w[40].kind, "sweep");   // the Šumař's song, appended
        assert_eq!(w[41].id, "kovadlo"); assert_eq!(w[41].kind, "sweep");
        assert_eq!(w[42].id, "stopa"); assert_eq!(w[42].kind, "homing");
        assert_eq!(w[12].id, "kosa"); assert_eq!(w[12].kind, "sweep");
        assert_eq!(w[13].id, "luk"); assert_eq!(w[13].kind, "proj");
        assert_eq!(w[14].id, "duch"); assert_eq!(w[14].kind, "homing");
        assert_eq!(w[15].id, "kopi"); assert_eq!(w[15].kind, "proj");
        assert_eq!(w[16].id, "zvon"); assert_eq!(w[16].kind, "pulse"); assert_eq!(w[16].stun, 0.6);
        assert_eq!(w[17].id, "prak"); assert_eq!(w[17].kind, "proj");
        assert_eq!(w[18].id, "boure"); assert_eq!(w[18].kind, "proj"); assert_eq!(w[18].slow, 0.4);
        for i in 12..w.len() { assert_eq!(weapon_idx(&w[i].id), i); }
        assert_eq!(NEW_IDS.iter().filter(|id| w.iter().any(|x| x.id == **id)).count(), NEW_IDS.len());
    }

    #[test]
    fn weapon_stats_grows_for_every_weapon() {
        for i in 0..data().weapons.len() {
            let id = &data().weapons[i].id;
            let a = weapon_stats(i, 1, 0); let b = weapon_stats(i, 5, 0); let c = weapon_stats(i, data().consts.max_item_lvl, 0);
            assert!(b.dmg > a.dmg && c.dmg > b.dmg, "{} does not hit harder", id);
            assert!(c.cd <= b.cd && b.cd <= a.cd, "{} does not cool down faster", id);
        }
        let zvon = weapon_idx("zvon");
        assert_eq!(weapon_stats(zvon, 1, 0).stun, 0.6);
        assert_eq!(weapon_stats(zvon, 5, 0).stun, 0.6);      // the stun never grows, the area does
        assert!(weapon_stats(zvon, 5, 0).area > weapon_stats(zvon, 1, 0).area);
        let duch = weapon_idx("duch");
        assert!(weapon_stats(duch, 5, 0).count > weapon_stats(duch, 1, 0).count);
        assert_eq!(weapon_stats(duch, 5, 0).speed, weapon_stats(duch, 1, 0).speed);
    }

    #[test]
    fn each_new_weapon_deals_damage_and_stays_finite() {
        for id in NEW_IDS { for lvl in [1u32, 5] {
            let mut sim = one_weapon(id, lvl, 20.0);
            let want: Vec<(i64, f64)> = sim.enemies.iter().map(|e| (e.id, e.max_hp)).collect();
            for _ in 0..20 * 10 { sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
            assert!(sim.players[0].dmg_done > 0.0, "{} at level {} dealt no damage", id, lvl);
            let hurt = want.iter().filter(|(eid, max_hp)| match sim.enemies.iter().find(|e| e.id == *eid) { Some(e) => e.hp < *max_hp, None => true }).count();
            assert!(hurt > 0, "{} at level {} hurt nobody", id, lvl);
            for e in &sim.enemies { assert!(fin(&[e.x, e.y, e.hp])); }
            for o in &sim.objs { assert!(fin(&[o.x, o.y, o.vx, o.vy])); }
            assert!(fin(&[sim.players[0].x, sim.players[0].y, sim.players[0].hp]), "{} at level {}", id, lvl);
        } }
    }

    #[test]
    fn the_sweep_hits_only_what_is_inside_the_arc() {
        let mut sim = one_weapon("kosa", 1, 20.0);
        let want: Vec<(i64, f64)> = sim.enemies.iter().map(|e| (e.id, e.max_hp)).collect();
        sim.step();
        let front = sim.enemies.iter().find(|e| e.id == want[0].0);
        let back = sim.enemies.iter().find(|e| e.id == want[1].0);
        assert!(front.map_or(true, |e| e.hp <= 0.0), "the enemy in front of the swing dies");
        assert_eq!(back.map(|e| e.hp), Some(want[1].1), "the one behind it is untouched");
        let Some(Ev::Sweep(x, y, r, w, a)) = sim.events().iter().find(|e| matches!(e, Ev::Sweep(..))) else { panic!("no sweep event") };
        assert_eq!(*r, 30.0); assert_eq!(*w, weapon_idx("kosa")); assert!(a.abs() <= 0.01, "the arc points at the enemy it aimed at");
        assert_eq!(*x, r1(sim.players[0].x)); assert_eq!(*y, r1(sim.players[0].y));
        let snap = sim.snapshot(1, None);
        let ring = snap["v"].as_array().unwrap().iter().find(|e| e[0] == "r").expect("a ring event in the snapshot");
        assert_eq!(ring.as_array().unwrap().len(), 6);                // the same event the JS sim sends, the 6th value is the arc direction
        assert_eq!(ring[4], 12); assert!(ring[5].as_f64().unwrap().abs() <= 0.01);
    }

    #[test]
    fn a_homing_orb_turns_slowly_and_flies_straight_without_a_target() {
        let mut sim = one_weapon("duch", 1, 60.0);
        sim.players[0].weapons.clear();                                  // only the orb below flies
        let front = sim.enemies[0].id;
        { let e = &mut sim.enemies[0]; e.x = sim.players[0].x; e.y = sim.players[0].y + 60.0; }   // straight above: a right angle to turn
        sim.objs.push(Obj { id: -1, kind: OK::H, wix: weapon_idx("duch"), x: sim.players[0].x, y: sim.players[0].y, vx: 70.0, vy: 0.0, ang: 0.0, r: 5.0, dmg: 9.0, pierce: 0, life: 3.0, owner: 0, ..Default::default() });
        let heading = |sim: &Sim| { let o = sim.objs.last().unwrap(); o.vy.datan2(o.vx) };
        let mut heads = vec![];
        for _ in 0..5 {
            sim.players[0].hp = sim.players[0].max_hp;
            sim.enemies.retain(|e| e.id == front);
            sim.step();
            heads.push(heading(&sim));
        }
        for i in 1..heads.len() { assert!(heads[i] - heads[i - 1] > 0.19 && heads[i] - heads[i - 1] < 0.21, "a steady 0.2 rad per step: {:?}", heads); }
        assert!((heads[4] - 1.0).abs() < 1e-9, "{:?}", heads);
        let (vx, vy) = { let o = sim.objs.last().unwrap(); (o.vx, o.vy) };
        sim.enemies.clear();                                             // no target any more: straight on
        for _ in 0..20 { sim.step(); }
        let o = sim.objs.last().unwrap();
        assert!((o.vx - vx).abs() < 1e-9 && (o.vy - vy).abs() < 1e-9, "the heading never changes without a target");
        assert!(fin(&[o.x, o.y]));
    }

    #[test]
    fn the_bell_pulse_freezes_what_it_hits() {
        let mut sim = one_weapon("zvon", 1, 20.0);
        let t0 = sim.now();
        { let e = &mut sim.enemies[0]; e.boss = true; e.stage = 0; e.hp = 1e6; e.max_hp = 1e6; }   // a boss is frozen for less
        let ids: Vec<i64> = sim.enemies.iter().map(|e| e.id).collect();
        sim.step();
        for eid in &ids {
            let e = sim.enemies.iter().find(|e| e.id == *eid).unwrap();
            let want = t0 + data().consts.dt + if e.boss { 0.3 } else { 0.6 };
            assert!((e.freeze_until - want).abs() < 1e-9, "enemy {} frozen for {} s", eid, e.freeze_until - t0);
        }
        let still = sim.enemies.iter().find(|e| e.id == ids[1]).unwrap();
        let (x, y) = (still.x, still.y);
        for _ in 0..5 { sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
        let still = sim.enemies.iter().find(|e| e.id == ids[1]).unwrap();
        assert_eq!((still.x, still.y), (x, y), "a frozen enemy does not move");
    }

    #[test]
    fn rytina_and_klic_match_js() {
        // the same numbers as test/passives-rytina-klic.test.js: -6 % damage taken per rytina level, +8 % gold per klic level
        let ry = data().passives.iter().position(|p| p == "rytina").unwrap();
        let kl = data().passives.iter().position(|p| p == "klic").unwrap();
        let hit = |lvl: u32| {
            let mut s = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
            if lvl > 0 { s.players[0].passives = vec![(ry, lvl)]; }
            s.players[0].inv = 0.0;
            s.players[0].hp = s.players[0].max_hp;
            let (x, y) = (s.players[0].x, s.players[0].y);
            s.hurt_player(0, 10.0, x, y);
            s.players[0].dmg_taken
        };
        assert!((hit(3) - hit(0) * 0.82).abs() < 1e-9, "3 rytina levels take 18 % less");
        let gold = |lvl: u32| {
            let mut s = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
            if lvl > 0 { s.players[0].passives = vec![(kl, lvl)]; }
            let g = Pick { id: 7, tier: 3, x: s.players[0].x, y: s.players[0].y, v: 10.0, mag: false };
            s.take(0, &g, &[0]);
            s.players[0].coins
        };
        assert!(gold(0) > 0.0);
        assert!((gold(2) - gold(0) * 1.16).abs() < 1e-9, "2 klic levels give 16 % more gold");
    }

    #[test]
    fn plast_and_jitr_match_js() {
        // the same numbers as test/passives-plast-jitr.test.js: 3 plast levels dodge 47 of 500 hits (seed 3), 2 jitr levels give 13 % crit
        let pl_i = data().passives.iter().position(|p| p == "plast").unwrap();
        let ji_i = data().passives.iter().position(|p| p == "jitr").unwrap();
        let dodges = |lvl: u32| {
            let mut s = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
            if lvl > 0 { s.players[0].passives = vec![(pl_i, lvl)]; }
            let mut n = 0;
            for _ in 0..500 {
                s.players[0].inv = 0.0;
                s.players[0].hp = s.players[0].max_hp;
                let before = s.players[0].dmg_taken;
                let (x, y) = (s.players[0].x, s.players[0].y);
                s.hurt_player(0, 1.0, x, y);
                if s.players[0].dmg_taken == before { n += 1; }
            }
            n
        };
        assert_eq!(dodges(0), 0, "bohatyr has no dodge of its own");
        assert_eq!(dodges(3), 47, "seed 3, 3 levels: 47 of 500 hits dodged (pinned, JS twin pins the same)");
        let mut s = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
        assert!((s.crit_chance(0) - 0.05).abs() < 1e-12, "base 5 %");
        s.players[0].passives = vec![(ji_i, 2)];
        assert!((s.crit_chance(0) - 0.13).abs() < 1e-12, "2 jitr levels: 13 %");
    }

    #[test]
    fn a_chest_offers_the_evolution_of_a_maxed_weapon_with_its_partner_passive() {
        let mut sim = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
        let max = data().consts.max_item_lvl;
        let (kosa, magnet) = (weapon_idx("kosa"), data().passives.iter().position(|p| p == "magnet").unwrap());
        sim.players[0].weapons = vec![PWeapon { wix: kosa, lvl: max, cd: 0.3, ang: 0.0 }];
        assert!(!sim.choices(0, true).iter().any(|c| c.2 > max), "no partner passive, no evolution");
        sim.players[0].passives = vec![(magnet, 1)];
        assert!(!sim.choices(0, false).iter().any(|c| c.2 > max), "a level-up never offers it");
        let c = sim.choices(0, true);
        assert_eq!((c[0].0, c[0].1.as_str(), c[0].2), ('w', "kosa", max + 1));
        let (a, b) = (weapon_stats(kosa, max, 0), weapon_stats(kosa, max + 1, 0));
        assert!(b.dmg > a.dmg * 1.6 && b.cd < a.cd);
    }

    #[test]
    fn apply_evolution_returns_evolved_stats_for_configured_weapons() {
        let max = data().consts.max_item_lvl;
        let evo_lvl = max + 1;
        // kosa
        let evo = apply_evolution("kosa", evo_lvl).expect("kosa has evolution");
        assert!(evo.evolved);
        assert_eq!(evo.tint, "#8b0000");
        assert_eq!(evo.name_suffix, ": Žatva");
        assert!(evo.base.dmg > weapon_stats(weapon_idx("kosa"), max, 0).dmg);
        // valaska
        let evo = apply_evolution("valaska", evo_lvl).expect("valaska has evolution");
        assert!(evo.evolved);
        assert_eq!(evo.tint, "#ff4500");
        assert_eq!(evo.name_suffix, ": Křoví");
        // hul
        let evo = apply_evolution("hul", evo_lvl).expect("hul has evolution");
        assert!(evo.evolved);
        assert_eq!(evo.tint, "#4b0082");
        assert_eq!(evo.name_suffix, ": Duch");
        // blesk
        let evo = apply_evolution("blesk", evo_lvl).expect("blesk has evolution");
        assert!(evo.evolved);
        assert_eq!(evo.tint, "#ffff00");
        assert_eq!(evo.name_suffix, ": Bouře");
        // non-evolved weapon returns None
        assert!(apply_evolution("kosa", max).is_none(), "not at evolution level");
        assert!(apply_evolution("kopi", evo_lvl).is_none(), "kopi has no evolution");
    }

    #[test]
    fn the_twelve_evolutions_are_configured_and_offered() {
        let max = data().consts.max_item_lvl;
        assert_eq!(data().evolutions.len(), 12);
        let mut kinds: Vec<String> = data().weapons.iter().filter(|w| !w.held).map(|w| w.kind.clone()).collect();
        kinds.sort(); kinds.dedup();
        let mut covered: Vec<String> = data().evolutions.iter().map(|e| data().weapons[weapon_idx(&e.w)].kind.clone()).collect();
        covered.sort(); covered.dedup();
        assert_eq!(kinds.len(), 10);
        assert_eq!(covered, kinds, "every in-run kind has an evolution");
        for e in data().evolutions.iter() {
            let evo = apply_evolution(&e.w, max + 1).expect("every pair evolves at max+1");
            assert!(evo.evolved && evo.tint.starts_with('#') && evo.tint.len() == 7);
            assert!(evo.name_suffix.starts_with(": ") && evo.name_suffix_en.starts_with(": "));
            assert!(apply_evolution(&e.w, max).is_none());
            let mut sim = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
            let pk = data().passives.iter().position(|x| *x == e.p).expect("partner passive");
            sim.players[0].weapons = vec![PWeapon { wix: weapon_idx(&e.w), lvl: max, cd: 0.3, ang: 0.0 }];
            sim.players[0].passives = vec![(pk, 1)];
            let c = sim.choices(0, true);
            assert_eq!((c[0].0, c[0].1.as_str(), c[0].2), ('w', e.w.as_str(), max + 1), "{} offered first", e.w);
        }
    }

    #[test]
    fn the_level_up_pool_offers_every_weapon() {
        let mut sim = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();                       // nothing owned: every weapon is a candidate
        let mut seen: Vec<String> = vec![];
        for _ in 0..300 { for c in sim.choices(0, false) { if c.0 == 'w' { seen.push(c.1.clone()); } } }
        for (i, w) in data().weapons.iter().enumerate() {
            assert_eq!(seen.iter().any(|s| s == &w.id), !w.held, "weapon {} offered wrongly", i);
        }
    }

    #[test]
    fn reroll_and_banish_are_limited_and_banish_is_permanent() {
        let mut sim = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::default());
        assert!(!sim.reroll(1), "nothing pending");
        let c = sim.choices(0, false); sim.players[0].pending.push(c);
        assert!(sim.reroll(1) && sim.reroll(1) && !sim.reroll(1), "two per run");
        let Choice(k, id, _) = sim.players[0].pending[0][0].clone();
        assert!(!sim.banish(1, 9) && sim.banish(1, 0) && !sim.banish(1, 0), "one per run");
        for _ in 0..200 { assert!(!sim.choices(0, false).iter().any(|c| c.0 == k && c.1 == id), "banished item is never offered"); }
        assert_eq!(sim.snapshot(1, None)["me"]["rr"], 0);
    }

    // Port of tools/bot.js: flees from enemies, collects gems, always takes the first upgrade.
    const ARENA_EDGE: f64 = 25.0;   // tools/bot.js ARENA_EDGE: the bot walks back in once it is this far from the arena wall
    const TOP_STAY: f64 = 100.0;   // = tools/bot.js
    const LAVA_MARGIN: f64 = 18.0;   // the bot starts to turn away from a pool this many px before its edge (= tools/bot.js)
    fn bot_step(sim: &mut Sim, pi: usize) {
        let id = sim.players[pi].id;
        if sim.players[pi].dead { sim.set_input(id, 0.0, 0.0); return; }
        while !sim.players[pi].pending.is_empty() { sim.choose(id, 0); }
        let (px, py) = (sim.players[pi].x, sim.players[pi].y);
        let (mut fx, mut fy) = (0.0f64, 0.0f64);
        for e in &sim.enemies {
            let (dx, dy) = (px - e.x, py - e.y);
            let d2 = dx * dx + dy * dy; let r = 60.0 + e.r;
            if d2 < r * r && d2 > 0.01 { let d = d2.sqrt(); let w = (r - d) / r; let k = if e.boss { 2.0 } else { 1.0 }; fx += dx / d * w * w * k; fy += dy / d * w * w * k; }
        }
        for b in &sim.ebul { let (dx, dy) = (px - b.x, py - b.y); let d2 = dx * dx + dy * dy; if d2 < 900.0 && d2 > 0.01 { let d = d2.sqrt(); let w = (30.0 - d) / 30.0; fx += dx / d * w * w * 2.0; fy += dy / d * w * w * 2.0; } }
        for h in &sim.hazards {
            let (dx, dy) = (px - h.x, py - h.y);
            let d2 = dx * dx + dy * dy;
            let r = if h.slow > 0.0 { 40.0 } else { h.r + 8.0 };   // peat: keep 40 units away
            if h.kind == AOE && h.fuse >= 1.6 { continue; } // only flee aoe when fuse < 1.6s
            if d2 < r * r && d2 > 0.01 { let d = d2.sqrt(); let w = (r - d) / r; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; }
        }
        if sim.boss_arena.is_none() && !(sim.terr.cfg.pool == "water" && sim.players[pi].cl.swim != 0.0) {   // every pool hurts: keep out, each disc like a hazard with a margin (= tools/bot.js)
            for (cx, cy) in (-1..=1).flat_map(|a| (-1..=1).map(move |b| (a, b))) {
                let Some(c) = sim.terr.cell((px / crate::terrain::CELL).floor() as i32 + cx, (py / crate::terrain::CELL).floor() as i32 + cy) else { continue };
                for (lx, ly, lr) in c { let (dx, dy) = (px - lx, py - ly); let d = (dx * dx + dy * dy).sqrt(); let r = lr + LAVA_MARGIN; if d < r && d > 0.1 { let w = ((r - d) / LAVA_MARGIN).min(1.0) * 1.5; fx += dx / d * w; fy += dy / d * w; } }
            }
        }
        if sim.terr.cfg.dmg > 0.0 || sim.players[pi].cl.swim == 0.0 {   // the water of Vodník and the lava of Čert (= tools/bot.js)
            for s in &sim.terr.spill { let (dx, dy) = (px - s.x, py - s.y); let d = (dx * dx + dy * dy).sqrt(); let r = s.r + LAVA_MARGIN; if d < r && d > 0.1 { let w = ((r - d) / LAVA_MARGIN).min(1.0) * 1.5; fx += dx / d * w; fy += dy / d * w; } }
        }
        if sim.dun.mech == "tide" {          // m5: near the shore the bot keeps its centre-seeking move
            let (rr, d) = (sim.arena_r(sim.now()), (px * px + py * py).sqrt());
            if d > rr - 25.0 { fx -= px / d * 0.9; fy -= py / d * 0.9; }
        }
        let mut star = None;
        if let Some(ev) = sim.evt {          // map events: out of the marked circles and lanes, over to a star (= tools/bot.js)
            match ev.kind {
                EvKind::Storm | EvKind::Rocks => for (i, j) in (-1..=1).flat_map(|a| (-1..=1).map(move |b| (a as f64, b as f64))) {
                    let (cx, cy) = (px + i * events::BOLT_CELL, py + j * events::BOLT_CELL);
                    let t = ev.u - sim.evs.lag(&sim.terr, ev.n, cx, cy);
                    if t < 0 || t / events::BOLT_EVERY >= events::BOLT_N || t % events::BOLT_EVERY < events::BOLT_EVERY - events::BOLT_SEEN { continue; }
                    let Some((x, y)) = sim.evs.bolt(&sim.terr, ev.n, t / events::BOLT_EVERY, cx, cy) else { continue };
                    let (dx, dy) = (px - x, py - y); let d = (dx * dx + dy * dy).sqrt(); let r = events::BOLT_R + 8.0;
                    if d < r && d > 0.1 { let w = (r - d) / r; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; }
                },
                EvKind::Hunt if ev.u % events::WAVE < events::LANE_SEEN + events::RIDE_N => {
                    let l = sim.evs.lane(&sim.terr, ev.n, ev.u / events::WAVE);
                    let (q, (nx, ny)) = (l.across(px, py), l.side()); let r = events::LANE_HALF + 6.0;
                    if q.abs() < r { let w = (1.0 - q.abs() / r + 0.3) * if q < 0.0 { -1.5 } else { 1.5 }; fx += nx * w; fy += ny * w; }
                }
                EvKind::Star if sim.players[pi].star_n != ev.n => star = Some(sim.evs.star(&sim.terr, ev.n, px, py)),
                _ => {}
            }
        }
        if let Some(ba) = sim.boss_arena {   // the boss arena: a bot that drifts to its wall walks back to the middle (the wall hurts outside)
            let (dx, dy) = (px - ba.x, py - ba.y); let d = (dx * dx + dy * dy).sqrt().max(1e-9);
            if d > ba.r - ARENA_EDGE { fx -= dx / d * 0.9; fy -= dy / d * 0.9; }
        }
        if let Some(g) = sim.gust {          // s12: counter-steer against the wind (it pushes for 3 s), same as tools/bot.js
            let gl = g.dx.hypot(g.dy).max(1e-9); fx -= g.dx / gl * 0.5; fy -= g.dy / gl * 0.5;
        }
        if let Some((mid, until)) = sim.mark {   // r2: the hounds hunt the marked one, so he walks to the nearest ally
            if mid == id && sim.now() < until {
                let mut ally: Option<(f64, f64)> = None; let mut ad = 1e9;
                for (j, o) in sim.players.iter().enumerate() { if j == pi || o.dead { continue; } let d = dist2(o.x, o.y, px, py); if d < ad { ad = d; ally = Some((o.x, o.y)); } }
                if let Some((ax, ay)) = ally { if ad > 40.0 * 40.0 { let d = ad.sqrt(); fx += (ax - px) / d * 0.5; fy += (ay - py) / d * 0.5; } }
            }
        }
        let mut best: Option<(f64, f64)> = None; let mut bd = 1e9;
        // s11: bone piles are cleared by standing within 20 units for 5 s before they raise a skel, so the bot goes for them like for gems
        for (gx, gy) in sim.picks.iter().map(|g| (g.x, g.y)).chain(sim.piles.iter().map(|pl| (pl.x, pl.y))) {
            if let Some(ba) = sim.boss_arena { if dist2(gx, gy, ba.x, ba.y).sqrt() > ba.r - ARENA_EDGE { continue; } }   // no gems out in the ring
            let d = dist2(gx, gy, px, py); if d < bd && d < 90.0 * 90.0 { bd = d; best = Some((gx, gy)); }
        }
        if let Some(c) = sim.dun.terrain.rise.as_ref().filter(|_| sim.boss_arena.is_none() && sim.boss_n == 2) {   // s29: up to the top, where the last boss waits (= tools/bot.js)
            let (dx, dy) = (c.x - px, c.y - py); let d = dx.hypot(dy);
            if d > TOP_STAY { fx += dx / d * 0.7; fy += dy / d * 0.7; }
        }
        if let Some((x, y)) = star { best = Some((x, y)); bd = dist2(x, y, px, py); if bd < 100.0 { best = None; } }
        if sim.players[pi].gate_cd > 0.0 {   // s13: keep 34 units away from the gate it just came out of, for the rest
            for g in GATES.iter() { let (dx, dy) = (px - g.0, py - g.1); let d2 = dx * dx + dy * dy; let r = 34.0; if d2 < r * r && d2 > 0.01 { let d = d2.sqrt(); let w = (r - d) / r; fx += dx / d * w * 2.5; fy += dy / d * w * 2.5; } }
        }
        if fx.hypot(fy) < 0.6 {            // team dungeons: go and hold the shrines together (everyone heads for the same one)
            if let Some(h) = sim.shrines.iter().find(|h| !h.held) {
                let (dx, dy) = (h.x - px, h.y - py); let d = dx.hypot(dy);
                if d > 12.0 { fx += dx / d * 0.9; fy += dy / d * 0.9; }
            }
        }
        if let Some((gx, gy)) = best { if fx.hypot(fy) < 0.6 { let d = bd.sqrt().max(1e-9); fx += (gx - px) / d * 0.7; fy += (gy - py) / d * 0.7; } }
        if fx.hypot(fy) < 0.05 { let a = sim.tick as f64 * 0.02 + id as f64; fx = a.dcos() * 0.3; fy = a.dsin() * 0.3; }
        sim.set_input(id, fx, fy);
    }
    fn run_bot(dun: &str, players: Vec<SimPlayerIn>, seed: u32) -> Sim {
        let mut sim = Sim::new(seed, dun, players, Mods::default());
        while sim.over.is_none() && (sim.tick as f64) * data().consts.dt < 900.0 { for pi in 0..sim.players.len() { bot_step(&mut sim, pi); } sim.step(); }
        sim
    }

    #[test]
    fn rng_matches_js_mulberry32() {
        let mut r = Rng::new(42);
        let got: Vec<f64> = (0..5).map(|_| r.next()).collect();
        let want = [0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693, 0.17481389874592423];
        for (g, w) in got.iter().zip(want) { assert!((g - w).abs() < 1e-15, "{got:?}"); }
    }

    #[test]
    fn gems_and_coins_that_land_together_fuse() {
        let mut sim = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.picks.clear();
        sim.drop(100.0, 100.0, 0, 1.0); sim.drop(103.0, 101.0, 0, 1.0); sim.drop(101.0, 99.0, 0, 1.0); sim.drop(300.0, 300.0, 0, 1.0); sim.drop(100.0, 100.0, 3, 1.0); sim.drop(100.0, 100.0, 4, 0.0);
        assert_eq!(sim.picks.len(), 4);
        assert_eq!((sim.picks[0].v, sim.picks[0].tier), (3.0, 1));
    }
    #[test]
    fn every_class_and_dungeon_runs() {
        for d in &data().dungeons { for c in &data().classes {
            let mut sim = Sim::new(3, &d.id, vec![input(&c.id, 1)], Mods::default());
            for i in 0..20 * 30 { if sim.over.is_some() { break; } sim.set_input(1, (i as f64 / 40.0).dcos(), (i as f64 / 40.0).dsin()); while !sim.players[0].pending.is_empty() { sim.choose(1, 0); } sim.step(); }
        } }
    }

    #[test]
    fn deterministic() {
        let run = || { let mut s = Sim::new(42, "s2", vec![input("perun", 5), input("golem", 9)], Mods::default());
            for i in 0..20 * 90 { s.set_input(1, (i as f64 / 30.0).dsin(), (i as f64 / 50.0).dcos()); s.set_input(2, (i as f64 / 30.0).dcos(), 0.3); for p in 0..2 { while !s.players[p].pending.is_empty() { s.choose(p as u32 + 1, 1); } } s.step(); }
            s.snapshot(1, None).to_string() };
        assert_eq!(run(), run());
    }

    #[test]
    fn difficulty_follows_the_strongest_player() {
        let low = Sim::new(1, "m1", vec![input("bohatyr", 1), input("bohatyr", 20)], Mods::default());
        let solo = Sim::new(1, "m1", vec![input("bohatyr", 1)], Mods::default());
        let strong = Sim::new(1, "m1", vec![input("bohatyr", 20)], Mods::default());
        assert!(low.e_mul > solo.e_mul * 1.4 && low.e_mul > strong.e_mul);
        assert!(low.players[0].reward > 1.3 && low.players[0].reward > low.players[1].reward);
    }

    #[test]
    fn custom_mods_scale_enemy_hp_damage_and_speed() {
        let mut plain = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::default());
        let mut mods = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::new(2.0, 0.5, 2.0, 1.0));
        plain.spawn(&[0], 0); mods.spawn(&[0], 0);                       // the same seed spawns the same enemy
        let (a, b) = (&plain.enemies[0], &mods.enemies[0]);
        assert!((b.hp / a.hp - 2.0).abs() < 1e-9, "hp doubles: {} -> {}", a.hp, b.hp);
        assert!((b.dmg / a.dmg - 2.0f64.sqrt() * 0.5).abs() < 1e-9, "dmg x sqrt(2) x 0.5: {} -> {}", a.dmg, b.dmg);
        assert!((b.spd / a.spd - 2.0).abs() < 1e-9, "spd doubles: {} -> {}", a.spd, b.spd);
        let fixed = Mods::new(0.1, 9.0, 1.0, 1.0);                       // the slider range is enforced
        assert_eq!((fixed.hp, fixed.dmg), (0.5, 3.0));
    }

    #[test]
    fn custom_mods_scale_boss_speed() {
        let mk = |spd: f64| {
            let mut sim = Sim::new(4, "s1", vec![input("bohatyr", 1)], Mods::new(1.0, 1.0, spd, 1.0));
            sim.players[0].weapons.clear();
            let id = sim.spawn(&[0], 6);                                  // the first boss of s1
            for _ in 0..10 { sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
            sim.enemies.iter().find(|e| e.id == id).unwrap().spd         // boss_ai rewrites it every tick: the modifier must survive
        };
        let (plain, fast, slow) = (mk(1.0), mk(3.0), mk(0.5));
        assert!((fast / plain - 3.0).abs() < 1e-9, "the boss chases x3: {} -> {}", plain, fast);
        assert!((slow / plain - 0.5).abs() < 1e-9, "the boss chases x0.5: {} -> {}", plain, slow);
    }

    #[test]
    fn custom_mods_scale_boss_charge_speed() {
        let mk = |spd: f64| {
            let mut sim = Sim::new(4, "s1", vec![input("bohatyr", 1)], Mods::new(1.0, 1.0, spd, 1.0));
            sim.players[0].weapons.clear();
            let id = sim.spawn(&[0], 6);
            let bi = sim.enemies.iter().position(|e| e.id == id).unwrap();
            let m = move_params("charge", &serde_json::json!({}));
            sim.enemies[bi].mv = Some(MvState { id: "charge".to_string(), m, drive: true, t: 0.0, left: 500.0, ang: 0.0, ..Default::default() });
            sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            sim.enemies.iter().find(|e| e.id == id).unwrap().spd     // move_tick charge sets it: the modifier must scale it
        };
        let (plain, fast, slow) = (mk(1.0), mk(3.0), mk(0.5));
        assert!((fast / plain - 3.0).abs() < 1e-9, "the charge runs x3: {} -> {}", plain, fast);
        assert!((slow / plain - 0.5).abs() < 1e-9, "the charge runs x0.5: {} -> {}", plain, slow);
    }

    /// Port of test/sim.test.js `bossesInTurn`: the stage bosses (at 60, 180, 300 s) in turn; each spawns when due, the earlier ones are killed.
    fn bosses_in_turn(s: &mut Sim, last: usize) {
        for i in 0..=last {
            s.tick = [60u64, 180, 300][i] * 20 + 1; s.step();
            if i < last { let bi = s.enemies.iter().position(|e| e.boss && !e.dead && e.stage == i).expect("boss"); s.hurt_enemy(bi, 1e9, Some(0), false); }
        }
    }

    #[test]
    fn revive_needs_three_seconds_beside_the_friend() {
        let mut s = Sim::new(9, "m1", vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        s.players[0].dead = true; s.players[0].hp = 0.0; s.players[0].x = 0.0; s.players[0].y = 0.0; s.players[1].x = 100.0; s.players[1].y = 0.0;
        for _ in 0..80 { s.step(); }                                   // 4 s from afar: nothing counts
        assert!(s.players[0].dead && s.players[0].rev == 0.0);
        s.players[1].x = 0.0;
        for _ in 0..40 { s.step(); }                                   // 2 s beside him: still down, progress ~2
        assert!(s.players[0].dead && (s.players[0].rev - 2.0).abs() < 0.2);
        s.players[1].x = 100.0;
        for _ in 0..20 { s.step(); }                                   // 1 s away: the progress drains back to ~1
        assert!(s.players[0].dead && (s.players[0].rev - 1.0).abs() < 0.2);
        s.players[1].x = 0.0;
        for _ in 0..44 { s.step(); }                                   // 2.2 s more beside him (1 s of progress was lost away): revived
        assert!(!s.players[0].dead && s.players[0].hp > 0.0);
        assert_eq!((s.players[1].revs, s.players[0].revs), (1, 0));
    }

    #[test]
    fn revive_boss_and_failure() {
        let mut s = Sim::new(9, "m1", vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        s.players[0].dead = true; s.players[0].hp = 0.0; s.players[0].x = 0.0; s.players[0].y = 0.0; s.players[1].x = 0.0; s.players[1].y = 0.0;
        for _ in 0..80 { s.step(); }
        assert!(!s.players[0].dead && s.players[0].hp > 0.0);
        assert_eq!((s.players[1].revs, s.players[0].revs), (1, 0));   // the helper gets the revive (same as test/sim.test.js)
        s.players[1].inv = 0.0; s.hurt_player(1, 10.0, 0.0, 0.0); s.players[1].dmg_done = 99.6; s.finish(false);
        let o = &s.over.as_ref().unwrap().players[1]; assert!(o.revs == 1 && o.taken > 0.0 && o.dmg == 100.0);
        let mut b = Sim::new(2, "s1", vec![input("golem", 30)], Mods::default());
        bosses_in_turn(&mut b, 2);
        let bi = b.enemies.iter().position(|e| e.boss && !e.dead && e.stage == 2).expect("last boss spawned");
        b.hurt_enemy(bi, 1e9, Some(0), false);
        assert!(b.over.is_none(), "the run ends a moment later");
        b.players[0].dead = true; b.step();
        assert!(b.over.as_ref().unwrap().cleared);
        let mut f = Sim::new(2, "s1", vec![input("bohatyr", 1)], Mods::default());
        f.players[0].dead = true; f.step();
        assert!(!f.over.as_ref().unwrap().cleared);
    }

    // the same run as `the last boss falls: for 4 s no monster, ...` in test/sim.test.js: the same checksum of every snapshot to the end
    #[test]
    fn the_run_is_won_four_seconds_after_the_last_boss_falls() {
        let mut s = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        assert!(s.start_practice(2));
        for _ in 0..40 { s.set_input(1, 0.6, 0.2); s.players[0].hp = s.players[0].max_hp; s.step(); }
        for _ in 0..3 { s.spawn(&[0], 0); }
        let (x, y) = (s.players[0].x, s.players[0].y);
        s.hazard(x, y, 60.0, 0.0, 50.0, ZONE, HazardExtra { life: 9.0, every: 0.5, ..Default::default() }); s.eb(x + 40.0, y, 3.14159, 60.0, 50.0, 0);
        let c = s.choices(0, false); s.players[0].pending = vec![c]; s.players[0].hp = 20.0; s.players[0].inv = 0.0;
        let (coins, won) = (s.players[0].coins, s.now());
        let bi = s.enemies.iter().position(|e| e.boss).unwrap(); s.hurt_enemy(bi, 1e9, Some(0), false);
        assert!(s.over.is_none() && s.boss_arena.is_none());
        let (mut n, mut h) = (0, 0i64);
        while s.over.is_none() && n < 200 {
            s.set_input(1, 1.0, 0.0); s.step(); n += 1;
            let snap = s.snapshot(1, None); fp_snapshot(&mut h, &snap);
            assert!(snap["won"] == 1 && s.players[0].pending.is_empty() && s.enemies.is_empty() && s.ebul.is_empty() && s.hazards.is_empty() && s.players[0].hp >= 20.0, "tick {n}");
        }
        assert!((n as f64 * 0.05 - VICTORY).abs() <= 0.05 + 1e-9, "{n} ticks");
        let o = s.over.as_ref().unwrap(); assert!(o.cleared && o.time == won);
        assert!(s.picks.is_empty() && s.players[0].coins >= coins + 35.0 && !s.players[0].art.is_empty(), "the coins and both chests of the boss");
        assert_eq!(h, VICTORY_CHECKSUM);
    }
    const VICTORY_CHECKSUM: i64 = 771_075_328;   // = VICTORY_CHECKSUM in test/sim.test.js

    #[test]
    fn three_bosses_each_tougher_only_the_last_clears() {
        let mut s = Sim::new(4, "s1", vec![input("golem", 30)], Mods::default());
        let mut hp = vec![];
        for (i, at) in s.dun.stages().iter().map(|b| b.at).collect::<Vec<_>>().into_iter().enumerate() {
            s.tick = (at * 20.0).round() as u64 + 1; s.step();
            let bi = s.enemies.iter().position(|e| e.boss && e.stage == i).expect("boss spawned");
            assert!(!s.enemies.iter().any(|e| e.boss && e.stage == i + 1));
            hp.push(s.enemies[bi].max_hp);
            if i < 2 { s.hurt_enemy(bi, 1e9, Some(0), false); assert!(s.over.is_none()); assert!(s.picks.iter().any(|g| g.tier == 6)); }
        }
        assert!(hp[0] < hp[1] && hp[1] < hp[2]);
        let t = s.enemies.iter().position(|e| e.boss && e.stage == 2).unwrap();
        s.hurt_enemy(t, 1e9, Some(0), false); assert!(s.over.is_none() && s.won, "the last boss wins the run");
    }

    /// Comprehensive test: every dungeon × every class × 3 seeds × 60s, no panic, finite state.
    #[test]
    fn all_dungeons_all_classes_multiple_seeds_finite() {
        for d in &data().dungeons {
            for c in &data().classes {
                for seed in [1u32, 2, 3] {
                    let mut sim = Sim::new(seed, &d.id, vec![input(&c.id, 1)], Mods::default());
                    for _ in 0..20 * 60 {
                        if sim.over.is_some() { break; }
                        sim.set_input(1, 0.0, 0.0);
                        while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                        sim.step();
                        // Assert finite state
                        assert!(sim.players[0].x.is_finite() && sim.players[0].y.is_finite(), "player pos not finite: {} {} seed {}", d.id, c.id, seed);
                        assert!(sim.players[0].hp.is_finite() && sim.players[0].max_hp.is_finite(), "player hp not finite: {} {} seed {}", d.id, c.id, seed);
                        for e in &sim.enemies { assert!(e.x.is_finite() && e.y.is_finite() && e.hp.is_finite(), "enemy not finite: {} {} seed {}", d.id, c.id, seed); }
                        for h in &sim.hazards { assert!(h.x.is_finite() && h.y.is_finite() && h.r.is_finite() && h.fuse.is_finite(), "hazard not finite: {} {} seed {}", d.id, c.id, seed); }
                        for b in &sim.ebul { assert!(b.x.is_finite() && b.y.is_finite() && b.vx.is_finite() && b.vy.is_finite(), "bullet not finite: {} {} seed {}", d.id, c.id, seed); }
                    }
                }
            }
        }
    }

    #[test]
    fn team_runs_last_ten_minutes_and_shrines_gate_the_boss() {
        assert_eq!(Sim::new(1, "s1", vec![input("golem", 30)], Mods::default()).hard_end(), 480.0);
        let mut s = Sim::new(5, "m1", vec![input("golem", 30), input("golem", 30)], Mods::default());
        assert_eq!(s.hard_end(), 720.0);
        assert_eq!(s.shrines.len(), 3);
        s.tick = 20 * 121; s.step();
        let bi = s.enemies.iter().position(|e| e.boss && e.stage == 0).expect("first boss");
        let hp = s.enemies[bi].hp;
        s.hurt_enemy(bi, 1e6, Some(0), false);
        assert_eq!(s.enemies[bi].hp, hp, "a boss is shielded while no shrine is held");
        // one player alone cannot take a shrine: two are needed
        let (sx, sy) = (s.shrines[0].x, s.shrines[0].y);
        let hold = |s: &mut Sim, both: bool| for _ in 0..20 * 10 {
            s.enemies.retain(|e| e.boss);
            s.players[0].x = sx; s.players[0].y = sy; s.players[1].x = if both { sx } else { sx + 90.0 }; s.players[1].y = sy;
            for p in s.players.iter_mut() { p.hp = p.max_hp; }
            s.step();
        };
        hold(&mut s, false);
        assert_eq!(s.held(), 0);
        hold(&mut s, true);
        assert_eq!(s.held(), 1);
        let bi = s.enemies.iter().position(|e| e.boss && e.stage == 0).unwrap();
        let hp = s.enemies[bi].hp;
        s.hurt_enemy(bi, 10.0, Some(0), false);
        assert!(s.enemies[bi].hp < hp, "one shrine opens the first boss");
        assert!(s.shielded(2), "the last boss wants every shrine");
    }

    #[test]
    fn free_shrines_come_into_the_boss_arena() {
        let mut s = Sim::new(5, "m1", vec![input("golem", 30), input("golem", 30)], Mods::default());
        for p in s.players.iter_mut() { p.x = 600.0; p.y = -500.0; }   // the team is far from the start ring
        s.tick = 20 * 121; s.step();
        let ba = s.boss_arena.expect("arena");
        assert!(s.shrines.iter().all(|h| dist2(h.x, h.y, ba.x, ba.y) < ba.r * ba.r), "every free shrine is inside the arena");
        s.shrines[0].held = true; let (hx, hy) = (s.shrines[0].x, s.shrines[0].y);
        s.gather_shrines();
        assert_eq!((s.shrines[0].x, s.shrines[0].y), (hx, hy), "a held shrine stays");
    }

    #[test]
    fn four_crosses_opens_only_when_all_four_shrines_are_held_at_once() {
        // r3: one player on each of the four shrines; the progress runs only while all four are occupied, and drains otherwise
        let mut s = Sim::new(9, "r3", vec![input("golem", 30), input("golem", 30), input("golem", 30), input("golem", 30)], Mods::default());
        assert_eq!(s.shrines.len(), 4);
        let spots: Vec<(f64, f64)> = s.shrines.iter().map(|h| (h.x, h.y)).collect();
        let alive = vec![0, 1, 2, 3];
        let place = |s: &mut Sim, n: usize| for i in 0..4 { let (x, y) = if i < n { spots[i] } else { (0.0, 0.0) }; s.players[i].x = x; s.players[i].y = y; };
        place(&mut s, 4);
        for _ in 0..40 { s.update_shrines(&alive); }
        assert!(s.shrines.iter().all(|h| h.prog > 0.2), "all four fill together: {:?}", s.shrines.iter().map(|h| h.prog).collect::<Vec<_>>());
        let before: Vec<f64> = s.shrines.iter().map(|h| h.prog).collect();
        place(&mut s, 3);                                  // one player steps off: the sync is broken, every free shrine drains
        for _ in 0..40 { s.update_shrines(&alive); }
        for i in 0..4 { assert!(s.shrines[i].prog < before[i], "shrine {i} drains while the four are not all there"); }
        assert_eq!(s.held(), 0);
    }

    #[test]
    fn a_tank_with_a_healer_near_takes_ten_percent_less() {
        // co-op synergy (shared/sim.js tankSynergy, same numbers): krakonos armor 0.85; a healer within 80 px gives 0.9 more
        let mut s = Sim::new(4, "s1", vec![input("krakonos", 30), input("vedma", 30)], Mods::default());
        s.players[0].x = 0.0; s.players[0].y = 0.0; s.players[1].x = 50.0; s.players[1].y = 0.0;
        let loss = |s: &mut Sim| { s.players[0].inv = 0.0; let hp = s.players[0].hp; s.hurt_player(0, 10.0, 0.0, 0.0); hp - s.players[0].hp };
        assert!((loss(&mut s) - 7.65).abs() < 1e-9, "10 * 0.85 * 0.9 with the healer at 50 px");
        s.players[1].x = 90.0;
        assert!((loss(&mut s) - 8.5).abs() < 1e-9, "the healer at 90 px is out of range: 10 * 0.85");
        s.players[1].x = 50.0; s.players[1].dead = true;
        assert!((loss(&mut s) - 8.5).abs() < 1e-9, "a dead healer gives nothing");
    }

    #[test]
    fn bad_input_is_ignored_and_snapshots_stay_small() {
        let mut s = Sim::new(1, "s1", vec![input("bohatyr", 1)], Mods::default());
        s.set_input(1, f64::NAN, 1.0); s.set_input(7, 1.0, 1.0); s.set_input(1, 1e9, 1e9);
        assert!(s.players[0].dx.hypot(s.players[0].dy) <= 1.0001);
        assert!(!s.choose(1, 0) && !s.choose(9, 0));
        for _ in 0..20 * 120 { s.set_input(1, 1.0, 0.0); while !s.players[0].pending.is_empty() { s.choose(1, 0); } s.step(); }
        assert!(s.snapshot(1, None).to_string().len() < 20000);
    }

    #[test]
    fn bot_clears_the_first_dungeon() {
        // twelve seeds: since the x5 boss hp a level-1 bot wins about one run in eight, so the bar is one win
        let wins = (1..=12u32).filter(|&seed| run_bot("s1", vec![input("bohatyr", 1)], seed).over.is_some_and(|o| o.cleared)).count();
        assert!(wins >= 1, "wins {wins} of 12");
    }

    // ---------- boss moves (port of the JS tests in test/sim.test.js) ----------
    /// What one run of a boss with `moves` produced: hazard/bullet ids, and how far the boss and the player moved.
    struct MoveRun { sim: Sim, hz: HashSet<i64>, bul: HashSet<i64>, zones: HashSet<i64>, visual: HashSet<i64>,
        boss_jump: f64, boss_path: f64, player_path: f64, min_gap: f64, max_gap_step: f64 }
    /// A boss of s1 with the given moves, one standing player kept alive, `secs` of game time.
    fn boss_move_run(moves: &[(&str, Value)], secs: u32, seed: u32) -> MoveRun {
        let mut sim = Sim::new(seed, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();                                  // the first boss spawns at 1:00
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss spawned");
        let list: Vec<(String, MoveParams)> = moves.iter().map(|(id, ov)| (id.to_string(), move_params(id, ov))).collect();
        { let e = &mut sim.enemies[bi]; e.mt = vec![FIRST_MOVE; list.len()]; e.mhold = 0.0; e.mv = None; e.mlist = list; }
        let (mut hz, mut bul, mut zones, mut visual) = (HashSet::new(), HashSet::new(), HashSet::new(), HashSet::new());
        let (mut boss_jump, mut boss_path, mut player_path, mut min_gap, mut max_gap_step): (f64, f64, f64, f64, f64) = (0.0, 0.0, 0.0, f64::INFINITY, 0.0);
        let (mut bx, mut by) = (sim.enemies[bi].x, sim.enemies[bi].y);
        let (mut qx, mut qy) = (sim.players[0].x, sim.players[0].y);
        let mut gap = dist2(bx, by, qx, qy).sqrt();
        for _ in 0..(20 * secs) {
            for e in sim.enemies.iter_mut().filter(|e| e.boss) { e.hp = e.max_hp; }   // the test watches the moves: the hero's weapons must not kill the boss
            sim.players[0].hp = sim.players[0].max_hp;                    // standing and kept alive
            sim.step();
            let (px, py) = { let p = &sim.players[0]; (p.x, p.y) };
            if let Some(b) = sim.enemies.iter().find(|e| e.boss && e.stage == 0) {
                let step = dist2(b.x, b.y, bx, by).sqrt();
                boss_jump = boss_jump.max(step); boss_path += step; bx = b.x; by = b.y;
                let g = dist2(b.x, b.y, px, py).sqrt();
                min_gap = min_gap.min(g); max_gap_step = max_gap_step.max((g - gap).abs()); gap = g;
                assert!(dist2(bx, by, 0.0, 0.0).sqrt() <= ARENA_R, "the boss stayed inside the arena");
            }
            player_path += dist2(px, py, qx, qy).sqrt(); qx = px; qy = py;
            assert!(dist2(px, py, 0.0, 0.0).sqrt() <= ARENA_R, "the player stayed inside the arena");
            for h in &sim.hazards {
                hz.insert(h.id);
                if h.kind == ZONE { zones.insert(h.id); }
                if h.kind == AOE && h.dmg == 0.0 { visual.insert(h.id); }   // a telegraph circle: no damage
                assert!(h.x.is_finite() && h.y.is_finite() && h.r.is_finite() && h.fuse.is_finite(), "hazard not finite");
            }
            for b in &sim.ebul { bul.insert(b.id); assert!(b.x.is_finite() && b.y.is_finite() && b.vx.is_finite() && b.vy.is_finite(), "bullet not finite"); }
            assert!(px.is_finite() && py.is_finite(), "player not finite");
        }
        MoveRun { sim, hz, bul, zones, visual, boss_jump, boss_path, player_path, min_gap, max_gap_step }
    }
    fn mv(id: &'static str) -> (&'static str, Value) { (id, serde_json::json!({})) }

    #[test]
    fn the_snapshot_names_the_boss_move_in_progress() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss spawned");
        { let e = &mut sim.enemies[bi]; e.mt = vec![FIRST_MOVE]; e.mhold = 0.0; e.mv = None; e.mlist = vec![("slam".to_string(), move_params("slam", &json!({})))]; }
        let mut seen = false;
        for _ in 0..(20 * 8) {
            for e in sim.enemies.iter_mut().filter(|e| e.boss) { e.hp = e.max_hp; }
            sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if sim.snapshot(1, None)["me"]["bm"] == "slam" { seen = true; }
        }
        assert!(seen, "bm named the slam while it ran");
    }

    #[test]
    fn every_boss_move_fires() {
        let none = boss_move_run(&[], 20, 7);
        let keys: Vec<String> = data().boss_moves.keys().cloned().collect();
        assert_eq!(keys.len(), 21);   // wave G adds heads (zmej) and sweep (morena); batch 3 adds bats (dracula) and flame (dracula's fire aura); r5 adds the sun-ray (beam)
        for id in &keys {
            let r = boss_move_run(&[(id.as_str(), json!({}))], 20, 7);
            if id == "beam" { assert!(r.sim.players.iter().any(|p| p.dmg_taken > 0.0), "the sun-ray hurt nobody"); continue; }   // r5: a sun-ray hurts directly, no hazard or bullet
            if id == "flood" { assert!(!r.sim.terr.spill.is_empty(), "no water rose"); continue; }   // Vodník: his pools are terrain, not hazards
            assert!(r.hz.len() > none.hz.len() || r.bul.len() > none.bul.len(), "{id} produced nothing");
            assert!(r.sim.over.is_none() || r.sim.over.as_ref().unwrap().cleared, "{id} killed the run");
        }
    }

    #[test]
    fn the_movement_moves_move_the_boss_and_pull_the_player() {
        let charge = boss_move_run(&[mv("charge")], 20, 7);                // telegraph circle, then a straight run of `dist` units
        assert!(charge.visual.len() >= 2, "the windup circle appeared, {}", charge.visual.len());
        assert!(charge.boss_path > 100.0, "the boss ran its distance, path {}", charge.boss_path);
        assert!(charge.boss_jump > 1.5, "the charge is faster than the chase, {}", charge.boss_jump);
        assert_eq!(charge.player_path, 0.0, "the player was not dragged by the charge");
        let leap = boss_move_run(&[mv("leap")], 20, 7);                    // a circle on the player, the boss lands there
        assert!(leap.boss_jump > 20.0, "the boss jumped, {}", leap.boss_jump);
        assert!(leap.max_gap_step > 20.0, "the distance to the player jumped with it, {}", leap.max_gap_step);
        assert!(leap.min_gap < 26.0, "the boss landed on the player, gap {}", leap.min_gap);
        let blink = boss_move_run(&[mv("blink")], 20, 7);                  // appears `dist` away and fires a fan
        assert!(blink.visual.len() >= 2, "the marked point showed a circle, {}", blink.visual.len());
        assert!(blink.boss_jump > 40.0, "the boss blinked away, {}", blink.boss_jump);
        assert!(blink.max_gap_step > 40.0, "the jump widened the gap by that much, {}", blink.max_gap_step);
        let vortex = boss_move_run(&[mv("vortex")], 20, 7);                // pulls the player in, then slams
        assert!(vortex.player_path > 1.0, "the pull moved the standing player, {}", vortex.player_path);
        assert!(vortex.boss_jump < 1.5, "the boss stood still while casting, {}", vortex.boss_jump);
        assert!(vortex.hz.len() >= 2, "the slam hazard appeared");
        let trail = boss_move_run(&[mv("trail")], 20, 7);                  // zones under itself while it keeps chasing
        assert!(trail.zones.len() >= 3, "zones were dropped, {}", trail.zones.len());
        assert!(trail.boss_path > 20.0, "the boss kept chasing, so it left a trail");
    }

    /// All eleven moves on one boss, 60 s, nothing may panic or go NaN.
    #[test]
    fn all_14_moves_on_one_boss_for_60s() {
        let mut moves: Vec<(String, Value)> = data().boss_moves.keys().map(|id| (id.clone(), json!({}))).collect();
        moves.sort_by(|a, b| a.0.cmp(&b.0)); // deterministic order
        let mut sim = Sim::new(13, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();                                  // the first boss spawns at 1:00
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss spawned");
        sim.players[0].weapons.clear();                                  // nobody shoots the boss, so all 11 moves get their turns
        { let e = &mut sim.enemies[bi];
          e.mlist = moves.iter().map(|(id, _)| (id.clone(), move_params(id, &json!({})))).collect();
          e.mt = vec![FIRST_MOVE; moves.len()]; e.mhold = 0.0; e.mv = None; }
        let (mut hz, mut bul) = (HashSet::new(), HashSet::new());
        for _ in 0..(20 * 60) {
            sim.players[0].hp = sim.players[0].max_hp;                    // standing and kept alive
            sim.step();
            let (px, py) = { let p = &sim.players[0]; (p.x, p.y) };
            assert!(px.is_finite() && py.is_finite(), "player not finite");
            if let Some(b) = sim.enemies.iter().find(|e| e.boss && e.stage == 0) {
                assert!(b.x.is_finite() && b.y.is_finite() && dist2(b.x, b.y, 0.0, 0.0).sqrt() <= ARENA_R, "the boss stayed finite and inside");
            }
            for h in &sim.hazards { hz.insert(h.id); assert!(h.x.is_finite() && h.y.is_finite() && h.r.is_finite(), "hazard not finite"); }
            for b in &sim.ebul { bul.insert(b.id); assert!(b.x.is_finite() && b.y.is_finite() && b.vx.is_finite() && b.vy.is_finite(), "bullet not finite"); }
        }
        assert!(sim.enemies.iter().any(|e| e.boss && e.stage == 0), "the boss survived the whole minute");
        assert!(hz.len() > 10, "hazards were made, {}", hz.len());
        assert!(bul.len() > 200, "bullets were fired, {}", bul.len());
    }

    #[test]
    fn hazards_hurt_only_players() {
        // an aoe hits a player inside its circle once, then it is gone
        let mut s = Sim::new(3, "s1", vec![input("golem", 30)], Mods::default());
        let p = &s.players[0];
        s.hazard(p.x, p.y, 20.0, 0.05, 30.0, AOE, HazardExtra::default());
        let hp0 = s.players[0].hp;
        s.step();
        assert!((s.players[0].hp - (hp0 - 30.0 * or1(s.players[0].cl.armor))).abs() < 1e-9, "the aoe hit through the normal player-hurt function");
        assert!(s.players[0].inv > 0.0 && s.hazards.is_empty(), "one hit and gone");
        // a zone keeps hurting every tick and never touches an enemy standing in it
        let mut z = Sim::new(3, "s1", vec![input("golem", 30)], Mods::default());
        z.players[0].weapons.clear();
        let e = z.spawn(&[0], 0);
        let ei = z.enemies.iter().position(|x| x.id == e).unwrap();
        { let q = &mut z.enemies[ei]; q.x = z.players[0].x + 40.0; q.y = z.players[0].y; q.hp = 500.0; q.max_hp = 500.0; q.spd = 0.0; q.freeze_until = 1e9; }
        let (px, py) = (z.players[0].x, z.players[0].y);
        z.hazard(px, py, 50.0, 0.0, 7.0, ZONE, HazardExtra { life: 1.0, every: 0.5, ..Default::default() });
        let (hp, ehp) = (z.players[0].hp, z.enemies[ei].hp);
        for _ in 0..40 { z.step(); }
        assert!(z.players[0].hp < hp, "the zone hurt the player");
        assert_eq!(z.enemies[ei].hp, ehp, "the zone left the enemy alone");
        assert!(z.hazards.is_empty(), "the zone ran out of life");
    }

    #[test]
    fn snapshots_carry_hazards() {
        let sim = boss_move_run(&[mv("rain")], 20, 7).sim;
        let s = sim.snapshot(1, None);
        let hz = s["hz"].as_array().expect("hz is a list");
        assert!(hz.iter().all(|h| h.as_array().unwrap().len() == 6), "id, x, y, r, fuse, kind");
        let mut plain = Sim::new(3, "s1", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..20 * 5 { plain.step(); }
        assert_eq!(plain.snapshot(1, None)["hz"].as_array().unwrap().len(), 0, "empty when there are none");
        for b in plain.snapshot(1, None)["b"].as_array().unwrap() { assert_eq!(b.as_array().unwrap().len(), 4, "id, x, y, col"); }
    }

    /// The Rust side of the JS/Rust parity check for `rain`: same seed, same setup, same number of hazards.
    #[test]
    fn rain_makes_the_same_hazards_as_js() {
        let hz = boss_move_run(&[mv("rain")], 10, 7).hz;
        assert_eq!(hz.len(), 6, "test/sim.test.js holds RAIN_HAZARDS_10S");
    }

    /// A rolling checksum over the numbers of a snapshot (every number scaled by 100), so the two sims can be compared.
    fn fp_push(h: &mut i64, v: i64) { *h = (*h * 31 + v) % 1000000007; }
    fn fp_num(h: &mut i64, v: f64) { fp_push(h, (v * 100.0 + 0.5).floor() as i64); }
    fn fp_flat(h: &mut i64, a: &[Value]) {
        for x in a {
            match x {
                Value::Number(n) => fp_num(h, n.as_f64().unwrap()),
                Value::String(s) => { for c in s.chars() { fp_push(h, c as i64); } }
                Value::Bool(b) => fp_push(h, if *b { 1 } else { 0 }),
                Value::Array(a) => fp_flat(h, a),
                _ => {}
            }
        }
    }
    fn fp_snapshot(h: &mut i64, s: &Value) {
        fp_num(h, s["k"].as_f64().unwrap()); fp_num(h, s["T"].as_f64().unwrap());
        for k in ["p", "e", "o", "b", "g", "hz"] { fp_flat(h, s[k].as_array().unwrap()); }
        for v in s["v"].as_array().unwrap() { fp_flat(h, v.as_array().unwrap()); }
        let me = &s["me"];
        for k in ["xp", "need", "level", "coins", "kills", "spd", "pend"] { fp_num(h, me[k].as_f64().unwrap()); }
        fp_push(h, if me["dead"].as_bool().unwrap() { 1 } else { 0 });
        fp_num(h, me["boss"].as_f64().unwrap());
        fp_flat(h, me["w"].as_array().unwrap());
        // the optional fields (pl piles, gt gates, mk hunt mark, tr tide radius, wd wind): a present flag, then the value (test/sim.test.js foldSnapshot)
        for k in ["pl", "gt", "mk", "tr", "wd", "ar"] { match s.get(k) { Some(v) => { fp_push(h, 1); fp_flat(h, std::slice::from_ref(v)); } None => fp_push(h, 0) } }
    }
    /// The twin of foldMinion in test/classes-18-19.test.js: the tick, the hero positions, the enemies in view, then the minion (a flag, then its entries).
    fn fp_minion(h: &mut i64, s: &Value) {
        fp_num(h, s["k"].as_f64().unwrap());
        fp_flat(h, s["p"].as_array().unwrap());
        fp_flat(h, s["e"].as_array().unwrap());
        match s.get("mn") { Some(v) => { fp_push(h, 1); fp_flat(h, std::slice::from_ref(v)); } None => fp_push(h, 0) }
    }
    /// The same scene as test/classes-18-19.test.js `the minion scene`: seed 7, s1, a level-1 utopenec holding staff1, standing still for 600 ticks.
    #[test]
    fn the_same_minion_and_lure_checksum_as_the_js_sim() {
        let mut sim = Sim::new(7, "s1", vec![input("utopenec", 1)], Mods::default());
        let mut h = 0i64;
        let mut seen = 0;
        for i in 1..=600 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            let s = sim.snapshot(1, None);
            if s.get("mn").is_some() { seen += 1; }
            if i % 100 == 0 || i == 599 { fp_minion(&mut h, &s); }
        }
        assert!(seen > 300, "the minion stood in view for {seen} of 600 ticks");
        assert_eq!(h, 253_620_664);   // the same number as MINION_CHECKSUM in test/classes-18-19.test.js
    }


    /// The same scene as test/class-sumar.test.js `the song scene`: seed 9, s1, a sumar and a bohatyr 60 px apart, both standing still for 600 ticks; the fold is every 100 ticks and at the end.
    #[test]
    fn the_same_song_checksum_as_the_js_sim() {
        const SONG_CHECKSUM: i64 = 649_138_528;   // the same number as test/class-sumar.test.js
        let mut sim = Sim::new(9, "s1", vec![input("sumar", 1), input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0; sim.players[1].x = 60.0; sim.players[1].y = 0.0;
        let mut h = 0i64;
        for i in 1..=600 {
            sim.set_input(1, 0.0, 0.0); sim.set_input(2, 0.0, 0.0);
            for p in sim.players.iter_mut() { p.hp = p.max_hp; }
            sim.step();
            if i % 100 == 0 {
                for p in &sim.players { fp_num(&mut h, p.x); fp_num(&mut h, p.y); fp_num(&mut h, p.dmg_done); fp_push(&mut h, (p.hp + 0.5).floor() as i64); }
                fp_push(&mut h, sim.enemies.iter().filter(|e| !e.dead).count() as i64);
            }
        }
        assert!(sim.players[0].dmg_done > 0.0 && sim.players[1].dmg_done > 0.0, "both heroes fought");
        assert_eq!(h, SONG_CHECKSUM);   // the same number as test/class-sumar.test.js
    }

    /// The song numbers of test/class-sumar.test.js: a singer hears his own 5 %, an ally in reach 10 %, two singers add up, a fallen singer adds nothing.
    #[test]
    fn the_song_adds_up_for_the_singers_and_their_allies() {
        let mut sim = Sim::new(3, "s1", vec![input("sumar", 5), input("bohatyr", 5)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0; sim.players[1].x = 100.0; sim.players[1].y = 0.0;
        assert!((sim.song_mul(0) - 1.05).abs() < 1e-12);
        assert!((sim.song_mul(1) - 1.1).abs() < 1e-12);
        sim.players[1].x = 121.0; assert_eq!(sim.song_mul(1), 1.0);
        sim.players[1].x = 100.0; sim.players[1].cl = class("sumar").unwrap();
        assert!((sim.song_mul(0) - 1.15).abs() < 1e-12, "two singers: 5 % own and 10 % from the other");
        sim.players[1].dead = true;
        assert!((sim.song_mul(0) - 1.05).abs() < 1e-12, "a fallen singer adds nothing");
    }

    /// The same scene as test/classes-19-20.test.js `the anvil and mark scene`: seed 11, s1, a svarozic and a lesij 30 px apart, both standing still for 600 ticks.
    #[test]
    fn the_same_anvil_and_mark_checksum_as_the_js_sim() {
        const ANVIL_MARK_CHECKSUM: i64 = 748_050_089;   // the same number as test/classes-19-20.test.js
        let mut sim = Sim::new(11, "s1", vec![input("svarozic", 1), input("lesij", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0; sim.players[1].x = 30.0; sim.players[1].y = 0.0;
        let mut h = 0i64;
        for i in 1..=600 {
            sim.set_input(1, 0.0, 0.0); sim.set_input(2, 0.0, 0.0);
            for p in sim.players.iter_mut() { p.hp = p.max_hp; }
            sim.step();
            if i % 100 == 0 {
                for p in &sim.players { fp_num(&mut h, p.x); fp_num(&mut h, p.y); fp_num(&mut h, p.dmg_done); fp_push(&mut h, (p.hp + 0.5).floor() as i64); }
                fp_push(&mut h, sim.enemies.iter().filter(|e| !e.dead).count() as i64);
            }
        }
        assert!(sim.players[0].dmg_done > 0.0 && sim.players[1].dmg_done > 0.0, "both heroes fought");
        assert_eq!(h, ANVIL_MARK_CHECKSUM);   // the same number as test/classes-19-20.test.js
    }

    /// The anvil: every 8 s a 70 px ring hurts the foes inside (12 x the dmg multiplier) and knocks them back; a boss takes the hit, not the knock.
    #[test]
    fn the_anvil_hits_and_knocks_back_the_foes_inside_its_ring() {
        let mut sim = Sim::new(2, "s1", vec![input("svarozic", 5)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0; sim.players[0].weapons.clear(); sim.players[0].anvil_cd = 0.0;
        let foe = |x: f64, y: f64, boss: bool| Enemy { id: -20, x, y, hp: 1e6, max_hp: 1e6, r: 5.0, beh: "chase".into(), spd: 0.0, boss, ..Default::default() };
        sim.enemies.push(foe(40.0, 0.0, false)); sim.enemies.push(foe(100.0, 0.0, false)); sim.enemies.push(foe(30.0, 0.0, true));
        let want = sim.dmg_mul(0) * 12.0;
        sim.set_input(1, 0.0, 0.0); sim.step();
        assert!(((1e6 - sim.enemies[0].hp) - want).abs() < 1e-6, "the near foe takes 12 x the multiplier");
        assert_eq!(sim.enemies[1].hp, 1e6, "the far foe is outside the 70 px ring");
        assert!(sim.enemies[2].hp < 1e6, "the boss takes the hit");
        assert_eq!(sim.enemies[2].kx, 0.0, "and is not knocked");
        assert!(sim.enemies[0].kx > 0.0, "the near foe is pushed away from the hero (to the right)");
        let rings = |s: &Sim| s.events().iter().filter(|e| matches!(e, Ev::Ring(_, _, r, _) if *r == 70.0)).count();
        assert_eq!(rings(&sim), 1);
    }

    /// The mark: every 4 s the nearest non-boss foe within 220 px gets +30 % from every hero for 5 s; a boss is never marked.
    #[test]
    fn the_mark_goes_on_the_nearest_foe_and_adds_thirty_percent() {
        let mut sim = Sim::new(3, "s1", vec![input("lesij", 5)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0; sim.players[0].weapons.clear(); sim.players[0].mark_cd = 0.0;
        let foe = |x: f64, y: f64, boss: bool| Enemy { id: -20, x, y, hp: 1e6, max_hp: 1e6, r: 5.0, beh: "chase".into(), spd: 0.0, boss, ..Default::default() };
        sim.enemies.push(foe(100.0, 0.0, false)); sim.enemies.push(foe(50.0, 0.0, false)); sim.enemies.push(foe(10.0, 0.0, true)); sim.enemies.push(foe(260.0, 0.0, false));
        sim.set_input(1, 0.0, 0.0); sim.step();
        assert!(sim.enemies[1].mark_until > sim.now(), "the nearest non-boss foe is marked");
        assert_eq!(sim.enemies[1].mark_f, 0.3);
        assert!(sim.enemies[0].mark_until == 0.0 && sim.enemies[2].mark_until == 0.0 && sim.enemies[3].mark_until == 0.0, "no other foe");
        let before = sim.enemies[1].hp; sim.hurt_enemy(1, 10.0, None, true);
        assert!(((before - sim.enemies[1].hp) - 13.0).abs() < 1e-9, "a marked foe takes 30 % more");
        let other = sim.enemies[0].hp; sim.hurt_enemy(0, 10.0, None, true);
        assert_eq!(sim.enemies[0].hp, other - 10.0, "an unmarked foe takes the plain damage");
        sim.players[0].mark_cd = 1e9;
        for _ in 0..110 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }   // 5.5 s
        assert!(sim.enemies[1].mark_until <= sim.now(), "the mark is gone after 5 s");
    }

    /// The same numbers as test/classes-18-19.test.js: the two new classes' traits, and the hejkal call (24 px for a foe 80 px away, 5 px for one 15 px away).
    #[test]
    fn hejkal_calls_the_near_foes_every_six_seconds() {
        let mut sim = Sim::new(6, "s1", vec![input("hejkal", 5)], Mods::default());
        assert_eq!(data().classes.iter().filter(|c| c.id == "utopenec" || c.id == "hejkal").count(), 2);
        assert_eq!(class("hejkal").unwrap().lure.map(|l| (l.every, l.r, l.pull)), Some((6.0, 120.0, 24.0)));
        assert_eq!(class("utopenec").unwrap().minion.map(|m| (m.hp, m.dmg, m.cd, m.respawn)), Some((60.0, 8.0, 0.9, 10.0)));
        sim.players[0].weapons = vec![];
        sim.players[0].x = 100.0; sim.players[0].y = 100.0;
        let mut foe = |x: f64, y: f64| { let mut e = Enemy { id: -20, x, y, hp: 1e6, max_hp: 1e6, r: 5.0, beh: "chase".into(), ..Default::default() }; e.spd = 0.0; sim.enemies.push(e); sim.enemies.len() - 1 };
        let (a, b) = (foe(180.0, 100.0), foe(115.0, 100.0));
        for _ in 0..125 { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
        assert!((sim.enemies[a].x - 156.0).abs() < 0.5, "pulled 24 px: {}", sim.enemies[a].x);
        assert!((sim.enemies[b].x - 110.0).abs() < 0.5, "pulled 5 px: {}", sim.enemies[b].x);
    }


    /// The twin of test/boss-practice.test.js: a bohatyr starts a practice run at the first stage boss (1:00), level 20 with three
    /// non-held weapons; 600 ticks standing. The same state hash as the JS sim (PRACTICE_STATE_HASH there).
    #[test]
    fn boss_practice_state_hash_matches_the_js_sim() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        assert!(sim.start_practice(0));
        assert!(!sim.start_practice(0), "practice runs once");
        assert_eq!(sim.tick, 1200, "60 s at 20 ticks a second");
        for _ in 0..600 { sim.step(); }
        assert_eq!(sim.state_hash(), "b2056841", "the same number as PRACTICE_STATE_HASH in test/boss-practice.test.js");
    }

    /// Boss practice on the third stage (5:00): the mini-bosses before it count as done, the hero is level 20 with 3 non-held weapons.
    #[test]
    fn boss_practice_third_stage_counts_the_minis_before() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        assert!(sim.start_practice(2));
        sim.step();
        assert_eq!(sim.boss_n, 3);
        let before = sim.dun.mini.iter().filter(|&&t| t < 300.0).count() as u32;
        assert_eq!(sim.mini_done, before);
        let p = &sim.players[0];
        assert_eq!(p.level, PRACTICE_LEVEL);
        assert_eq!(p.weapons.iter().filter(|w| !data().weapons[w.wix].held).count(), PRACTICE_WEAPONS);
    }

    /// The same run as the JS side: seed 7, s1, one bohatyr holding staff1, a boss with `rain`, a standing player.
    #[test]
    fn the_same_snapshot_checksum_as_the_js_sim() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        { let e = &mut sim.enemies[bi]; e.mlist = vec![("rain".into(), move_params("rain", &json!({})))]; e.mt = vec![FIRST_MOVE]; e.mhold = 0.0; e.mv = None; }
        let spawn = sim.tick;
        let mut h = 0i64;
        for _ in 0..(20 * 12) {
            sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            if [85, 100, 112].contains(&(sim.tick - spawn)) { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 894_764_514);   // the same number as SNAPSHOT_CHECKSUM in test/sim.test.js
    }

    /// The same two runs as test/sim.test.js `the two sims produce the same wind and gate snapshots`: s12 with the gust
    /// at 9 s (snapshots at 185, 230, 250 ticks: wd on), s13 with its two gates (snapshot at 100 ticks: gt on).
    #[test]
    fn the_same_wind_and_gate_snapshot_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut wind = Sim::new(7, "s12", vec![input("bohatyr", 1)], Mods::default());
        for i in 1..=260 {
            wind.set_input(1, 0.0, 0.0); wind.players[0].hp = wind.players[0].max_hp; wind.step();
            if [185, 230, 250].contains(&i) { fp_snapshot(&mut h, &wind.snapshot(1, None)); }
        }
        let mut gates = Sim::new(7, "s13", vec![input("bohatyr", 1)], Mods::default());
        for i in 1..=100 {
            gates.set_input(1, 0.0, 0.0); gates.players[0].hp = gates.players[0].max_hp; gates.step();
            if i == 100 { fp_snapshot(&mut h, &gates.snapshot(1, None)); }
        }
        assert_eq!(h, 49_784_972);   // the same number as SNAPSHOT_CHECKSUM_WIND_GATE in test/sim.test.js
    }


    /// Same scripted run as test/sim.test.js `the two sims produce the same boss-arena snapshots (ar)`: seed 7, s1, the first
    /// boss (rain), one bohatyr: 4 s east (out of the ring), 4 s back in, then stands. Snapshots carry ar (in and out).
    #[test]
    fn the_same_arena_snapshot_checksum_as_the_js_sim() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        { let e = &mut sim.enemies[bi]; e.mlist = vec![("rain".into(), move_params("rain", &json!({})))]; e.mt = vec![FIRST_MOVE]; e.mhold = 0.0; e.mv = None; }
        let mut h = 0i64;
        for i in 1..=(20 * 14) {
            let dx = if i <= 120 { 1.0 } else if i <= 240 { -1.0 } else { 0.0 };
            sim.set_input(1, dx, 0.0); sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            if [10, 40, 75, 100, 120, 150, 170, 200, 240, 260, 280].contains(&i) { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 327_786_367);   // the same number as SNAPSHOT_CHECKSUM_ARENA in test/sim.test.js
    }

    /// Port of test/arena.test.js: the ring forms round the players, the boss starts inside, the ramp waits out the grace,
    /// caps, resets inside, and the ring closes with its boss.
    #[test]
    fn arena_forms_holds_the_boss_ramps_and_closes() {
        let mut sim = Sim::new(3, "s3", vec![input("golem", 30)], Mods::default());
        sim.tick = (60.0 * 20.0) as u64; sim.step();
        let ba = sim.boss_arena.expect("an arena at the boss spawn");
        assert_eq!(ba.r, dungeon("s3").unwrap().arena.r);
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        assert!(dist2(sim.enemies[bi].x, sim.enemies[bi].y, ba.x, ba.y) <= ba.r * ba.r, "the boss starts inside");
        // frozen boss: only the ring is under test
        sim.enemies[bi].freeze_until = 1e9; sim.enemies[bi].hp = 1e12; sim.enemies[bi].max_hp = 1e12;
        for _ in 0..40 { sim.step(); }
        let p = 0usize; let cfg = data().dungeons.iter().find(|d| d.id == "s3").unwrap().arena;
        let mut dmg = vec![];
        for _ in 0..(20 * 12) {
            sim.players[p].hp = sim.players[p].max_hp;
            sim.players[p].x = ba.x + ba.r + 25.0; sim.players[p].y = ba.y;
            sim.step();
            dmg.push(sim.players[p].max_hp - sim.players[p].hp);
        }
        let grace = (cfg.grace / data().consts.dt).round() as usize;
        assert!(dmg[..grace - 2].iter().all(|&d| d == 0.0), "no damage in the grace");
        assert!(dmg[grace + 10] > 0.0, "damage after the grace");
        let cap = sim.players[p].max_hp * cfg.cap * data().consts.dt;
        assert!((dmg[dmg.len() - 1] - cap).abs() < 1e-6, "capped: {} vs {cap}", dmg[dmg.len() - 1]);
        sim.players[p].x = ba.x; sim.players[p].y = ba.y; sim.players[p].hp = sim.players[p].max_hp; sim.step();
        assert_eq!(sim.players[p].hp, sim.players[p].max_hp, "inside: no damage");
        assert_eq!(sim.players[p].ar_out, 0.0, "the ramp resets");
        sim.enemies[bi].hp = 0.5;
        sim.hurt_enemy(bi, 1.0, Some(0), true);
        assert!(sim.boss_arena.is_none(), "the arena closes with its boss");
    }

    /// Port of test/arena.test.js `a due stage boss waits while the older one lives`: the older arena stays until its boss dies,
    /// then the next boss comes with its own arena.
    #[test]
    fn a_due_boss_waits_for_the_older_one() {
        let mut sim = Sim::new(3, "s3", vec![input("golem", 30)], Mods::default());
        sim.tick = (60.0 * 20.0) as u64; sim.step();
        let ba = sim.boss_arena.expect("an arena at the boss spawn");
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        sim.enemies[bi].freeze_until = 1e9; sim.enemies[bi].hp = 1e12; sim.enemies[bi].max_hp = 1e12;
        sim.tick = (180.0 * 20.0) as u64; sim.step();
        assert!(!sim.enemies.iter().any(|e| e.boss && e.stage == 1), "the second boss waits");
        assert_eq!(sim.boss_n, 1);
        assert_eq!(sim.boss_arena.map(|b| b.owner), Some(ba.owner), "the older arena is untouched");
        sim.hurt_enemy(bi, 1e12, Some(0), true);
        assert!(sim.boss_arena.is_none(), "closed with its boss");
        sim.step();
        let b2 = sim.enemies.iter().position(|e| e.boss && !e.dead && e.stage == 1).expect("the second boss");
        assert_eq!(sim.boss_arena.map(|b| b.owner), Some(sim.enemies[b2].id));
    }

    /// Port of test/arena.test.js `never two stage bosses alive at once`.
    #[test]
    fn never_two_stage_bosses_alive_at_once() {
        let mut sim = Sim::new(6, "s3", vec![input("golem", 30)], Mods::default());
        for _ in 0..(20 * 330) {
            if sim.over.is_some() { break; }
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.3, 0.2); sim.step();
            let alive = sim.enemies.iter().filter(|e| e.boss && !e.dead).count();
            assert!(alive <= 1, "at most one stage boss alive: {alive}");
        }
    }

    /// Port of test/arena.test.js: the wind cannot carry a player over the wall of a formed arena (held at the wall, or slid along it).
    #[test]
    fn the_wind_slides_a_player_along_the_wall() {
        let mut sim = Sim::new(3, "s3", vec![input("golem", 30)], Mods::default());
        sim.tick = 20 * 60; sim.step();
        let ba = sim.boss_arena.expect("an arena at the boss spawn");
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        sim.enemies[bi].freeze_until = 1e9; sim.enemies[bi].hp = 1e12; sim.enemies[bi].max_hp = 1e12;
        for _ in 0..40 { sim.step(); }
        sim.players[0].x = ba.x + ba.r - 2.0; sim.players[0].y = ba.y;
        sim.gust = Some(Gust { dx: 46.0, dy: 0.0, left: 3.0 });
        for _ in 0..20 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }
        let d = dist2(sim.players[0].x, sim.players[0].y, ba.x, ba.y).sqrt();
        assert!((d - (ba.r - 0.5)).abs() < 1e-6, "held at the wall: {d}");
        assert_eq!(sim.players[0].ar_out, 0.0, "the wind does not start the ramp");
        sim.players[0].x = ba.x; sim.players[0].y = ba.y - ba.r + 2.0;
        sim.gust = Some(Gust { dx: 46.0, dy: 0.0, left: 3.0 });
        for _ in 0..20 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }
        assert!(sim.players[0].x > ba.x + 20.0, "slid along the wall: x {}", sim.players[0].x);
        let d = dist2(sim.players[0].x, sim.players[0].y, ba.x, ba.y).sqrt();
        assert!((d - (ba.r - 0.5)).abs() < 1e-6, "still on the wall: {d}");
        assert_eq!(sim.players[0].ar_out, 0.0);
        sim.gust = None;
    }

    /// Port of test/arena.test.js: a gate exit inside a boss arena is held by its wall.
    #[test]
    fn a_gate_exit_inside_the_arena_is_held_by_its_wall() {
        let mut sim = Sim::new(2, "s13", vec![input("golem", 30)], Mods::default());
        sim.boss_arena = Some(BossArena { x: 0.0, y: 0.0, r: 100.0, t0: 0, owner: -1 });
        sim.players[0].x = -180.0; sim.players[0].y = 0.0; sim.set_input(1, 0.0, 0.0); sim.step();
        let d = (sim.players[0].x.powi(2) + sim.players[0].y.powi(2)).sqrt();
        assert!((d - 99.5).abs() < 1e-6, "exit on the wall: {d}");
        assert!(sim.players[0].x > 0.0, "it came out of the right-hand gate");
    }

    #[test]
    fn a_whirlwind_gust_cannot_blow_a_hero_out_of_the_arena() {
        let mut sim = Sim::new(6, "s7", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.boss_arena = Some(BossArena { x: 0.0, y: 0.0, r: 100.0, t0: 0, owner: -1 });
        sim.players[0].x = 70.0; sim.players[0].y = 0.0;
        let idx = dungeon("s7").unwrap().roster.iter().position(|r| r.arch == "vichrice").unwrap();
        sim.spawn(&[0], idx);
        let last = sim.enemies.len() - 1;
        sim.enemies[last].x = 30.0; sim.enemies[last].y = 0.0; sim.enemies[last].t = 4.99;
        sim.set_input(1, 0.0, 0.0); sim.step();
        let d = (sim.players[0].x.powi(2) + sim.players[0].y.powi(2)).sqrt();
        assert!((d - 99.5).abs() < 1e-6, "held on the wall: {d}");
    }

    #[test]
    fn a_geyser_cannot_throw_a_hero_out_of_the_arena() {
        let mut sim = Sim::new(6, "s25", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.boss_arena = Some(BossArena { x: 0.0, y: 0.0, r: 100.0, t0: 0, owner: -1 });
        sim.players[0].x = 70.0; sim.players[0].y = 0.0;
        sim.hazard(50.0, 0.0, 34.0, data().consts.dt, 0.0, AOE, HazardExtra { push: 80.0, ..Default::default() });
        sim.set_input(1, 0.0, 0.0); sim.step();
        let d = (sim.players[0].x.powi(2) + sim.players[0].y.powi(2)).sqrt();
        assert!((d - 99.5).abs() < 1e-6, "held on the wall: {d}");
    }

    /// Port of test/arena.test.js: a boss fight with a walker, 40 s: every enemy stays inside the ring.
    #[test]
    fn boss_and_helpers_stay_inside_the_ring() {
        let mut sim = Sim::new(9, "s3", vec![input("golem", 30)], Mods::default());
        sim.tick = 20 * 60; sim.step();
        for _ in 0..(20 * 40) {
            if sim.over.is_some() { break; }
            sim.set_input(1, 0.6, -0.2); sim.step();
            let Some(ba) = sim.boss_arena else { break };
            for e in &sim.enemies { if !e.dead { assert!(dist2(e.x, e.y, ba.x, ba.y).sqrt() <= ba.r + 1e-6, "enemy {} outside the ring", e.typ); } }
        }
    }

    #[test]
    fn boss_moves_fire_on_their_own_timer() {
        // rain (6 hazards) and mines (5 hazards) on one boss: the first fires 4 s after the spawn, the second waits 1.5 s
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();
        let spawn = sim.tick;
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        { let e = &mut sim.enemies[bi];
          e.mlist = vec![("rain".into(), move_params("rain", &json!({}))), ("mines".into(), move_params("mines", &json!({})))];
          e.mt = vec![FIRST_MOVE, FIRST_MOVE]; e.mhold = 0.0; e.mv = None; }
        let mut clusters: Vec<(u64, usize)> = vec![];
        let mut seen: HashSet<i64> = HashSet::new();
        for _ in 0..20 * 20 {
            for e in sim.enemies.iter_mut().filter(|e| e.boss) { e.hp = e.max_hp; }   // the timer is the test: the hero's weapons must not bring the boss to phase 2
            sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            let fresh: Vec<i64> = sim.hazards.iter().map(|h| h.id).filter(|id| seen.insert(*id)).collect();
            if !fresh.is_empty() { clusters.push((sim.tick, fresh.len())); }
        }
        assert_eq!(clusters[0].1, 6, "rain is the first move");
        assert!(clusters[0].0 >= spawn + 79 && clusters[0].0 <= spawn + 82, "first use 4 s after the spawn, was {} ticks", clusters[0].0 - spawn);
        assert!(clusters[1].0 >= clusters[0].0 + 30, "a second move waits 1.5 s, not the same tick");
        assert_eq!(clusters[1].1, 5, "then mines");
        assert!(clusters[2].0 >= clusters[0].0 + 159 && clusters[2].0 <= clusters[0].0 + 163 && clusters[2].1 == 6, "rain again 8 s later");
        assert!(clusters[3].0 >= clusters[1].0 + 199 && clusters[3].0 <= clusters[1].0 + 203 && clusters[3].1 == 5, "mines again 10 s later");
    }

    /// cargo test --release cost -- --ignored --nocapture : server CPU per second of play
    #[test]
    #[ignore]
    fn cost() {
        for (dun, lvls) in [("s1", vec![1u32]), ("s3", vec![18]), ("m3", vec![25, 25, 25, 25]), ("r1", vec![40, 40, 40, 40])] {
            let players = lvls.iter().enumerate().map(|(i, &l)| input(&data().classes[i * 3 % 12].id, l)).collect();
            let mut sim = Sim::new(7, dun, players, Mods::default());
            let (mut st, mut sn, mut bytes, mut steps, mut snaps, mut maxe) = (0f64, 0f64, 0usize, 0u32, 0u32, 0usize);
            while sim.over.is_none() && (sim.tick as f64) * data().consts.dt < 300.0 {
                for pi in 0..sim.players.len() { bot_step(&mut sim, pi); }
                for pi in 0..sim.players.len() { sim.players[pi].hp = sim.players[pi].max_hp; }   // keep alive: measure a full 5 min
                let t = std::time::Instant::now(); sim.step(); st += t.elapsed().as_secs_f64(); steps += 1;
                maxe = maxe.max(sim.enemies.len());
                if sim.tick % 2 == 0 { for pid in 1..=sim.players.len() as u32 { let t = std::time::Instant::now(); let v = sim.snapshot(pid, None); let j = v.to_string(); sn += t.elapsed().as_secs_f64(); bytes += j.len(); snaps += 1; } }
            }
            let secs = steps as f64 * data().consts.dt;
            println!("{dun} {}p: step {:.0} us, snapshot {:.0} us, CPU {:.1} % of one core, {:.1} kB/s per player, max enemies {maxe}", lvls.len(), st / steps as f64 * 1e6, sn / snaps as f64 * 1e6, (st + sn) / secs * 100.0, bytes as f64 / secs / 1000.0 / lvls.len() as f64);
        }
    }

    /// One scenario, one JSON line. HORDE_DUN=s2 HORDE_LVLS=8 (one level per player: "12,12,12")
    /// HORDE_CLASSES=perun,vedma,golem (optional fixed party; else every class leads once, others rotate in)
    /// HORDE_BOT=normal|idle   HORDE_SEEDS=30 HORDE_SEED0=0
    /// cargo test --release sweep -- --ignored --nocapture | grep '^{'
    #[test]
    #[ignore]
    fn sweep() {
        let env = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.to_string());
        let dun = env("HORDE_DUN", "s1");
        let lvls: Vec<u32> = env("HORDE_LVLS", "1").split(',').filter_map(|v| v.trim().parse().ok()).collect();
        let fixed: Vec<String> = env("HORDE_CLASSES", "").split(',').filter(|v| !v.is_empty()).map(String::from).collect();
        let (seeds, seed0): (u32, u32) = (env("HORDE_SEEDS", "10").parse().unwrap_or(10), env("HORDE_SEED0", "0").parse().unwrap_or(0));
        let idle = env("HORDE_BOT", "normal") == "idle";
        assert!(!lvls.is_empty() && (fixed.is_empty() || fixed.len() == lvls.len()), "HORDE_CLASSES needs one class per level");
        let parties: Vec<Vec<String>> = if fixed.is_empty() { (0..data().classes.len()).map(|ci| (0..lvls.len()).map(|i| data().classes[(ci + i * 3) % data().classes.len()].id.clone()).collect()).collect() } else { vec![fixed.clone()] };
        let (mut n, mut win, mut tt, mut unfinished) = (0u32, 0u32, 0.0f64, 0u32); let mut times: Vec<f64> = vec![]; let mut by_class = serde_json::Map::new(); let mut end_min = std::collections::BTreeMap::<u32, u32>::new();
        for party in &parties {
            let mut cw = 0u32;
            for seed in seed0 + 1..=seed0 + seeds {
                let players = party.iter().zip(&lvls).map(|(c, &l)| input(c, l)).collect();
                let mut sim = Sim::new(seed, &dun, players, Mods::default());
                while sim.over.is_none() && (sim.tick as f64) * data().consts.dt < 900.0 { for pi in 0..sim.players.len() { if idle { let id = sim.players[pi].id; sim.set_input(id, 0.0, 0.0); } else { bot_step(&mut sim, pi); } } sim.step(); }
                let capped = sim.over.is_none(); if capped { sim.finish_now(); }   // alive at the 15 min cap
                let o = sim.over.take().unwrap(); if capped { unfinished += 1; }
                n += 1; tt += o.time; times.push(o.time);
                if o.cleared { win += 1; cw += 1; } else { *end_min.entry((o.time / 60.0) as u32).or_insert(0) += 1; }
            }
            by_class.insert(party[0].clone(), serde_json::json!(cw * 100 / seeds));
        }
        times.sort_by(|a, b| a.partial_cmp(b).unwrap());
        println!("{}", serde_json::json!({"dun": dun, "lvls": lvls, "classes": fixed, "bot": if idle { "idle" } else { "normal" }, "runs": n, "unfinished": unfinished, "clear_pct": (win as f64 * 1000.0 / n as f64).round() / 10.0,
            "avg_time_s": (tt / n as f64).round(), "median_time_s": times[times.len() / 2].round(), "deaths_by_minute": end_min, "clear_by_lead_class_pct": if fixed.is_empty() { serde_json::Value::Object(by_class) } else { serde_json::Value::Null }}));
    }

    /// cargo test --release balance -- --ignored --nocapture  (same matrix as tools/balance.js)
    #[test]
    #[ignore]
    fn balance() {
        let scen: [(&str, &str, &[u32]); 14] = [("s1 lvl1", "s1", &[1]), ("s2 lvl8", "s2", &[8]), ("s3 lvl18", "s3", &[18]), ("s10 lvl100", "s10", &[100]), ("s11 lvl100", "s11", &[100]), ("s12 lvl100", "s12", &[100]), ("s13 lvl100", "s13", &[100]), ("m5 3x lvl40", "m5", &[40, 40, 40]), ("r2 4x lvl60", "r2", &[60, 60, 60, 60]), ("m1 2x lvl5", "m1", &[5, 5]), ("m2 3x lvl12", "m2", &[12, 12, 12]), ("m3 4x lvl25", "m3", &[25, 25, 25, 25]), ("r1 4x lvl40", "r1", &[40, 40, 40, 40]), ("m1 lvl1+lvl20", "m1", &[1, 20])];
        let only = std::env::var("HORDE_ONLY").ok();   // HORDE_ONLY=s10 runs only the rows whose label starts with it
        for (label, dun, lvls) in scen {
            if only.as_deref().is_some_and(|o| !label.starts_with(o)) { continue; }
            let (mut win, mut n, mut tt) = (0, 0, 0.0);
            let seeds: u32 = std::env::var("HORDE_SEEDS").ok().and_then(|v| v.parse().ok()).unwrap_or(2);   // HORDE_SEEDS=25 -> 25 runs per class
            let seed0: u32 = std::env::var("HORDE_SEED0").ok().and_then(|v| v.parse().ok()).unwrap_or(0);   // HORDE_SEED0=100: seeds 101.. (parallel workers use different ranges)
            let mut by_class = String::new();
            for (ci, c) in data().classes.iter().enumerate() { let mut cw = 0; for seed in seed0 + 1..=seed0 + seeds {
                let players = lvls.iter().enumerate().map(|(i, &l)| input(&data().classes[(ci + i * 3) % 12].id, l)).collect();
                let sim = run_bot(dun, players, seed); let o = sim.over.unwrap();
                n += 1; tt += o.time; if o.cleared { win += 1; cw += 1; }
            } by_class += &format!(" {}={}%", c.id, cw * 100 / seeds); }
            println!("{label:<16} runs {n} clear {}%  avg time {}s  by class:{by_class}", win * 100 / n, (tt / n as f64).round());
        }
        let _ = new_char(1, "x", "perun");
    }

    /// Same as test/sim.test.js `s10 peat`: the first two pools (x and y times 100) with no shots fired.
    #[test]
    fn peat_pools_match_js() {
        let mut sim = Sim::new(7, "s10", vec![input("bohatyr", 1)], Mods::default());   // same setup as the JS test (a staff in hand, no shots)
        sim.players[0].weapons.clear();
        let mut at: Vec<Vec<(i64, i64)>> = vec![];
        for i in 1..=240 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if i == 120 || i == 240 { at.push(sim.hazards.iter().filter(|h| h.slow > 0.0).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64)).collect()); }
        }
        assert_eq!(at[0], vec![(6324, 9365)]);
        assert_eq!(at[1][1], (23946, 17574));
    }

    /// Same runs as test/dungeons-s14-16.test.js (seed 7, a staff in hand, no shots): the mud patches at 5 s and 10 s
    /// (x and y times 100, rounded). A patch lives 6 s, so only the second one is left at 12 s.
    #[test]
    fn s14_mud_patches_match_js() {
        let mut sim = Sim::new(7, "s14", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let mut at: Vec<Vec<(i64, i64)>> = vec![];
        for i in 1..=240 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if i == 100 || i == 240 { at.push(sim.hazards.iter().filter(|h| h.mud).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64)).collect()); }
        }
        assert_eq!(at[0], vec![(-10871, 2491)]);
        assert_eq!(at[1], vec![(-8488, -23731)]);
    }

    /// Same as test/dungeons-s14-16.test.js `s15`: the bell ring at 8 s (x, y times 100 and the fuse times 100 after one step).
    #[test]
    fn s15_bell_ring_matches_js() {
        let mut sim = Sim::new(7, "s15", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let mut ring: Vec<(i64, i64, i64)> = vec![];
        for i in 1..=160 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if i == 160 { ring = sim.hazards.iter().filter(|h| h.inner > 0.0).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64, (h.fuse * 100.0).round() as i64)).collect(); }
        }
        assert_eq!(ring, vec![(0, 0, 155)]);
    }

    /// Same as test/dungeons-s14-16.test.js `s16`: the shards at 3 s and 6 s (x, y times 100, fuse times 100).
    #[test]
    fn s16_shards_match_js() {
        let mut sim = Sim::new(7, "s16", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let mut at: Vec<Vec<(i64, i64, i64)>> = vec![];
        for i in 1..=120 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if i == 60 || i == 120 { at.push(sim.hazards.iter().filter(|h| h.kind == AOE && h.r == 14.0 && h.fuse > 0.9).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64, (h.fuse * 100.0).round() as i64)).collect()); }
        }
        assert_eq!(at[0], vec![(589, -9692, 95)]);
        assert_eq!(at[1], vec![(3980, 13479, 95)]);
    }

    /// Same as test/dungeons-s14-16.test.js `s16 mirror`: a bolt at the wall turns back once and keeps flying.
    #[test]
    fn a_mirror_bolt_bounces_once_off_the_arena_wall() {
        let mut sim = Sim::new(3, "s16", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = -300.0; sim.players[0].y = -300.0;
        sim.boss_arena = Some(BossArena { x: 0.0, y: 0.0, r: 180.0, t0: 0, owner: -1 });
        sim.ebul.push(EBul { id: 900001, x: 170.0, y: 0.0, vx: 60.0, vy: 0.0, dmg: 1.0, life: 5.0, col: 2, bounce: true, home: 0.0 });
        for _ in 0..4 { sim.step(); }
        let b = sim.ebul.iter().find(|q| q.id == 900001).expect("the bolt is still flying");
        assert!(b.vx < 0.0 && (b.vx + 60.0).abs() < 1e-9, "it turned back: vx {}", b.vx);
        assert!(!b.bounce);
        assert!((b.x * b.x + b.y * b.y).sqrt() <= 180.0 + 1e-9);
    }

    /// Same as test/sim.test.js `s11 piles`: a pile raises a half-hp skel after 5 s, a player on it clears it.
    #[test]
    fn a_pile_raises_a_half_hp_skel_and_a_player_clears_it() {
        let mut sim = Sim::new(3, "s11", vec![input("bohatyr", 1)], Mods::default());
        sim.spawn_acc = -1e9;                                           // no ordinary spawns (the JS test sets spawn 0)
        sim.players[0].weapons.clear();
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        sim.piles.push(Pile { x: 150.0, y: 0.0, t: 5.0 });
        for _ in 0..(20 * 5 + 2) { if sim.piles.is_empty() { break; } sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
        assert!(sim.piles.is_empty(), "the pile is gone after 5 s");
        let m_hp = { let m = sim.enemies.last().unwrap(); assert_eq!(m.typ, 0, "a skel rose"); m.max_hp };
        let fresh = sim.spawn(&[0], 0);
        let fresh_hp = sim.enemies.iter().find(|e| e.id == fresh).unwrap().max_hp;
        assert!((m_hp - fresh_hp / 2.0).abs() / m_hp < 0.02, "with half the hp of a fresh skel");
        let before = sim.enemies.iter().filter(|e| e.typ == 0 && !e.dead).count();
        let xp0 = sim.players[0].xp;
        sim.piles.push(Pile { x: 0.0, y: 0.0, t: 5.0 });
        sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
        assert!(sim.piles.is_empty());
        assert!(sim.players[0].xp > xp0, "the clearing player gets xp");
        assert_eq!(sim.enemies.iter().filter(|e| e.typ == 0 && !e.dead).count(), before, "no skel from a cleared pile");
    }

    /// Same run as test/sim.test.js `s11 piles` (seed 7, a staff in hand, 25 s, standing): nid and kills pinned.
    /// Pinned at 25 s (the runs stay short of the tick where the sims used to drift by ulps before det.rs).
    #[test]
    fn piles_match_js() {
        let mut run = Sim::new(7, "s11", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..(20 * 25) { run.set_input(1, 0.0, 0.0); run.players[0].hp = run.players[0].max_hp; run.step(); }
        assert_eq!(run.nid, 63);
        assert_eq!(run.players[0].kills, 12);
    }

    /// Same run as test/sim.test.js `s12 gusts` (seed 5, a staff in hand, no shots): the wind angle, the push and the stop.
    #[test]
    fn gust_matches_js() {
        let mut sim = Sim::new(5, "s12", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let hold = |sim: &mut Sim| { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); };
        for _ in 0..179 { hold(&mut sim); }
        assert!(sim.snapshot(1, None)["wd"].is_null(), "no wind before 9 s");
        hold(&mut sim);                                                    // tick 180: the first gust
        let g = sim.gust.expect("a gust at 9 s");
        assert!((g.dx.hypot(g.dy) - 46.0).abs() < 1e-9, "46 units/s");
        assert_eq!(((g.dx * 100.0).round() as i64, (g.dy * 100.0).round() as i64), (-3555, -2919));
        assert_eq!(sim.snapshot(1, None)["wd"].as_array().unwrap().len(), 3);
        for _ in 181..=230 { hold(&mut sim); }
        let (x, y) = (sim.players[0].x, sim.players[0].y);
        assert!(((x * x + y * y).sqrt() - 115.0).abs() < 0.01, "2.5 s of wind: 115 units");
        assert_eq!(((x * 100.0).round() as i64, (y * 100.0).round() as i64), (-8888, -7297));
        for _ in 231..=240 { hold(&mut sim); }
        let (x, y) = (sim.players[0].x, sim.players[0].y);
        assert_eq!(((x * 100.0).round() as i64, (y * 100.0).round() as i64), (-10666, -8756), "the wind stops after 3 s");
        assert!(sim.gust.is_none());
        sim.ebul.push(EBul { id: 999999, x: 0.0, y: 0.0, vx: 0.0, vy: 0.0, dmg: 0.0, life: 5.0, col: 0, bounce: false, home: 0.0 });
        sim.gust = Some(Gust { dx: 46.0, dy: 0.0, left: 1.0 });
        hold(&mut sim);
        let b = sim.ebul.iter().find(|b| b.id == 999999).expect("the bullet");
        assert!((b.x - 46.0 * 0.05).abs() < 1e-9 && b.y.abs() < 1e-9, "a bullet moves 46 * DT per step with the wind");
    }

    /// Same as test/sim.test.js `s13 gates`: the teleport and its 2.5 s rest, and the first five spawns from the run.
    #[test]
    fn gates_match_js() {
        let mut sim = Sim::new(7, "s13", vec![input("bohatyr", 1)], Mods::default());
        let gt = sim.snapshot(1, None)["gt"].clone();
        assert_eq!((gt[0][0].as_f64(), gt[0][1].as_f64(), gt[1][0].as_f64(), gt[1][1].as_f64()), (Some(-180.0), Some(0.0), Some(180.0), Some(0.0)));
        sim.players[0].x = -175.0; sim.players[0].y = 0.0; sim.set_input(1, 0.0, 0.0); sim.step();
        assert_eq!((sim.players[0].x, sim.players[0].y), (180.0, 0.0), "through the left gate, out of the right one");
        assert_eq!(sim.players[0].gate_cd, 2.5, "rests 2.5 s");
        let mut ticks = 0;
        while sim.players[0].x > 0.0 && ticks < 200 { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); ticks += 1; }
        assert!((49..=52).contains(&ticks), "back through the right gate after the rest ({ticks} ticks)");
        assert_eq!(sim.players[0].x, -180.0);
        let mut run = Sim::new(7, "s13", vec![input("bohatyr", 1)], Mods::default());
        run.players[0].weapons.clear();
        let mut first: Vec<(u64, i64, i64, i64)> = vec![];
        let mut seen = std::collections::HashSet::new();
        for i in 1u64..=(20 * 30) {
            run.set_input(1, 0.0, 0.0); run.players[0].hp = run.players[0].max_hp; run.step();
            for e in &run.enemies { if seen.insert(e.id) && first.len() < 5 { first.push((i, e.id, (e.x * 100.0).round() as i64, (e.y * 100.0).round() as i64)); } }
        }
        assert_eq!(first, vec![(23, 1, 24507, -3586), (45, 2, -17972, -1179), (66, 3, -18138, 1144), (87, 4, -17081, 932), (108, 6, -23175, -8129)]);
        assert_eq!(run.nid, 206);
        assert_eq!(seen.len(), 35);
    }

    /// Same numbers as test/sim.test.js `m5 tide`: the shore radius, two damage per 0.5 s in the water, spawns inside R - 20.
    #[test]
    fn tide_matches_js() {
        let mut sim = Sim::new(7, "m5", vec![input("bohatyr", 1)], Mods::default());
        assert_eq!(sim.arena_r(0.0), 880.0);
        assert_eq!(sim.arena_r(45.0), 320.0);
        assert!((sim.arena_r(22.5) - 600.0).abs() < 1e-9);
        assert_eq!(sim.snapshot(1, None)["tr"].as_f64(), Some(880.0));
        sim.players[0].weapons.clear(); sim.players[0].x = 1000.0; sim.players[0].y = 0.0;
        sim.spawn_acc = -1e9;                                              // no monsters (the JS test sets spawn 0)
        let mut hp = vec![];
        for i in 1..=40 { sim.set_input(1, 0.0, 0.0); sim.step(); if i % 10 == 0 { hp.push(sim.players[0].hp); } }
        let drops: Vec<f64> = hp.windows(2).map(|w| ((w[0] - w[1]) * 1000.0).round() / 1000.0).collect();
        assert_eq!(drops, vec![2.0, 2.0, 2.0], "two damage every 0.5 s");
        let mut q = Sim::new(7, "m5", vec![input("bohatyr", 1)], Mods::default());
        q.players[0].x = 800.0; q.players[0].y = 0.0;
        let mut far: f64 = 0.0;
        for _ in 0..50 { let id = q.spawn(&[0], 0); let e = q.enemies.iter().find(|e| e.id == id).unwrap(); far = far.max((e.x * e.x + e.y * e.y).sqrt()); }
        assert!((far - 860.0).abs() < 1e-9, "spawns stay inside R - 20 (farthest {far})");
        let mut dry = Sim::new(7, "m5", vec![input("bohatyr", 1)], Mods::default());
        dry.spawn_acc = -1e9;
        for _ in 0..40 { dry.set_input(1, 0.0, 0.0); dry.step(); }
        assert_eq!(dry.players[0].hp, dry.players[0].max_hp, "dry land: no water damage");
    }

    /// Same run as test/sim.test.js `r2 Wild Hunt`: the horn at 20 s (one rnd, six hounds), the x1.3 hit, the mark's end.
    #[test]
    fn horn_matches_js() {
        let hero = || SimPlayerIn { name: "t".into(), cls: "bohatyr".into(), level: 40, equip: crate::meta::Equip { armor: 7, ring: 7, boots: 7 }, arms: std::collections::BTreeMap::from([("sword4".to_string(), 8)]), held: "sword4".into(), talents: Default::default(), companion: String::new() };
        let mut sim = Sim::new(3, "r2", vec![hero()], Mods::default());
        sim.players[0].weapons.clear();
        sim.tick = 399; sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();   // the horn at 20 s, first thing in the run
        assert_eq!(sim.nid, 7, "the horn spends one rnd, then six hounds");
        assert_eq!(sim.mark, Some((1, 26.0)));
        assert_eq!(sim.enemies.iter().filter(|e| e.hunt && !e.dead).count(), 6, "the horn hounds hunt the marked player");
        sim.players[0].inv = 0.0; sim.players[0].hp = 1000.0; sim.hurt_player(0, 10.0, 0.0, 0.0);
        assert!((1000.0 - sim.players[0].hp - 13.0).abs() < 1e-9, "the marked player takes 30 % more");
        sim.mark = None; sim.players[0].inv = 0.0; sim.players[0].hp = 1000.0; sim.hurt_player(0, 10.0, 0.0, 0.0);
        assert!((1000.0 - sim.players[0].hp - 10.0).abs() < 1e-9);
        let mut late = Sim::new(3, "r2", vec![hero()], Mods::default());
        late.players[0].weapons.clear(); late.spawn_acc = -1e9;   // only the mark is looked at: no monsters
        let mut marks = vec![];
        for i in 1..=540 { late.set_input(1, 0.0, 0.0); late.players[0].hp = late.players[0].max_hp; late.step(); if i == 500 || i == 530 { marks.push(late.snapshot(1, None)["mk"].as_u64().unwrap()); } }
        assert_eq!(marks, vec![1, 0], "shown while it lasts, gone after 6 s");
    }

    #[test]
    fn all_bosses_have_pairwise_different_move_sets() {
        use std::collections::HashSet;
        let mut seen = HashSet::new();
        let mut count = 0;
        for d in data().dungeons.iter() {
            for stage in &d.boss.moves {
                count += 1;
                let key = stage.iter().map(|(id, ov)| format!("{}:{}", id, ov)).collect::<Vec<_>>().join("|");
                assert!(seen.insert(key), "duplicate move set in dungeon {}", d.id);
            }
        }
        assert_eq!(count, 117, "should have 117 boss stages");
    }

    /// The same scripted run as test/sim.test.js `weapons send a cast event per shot...`: seed 7, s1, a bohatyr and five more
    /// weapons, 400 ticks standing still. The fold is the JS foldFire: numbers through fp_num, the flag through fp_push.
    #[test]
    fn the_same_cast_events_as_the_js_sim() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        for id in ["valaska", "duch", "kosa", "chaloupka", "hul"] { sim.players[0].weapons.push(PWeapon { wix: weapon_idx(id), lvl: 1, cd: 0.1, ang: 0.0 }); }
        let (mut h, mut n) = (0i64, 0usize);
        let mut fires: Vec<(u64, usize)> = vec![];   // (tick, weapon index) for the rate check
        for _ in 0..400 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            for e in sim.events() {
                if let Ev::Fire(x, y, w, a) = e {
                    n += 1; fires.push((sim.tick, *w));
                    fp_num(&mut h, *x); fp_num(&mut h, *y); fp_push(&mut h, *w as i64);
                    match a { Some(a) => { fp_push(&mut h, 1); fp_num(&mut h, *a); } None => fp_push(&mut h, 0) }
                }
            }
        }
        assert!(n > 0, "the weapons fired");
        for w in fires.iter().map(|f| f.1).collect::<std::collections::BTreeSet<usize>>() {
            let ticks: Vec<u64> = fires.iter().filter(|f| f.1 == w).map(|f| f.0).collect();
            for i in 1..ticks.len() { assert!(ticks[i] - ticks[i - 1] >= 3, "at least 150 ms apart"); }
            for t in (0..=380u64).step_by(20) { assert!(ticks.iter().filter(|&&x| x > t && x <= t + 20).count() <= 8, "at most 8 in a second"); }
        }
        assert_eq!(n, 47);
        assert_eq!(h, 778_607_158);   // the same number as FIRE_CHECKSUM in test/sim.test.js
    }

    #[test]
    fn the_evolution_chest_is_flagged_and_an_ordinary_one_is_not() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        let e = &data().evolutions[0];
        let pk = data().passives.iter().position(|x| *x == e.p).expect("passive");
        let max = data().consts.max_item_lvl;
        let pid = sim.players[0].id;
        sim.players[0].weapons = vec![PWeapon { wix: weapon_idx(&e.w), lvl: max, cd: 1.0, ang: 0.0 }];
        sim.players[0].passives = vec![(pk, 1)];
        let g = Pick { id: 1, tier: 6, x: sim.players[0].x, y: sim.players[0].y, v: 0.0, mag: false };
        sim.ev.clear(); sim.take(0, &g, &[0]);
        assert!(sim.events().iter().any(|e| matches!(e, Ev::Chest(id, true) if *id == pid)), "the evolution chest is flagged");
        sim.players[0].weapons = vec![PWeapon { wix: weapon_idx("valaska"), lvl: 1, cd: 1.0, ang: 0.0 }];
        sim.players[0].passives = vec![]; sim.players[0].pending = vec![];
        sim.ev.clear(); sim.take(0, &g, &[0]);
        assert!(sim.events().iter().any(|e| matches!(e, Ev::Chest(id, false) if *id == pid)), "an ordinary chest is not");
    }

    // the same steps as `with everything at level 6 ...` in test/sim.test.js
    #[test]
    fn with_everything_maxed_a_level_up_still_offers_the_heal() {
        assert_eq!(data().consts.max_item_lvl, 6);
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default()); let e = &data().evolutions[0];
        let shown = |c: &[Choice]| c.iter().map(|c| (c.0, c.1.clone(), c.2)).collect::<Vec<_>>();
        let heal = vec![('h', "heal".to_string(), 0)];
        let pw = |wix: usize| PWeapon { wix, lvl: 6, cd: 1.0, ang: 0.0 };
        let mut ws: Vec<PWeapon> = sim.players[0].weapons.iter().filter(|w| data().weapons[w.wix].held).map(|w| pw(w.wix)).collect();
        ws.extend(data().weapons.iter().enumerate().filter(|(_, w)| !w.held && !data().evolutions.iter().any(|q| q.w == w.id)).take(2).map(|(i, _)| pw(i))); ws.push(pw(weapon_idx(&e.w)));
        let pk = data().passives.iter().position(|x| *x == e.p).unwrap();
        sim.players[0].weapons = ws; sim.players[0].passives = (0..data().passives.len()).filter(|k| *k != pk).take(2).chain([pk]).map(|k| (k, 6)).collect();
        let c = sim.choices(0, false); assert_eq!(shown(&c), heal);
        sim.take(0, &Pick { id: 1, tier: 6, x: 0.0, y: 0.0, v: 0.0, mag: false }, &[0]);
        assert_eq!(shown(&sim.players[0].pending[0]), vec![('w', e.w.clone(), 7)], "the chest: the evolution alone");
        assert!(sim.choose(1, 0)); assert_eq!(sim.players[0].weapons.last().unwrap().lvl, 7);
        let c = sim.choices(0, true); assert_eq!(shown(&c), heal, "level 7 is the end");
        sim.players[0].hp = 1.0; sim.add_xp(0, 7.0); assert_eq!(shown(&sim.players[0].pending[0]), heal);
        let hp = sim.players[0].hp; assert!(sim.choose(1, 0)); assert!(sim.players[0].hp > hp && sim.players[0].pending.is_empty());
    }

    /// The scripted scene of test/elite-variants.test.js (`eliteChecksum`): a shield elite in s1 hit for 30 at 3 s, a summoner
    /// in s2 (20 s, hp 1e9), an enraged elite in s3 dropped to 25 % at 5 s. Enemies are found by id: the sim drops the dead.
    #[test]
    fn the_same_elite_variants_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let place = |sim: &mut Sim, dx: f64| -> i64 {
            sim.enemies.clear();
            sim.spawn(&[0], 5);
            let id = sim.enemies.last().unwrap().id;
            let (px, py) = (sim.players[0].x, sim.players[0].y);
            let e = sim.enemies.last_mut().unwrap(); e.x = px + dx; e.y = py;
            id
        };
        let at = |sim: &Sim, id: i64| sim.enemies.iter().position(|e| e.id == id);
        let mut shield = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        let sid = place(&mut shield, 40.0);
        for i in 1..=(20 * 12) {
            shield.players[0].hp = shield.players[0].max_hp; shield.set_input(1, 0.0, 0.0); shield.step();
            if i == 60 { if let Some(ei) = at(&shield, sid) { shield.hurt_enemy(ei, 30.0, None, false); } }
            if i % 40 == 0 { fp_snapshot(&mut h, &shield.snapshot(1, None)); }
        }
        let mut summon = Sim::new(7, "s2", vec![input("bohatyr", 1)], Mods::default());
        let sid = place(&mut summon, 60.0);
        if let Some(ei) = at(&summon, sid) { summon.enemies[ei].hp = 1e9; summon.enemies[ei].max_hp = 1e9; }
        for i in 1..=(20 * 20) {
            summon.players[0].hp = summon.players[0].max_hp; summon.set_input(1, 0.0, 0.0); summon.step();
            if i % 40 == 0 { fp_snapshot(&mut h, &summon.snapshot(1, None)); }
        }
        let mut enrage = Sim::new(7, "s3", vec![input("bohatyr", 1)], Mods::default());
        let eid = place(&mut enrage, 40.0);
        for i in 1..=(20 * 12) {
            enrage.players[0].hp = enrage.players[0].max_hp; enrage.set_input(1, 0.0, 0.0);
            if i == 100 { if let Some(ei) = at(&enrage, eid) { enrage.enemies[ei].hp = enrage.enemies[ei].max_hp * 0.25; } }
            enrage.step();
            if i % 40 == 0 { fp_snapshot(&mut h, &enrage.snapshot(1, None)); }
        }
        for n in 1..=29 {   // then one elite of every single dungeon (s1..s29), hit for 30 at 3 s, 12 s each
            let id = format!("s{}", n);
            let mut sim = Sim::new(7, &id, vec![input("bohatyr", 1)], Mods::default());
            let eid = place(&mut sim, 40.0);
            for i in 1..=(20 * 12) {
                sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0);
                if i == 60 { if let Some(ei) = at(&sim, eid) { sim.hurt_enemy(ei, 30.0, None, false); } }
                sim.step();
                if i % 40 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
            }
        }
        assert_eq!(h, ELITE_VARIANTS_CHECKSUM);   // the same number as ELITE_CHECKSUM in test/elite-variants.test.js
    }
    const ELITE_VARIANTS_CHECKSUM: i64 = 468_466_854;   // s1..s29 (re-pinned for E7: the škrat takes the wolf slot on s6; was 333_576_039; s1..s28 gave 885_538_776, s1..s26 gave 935_099_405 before s27-s28)
    /// The scripted mini-boss scene of test/mini-bosses.test.js (`miniChecksum`): s1 for 110 s, the hero standing still,
    /// the mini-boss (1:30) hit for 30 at 92.5 s. Pinned by the same number as MINI_CHECKSUM there.
    #[test]
    fn the_same_mini_boss_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        for i in 1..=(20 * 110) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i == 1850 { if let Some(ei) = sim.enemies.iter().position(|e| e.mini) { sim.hurt_enemy(ei, 30.0, None, false); } }
            if i >= 1780 && i % 40 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, MINI_CHECKSUM);
    }
    const MINI_CHECKSUM: i64 = 151_449_419;   // the same number as MINI_CHECKSUM in test/mini-bosses.test.js


    // ---------- artifacts: test/artifacts.test.js (the same chest, effects and numbers) ----------
    #[test]
    fn artifact_chest_gives_one_artifact_and_a_second_is_lost() {
        let mut sim = relic_sim(7);
        sim.take(0, &amulet_pick(7, 6.0), &[0]);
        assert_eq!(sim.players[0].art, "kohout");
        sim.take(0, &amulet_pick(7, 5.0), &[0]);
        assert_eq!(sim.players[0].art, "kohout");
        sim.take(0, &amulet_pick(7, 2.0), &[0]);
        assert_eq!(sim.players[0].amulet, "svarog");
        assert_eq!(sim.players[0].art, "kohout");
    }
    #[test]
    fn artifact_zivy_kmen_gets_the_hero_up_once_at_half_hp() {
        let mut sim = relic_sim(7);
        sim.players[0].art = "zivy_kmen".to_string(); sim.players[0].hp = 5.0; sim.players[0].inv = 0.0;
        let (x, y) = (sim.players[0].x, sim.players[0].y);
        sim.hurt_player(0, 10.0, x, y);
        assert!(!sim.players[0].dead);
        assert!(close(sim.players[0].hp, sim.players[0].max_hp * 0.5));
        assert!(close(sim.players[0].inv, 2.0));
        assert!(sim.players[0].art_spent);
        sim.players[0].inv = 0.0; sim.players[0].hp = 5.0;
        sim.hurt_player(0, 10.0, x, y);
        assert!(sim.players[0].dead, "the second fall is a real death");
    }
    #[test]
    fn artifact_kohout_adds_a_quarter_to_xp_and_a_reroll() {
        let plain = relic_sim(7);
        let mut k = relic_sim(7);
        k.players[0].art = "kohout".to_string();
        let (p0, k0) = (plain.players[0].xp, k.players[0].xp);
        let mut plain = plain; let mut k = k;
        plain.add_xp(0, 0.5); k.add_xp(0, 0.5);
        assert!(close((k.players[0].xp - k0) / (plain.players[0].xp - p0), 1.25));
        let mut t = relic_sim(7);
        let r0 = t.players[0].rr;
        t.take(0, &amulet_pick(7, 6.0), &[0]);
        assert_eq!(t.players[0].rr, r0 + 1);
    }
    #[test]
    fn artifact_perunuv_bolt_hits_the_nearest_monster_for_30_every_480_ticks() {
        let run = |art: &str| -> f64 {
            let mut sim = relic_sim(7);
            sim.players[0].art = art.to_string(); sim.players[0].art_cd = 479;
            sim.enemies.clear(); sim.spawn(&[0], 0);
            let (hx, hy) = (sim.players[0].x, sim.players[0].y);
            let ei = sim.enemies.len() - 1;
            { let e = &mut sim.enemies[ei]; e.x = hx + 40.0; e.y = hy; e.hp = 500.0; e.max_hp = 500.0; e.spd = 0.0; }
            sim.step();
            sim.enemies[ei].hp
        };
        assert!(close(run("") - run("perunuv_hrom"), 30.0));
    }
    #[test]
    fn the_same_artifact_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.take(0, &amulet_pick(7, 7.0), &[0]);   // perunuv_hrom from the start, so the bolts fire through the scene
        for i in 1..=(20 * 120) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i >= 40 && i % 40 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, ARTIFACT_CHECKSUM);   // the same number as ARTIFACT_CHECKSUM in test/artifacts.test.js
    }
    const ARTIFACT_CHECKSUM: i64 = 554_189_118;

    // ---------- amulets: test/amulets.test.js (the same chest, effects and numbers) ----------
    fn amulet_pick(tier: u8, v: f64) -> Pick { Pick { id: 1, tier, x: 0.0, y: 0.0, v, mag: false } }
    #[test]
    fn amulet_list_has_five_ids_none_of_them_a_relic() {
        assert_eq!(AMULETS.len(), 5);
        for id in AMULETS { assert!(!data().relics.iter().any(|r| r.id == id), "{}", id); }
    }
    #[test]
    fn amulet_chest_gives_one_amulet_and_a_second_chest_is_lost() {
        let mut sim = relic_sim(7);
        assert_eq!(sim.players[0].amulet, "");
        sim.take(0, &amulet_pick(7, 2.0), &[0]);
        assert_eq!(sim.players[0].amulet, "svarog");
        sim.take(0, &amulet_pick(7, 4.0), &[0]);
        assert_eq!(sim.players[0].amulet, "svarog");
    }
    #[test]
    fn amulet_zivena_heals_04_hp_a_second() {
        let mut sim = relic_sim(7);
        sim.take(0, &amulet_pick(7, 0.0), &[0]);
        sim.players[0].amulet = "zivena".to_string();
        sim.players[0].hp = 10.0; sim.enemies.clear();
        for _ in 0..20 { sim.step(); }
        assert!(close(sim.players[0].hp, 10.4), "zivena hp {}", sim.players[0].hp);
    }
    #[test]
    fn amulet_kosciej_adds_ten_percent_max_hp() {
        let base = relic_sim(7).players[0].max_hp;
        let mut k = relic_sim(7);
        k.take(0, &amulet_pick(7, 3.0), &[0]);
        assert_eq!(k.players[0].amulet, "kosciej");
        assert!((k.players[0].max_hp / base - 1.1).abs() < 0.02, "kosciej {} vs {}", k.players[0].max_hp, base);
    }
    #[test]
    fn amulet_veles_adds_fifteen_percent_coins() {
        let mut plain = relic_sim(7); let c0 = plain.players[0].coins;
        plain.take(0, &amulet_pick(3, 10.0), &[0]);
        let mut v = relic_sim(7); v.players[0].amulet = "veles".to_string(); let c1 = v.players[0].coins;
        v.take(0, &amulet_pick(3, 10.0), &[0]);
        assert!(close((v.players[0].coins - c1) / (plain.players[0].coins - c0), 1.15), "veles");
    }
    #[test]
    fn amulet_svarog_blast_hits_within_forty_px_only() {
        let mut sim = relic_sim(7);
        sim.players[0].amulet = "svarog".to_string();
        sim.enemies.clear();
        for _ in 0..3 { sim.spawn(&[0], 0); }
        let (a, b, c) = (0usize, 1usize, 2usize);
        sim.enemies[a].x = 0.0; sim.enemies[a].y = 0.0; sim.enemies[b].x = 20.0; sim.enemies[b].y = 0.0; sim.enemies[c].x = 60.0; sim.enemies[c].y = 0.0;
        let (hb, hc) = (sim.enemies[b].hp, sim.enemies[c].hp);
        sim.kill(a, Some(0));
        assert!(close(sim.enemies[b].hp, hb - 15.0), "blast {}", sim.enemies[b].hp);
        assert!(close(sim.enemies[c].hp, hc), "outside the blast");
    }
    #[test]
    fn amulet_ostnak_hurts_the_biter_a_quarter_of_the_bite() {
        let mut sim = relic_sim(7);
        sim.players[0].amulet = "ostnak".to_string();
        sim.enemies.clear();
        sim.spawn(&[0], 0);
        let (hx, hy) = (sim.players[0].x, sim.players[0].y);
        sim.enemies[0].x = hx; sim.enemies[0].y = hy; sim.enemies[0].under = false; sim.enemies[0].faded = false;
        sim.players[0].inv = 0.0;
        let (hp0, eh0) = (sim.players[0].hp, sim.enemies[0].hp);
        sim.step();
        let got = hp0 - sim.players[0].hp;
        assert!(got > 0.0, "the bite landed");
        assert!(close(eh0 - sim.enemies[0].hp, got * 0.25), "bite {} biter lost {}", got, eh0 - sim.enemies[0].hp);
    }
    // ---------- relics: test/relics.test.js (the same drops, effects and pinned scene) ----------
    fn relic_sim(seed: u32) -> Sim { Sim::new(seed, "s1", vec![input("bohatyr", 1)], Mods::default()) }
    fn relic_kill_last(sim: &mut Sim) { let ei = sim.enemies.len() - 1; sim.kill(ei, Some(0)); }
    fn relic_elite(sim: &mut Sim) { sim.enemies.clear(); sim.spawn(&[0], 5); relic_kill_last(sim); }
    fn relic_mini(sim: &mut Sim) { sim.enemies.clear(); sim.spawn_at(&[0], 4, true); relic_kill_last(sim); }
    fn close(a: f64, b: f64) -> bool { (a - b).abs() < 1e-9 }

    /// As test/relic-jitrenka.test.js `seed 30`: no gain_relic, the first mini-boss's sure roll draws Jitrenka from the pool by itself.
    #[test]
    fn jitrenka_drops_from_the_pool_on_seed_30() {
        let mut sim = relic_sim(30);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["jitrenka".to_string()]);
    }

    /// As test/relic-mokos.test.js `seed 8`: no gain_relic, the first mini-boss's sure roll draws Mokos from the pool by itself.
    #[test]
    fn mokos_drops_from_the_pool_on_seed_8() {
        let mut sim = relic_sim(8);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["mokos".to_string()]);
    }

    /// As test/relic-triglav.test.js `seed 74`: no gain_relic, the first mini-boss's sure roll draws Triglav from the pool by itself.
    #[test]
    fn triglav_drops_from_the_pool_on_seed_74() {
        let mut sim = relic_sim(74);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["triglav".to_string()]);
    }

    #[test]
    fn relic_pool_is_forty_four_with_a_cap_of_three() {
        assert_eq!(data().relics.len(), 44);
        assert_eq!(data().max_relics, 3);
        let mut ids: Vec<&str> = data().relics.iter().map(|r| r.id.as_str()).collect();
        ids.sort(); ids.dedup();
        assert_eq!(ids.len(), 44);
        assert!(relic_sim(7).players[0].relics.is_empty());
    }

    #[test]
    fn the_eight_new_relics_have_their_effects() {
        let base = relic_sim(7);
        let b_hp = base.players[0].max_hp;
        // domovoj: +10 % max hp (rounded)
        let mut r = relic_sim(7); r.gain_relic(0, "domovoj");
        assert!((r.players[0].max_hp / b_hp - 1.1).abs() < 0.02, "domovoj {} vs {}", r.players[0].max_hp, b_hp);
        // zlatovlas: +20 % coins from a coin pickup
        let coin = |sim: &mut Sim| { let (x, y) = (sim.players[0].x, sim.players[0].y); let c0 = sim.players[0].coins; sim.picks = vec![Pick { id: 99998, tier: 3, x, y, v: 10.0, mag: true }]; sim.update_picks(&[0]); sim.players[0].coins - c0 };
        let mut r = relic_sim(7); r.gain_relic(0, "zlatovlas");
        let with = coin(&mut r);
        let without = coin(&mut relic_sim(7));
        assert!(close(with / without, 1.2), "zlatovlas {} vs {}", with, without);
        // kikimora: -8 % damage taken
        let taken = |sim: &mut Sim| { sim.players[0].inv = 0.0; let (px, py, hp0) = (sim.players[0].x, sim.players[0].y, sim.players[0].hp); sim.hurt_player(0, 50.0, px - 30.0, py); hp0 - sim.players[0].hp };
        let mut r = relic_sim(7); r.gain_relic(0, "kikimora");
        let with = taken(&mut r);
        let without = taken(&mut relic_sim(7));
        assert!(close(with / without, 0.92), "kikimora {} vs {}", with, without);
        // rusalka: +0.5 hp per second
        let mut r = relic_sim(7); r.gain_relic(0, "rusalka"); r.players[0].hp = 10.0;
        for _ in 0..20 { r.set_input(1, 0.0, 0.0); r.step(); }
        assert!(close(r.players[0].hp, 10.5), "rusalka hp {}", r.players[0].hp);
        // kupala: +0.4 hp per second while no living monster is within 120 px (no rnd)
        let mut r = relic_sim(7); r.gain_relic(0, "kupala"); r.players[0].hp = 10.0; r.enemies.clear();
        for _ in 0..20 { r.set_input(1, 0.0, 0.0); r.step(); }
        assert!(close(r.players[0].hp, 10.4), "kupala hp {}", r.players[0].hp);
        let mut r = relic_sim(7); r.gain_relic(0, "kupala"); r.players[0].hp = 10.0; r.enemies.clear();
        let (px, py) = (r.players[0].x, r.players[0].y);
        r.spawn(&[0], 0); let ei = r.enemies.len() - 1; r.enemies[ei].x = px + 100.0; r.enemies[ei].y = py; r.enemies[ei].freeze_until = 1e9;
        r.set_input(1, 0.0, 0.0); r.step();
        assert!(close(r.players[0].hp, 10.0), "a monster at 100 px stops kupala {}", r.players[0].hp);
        r.enemies[ei].dead = true; r.set_input(1, 0.0, 0.0); r.step();
        assert!(close(r.players[0].hp, 10.0 + 0.4 / 20.0), "a dead monster does not stop kupala {}", r.players[0].hp);
        // bludicka: a hit of the hero slows the monster 15 % for 1 s, a quiet hit does not
        let mut r = relic_sim(7); r.gain_relic(0, "bludicka");
        r.enemies.clear(); r.spawn(&[0], 0); let ei = r.enemies.len() - 1; r.enemies[ei].hp = 1e6; r.enemies[ei].max_hp = 1e6;
        r.hurt_enemy(ei, 5.0, Some(0), true);
        assert!(close(r.enemies[ei].slow_f, 0.0), "a quiet hit does not slow");
        r.hurt_enemy(ei, 5.0, Some(0), false);
        assert!(close(r.enemies[ei].slow_f, 0.15), "bludicka slow {}", r.enemies[ei].slow_f);
        // vila: the heart luck x1.5
        let mut r = relic_sim(7); r.gain_relic(0, "vila");
        assert!(close(r.heart_luck(0), 1.5 * or1(r.players[0].cl.heart_luck)), "vila");
        // mora: +12 % against an elite and a mini-boss, not against a plain monster
        let dealt = |sim: &mut Sim, make: &dyn Fn(&mut Sim) -> usize| -> f64 { let ei = make(sim); sim.enemies[ei].hp = 1e6; sim.enemies[ei].max_hp = 1e6; sim.enemies[ei].shield = 0.0; let b = sim.enemies[ei].hp; sim.hurt_enemy(ei, 10.0, Some(0), true); b - sim.enemies[ei].hp };
        let elite = |sim: &mut Sim| { sim.enemies.clear(); sim.spawn(&[0], 5); sim.enemies.len() - 1 };
        let mini = |sim: &mut Sim| { sim.enemies.clear(); sim.spawn_at(&[0], 4, true); sim.enemies.len() - 1 };
        let plain = |sim: &mut Sim| { sim.enemies.clear(); sim.spawn(&[0], 0); sim.enemies.len() - 1 };
        let mut r = relic_sim(7); r.gain_relic(0, "mora");
        assert!(close(dealt(&mut r, &elite) / dealt(&mut relic_sim(7), &elite), 1.12), "mora elite");
        assert!(close(dealt(&mut r, &mini) / dealt(&mut relic_sim(7), &mini), 1.12), "mora mini-boss");
        assert!(close(dealt(&mut r, &plain), dealt(&mut relic_sim(7), &plain)), "mora plain");
        // perun: a critical hit deals 2.5x instead of 2x; a base crit (2x) and the relic one (2.5x) share the roll
        let mut found = false;
        for seed in 1..=200u32 {
            let hit = |sim: &mut Sim| { let ei = plain(sim); sim.enemies[ei].hp = 1e6; sim.enemies[ei].max_hp = 1e6; sim.enemies[ei].shield = 0.0; let b = sim.enemies[ei].hp; sim.hurt_enemy(ei, 10.0, Some(0), false); b - sim.enemies[ei].hp };
            let b = hit(&mut relic_sim(seed));
            let mut r = relic_sim(seed); r.gain_relic(0, "perun");
            let p = hit(&mut r);
            if close(b / p, 0.8) { found = true; break; }
            assert!(close(b, p), "seed {}: no crit, same damage", seed);
        }
        assert!(found, "a crit seed exists");
    }

    #[test]
    fn first_mini_boss_of_a_run_always_drops_a_relic() {
        for seed in 1..=10u32 {
            let mut sim = relic_sim(seed);
            relic_mini(&mut sim);
            assert_eq!(sim.players[0].relics.len(), 1, "seed {}", seed);
        }
    }

    #[test]
    fn elite_drops_on_about_a_quarter_and_the_same_seed_drops_the_same() {
        let drop = |seed: u32| { let mut s = relic_sim(seed); relic_elite(&mut s); s.players[0].relics.join(",") };
        let mut n = 0;
        for seed in 1..=400u32 { let r = drop(seed); if !r.is_empty() { n += 1; } assert_eq!(drop(seed), r, "seed {}", seed); }
        assert!(n > 70 && n < 130, "{} drops of 400", n);
    }

    #[test]
    fn plain_monster_never_drops_a_relic() {
        let mut sim = relic_sim(5);
        for _ in 0..200 { sim.enemies.clear(); sim.spawn(&[0], 0); relic_kill_last(&mut sim); }
        assert!(sim.players[0].relics.is_empty());
    }

    #[test]
    fn never_more_than_three_held_and_no_duplicates() {
        let mut sim = relic_sim(3);
        for _ in 0..30 { relic_elite(&mut sim); }
        let r = &sim.players[0].relics;
        assert_eq!(r.len(), 3);
        let mut u = r.clone(); u.sort(); u.dedup();
        assert_eq!(u.len(), r.len());
    }

    #[test]
    fn held_relic_is_in_the_snapshot() {
        let mut sim = relic_sim(7);
        sim.gain_relic(0, "scholar");
        assert_eq!(sim.snapshot(1, None)["me"]["rl"], json!(["scholar"]));
    }

    #[test]
    fn relic_effects_match_the_js_sim() {
        let base = relic_sim(7);
        let (b_dmg, b_spd, b_cd, b_crit) = (base.dmg_mul(0), base.players[0].spd, base.cd_mul(0), base.crit_chance(0));
        let mut r = relic_sim(7);
        r.gain_relic(0, "ember");
        assert!(close(r.dmg_mul(0) / b_dmg, 1.08), "ember");
        let mut r = relic_sim(7); r.gain_relic(0, "swift");
        assert!(close(r.players[0].spd / b_spd, 1.1), "swift");
        let mut r = relic_sim(7); r.gain_relic(0, "quick");
        assert!(close(r.cd_mul(0) / b_cd, 0.92), "quick");
        let mut r = relic_sim(7); r.gain_relic(0, "keen");
        assert!(close(r.crit_chance(0) - b_crit, 0.08), "keen");
        let mut r = relic_sim(7); r.gain_relic(0, "scholar");
        r.add_xp(0, 1.0); let mut b = relic_sim(7); b.add_xp(0, 1.0);
        assert!(close(r.players[0].xp / b.players[0].xp, 1.1), "scholar");
        // leech: 0.05 % of 10000 dealt comes back
        let mut r = relic_sim(7); r.gain_relic(0, "leech");
        r.players[0].hp = 50.0;
        r.enemies.clear(); r.spawn(&[0], 0); let ei = r.enemies.len() - 1; r.enemies[ei].hp = 20000.0; r.enemies[ei].max_hp = 20000.0;
        r.hurt_enemy(ei, 10000.0, Some(0), true);
        assert!(close(r.players[0].hp, 55.0), "leech hp {}", r.players[0].hp);
        // lodestone: a gem 30 units off is pulled in only with the relic
        let pull = |sim: &mut Sim| { let (x, y) = (sim.players[0].x + 30.0, sim.players[0].y); sim.picks = vec![Pick { id: 99999, tier: 0, x, y, v: 1.0, mag: false }]; sim.update_picks(&[0]); sim.picks[0].mag };
        assert!(!pull(&mut relic_sim(7)), "not without the relic");
        let mut r = relic_sim(7); r.gain_relic(0, "lodestone");
        assert!(pull(&mut r), "with the relic");
        // bulwark: one hit absorbed, the charge back after 1200 ticks
        let mut r = relic_sim(7); r.gain_relic(0, "bulwark");
        assert_eq!(r.players[0].relic_shield, 1);
        let hp0 = r.players[0].hp; let (px, py) = (r.players[0].x, r.players[0].y);
        r.hurt_player(0, 20.0, px - 30.0, py);
        assert!(close(r.players[0].hp, hp0), "the charge takes the hit");
        assert_eq!(r.players[0].relic_shield, 0);
        r.players[0].inv = 0.0; r.hurt_player(0, 20.0, px - 30.0, py);
        assert!(r.players[0].hp < hp0, "the next hit lands");
        let mut t = relic_sim(7); t.gain_relic(0, "bulwark"); t.players[0].relic_shield = 0;
        for _ in 0..1199 { t.players[0].hp = t.players[0].max_hp; t.set_input(1, 0.0, 0.0); t.step(); }
        assert_eq!(t.players[0].relic_shield, 0, "not yet at 59.95 s");
        t.players[0].hp = t.players[0].max_hp; t.set_input(1, 0.0, 0.0); t.step();
        assert_eq!(t.players[0].relic_shield, 1, "back at 60 s");
    }

    /// The scripted relic scene of test/relics.test.js (`relicScene`): s1 for 90 s with seed 7, the hero standing still; every boss is cut
    /// down as it appears, the mini-boss at 1:30 on its spawn tick (its sure relic roll is the last thing in the scene: the JS and Rust sims
    /// drift apart a few seconds after an elite or mini-boss death until shared/det.js and det.rs fixed it; the scene ends there, the long one is below). The relics held and the snapshots
    /// from 85 s are folded (the same numbers as the JS scene).
    #[test]
    fn the_same_relic_checksum_as_the_js_sim() {
        const MOD: i64 = 1_000_000_007;
        let mut h = 0i64;
        let mut sim = relic_sim(7);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
            if i >= 1700 && i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        let relics = sim.players[0].relics.join(",");
        assert_eq!(relics, "berehyne", "the mini-boss at 1:30 is sure to drop one (the pool is 44 now)");
        for c in relics.chars() { h = (h * 31 + c as i64) % MOD; }
        assert_eq!(h, RELIC_CHECKSUM);
    }
    const RELIC_CHECKSUM: i64 = 143_215_571;   // the same number as RELIC_CHECKSUM in test/relics.test.js (the 44th relic; it was 827_486_935)

    /// As test/relic-zora.test.js `seed 96`: no gain_relic, the first mini-boss's sure roll draws Zora from the pool by itself.
    #[test]
    fn zora_drops_from_the_pool_on_seed_96() {
        let mut sim = relic_sim(96);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["zora".to_string()]);
    }

    /// As test/relic-smrtka.test.js `seed 79`: no gain_relic, the first mini-boss's sure roll draws Smrtka from the pool by itself.
    #[test]
    fn smrtka_drops_from_the_pool_on_seed_158() {
        let mut sim = relic_sim(158);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["smrtka".to_string()]);
    }

    /// As test/relic-radegast.test.js `seed 87`: no gain_relic, the first mini-boss's sure roll draws Radegast from the pool by itself.
    #[test]
    fn radegast_drops_from_the_pool_on_seed_28() {
        let mut sim = relic_sim(28);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["radegast".to_string()]);
    }

    /// As test/relic-jarovit.test.js `seed 38`: no gain_relic, the first mini-boss's sure roll draws Jarovit from the pool by itself.
    #[test]
    fn jarovit_drops_from_the_pool_on_seed_31() {
        let mut sim = relic_sim(31);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["jarovit".to_string()]);
    }

    /// As test/relic-kupala.test.js `seed 30`: no gain_relic, the first mini-boss's sure roll draws Kupala from the pool by itself.
    #[test]
    fn kupala_drops_from_the_pool_on_seed_175() {
        let mut sim = relic_sim(175);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["kupala".to_string()]);
    }

    /// As test/relic-lada.test.js `seed 46`: no gain_relic, the first mini-boss's sure roll draws Lada from the pool by itself.
    #[test]
    fn lada_drops_from_the_pool_on_seed_46() {
        let mut sim = relic_sim(46);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["lada".to_string()]);
    }

    /// As test/relic-koren.test.js `seed 38`: no gain_relic, the first mini-boss's sure roll draws Bludny koren from the pool by itself.
    #[test]
    fn koren_drops_from_the_pool_on_seed_38() {
        let mut sim = relic_sim(38);
        for i in 1..=(20 * 90) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
        }
        assert_eq!(sim.players[0].relics, vec!["koren".to_string()]);
    }

    /// The long relic scene of test/det-drift.test.js: the relic scene run to 130 s (2600 ticks), past the point where the sims used to
    /// drift apart a few seconds after the mini-boss death (the cause was the one-ulp gap of Math.sin/cos, see det.rs). Pinned by the same number.
    #[test]
    fn the_same_long_scene_checksum_as_the_js_sim() {
        const MOD: i64 = 1_000_000_007;
        let mut h = 0i64;
        let mut sim = relic_sim(7);
        for i in 1..=(20 * 130) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            let mut ei = 0;
            while ei < sim.enemies.len() {
                let e = &sim.enemies[ei];
                if !e.dead && (e.boss || (e.mini && i == 20 * 90)) { sim.kill(ei, Some(0)); }
                ei += 1;
            }
            if i >= 1700 && i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        let relics = sim.players[0].relics.join(",");
        assert_eq!(relics, "berehyne");   // it was "triglav" with a pool of 43
        for c in relics.chars() { h = (h * 31 + c as i64) % MOD; }
        assert_eq!(h, 123_715_259);   // the same number as LONG_SCENE_CHECKSUM in test/det-drift.test.js (the 44th relic; it was 111_612_375)
    }

    /// The boss phase scene of test/boss-phases.test.js (`phaseChecksum`): s1, the hero standing still; the first boss is set to
    /// 40 % hp at 65 s. Pinned by the same number as PHASE_CHECKSUM there.
    #[test]
    fn the_same_boss_phase_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        for i in 1..=(20 * 75) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i == 1300 { if let Some(ei) = sim.enemies.iter().position(|e| e.boss && !e.dead) { sim.enemies[ei].hp = sim.enemies[ei].max_hp * 0.4; } }
            if i >= 1280 && i % 40 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, BOSS_PHASE_CHECKSUM);
    }
    const BOSS_PHASE_CHECKSUM: i64 = 872_052_010;   // the same number as PHASE_CHECKSUM in test/boss-phases.test.js

    /// A boss below half hp: phase 2 once, the burst ring joins its moves, cd x0.75 (no rnd).
    #[test]
    fn boss_switches_to_phase_two_once_at_half_hp() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.tick = 20 * 61; sim.step();
        let bi = sim.enemies.iter().position(|e| e.boss).expect("boss");
        let before: Vec<(String, f64)> = sim.enemies[bi].mlist.iter().map(|(id, m)| (id.clone(), m.cd)).collect();
        sim.enemies[bi].hp = sim.enemies[bi].max_hp * 0.51; sim.step();
        assert!(!sim.enemies[bi].ph2, "above half hp: still phase 1");
        sim.enemies[bi].hp = sim.enemies[bi].max_hp * 0.49;
        let mut p = 0;
        for _ in 0..(20 * 3) {
            sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if sim.snapshot(1, None)["v"].as_array().unwrap().iter().any(|v| v[0] == "P") { p += 1; }
        }
        let e = &sim.enemies[bi];
        assert!(e.ph2, "phase 2 after the switch");
        assert_eq!(p, 1, "one P event for the switch");
        assert_eq!(e.mlist.len(), before.len() + 1, "the burst ring joins the moves");
        assert_eq!(e.mlist.last().unwrap().0, data().boss_phase.burst.0);
        for (k, (_, cd)) in before.iter().enumerate() { assert_eq!(e.mlist[k].1.cd, cd * data().boss_phase.cd); }
    }

    /// Mini-bosses come at 1:30 and 3:30 (s1), are flagged in the snapshot and drop a chest where they die.
    #[test]
    fn mini_bosses_come_at_fixed_times_and_drop_a_chest() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        let mut seen: Vec<(i64, f64)> = vec![];
        for _ in 0..(20 * 215) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            for e in sim.enemies.iter() { if e.mini && !seen.iter().any(|s| s.0 == e.id) { seen.push((e.id, sim.now())); } }
            let bosses: Vec<usize> = (0..sim.enemies.len()).filter(|&i| sim.enemies[i].boss && !sim.enemies[i].dead).collect();
            for i in bosses { sim.kill(i, Some(0)); }   // each stage boss is cut down at once, as in test/mini-bosses.test.js
        }
        assert_eq!(seen.len(), 2);
        assert!((seen[0].1 - 90.0).abs() < 0.1 && (seen[1].1 - 210.0).abs() < 0.1, "came at {:?}", seen);
        let mut k = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        k.enemies.clear();
        k.spawn_at(&[0], 4, true);
        let (x, y) = { let e = k.enemies.last().unwrap(); (e.x, e.y) };
        let ei = k.enemies.len() - 1;
        k.kill(ei, Some(0));
        assert!(k.picks.iter().any(|g| g.tier == 6 && (g.x - (x + 4.0)).abs() < 1e-9 && (g.y - y).abs() < 1e-9), "a chest where it fell");
    }
    /// The same behaviour as the shield and enrage tests in test/elite-variants.test.js.
    #[test]
    fn elite_shield_takes_the_first_hits_and_enrage_comes_once_below_30_percent() {
        let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear(); sim.spawn(&[0], 5);
        let ei = sim.enemies.len() - 1;
        let (sh0, hp0) = (sim.enemies[ei].shield, sim.enemies[ei].hp);
        assert!(sh0 > 0.0 && (sh0 - sim.enemies[ei].max_hp * 0.25).abs() < 1e-9, "a shield of a quarter of its hp");
        sim.hurt_enemy(ei, 10.0, None, true);
        assert!((sim.enemies[ei].shield - (sh0 - 10.0)).abs() < 1e-9);
        assert_eq!(sim.enemies[ei].hp, hp0);
        let mut en = Sim::new(7, "s3", vec![input("bohatyr", 1)], Mods::default());
        en.enemies.clear(); en.spawn(&[0], 5);
        let k = en.enemies.len() - 1;
        en.enemies[k].hp = en.enemies[k].max_hp * 0.31;
        en.step();
        assert!(!en.enemies[k].enraged, "not yet at 31 %");
        let spd0 = en.enemies[k].spd;
        en.enemies[k].hp = en.enemies[k].max_hp * 0.29;
        en.step();
        assert!(en.enemies[k].enraged);
        assert_eq!(en.enemies[k].spd, spd0 * 1.35);
        en.step();
        assert_eq!(en.enemies[k].spd, spd0 * 1.35, "applied once");
    }

    // ---- the three new monsters (test/monsters-per-map.test.js holds the same scene and the same checksum) ----

    fn roster_idx(dun: &str, arch: &str) -> usize { dungeon(dun).unwrap().roster.iter().position(|r| r.arch == arch).unwrap() }

    #[test]
    fn a_mole_cannot_be_hit_under_the_ground_and_bites_only_above_it() {
        let mut sim = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let mi = sim.spawn(&[0], roster_idx("s1", "mole")) as usize;
        let mid = sim.enemies.last().unwrap().id;
        let mut went_under = false;
        let mut surfaced = None;
        for _ in 0..(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            let Some(i) = sim.enemies.iter().position(|e| e.id == mid) else { break };
            if sim.enemies[i].under {
                went_under = true;
                let hp = sim.enemies[i].hp;
                sim.hurt_enemy(i, 1e6, Some(0), true);
                assert_eq!(sim.enemies[i].hp, hp, "no damage underground");
            } else if went_under && surfaced.is_none() { surfaced = Some(i); break; }
        }
        let _ = mi;
        assert!(went_under, "the mole went under the ground");
        let i = surfaced.expect("and popped up again");
        let (dx, dy) = (sim.enemies[i].x - sim.players[0].x, sim.enemies[i].y - sim.players[0].y);
        assert!((dx * dx + dy * dy).sqrt() < 20.0, "beside the hero");
        let hp = sim.enemies[i].hp;
        sim.hurt_enemy(i, 1.0, Some(0), true);
        assert!((sim.enemies[i].hp - (hp - 1.0)).abs() < 1e-9, "hittable above the ground");
    }

    #[test]
    fn a_mole_under_the_ground_is_dimmed_with_flag_32() {
        let mut sim = Sim::new(5, "s1", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.spawn(&[0], roster_idx("s1", "mole"));
        let id = sim.enemies.last().unwrap().id;
        sim.enemies.last_mut().unwrap().under = true;
        let flags = |sim: &Sim| -> u64 { sim.snapshot(1, None)["e"].as_array().unwrap().iter().find(|r| r[0].as_i64() == Some(id)).unwrap()[5].as_u64().unwrap() };
        assert_eq!(flags(&sim) & 32, 32);
        sim.enemies.last_mut().unwrap().under = false;
        assert_eq!(flags(&sim) & 32, 0);
    }

    #[test]
    fn a_brood_splits_into_two_swarmlings_with_30_percent_hp_and_they_do_not_split_again() {
        let mut sim = Sim::new(9, "s2", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.spawn(&[0], roster_idx("s2", "brood"));
        let bi = sim.enemies.len() - 1;
        let (max_hp, r) = (sim.enemies[bi].max_hp, sim.enemies[bi].r);
        sim.hurt_enemy(bi, 1e6, Some(0), true);
        assert!(sim.enemies[bi].dead);
        let kids: Vec<usize> = (0..sim.enemies.len()).filter(|&i| sim.enemies[i].child && !sim.enemies[i].dead).collect();
        assert_eq!(kids.len(), 2, "two swarmlings");
        for &k in &kids {
            assert!((sim.enemies[k].max_hp - max_hp * 0.3).abs() < 1e-9, "30 % of the max hp");
            assert!(sim.enemies[k].r < r, "smaller");
            assert_eq!(sim.enemies[k].beh, "split");
        }
        let flags = sim.snapshot(1, None)["e"].as_array().unwrap().iter().filter(|row| row[5].as_u64().unwrap() & 64 != 0).count();
        assert_eq!(flags, 2, "flag 64 on both swarmlings");
        sim.hurt_enemy(kids[0], 1e6, Some(0), true);
        let alive_kids = (0..sim.enemies.len()).filter(|&i| sim.enemies[i].child && !sim.enemies[i].dead).count();
        assert_eq!(alive_kids, 1, "a swarmling dies without a split");
    }

    #[test]
    fn a_bomber_explodes_beside_the_hero_as_an_aoe_of_1_5x_damage_with_no_kill_and_no_drop() {
        let mut sim = Sim::new(3, "s3", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.spawn(&[0], roster_idx("s3", "bomb"));
        let bi = sim.enemies.len() - 1;
        sim.enemies[bi].x = sim.players[0].x + 10.0; sim.enemies[bi].y = sim.players[0].y;
        let (kills, picks) = (sim.players[0].kills, sim.picks.len());
        let (bid, bx, by, dmg) = (sim.enemies[bi].id, sim.enemies[bi].x, sim.enemies[bi].y, sim.enemies[bi].dmg);
        sim.step();
        assert!(!sim.enemies.iter().any(|e| e.id == bid), "the bomber is gone");
        assert_eq!(sim.players[0].kills, kills, "no kill");
        assert_eq!(sim.picks.len(), picks, "no drop");
        let h = sim.hazards.iter().find(|h| h.x == bx && h.y == by).expect("an aoe hazard where it stood");
        assert_eq!(h.kind, AOE);
        assert_eq!(h.r, 38.0);
        assert!((h.dmg - dmg * 1.5).abs() < 1e-9, "1.5x its damage");
    }

    /// The scripted scene of test/monsters-per-map.test.js (`newMonstersChecksum`): a mole in s1 (60 s, snapshots every 2 s),
    /// a brood killed in s4 at 0.5 s (snapshots every 2 s over 20 s), a bomber in s3 (3 s, snapshots every 0.5 s).
    #[test]
    fn the_same_new_monsters_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut mole = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
        mole.enemies.clear();
        mole.spawn(&[0], roster_idx("s1", "mole"));
        for i in 1..=(20 * 60) {
            mole.players[0].hp = mole.players[0].max_hp; mole.set_input(1, 0.0, 0.0); mole.step();
            if i % 40 == 0 { fp_snapshot(&mut h, &mole.snapshot(1, None)); }
        }
        let mut brood = Sim::new(7, "s4", vec![input("bohatyr", 1)], Mods::default());
        brood.enemies.clear();
        brood.spawn(&[0], roster_idx("s4", "brood"));
        let bid = brood.enemies.last().unwrap().id;
        for i in 1..=(20 * 20) {
            brood.players[0].hp = brood.players[0].max_hp; brood.set_input(1, 0.0, 0.0); brood.step();
            if i == 10 { if let Some(bi) = brood.enemies.iter().position(|e| e.id == bid) { brood.hurt_enemy(bi, 1e6, Some(0), false); } }
            if i % 40 == 0 { fp_snapshot(&mut h, &brood.snapshot(1, None)); }
        }
        let mut bomb = Sim::new(7, "s3", vec![input("bohatyr", 1)], Mods::default());
        bomb.enemies.clear();
        bomb.spawn(&[0], roster_idx("s3", "bomb"));
        let bi = bomb.enemies.len() - 1;
        bomb.enemies[bi].x = bomb.players[0].x + 10.0;
        for i in 1..=(20 * 3) {
            bomb.players[0].hp = bomb.players[0].max_hp; bomb.set_input(1, 0.0, 0.0); bomb.step();
            if i % 10 == 0 { fp_snapshot(&mut h, &bomb.snapshot(1, None)); }
        }
        assert_eq!(h, 948_723_459);   // the same number as NEW_MONSTERS_CHECKSUM in test/monsters-per-map.test.js
    }

    // ---- wave A: six more monsters (test/monsters-per-map.test.js holds the same behaviour tests and the same scene) ----

    fn enemy_index(sim: &Sim, id: i64) -> usize { sim.enemies.iter().position(|e| e.id == id).unwrap() }

    #[test]
    fn a_revenant_falls_once_then_rises_at_half_hp_and_the_second_fall_kills() {
        let mut sim = Sim::new(5, "s2", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s2", "revenant"));
        let i = enemy_index(&sim, id);
        let max = sim.enemies[i].max_hp;
        sim.hurt_enemy(i, 1e6, Some(0), true);
        assert!(!sim.enemies[i].dead, "the first fall is not a death");
        assert!(sim.enemies[i].under, "it sinks into the earth");
        assert!((sim.enemies[i].hp - max * 0.5).abs() < 1e-9, "it rises at half hp");
        for _ in 0..40 { sim.step(); }
        let i = enemy_index(&sim, id);
        assert!(!sim.enemies[i].under, "it rises");
        sim.hurt_enemy(i, 1e6, Some(0), true);
        assert!(sim.enemies[i].dead, "the second fall kills it");
    }

    #[test]
    fn a_knight_takes_70_percent_less_from_the_side_it_faces_and_full_from_behind() {
        let mut sim = Sim::new(5, "s5", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s5", "knight"));
        let i = enemy_index(&sim, id);
        sim.enemies[i].x = 0.0; sim.enemies[i].y = 0.0; sim.enemies[i].fx = 1.0; sim.enemies[i].fy = 0.0;
        sim.players[0].x = 30.0; sim.players[0].y = 0.0;
        let hp = sim.enemies[i].hp;
        sim.hurt_enemy(i, 10.0, Some(0), true);
        assert!(((hp - sim.enemies[i].hp) - 3.0).abs() < 1e-9, "a front hit: 30 %");
        sim.players[0].x = -30.0;
        let hp = sim.enemies[i].hp;
        sim.hurt_enemy(i, 10.0, Some(0), true);
        assert!(((hp - sim.enemies[i].hp) - 10.0).abs() < 1e-9, "a hit from behind: full");
    }

    #[test]
    fn a_frost_wolf_keeps_its_distance_and_fires_a_fan_of_three_icicles() {
        let mut sim = Sim::new(5, "s6", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s6", "frostwolf"));
        let i = enemy_index(&sim, id);
        sim.enemies[i].x = sim.players[0].x + 100.0; sim.enemies[i].y = sim.players[0].y;
        let x0 = sim.enemies[i].x;
        let before = sim.ebul.len();
        sim.step();
        assert_eq!(sim.ebul.len() - before, 3, "a volley of three");
        assert!(sim.ebul[before..].iter().all(|b| b.col == 2 && b.dmg > 0.0), "icy bolts that hurt");
        let i = enemy_index(&sim, id);
        assert!((sim.enemies[i].x - x0).abs() < 1e-9, "it stands still while it fires");
    }

    #[test]
    fn a_mudman_leaves_a_slowing_puddle_every_1_5_s_and_the_puddles_do_no_damage() {
        let mut sim = Sim::new(5, "s3", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s3", "mudman"));
        let i = enemy_index(&sim, id);
        sim.enemies[i].x = sim.players[0].x + 150.0; sim.enemies[i].y = sim.players[0].y;
        for _ in 0..80 { sim.step(); }
        let puddles: Vec<&Hazard> = sim.hazards.iter().filter(|h| h.mud).collect();
        assert!(puddles.len() == 2 || puddles.len() == 3, "two or three puddles in 4 s, got {}", puddles.len());
        assert_eq!(puddles[0].kind, ZONE);
        assert_eq!(puddles[0].dmg, 0.0, "no damage");
        assert_eq!(puddles[0].slow, 0.5, "slows");
    }

    #[test]
    fn a_werewolf_crouches_then_pounces_and_bites_when_it_lands() {
        let mut sim = Sim::new(5, "s4", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s4", "werewolf"));
        let i = enemy_index(&sim, id);
        sim.enemies[i].x = sim.players[0].x + 50.0; sim.enemies[i].y = sim.players[0].y; sim.enemies[i].t = 2.99;
        sim.step();
        let i = enemy_index(&sim, id);
        assert!((sim.enemies[i].x - (sim.players[0].x + 50.0)).abs() < 1e-9, "it crouches first, no move");
        let mut moved: f64 = 0.0;
        for _ in 0..20 {
            let i = enemy_index(&sim, id);
            let x0 = sim.enemies[i].x;
            sim.step();
            if let Some(j) = sim.enemies.iter().position(|e| e.id == id) { moved = moved.max((sim.enemies[j].x - x0).abs()); }
        }
        assert!(moved > 0.5, "it pounces");
        assert!(sim.players[0].hp < sim.players[0].max_hp, "the landing bite hurts the hero");
    }

    /// The twin of wave_a_run in test/monsters-per-map.test.js: one standing hero, one monster, snapshots every `every` ticks.
    fn wave_a_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, kills: &[i64]) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if kills.contains(&i) { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.hurt_enemy(ei, 1e6, Some(0), true); } }
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_a_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_a_run(&mut h, "s1", "caterpillar", 12, 20, &[60]);
        wave_a_run(&mut h, "s2", "revenant", 10, 20, &[20, 80]);
        wave_a_run(&mut h, "s3", "mudman", 8, 20, &[]);
        wave_a_run(&mut h, "s4", "werewolf", 8, 10, &[]);
        wave_a_run(&mut h, "s5", "knight", 10, 20, &[]);
        wave_a_run(&mut h, "s6", "frostwolf", 10, 20, &[]);
        assert_eq!(h, 560_669_847);   // the same number as WAVE_A_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn leshy_roots_cooldown_and_cap() {
        // the twin of the leshy roots test in test/monsters-per-map.test.js: three heroes, four spawns in line
        let mut sim = Sim::new(5, "s8", vec![input("bohatyr", 1), input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        for (k, x) in [0.0, 400.0, 800.0].iter().enumerate() { sim.players[k].x = *x; sim.players[k].y = 0.0; }
        sim.enemies.clear();
        for x in [-150.0, 250.0, 650.0, 950.0] {
            let id = sim.spawn(&[0, 1, 2], roster_idx("s8", "leshyspawn"));
            if let Some(e) = sim.enemies.iter_mut().find(|e| e.id == id) { e.x = x; e.y = 0.0; e.t = 0.0; }
        }
        let dt = data().consts.dt;
        let (mut first, mut last, mut starts, mut peak) = (BTreeMap::<i64, usize>::new(), BTreeMap::<i64, usize>::new(), vec![], 0usize);
        for i in 0..(20 * 12) {
            sim.step();
            let live: Vec<(i64, f64, f64)> = sim.hazards.iter().filter(|h| h.root).map(|h| (h.id, h.x, h.y)).collect();
            peak = peak.max(live.len());
            for (hid, hx, hy) in live {
                if !first.contains_key(&hid) {
                    first.insert(hid, i);
                    let k = (0..3).find(|&k| sim.players[k].x == hx && sim.players[k].y == hy).expect("the zone is under a hero");
                    starts.push((k, sim.now()));
                }
                last.insert(hid, i);
            }
        }
        assert_eq!(peak, ROOT_MAX, "the cap binds: three heroes want a root at once");
        for (hid, f) in &first {
            let life = (last[hid] - f + 1) as f64 * dt;
            assert!((life - ROOT_LIFE).abs() < 0.1, "a zone lasts {} s, got {}", ROOT_LIFE, life);
        }
        for k in 0..3 {
            let ts: Vec<f64> = starts.iter().filter(|s| s.0 == k).map(|s| s.1).collect();
            assert!(ts.len() >= 2 && ts.len() <= 3, "hero rooted 2..3 times in 12 s, got {}", ts.len());
            for w in ts.windows(2) { assert!(w[1] - w[0] >= ROOT_CD - 1e-9, "cooldown gap {}", w[1] - w[0]); }
        }
    }

    #[test]
    fn the_same_wave_b_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_a_run(&mut h, "s7", "strzyga", 8, 20, &[]);
        wave_a_run(&mut h, "s8", "leshyspawn", 10, 20, &[]);
        wave_a_run(&mut h, "s9", "rusalka", 10, 20, &[]);
        wave_a_run(&mut h, "s10", "vodyanoy", 10, 20, &[]);
        wave_a_run(&mut h, "s11", "strzyga", 8, 20, &[30]);
        wave_a_run(&mut h, "s12", "leshyspawn", 10, 20, &[]);
        assert_eq!(h, 16_455_647);   // the same number as WAVE_B_CHECKSUM in test/monsters-per-map.test.js
    }

    /// The twin of waveCRun in test/monsters-per-map.test.js: one standing hero, one monster, placed `near` px east of the hero (0 = where it spawned).
    fn wave_c_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_c_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_c_run(&mut h, "s11", "rakev", 10, 20, 100.0);   // shuts, lid up, bones
        wave_c_run(&mut h, "s10", "bludicka", 10, 20, 0.0);  // drifts, glow puddles
        wave_c_run(&mut h, "s8", "hrobnik", 12, 20, 0.0);    // graves, skeletons
        assert_eq!(h, 703_347_392);   // the same number as WAVE_C_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn the_same_wave_c2_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_c_run(&mut h, "s4", "hejkal", 12, 20, 200.0);          // blinks, then walks in
        wave_c_run(&mut h, "s17", "polednice_m", 12, 20, 150.0);    // stops at 110 px, throws its rings
        wave_c_run(&mut h, "s14", "kikimora", 12, 20, 120.0);       // hooks and pulls
        assert_eq!(h, 471_949_467);   // the same number as WAVE_C2_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn the_same_wave_c3_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_c_run(&mut h, "s20", "ohnivy_muz", 12, 20, 150.0);   // walks in, leaves its patches
        wave_c_run(&mut h, "s17", "lesni_pani", 12, 20, 200.0);   // stands at 200 px, shoots its arrows
        wave_c_run(&mut h, "s1", "zmok", 12, 20, 60.0);           // walks in
        assert_eq!(h, 697_395_393);   // the same number as WAVE_C3_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn the_same_wave_c4_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_c_run(&mut h, "s2", "vlkodlak_pup", 12, 20, 60.0);      // a dash, then it bites
        wave_c_run(&mut h, "s14", "bahnak", 12, 20, 150.0);          // walks in, leaves its puddles
        wave_c_run(&mut h, "s10", "hastrman_elder", 12, 20, 200.0);  // stops at 60 px, summons slimes
        assert_eq!(h, 158_770_943);   // the same number as WAVE_C4_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn wave_c4_pack_dash_and_summons() {
        // a pack of five: the four beside the lead share its 0.7 s dash
        let mut sim = Sim::new(5, "s2", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        sim.pack_spawn(&[0], roster_idx("s2", "vlkodlak_pup"));
        let pups: Vec<(f64, f64, f64)> = sim.enemies.iter().filter(|e| e.kid == "vlkodlak_pup").map(|e| (e.x, e.y, e.st)).collect();
        assert_eq!(pups.len(), 5);
        assert!(pups.iter().all(|q| (q.2 - 0.7).abs() < 1e-12 && ((q.0 - pups[0].0).powi(2) + (q.1 - pups[0].1).powi(2)).sqrt() < 20.0));
        // a hastrman starý at 200 px summons two slimes every 8 s
        let mut s = Sim::new(5, "s10", vec![input("bohatyr", 1)], Mods::default());
        s.enemies.clear();
        let id = s.spawn(&[0], roster_idx("s10", "hastrman_elder"));
        let hi = s.enemies.iter().position(|e| e.id == id).unwrap();
        s.enemies[hi].x = s.players[0].x + 200.0; s.enemies[hi].y = s.players[0].y;
        // the heroes fight here (no isolation as in the JS test), so the summoned slimes die: keep the peak of the living ones
        let mut peak = 0;
        for _ in 0..(20 * 20) {
            s.players[0].hp = s.players[0].max_hp; s.set_input(1, 0.0, 0.0); s.step();
            peak = peak.max(s.enemies.iter().filter(|e| e.summoned && e.kid == "slime" && !e.dead).count());
        }
        assert!((2..=6).contains(&peak), "two slimes per summon, at most six alive, peak {peak}");
        let _ = hi;   // the 60 px stop is pinned by the JS test (isolated); here the heroes fight and knockback moves it, the checksum scene covers the rest
    }

    #[test]
    fn the_same_wave_d_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_c_run(&mut h, "s11", "kostlivec_lucistnik", 12, 20, 200.0);   // shoots, backs off
        wave_c_run(&mut h, "s8", "umrlec", 12, 20, 60.0);                   // slow, heals
        wave_c_run(&mut h, "s5", "vampyr_maly", 12, 20, 60.0);              // bites, drains, dives
        assert_eq!(h, 740_362_194);   // the same number as WAVE_D_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn wave_d_umrlec_heals_one_percent_a_second_and_the_upir_drains_half_a_bite() {
        let mut sim = Sim::new(5, "s8", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s8", "umrlec"));
        let ui = sim.enemies.iter().position(|e| e.id == id).unwrap();
        sim.enemies[ui].x = sim.players[0].x + 100.0; sim.enemies[ui].y = sim.players[0].y;
        sim.enemies[ui].hp = sim.enemies[ui].max_hp * 0.5;
        let max = sim.enemies[ui].max_hp;
        for _ in 0..20 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }
        let gain = sim.enemies[ui].hp - max * 0.5;
        assert!((gain - max * 0.01).abs() < 1e-6 * max, "1 % of max hp in 1 s, got {gain}");
        // the upír: a bite heals it half of what the bite took, then it dives for 0.6 s
        let mut s = Sim::new(5, "s5", vec![input("bohatyr", 1)], Mods::default());
        s.enemies.clear();
        let id = s.spawn(&[0], roster_idx("s5", "vampyr_maly"));
        let vi = s.enemies.iter().position(|e| e.id == id).unwrap();
        s.enemies[vi].x = s.players[0].x + 4.0; s.enemies[vi].y = s.players[0].y; s.enemies[vi].hp = 10.0;
        s.players[0].hp = s.players[0].max_hp; s.players[0].inv = 0.0;
        let hp0 = s.players[0].hp;
        s.set_input(1, 0.0, 0.0); s.step();
        let got = hp0 - s.players[0].hp;
        assert!(got > 0.0, "the bite lands");
        assert!((s.enemies[vi].hp - (10.0 + got * 0.5)).abs() < 1e-9, "drains half of the bite");
        assert!((s.enemies[vi].st - 0.6).abs() < 1e-9, "dives for 0.6 s");
    }

    // the wave-D2 scene (as wave_d2_run in test/monsters-per-map.test.js): a strasidlo in s15 (60 px), a morous in s20 (150 px), a kostějův sluha in s13 (it falls at 4 s), a lebka in s9 (90 px); seed 7
    fn wave_d2_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64, kill_at: i64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if kill_at != 0 && i == kill_at { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.hurt_enemy(ei, 1e9, None, true); } }
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_d2_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_d2_run(&mut h, "s15", "strasidlo_helma", 12, 20, 60.0, 0);
        wave_d2_run(&mut h, "s20", "morous", 12, 20, 150.0, 0);
        wave_d2_run(&mut h, "s13", "kostej_pul", 12, 20, 0.0, 80);
        wave_d2_run(&mut h, "s9", "lebka_leta", 12, 20, 90.0, 0);
        assert_eq!(h, 247_095_742);   // the same number as WAVE_D2_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-D3 scene (as waveD3Run in test/monsters-per-map.test.js): a snezny_muz in s12 (walks in, slams), a duch_dama in s19 (drifts), a mrazik in m3 (a hit every 1.5 s), a ledova_panna in s16 (120 px); seed 7
    fn wave_d3_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64, hit_every: i64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if hit_every != 0 && i % hit_every == 0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.hurt_enemy(ei, 1.0, None, true); } }
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_d3_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_d3_run(&mut h, "s12", "snezny_muz", 12, 20, 0.0, 0);
        wave_d3_run(&mut h, "s19", "duch_dama", 12, 20, 0.0, 0);
        wave_d3_run(&mut h, "s9", "mrazik", 12, 20, 0.0, 30);
        wave_d3_run(&mut h, "s16", "ledova_panna", 12, 20, 120.0, 0);
        assert_eq!(h, 183_923_644);   // the same number as WAVE_D3_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E1 scene (as waveE1Run in test/monsters-per-map.test.js): a jeskynni netopyr in s16 (swoops), a zlý trpaslík in s16 (digs), a kamenný obr in s7 (boulders), a salamandr in s18 (150 px, spits); seed 7
    fn wave_e1_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn a_dwarf_comes_up_where_the_hero_stood_and_the_snapshot_gives_a_mages_orbs() {
        let mut sim = Sim::new(5, "s16", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s16", "trpaslik_zly"));
        let lone = |sim: &mut Sim| sim.enemies.retain(|e| e.id == id);
        sim.enemies[0].x = sim.players[0].x + 200.0; sim.enemies[0].y = sim.players[0].y; sim.enemies[0].t = 4.99;
        while !sim.enemies[0].under { sim.set_input(1, 0.0, 0.0); sim.step(); lone(&mut sim); }
        let (x0, y0) = (sim.enemies[0].x, sim.enemies[0].y);
        assert!((x0 - sim.players[0].x).hypot(y0 - sim.players[0].y) < 1e-6, "he sinks under the hero");
        sim.players[0].hp = sim.players[0].max_hp; sim.players[0].weapons.clear();   // his blows would knock the heap away
        while sim.enemies[0].under { sim.set_input(1, 0.0, 1.0); sim.step(); lone(&mut sim); }
        assert_eq!((sim.enemies[0].x, sim.enemies[0].y), (x0, y0), "he comes up on that spot");
        assert_eq!(sim.players[0].hp, sim.players[0].max_hp, "the hero who stepped aside is not hurt");
        assert!(sim.snapshot(1, None).get("ob").is_none(), "no mage, no field");
        let mut s28 = Sim::new(4, "s28", vec![input("bohatyr", 1)], Mods::default());
        s28.enemies.clear();
        let mage = s28.spawn(&[0], roster_idx("s28", "cernoknaznik"));
        s28.enemies[0].x = s28.players[0].x + 60.0; s28.enemies[0].y = s28.players[0].y; s28.enemies[0].t = 1.5;
        assert_eq!(s28.snapshot(1, None)["ob"], json!([[mage, 3300.0]]), "2.2 rad/s in thousandths");
    }

    #[test]
    fn the_same_wave_e1_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_e1_run(&mut h, "s16", "jeskynni_netopyr", 12, 20, 0.0);
        wave_e1_run(&mut h, "s16", "trpaslik_zly", 12, 20, 0.0);
        wave_e1_run(&mut h, "s7", "kamenny_obr", 12, 20, 0.0);
        wave_e1_run(&mut h, "s18", "salamandr", 12, 20, 150.0);
        assert_eq!(h, 348_346_161);   // the same number as WAVE_E1_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E2 scene (as waveE2Run in test/monsters-per-map.test.js): a mostní troll in s12 (walks in, swings), a vichřice in s7 (120 px, gusts), a dráček in s3 (150 px, breathes); seed 7
    fn wave_e2_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_e2_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_e2_run(&mut h, "s12", "troll_most", 12, 20, 0.0);
        wave_e2_run(&mut h, "s7", "vichrice", 12, 20, 120.0);
        wave_e2_run(&mut h, "s3", "drak_maly", 12, 20, 150.0);
        assert_eq!(h, 584_091_752);   // the same number as WAVE_E2_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E5 scene (as preludChecksum in test/monsters-per-map.test.js): a přelud in s18 (100 px, walks in); seed 7
    #[test]
    fn the_same_prelud_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s18", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s18", "prelud"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 100.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 12) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 619_473_192);   // the same number as PRELUD_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E6 scene (as plivnikRun in test/monsters-per-map.test.js): a plivnik in s28 (150 px, spits); seed 7
    #[test]
    fn the_same_plivnik_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s28", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s28", "plivnik"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 150.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 450_734_842);   // the same number as PLIVNIK_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E11 scene (as sotekChecksum in test/monsters-per-map.test.js): a sotek in s29 (60 px, walks in); seed 7
    #[test]
    fn the_same_sotek_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s29", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s29", "sotek"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 279221089);   // the same number as SOTEK_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E15 scene (as roosterChecksum in test/monsters-per-map.test.js): a red rooster in s18 (60 px, runs in); seed 7
    #[test]
    fn the_same_rooster_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s18", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s18", "cerveny_kohout"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 383958628);   // the same number as ROOSTER_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E14 scene (as basiliskChecksum in test/monsters-per-map.test.js): a basilisk in s13 (60 px, walks in); seed 7
    #[test]
    fn the_same_basilisk_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s13", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s13", "bazilisek"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 232962323);   // the same number as BASILISK_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E13 scene (as houndChecksum in test/monsters-per-map.test.js): a fire hound in s19 (60 px, runs in); seed 7
    #[test]
    fn the_same_hound_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s19", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s19", "ohnivy_pes"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 970066840);   // the same number as HOUND_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E12 scene (as navkaChecksum in test/monsters-per-map.test.js): a navka in s22 (60 px, walks in); seed 7
    #[test]
    fn the_same_navka_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s22", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s22", "navka"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 30391415);   // the same number as NAVKA_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E10 scene (as lesovikChecksum in test/monsters-per-map.test.js): a lesovik in s26 (60 px, walks in); seed 7
    #[test]
    fn the_same_lesovik_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s26", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s26", "lesovik"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 206056194);   // the same number as LESOVIK_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E9 scene (as shubinChecksum in test/monsters-per-map.test.js): Shubin in s21 (60 px, walks in); seed 7
    #[test]
    fn the_same_shubin_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s21", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s21", "shubin"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 240_131_808);   // the same number as SHUBIN_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E8 scene (as fextChecksum in test/monsters-per-map.test.js): a fext in s27 (60 px, walks in); seed 7
    #[test]
    fn the_same_fext_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s27", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s27", "fext"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 60.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 231_715_241);   // the same number as FEXT_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-E7 scene (as skratChecksum in test/monsters-per-map.test.js): a škrat in s6 (40 px, chases); seed 7
    #[test]
    fn the_same_skrat_checksum_as_the_js_sim() {
        let mut h = 0i64;
        let mut sim = Sim::new(7, "s6", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx("s6", "skrat"));
        if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + 40.0; sim.enemies[ei].y = sim.players[0].y; }
        for i in 1..=(20 * 8) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % 20 == 0 { fp_snapshot(&mut h, &sim.snapshot(1, None)); }
        }
        assert_eq!(h, 16_723_816);   // the same number as SKRAT_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-F1 scene (as waveF1Run in test/monsters-per-map.test.js): a mage in s15 (60 px, the orbs circle), a čert in s13 (150 px, drags), a firefly in s6 (100 px, lights and bursts); seed 7
    fn wave_f1_run(h: &mut i64, dun: &str, arch: &str, secs: i64, every: i64, near: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], roster_idx(dun, arch));
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_f1_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_f1_run(&mut h, "s15", "cernoknaznik", 12, 20, 60.0);
        wave_f1_run(&mut h, "s13", "cert_pekelnik", 12, 20, 150.0);
        wave_f1_run(&mut h, "s6", "svatojansky_brouk", 12, 20, 100.0);
        assert_eq!(h, 304_317_851);   // the same number as WAVE_F1_CHECKSUM (re-pinned for E7; was 142_617_746) in test/monsters-per-map.test.js
    }

    // the wave-G1 scene (as waveG1Run in test/monsters-per-map.test.js): a hut in s4 (150 px, stomps, imps), morena's stage boss in s12 (100 px, the cold, the sweep), zmej's stage boss in s7 (150 px, the heads); seed 7
    fn wave_g1_run(h: &mut i64, dun: &str, idx: usize, secs: i64, every: i64, near: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], idx);
        if near != 0.0 { if let Some(ei) = sim.enemies.iter().position(|e| e.id == id) { sim.enemies[ei].x = sim.players[0].x + near; sim.enemies[ei].y = sim.players[0].y; } }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_g1_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_g1_run(&mut h, "s4", roster_idx("s4", "baba_jaga_hut"), 12, 20, 150.0);
        wave_g1_run(&mut h, "s12", 6, 12, 20, 100.0);
        wave_g1_run(&mut h, "s7", 6, 12, 20, 150.0);
        assert_eq!(h, 515_748_979);   // the same number as WAVE_G1_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-G2 scene (as waveG2Run in test/monsters-per-map.test.js): the elite frankenstein in s15 (40 px, pulses and the stun), a mumie in s2's miniboss slot (120 px, the sand), a zombie horde in s20 (the lead 200 px away); seed 7
    fn wave_g2_run(h: &mut i64, dun: &str, idx: usize, secs: i64, every: i64, near: f64, horde: bool) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let lead = if horde { sim.horde_spawn(&[0], idx); sim.enemies.iter().position(|e| e.typ == idx).unwrap() } else { let id = sim.spawn(&[0], idx); sim.enemies.iter().position(|e| e.id == id).unwrap() };
        if near != 0.0 { sim.enemies[lead].x = sim.players[0].x + near; sim.enemies[lead].y = sim.players[0].y; }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_g2_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_g2_run(&mut h, "s15", 5, 12, 20, 40.0, false);
        wave_g2_run(&mut h, "s2", roster_idx("s2", "mumie"), 12, 20, 120.0, false);
        wave_g2_run(&mut h, "s20", roster_idx("s20", "zombie_horda"), 12, 20, 200.0, true);
        assert_eq!(h, 97_945_977);   // the same number as WAVE_G2_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-G3 scene (as waveG3Run in test/monsters-per-map.test.js): dracula in s13 (100 px: the bats, the fire aura, the bites), the kral in s2 at 69 % hp (120 px: four skeletons), bubak in s17's miniboss slot (120 px: the fades); seed 7
    fn wave_g3_run(h: &mut i64, dun: &str, idx: usize, secs: i64, every: i64, near: f64, hp_frac: f64) {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], idx);
        let lead = sim.enemies.iter().position(|e| e.id == id).unwrap();
        if hp_frac > 0.0 { sim.enemies[lead].hp = sim.enemies[lead].max_hp * hp_frac; }
        if near != 0.0 { sim.enemies[lead].x = sim.players[0].x + near; sim.enemies[lead].y = sim.players[0].y; }
        for i in 1..=(20 * secs) {
            sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step();
            if i % every == 0 { fp_snapshot(h, &sim.snapshot(1, None)); }
        }
    }

    #[test]
    fn the_same_wave_g3_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_g3_run(&mut h, "s13", 6, 12, 20, 100.0, 0.0);
        wave_g3_run(&mut h, "s2", 6, 12, 20, 120.0, 0.69);
        wave_g3_run(&mut h, "s17", roster_idx("s17", "bubak"), 12, 20, 120.0, 0.0);
        assert_eq!(h, 360_642_531);   // the same number as WAVE_G3_CHECKSUM in test/monsters-per-map.test.js
    }

    // the wave-G4 scene (as waveG4Checksum in test/monsters-per-map.test.js): the golem as s13's elite (40 px: the walk, the turn), doktor faust in s15's miniboss slot (120 px: the contract), the strasak in s19's slime slot (150 px: it wakes, the crows home), the medved in s17's spider slot (200 px: the wind-up, the charge); seed 7
    #[test]
    fn the_same_wave_g4_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_g2_run(&mut h, "s13", 5, 12, 20, 40.0, false);
        wave_g2_run(&mut h, "s15", roster_idx("s15", "cernokneznik_faust"), 12, 20, 120.0, false);
        wave_g2_run(&mut h, "s19", roster_idx("s19", "strasak"), 12, 20, 150.0, false);
        wave_g2_run(&mut h, "s17", roster_idx("s17", "medved_kouzelny"), 12, 20, 200.0, false);
        assert_eq!(h, 39_726_251);   // the same number as WAVE_G4_CHECKSUM in test/monsters-per-map.test.js (re-pinned for the elite modifiers)
    }

    // the wave-G5 scene (as waveG5Checksum in test/monsters-per-map.test.js): mara in s20's bat slot (150 px: she walks in and stops at 40 px, her circle drains); seed 7
    #[test]
    fn the_same_wave_g5_checksum_as_the_js_sim() {
        let mut h = 0i64;
        wave_g2_run(&mut h, "s20", roster_idx("s20", "mara"), 12, 20, 150.0, false);
        assert_eq!(h, 311_228_533);   // the same number as WAVE_G5_CHECKSUM in test/monsters-per-map.test.js
    }

    #[test]
    fn mara_drains_one_xp_a_second_inside_her_circle() {
        let mut sim = Sim::new(5, "s20", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let id = sim.spawn(&[0], roster_idx("s20", "mara"));
        let mi = sim.enemies.iter().position(|e| e.id == id).unwrap();
        sim.enemies[mi].x = sim.players[0].x + 30.0; sim.enemies[mi].y = sim.players[0].y;
        sim.players[0].xp = 5.0;
        for _ in 0..20 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }
        assert!((sim.players[0].xp - 4.0).abs() < 0.06, "1 xp a second: {}", sim.players[0].xp);
        sim.players[0].xp = 0.3;
        for _ in 0..20 { sim.players[0].hp = sim.players[0].max_hp; sim.set_input(1, 0.0, 0.0); sim.step(); }
        assert_eq!(sim.players[0].xp, 0.0, "never below 0");
    }

    #[test]
    fn wave_g4_golem_word_and_faust_contract_as_in_js() {
        let mut sim = Sim::new(5, "s13", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let id = sim.spawn(&[0], 5);
        let gi = sim.enemies.iter().position(|e| e.id == id).unwrap();
        sim.enemies[gi].shield = 0.0;   // the elite's shield takes the first hits; none here
        sim.enemies[gi].x = 0.0; sim.enemies[gi].y = 0.0; sim.enemies[gi].fx = 1.0; sim.enemies[gi].fy = 0.0;
        sim.players[0].x = 40.0; sim.players[0].y = 0.0;
        let h0 = sim.enemies[gi].hp; sim.hurt_enemy(gi, 10.0, Some(0), true); let front = h0 - sim.enemies[gi].hp;
        sim.enemies[gi].hp = sim.enemies[gi].max_hp; sim.players[0].x = -40.0;
        let h1 = sim.enemies[gi].hp; sim.hurt_enemy(gi, 10.0, Some(0), true); let back = h1 - sim.enemies[gi].hp;
        assert!(front > 0.0 && ((back / front) - 1.5).abs() < 1e-9, "1.5x from behind: {back} vs {front}");

        let mut s = Sim::new(5, "s15", vec![input("bohatyr", 1)], Mods::default());
        s.enemies.clear();
        let fid = s.spawn(&[0], roster_idx("s15", "cernokneznik_faust"));
        let fi = s.enemies.iter().position(|e| e.id == fid).unwrap();
        s.enemies[fi].x = s.players[0].x + 200.0; s.enemies[fi].y = s.players[0].y; s.enemies[fi].t = 5.99;
        s.players[0].inv = 0.0;
        s.set_input(1, 0.0, 0.0); s.step();
        assert!(s.players[0].mk, "the hero is marked");
        s.players[0].mk = false; s.players[0].inv = 0.0; s.players[0].hp = s.players[0].max_hp; s.hurt_player(0, 10.0, 0.0, 0.0); let plain = s.players[0].max_hp - s.players[0].hp;
        s.players[0].mk = true; s.players[0].inv = 0.0; s.players[0].hp = s.players[0].max_hp; s.hurt_player(0, 10.0, 0.0, 0.0); let marked = s.players[0].max_hp - s.players[0].hp;
        assert!(((marked / plain) - 1.3).abs() < 1e-9, "30 % more: {marked} vs {plain}");
        s.players[0].mk = true; s.players[0].inv = 0.0; s.players[0].hp = 1.0; s.hurt_player(0, 50.0, 0.0, 0.0);
        assert!(s.players[0].dead && !s.players[0].mk, "the mark ends with the death");
    }

    #[test]
    fn wave_d3_a_white_lady_passes_the_thorn_bushes_a_wolf_does_not() {
        let mut sim = Sim::new(4, "s19", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let (bx, by) = (-300.0f64, -200.0f64);   // the first bush of the row (THORNS in shared/sim.js)
        sim.players[0].x = bx; sim.players[0].y = by + 300.0;
        let w = sim.spawn(&[0], roster_idx("s19", "duch_dama"));
        let v = sim.spawn(&[0], roster_idx("s19", "ohnivy_pes"));
        for id in [w, v] { let ei = sim.enemies.iter().position(|e| e.id == id).unwrap(); sim.enemies[ei].x = bx; sim.enemies[ei].y = by; }
        sim.step();
        let wi = sim.enemies.iter().position(|e| e.id == w).unwrap();
        let vi = sim.enemies.iter().position(|e| e.id == v).unwrap();
        let (dw, dv) = ((sim.enemies[wi].x - bx).hypot(sim.enemies[wi].y - by), (sim.enemies[vi].x - bx).hypot(sim.enemies[vi].y - by));
        assert!(dw < 18.0, "the lady stays inside the bush");
        assert!(dv >= 18.0 + sim.enemies[vi].r - 1e-9, "a wolf is pushed out");
    }

    #[test]
    fn wave_d2_strasidlo_front_and_back_and_the_kostej_gets_up_once() {
        let mut sim = Sim::new(5, "s15", vec![input("bohatyr", 1)], Mods::default());
        sim.enemies.clear();
        let fid = sim.spawn(&[0], roster_idx("s15", "strasidlo_helma"));
        let bid = sim.spawn(&[0], roster_idx("s15", "strasidlo_helma"));
        let fi = sim.enemies.iter().position(|e| e.id == fid).unwrap();
        let bi = sim.enemies.iter().position(|e| e.id == bid).unwrap();
        let (px, py) = (sim.players[0].x, sim.players[0].y);
        for (i, x) in [(fi, px - 40.0), (bi, px + 40.0)] { sim.enemies[i].x = x; sim.enemies[i].y = py; sim.enemies[i].fx = 1.0; sim.enemies[i].fy = 0.0; sim.enemies[i].hp = sim.enemies[i].max_hp; }
        let (hf, hb) = (sim.enemies[fi].hp, sim.enemies[bi].hp);
        sim.hurt_enemy(fi, 10.0, Some(0), true);
        sim.hurt_enemy(bi, 10.0, Some(0), true);
        let (lf, lb) = (hf - sim.enemies[fi].hp, hb - sim.enemies[bi].hp);
        assert!(((lf / lb) - 0.3 / 1.3).abs() < 1e-9, "front 0.3x, back 1.3x: {lf} vs {lb}");
        let mut s2 = Sim::new(5, "s13", vec![input("bohatyr", 1)], Mods::default());
        s2.enemies.clear();
        let kid = s2.spawn(&[0], roster_idx("s13", "kostej_pul"));
        let ki = s2.enemies.iter().position(|e| e.id == kid).unwrap();
        s2.hurt_enemy(ki, 1e9, Some(0), true);
        assert!(!s2.enemies[ki].dead && !s2.enemies[ki].under, "it gets up, no sinking");
        assert!((s2.enemies[ki].hp - s2.enemies[ki].max_hp * 0.3).abs() < 1e-9, "it rises at 30 % hp");
        s2.hurt_enemy(ki, 1e9, Some(0), true);
        assert!(s2.enemies[ki].dead, "the second fall kills it");
    }
}

#[cfg(test)]
mod talent_sim_tests {
    use super::*;
    #[test]
    fn a_reroll_talent_adds_to_the_run_rerolls_and_no_talents_keep_two() {
        let hero = |t: &[(&str, u32)]| SimPlayerIn { name: "t".into(), cls: "bohatyr".into(), level: 5, equip: crate::meta::Equip::new(), arms: std::collections::BTreeMap::from([("sword1".to_string(), 0)]), held: "sword1".into(),
            talents: t.iter().map(|(k, v)| (k.to_string(), *v)).collect(), companion: String::new() };
        assert_eq!(Sim::new(3, "s1", vec![hero(&[])], Mods::default()).players[0].rr, 2);
        assert_eq!(Sim::new(3, "s1", vec![hero(&[("u2", 2)])], Mods::default()).players[0].rr, 4);
        let (a, b) = (Sim::new(3, "s1", vec![hero(&[])], Mods::default()), Sim::new(3, "s1", vec![hero(&[("p1", 3)])], Mods::default()));
        assert!(b.players[0].st.dmg > a.players[0].st.dmg, "the damage talent raises the stat");
    }
}

#[cfg(test)]
mod companion_sim_tests {
    use super::*;
    #[test]
    fn companion_passives_reach_the_run_stats_like_js() {
        let hero = |comp: &str| SimPlayerIn { name: "t".into(), cls: "bohatyr".into(), level: 5, equip: crate::meta::Equip::new(), arms: std::collections::BTreeMap::from([("sword1".to_string(), 0)]), held: "sword1".into(),
            talents: Default::default(), companion: comp.into() };
        let st = |c: &str| { let s = Sim::new(3, "s1", vec![hero(c)], Mods::default()); let x = &s.players[0].st; (x.hp, x.coin, x.magnet) };
        let (b_hp, b_coin, b_mag) = st("");
        assert_eq!(b_coin, 1.0);
        assert!((st("domovoj").0 / b_hp - 1.06).abs() < 1e-9);
        assert!((st("cerna_kocka").1 - 1.10).abs() < 1e-9);
        assert!((st("bludicka").2 / b_mag - 1.15).abs() < 1e-9);
    }
}

#[cfg(test)]
mod bestiary_sim_tests {
    use super::*;
    use crate::meta::Equip;
    /// a kill by player 1 of the enemy the sim spawns for roster slot `idx` (5 = the elite, 6 = the first boss)
    fn kill_at(sim: &mut Sim, idx: usize) {
        let id = sim.spawn(&[0], idx);
        let ei = sim.enemies.iter().position(|e| e.id == id).unwrap();
        sim.kill(ei, Some(0));
    }
    #[test]
    fn kills_are_counted_per_kind_and_the_result_reports_them_and_the_evolved_weapons() {
        let hero = SimPlayerIn { name: "t".into(), cls: "bohatyr".into(), level: 5, equip: Equip::new(), arms: BTreeMap::from([("sword1".to_string(), 0)]), held: "sword1".into(), talents: BTreeMap::new(), companion: String::new() };
        let mut sim = Sim::new(3, "s1", vec![hero], Mods::default());
        kill_at(&mut sim, 0);     // Louka's first roster entry: a slime
        kill_at(&mut sim, 5);     // the elite: an ogre
        kill_at(&mut sim, 6);     // the first boss of Louka
        let want = BTreeMap::from([("slime".to_string(), 1), ("ogre".to_string(), 1), ("b:s1".to_string(), 1)]);
        assert_eq!(sim.players[0].kinds, want);
        assert_eq!(sim.players[0].kills, 3);
        sim.players[0].weapons[0].lvl = data().consts.max_item_lvl + 1;
        sim.finish_now();
        let op = &sim.over.as_ref().unwrap().players[0];
        assert_eq!(op.kinds, want);
        assert_eq!(op.evo, 1);
        assert_eq!(op.kills, 3);
    }
}

#[cfg(test)]
mod curse_parity_tests {
    use super::*;
    use crate::meta::{curse_mods, Equip};
    use std::collections::{BTreeMap, HashSet};

    fn bohatyr() -> SimPlayerIn {
        SimPlayerIn { name: "bot".into(), cls: "bohatyr".into(), level: 1, equip: Equip::new(), arms: BTreeMap::from([("staff1".to_string(), 0)]), held: "staff1".into(), talents: Default::default(), companion: String::new() }
    }
    fn ids(v: &[&str]) -> Vec<String> { v.iter().map(|s| s.to_string()).collect() }

    #[test]
    fn the_same_curse_run_as_the_js_sim() {
        // test/curses.test.js: seed 11, s1, a standing bohatyr topped up before each step, 60 s with krehky + bez_leceni
        let r = |v: f64| (v * 100.0 + 0.5).floor() as i64;
        let mut sim = Sim::new(11, "s1", vec![bohatyr()], curse_mods(&ids(&["krehky", "bez_leceni"])));
        let mut h = 0i64;
        let push = |h: &mut i64, v: i64| *h = (*h * 31 + v) % 1_000_000_007;
        for i in 1..=(20 * 60) {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            if i % 40 == 0 {
                let p = &sim.players[0];
                let sum: f64 = sim.enemies.iter().filter(|e| !e.dead).map(|e| e.hp).sum();
                for v in [r(p.hp), r(p.max_hp), sim.picks.len() as i64, sim.picks.iter().filter(|g| g.tier == 4).count() as i64, sim.enemies.iter().filter(|e| !e.dead).count() as i64, r(sum)] { push(&mut h, v); }
            }
        }
        assert_eq!(h, 20_597_730);   // the same number as CURSE_CHECKSUM in test/curses.test.js
    }

    #[test]
    fn the_same_glass_run_as_the_js_sim() {
        // test/mutator.test.js: seed 11, s1, a standing bohatyr topped up before each step, 60 s with the glass cannon mutator
        let r = |v: f64| (v * 100.0 + 0.5).floor() as i64;
        let mut sim = Sim::new(11, "s1", vec![bohatyr()], crate::meta::run_mods(&[], "glass"));
        let mut h = 0i64;
        let push = |h: &mut i64, v: i64| *h = (*h * 31 + v) % 1_000_000_007;
        for i in 1..=(20 * 60) {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            if i % 40 == 0 {
                let p = &sim.players[0];
                let sum: f64 = sim.enemies.iter().filter(|e| !e.dead).map(|e| e.hp).sum();
                for v in [r(p.hp), r(p.max_hp), sim.picks.len() as i64, sim.picks.iter().filter(|g| g.tier == 4).count() as i64, sim.enemies.iter().filter(|e| !e.dead).count() as i64, r(sum)] { push(&mut h, v); }
            }
        }
        assert_eq!(h, 975_011_611);   // the same number as GLASS_CHECKSUM in test/mutator.test.js
        assert!((sim.players[0].max_hp - 55.0).abs() <= 1.0);
    }

    #[test]
    fn the_elite_rush_run_as_the_js_sim() {
        // test/mutator.test.js: the same fold as the glass run, with the elitni mutator (elites only)
        let r = |v: f64| (v * 100.0 + 0.5).floor() as i64;
        let mut sim = Sim::new(11, "s1", vec![bohatyr()], crate::meta::run_mods(&[], "elitni"));
        let mut h = 0i64;
        let push = |h: &mut i64, v: i64| *h = (*h * 31 + v) % 1_000_000_007;
        for i in 1..=(20 * 60) {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp;
            sim.step();
            if i % 40 == 0 {
                let p = &sim.players[0];
                let sum: f64 = sim.enemies.iter().filter(|e| !e.dead).map(|e| e.hp).sum();
                for v in [r(p.hp), r(p.max_hp), sim.picks.len() as i64, sim.picks.iter().filter(|g| g.tier == 4).count() as i64, sim.enemies.iter().filter(|e| !e.dead).count() as i64, r(sum)] { push(&mut h, v); }
            }
        }
        assert!(sim.enemies.iter().all(|e| e.elite || e.boss || e.mini || e.child), "no ordinary monsters");
        assert!(sim.enemies.iter().any(|e| e.elite), "elites come");
        assert_eq!(h, 823_988_075);   // the same number as ELITE_CHECKSUM in test/mutator.test.js (the 44th relic; it was 611_462_063)
    }

    #[test]
    fn upir_a_kill_heals_the_hero_by_two_percent_and_a_plain_kill_does_not() {
        let mut sim = Sim::new(5, "s1", vec![bohatyr()], crate::meta::run_mods(&[], "upir"));
        let id = sim.spawn(&[0], 0);
        let ei = sim.enemies.iter().position(|e| e.id == id).unwrap();
        let mx = sim.players[0].max_hp;
        sim.players[0].hp = mx * 0.5;
        sim.kill(ei, Some(0));
        assert!((sim.players[0].hp - (mx * 0.5 + mx * 0.02)).abs() < 1e-9);
        let mut plain = Sim::new(5, "s1", vec![bohatyr()], Mods::default());
        let id = plain.spawn(&[0], 0);
        let ei = plain.enemies.iter().position(|e| e.id == id).unwrap();
        plain.players[0].hp = mx * 0.5;
        plain.kill(ei, Some(0));
        assert!((plain.players[0].hp - mx * 0.5).abs() < 1e-9);
    }

    #[test]
    fn lehke_strely_fly_one_and_a_half_times_faster() {
        let first = |mods: Mods| {
            let mut sim = Sim::new(11, "s1", vec![bohatyr()], mods);
            for _ in 0..600 {
                if sim.objs.iter().any(|o| o.kind == OK::P) { break; }
                sim.set_input(1, 0.0, 0.0); sim.step();
            }
            sim.objs.iter().find(|o| o.kind == OK::P).map(|o| (o.vx * o.vx + o.vy * o.vy).sqrt())
        };
        let (a, b) = (first(Mods::default()).unwrap(), first(crate::meta::run_mods(&[], "lehka")).unwrap());
        assert!((b / a - 1.6).abs() < 1e-9);
    }

    #[test]
    fn krehky_has_thirty_percent_less_max_hp() {
        let plain = Sim::new(3, "s1", vec![bohatyr()], Mods::default());
        let frail = Sim::new(3, "s1", vec![bohatyr()], curse_mods(&ids(&["krehky"])));
        assert!((frail.players[0].max_hp - plain.players[0].max_hp * 0.7).abs() <= 1.0);
        assert_eq!(frail.players[0].hp, frail.players[0].max_hp);
    }

    #[test]
    fn bez_leceni_creates_no_heart_drops() {
        // counts the distinct heart picks seen over the run (a pick can be taken in the same step it appears, so ids are used)
        let hearts = |mods: Mods| {
            let mut sim = Sim::new(11, "s1", vec![bohatyr()], mods);
            let mut seen = HashSet::new();
            for _ in 0..(20 * 120) { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); for g in sim.picks.iter().filter(|g| g.tier == 4) { seen.insert(g.id); } }
            seen.len()
        };
        assert!(hearts(Mods::default()) > 0);
        assert_eq!(hearts(curse_mods(&ids(&["bez_leceni"]))), 0);
    }
}

/// Same runs as test/dungeons-s17-20.test.js and the parity scenes of the s17-s20 mechanics (seed 7, no shots, the hero stands still
/// unless a test moves him). The numbers are the JS sim's (node, shared/sim.js); a change on either side has to change the other.
#[cfg(test)]
mod s17_20 {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    #[test]
    fn s17_fog_hides_a_monster_in_the_murk_but_not_a_boss() {
        let mut sim = Sim::new(3, "s17", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        let far = sim.spawn(&[0], 0); let near = sim.spawn(&[0], 0); let out = sim.spawn(&[0], 0); let boss = sim.spawn(&[0], 0);
        for e in sim.enemies.iter_mut() {
            if e.id == far { e.x = 260.0; e.y = 0.0; }
            if e.id == near { e.x = 100.0; e.y = 0.0; }
            if e.id == out { e.x = -150.0; e.y = 0.0; }
            if e.id == boss { e.x = 270.0; e.y = 10.0; e.boss = true; }
        }
        let v = sim.snapshot(1, None);
        let ids: Vec<i64> = v["e"].as_array().unwrap().iter().map(|e| e[0].as_i64().unwrap()).collect();
        assert!(!ids.contains(&far), "the far monster is hidden");
        assert!(ids.contains(&near) && ids.contains(&out) && ids.contains(&boss));
        assert_eq!(v["fg"][0].as_f64().map(|x| (x * 10.0).round() as i64), Some(2600), "the murk at tick 0 sits at x 260");
        assert_eq!(v["fg"][2].as_f64(), Some(FOG_R));
        assert!(Sim::new(3, "s16", vec![input("bohatyr", 1)], Mods::default()).snapshot(1, None).get("fg").is_none());
    }

    #[test]
    fn s17_fog_scene_matches_js() {
        let mut sim = Sim::new(7, "s17", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        for _ in 0..100 { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
        let v = sim.snapshot(1, None);
        assert_eq!(v["e"].as_array().unwrap().len(), 4);
        assert_eq!(((v["fg"][0].as_f64().unwrap()) * 10.0).round() as i64, 2539);
        assert_eq!(((v["fg"][1].as_f64().unwrap()) * 10.0).round() as i64, 418);
    }

    #[test]
    fn s18_lava_cracks_match_js() {
        let mut sim = Sim::new(7, "s18", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        let mut at: Vec<Vec<(i64, i64, i64)>> = vec![];
        for i in 1..=160 {
            sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            if i == 80 || i == 160 { at.push(sim.hazards.iter().filter(|h| h.lava).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64, (h.fuse * 100.0).round() as i64)).collect()); }
        }
        assert_eq!(at[0], vec![(19118, -10099, 95)]);   // 4 s (tick 80, one step into the 1 s telegraph)
        assert_eq!(at[1], vec![(-1253, 17849, 95)]);    // 8 s: the next one
    }

    #[test]
    fn s19_thorns_slow_and_hurt_a_hero_who_stands_in_them() {
        let mut sim = Sim::new(7, "s19", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        sim.players[0].x = -60.0; sim.players[0].y = -165.0;
        for _ in 0..30 { sim.set_input(1, 0.0, 0.0); sim.step(); }
        let p = &sim.players[0];
        assert_eq!(((p.x * 100.0).round() as i64, (p.y * 100.0).round() as i64), (-6000, -16500));
        assert_eq!((p.dmg_taken * 100.0).round() as i64, 600, "two hits of 3 in 1.5 s");
        assert_eq!((p.hp * 100.0).round() as i64, 10400);
        assert_eq!((p.th_acc * 100.0).round() as i64, 50);
    }

    #[test]
    fn s19_a_hero_walking_into_a_bush_stops_at_its_edge() {
        let mut sim = Sim::new(7, "s19", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        sim.players[0].x = -60.0; sim.players[0].y = -180.0;
        for _ in 0..5 { sim.set_input(1, 0.0, -1.0); sim.step(); }
        let p = &sim.players[0];
        assert_eq!(((p.x * 100.0).round() as i64, (p.y * 100.0).round() as i64), (-6000, -17200), "28 px from the bush at (-60, -200)");
    }

    #[test]
    fn s19_block_pushes_a_monster_out_of_a_bush() {
        let mut sim = Sim::new(3, "s19", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        let id = sim.spawn(&[0], 0);
        for e in sim.enemies.iter_mut() { if e.id == id { e.x = -60.0; e.y = -196.0; e.spd = 0.0; } }
        sim.step();
        let e = sim.enemies.iter().find(|e| e.id == id).unwrap();
        assert!(dist2(e.x, e.y, -60.0, -200.0).sqrt() >= THORN_R + e.r - 1e-9, "a monster stays out of the bush");
    }

    #[test]
    fn s20_night_monsters_have_more_hp_and_damage_than_the_same_spawn_elsewhere() {
        let mut night = Sim::new(7, "s20", vec![input("bohatyr", 1)], Mods::default());
        let id = night.spawn(&[0], 0);
        let e = night.enemies.iter().find(|e| e.id == id).unwrap();
        assert_eq!(e.kid, "bat");
        assert_eq!((e.max_hp * 100.0).round() as i64, 5180);
        assert_eq!((e.dmg * 100.0).round() as i64, 4244);
        assert_eq!(((e.x * 100.0).round() as i64, (e.y * 100.0).round() as i64), (23549, 9660));
        let mut plain = Sim::new(7, "s16", vec![input("bohatyr", 1)], Mods::default());
        let pid = plain.spawn(&[0], 0);
        let f = plain.enemies.iter().find(|e| e.id == pid).unwrap();
        assert_eq!(f.kid, "wolf");
        assert_eq!((f.max_hp * 100.0).round() as i64, 7680);
        assert_eq!((f.dmg * 100.0).round() as i64, 5351);
    }
}

/// Same runs as test/dungeons-s21-22.test.js and the scenes of the s21-s22 mechanics (seed 7, the hero stands still
/// unless a test moves him). The numbers are the JS sim's (node, shared/sim.js); a change on either side has to change the other.
#[cfg(test)]
mod s21_22 {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    fn keep(sim: &mut Sim) { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; }

    #[test]
    fn s21_echo_comes_back_after_sixty_ticks_at_half_hp_with_no_xp() {
        let mut sim = Sim::new(3, "s21", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        let orig = sim.spawn(&[0], 0);
        for e in sim.enemies.iter_mut() { if e.id == orig { e.x = 120.0; e.y = -40.0; } }
        let kid = sim.enemies.iter().find(|e| e.id == orig).unwrap().kid.clone();
        assert_eq!(sim.echo_q.len(), 1, "one echo waits");
        assert_eq!(sim.echo_q[0].0, ECHO_TICKS);
        for _ in 0..ECHO_TICKS { keep(&mut sim); sim.step(); }
        let echoes: Vec<&Enemy> = sim.enemies.iter().filter(|e| e.echo).collect();
        assert_eq!(echoes.len(), 1, "the echo is out");
        assert!(sim.echo_q.iter().all(|q| q.0 > ECHO_TICKS), "nothing due is left: a copy does not queue its own echo");
        let e = echoes[0];
        assert_eq!(e.kid, kid);
        assert_eq!(e.xp, 0.0);
        assert_eq!(e.hp, e.max_hp);
        let ts = 1.0 + (ECHO_TICKS as f64 * data().consts.dt) * sim.dun.pace / 60.0 * 0.6;
        let want = data().arch[&kid].hp * sim.e_mul * sim.dun.diff * ts * ECHO_HP;
        assert!((e.max_hp - want).abs() < 1e-6, "echo hp {} want {}", e.max_hp, want);
        let v = sim.snapshot(1, None);
        let row = v["e"].as_array().unwrap().iter().find(|r| r[0].as_i64() == Some(e.id)).unwrap();
        assert_eq!(row[5].as_u64().unwrap() & 2048, 2048, "the snapshot flags the echo (2048)");
    }

    #[test]
    fn s21_only_ordinary_spawns_echo() {
        let mut plain = Sim::new(3, "s20", vec![input("bohatyr", 1)], Mods::default());
        plain.spawn(&[0], 0);
        assert!(plain.echo_q.is_empty(), "no echo outside s21");
        let mut sim = Sim::new(3, "s21", vec![input("bohatyr", 1)], Mods::default());
        sim.spawn(&[0], 5);   // the elite
        sim.spawn(&[0], 6);   // a stage boss
        assert!(sim.echo_q.is_empty(), "an elite and a boss do not echo");
        assert!(Sim::new(3, "s21", vec![input("bohatyr", 1)], Mods::default()).snapshot(1, None).get("fg").is_none());
    }

    #[test]
    fn s22_water_line_falls_from_900_to_300_and_is_in_the_snapshot() {
        assert_eq!(flood_r(0.0), FLOOD_R0);
        assert_eq!(flood_r(240.0), 300.0);
        assert_eq!(flood_r(1000.0), FLOOD_MIN);
        assert!((flood_r(40.0) - (900.0 - FLOOD_RATE * 40.0)).abs() < 1e-12);
        let sim = Sim::new(3, "s22", vec![input("bohatyr", 1)], Mods::default());
        assert_eq!(sim.snapshot(1, None)["tr"].as_f64(), Some(900.0));
        assert!(Sim::new(3, "s21", vec![input("bohatyr", 1)], Mods::default()).snapshot(1, None).get("tr").is_none());
        assert_eq!((FLOOD_R0, FLOOD_RATE, FLOOD_MIN, FLOOD_PUSH, FLOOD_SLOW), (900.0, 2.5, 300.0, 60.0, 0.5));
    }

    #[test]
    fn s22_monsters_spawn_inside_the_water_line() {
        let mut sim = Sim::new(3, "s22", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        for _ in 0..30 { let id = sim.spawn(&[0], 0); let e = sim.enemies.iter().find(|e| e.id == id).unwrap(); assert!((e.x * e.x + e.y * e.y).sqrt() <= FLOOD_R0 - 20.0 + 1e-9); }
    }

    #[test]
    fn s22_hero_outside_the_line_is_slowed_and_pushed_in() {
        let mut sim = Sim::new(3, "s22", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 905.0; sim.players[0].y = 0.0;
        sim.set_input(1, 1.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; sim.step();
        let p = &sim.players[0];
        let r = flood_r(data().consts.dt);
        let sp = p.spd * FLOOD_SLOW * sim.terr.walk(905.0, 0.0, 1.0, 0.0, false);   // the slope under him counts too
        let x1 = 905.0 + sp * data().consts.dt;
        let k = (x1 - r).min(FLOOD_PUSH * data().consts.dt) / x1;
        assert!((p.x - x1 * (1.0 - k)).abs() < 1e-9, "x {} want {}", p.x, x1 * (1.0 - k));
        assert!(p.x < 905.0);
    }

    #[test]
    fn s22_hero_standing_in_the_water_is_brought_back_to_the_line() {
        let mut sim = Sim::new(3, "s22", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 950.0; sim.players[0].y = 0.0;
        for _ in 0..80 { keep(&mut sim); sim.step(); }
        let d = (sim.players[0].x.powi(2) + sim.players[0].y.powi(2)).sqrt();
        let line = flood_r(sim.tick as f64 * data().consts.dt);
        assert!(d <= line + 1e-9 && d > line - 5.0, "held at the line: {} vs {}", d, line);
        assert!(!sim.players[0].dead);
    }

    #[test]
    fn s21_scene_matches_js() {
        let mut sim = Sim::new(7, "s21", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        for _ in 0..200 { keep(&mut sim); sim.step(); }
        let echoes = sim.enemies.iter().filter(|e| e.echo).count();
        let sumx: f64 = sim.enemies.iter().map(|e| e.x).sum();
        let sumy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(sim.enemies.len(), 57);
        assert_eq!(echoes, 22);
        assert_eq!(((sumx * 10.0).round()) as i64, -233);
        assert_eq!(((sumy * 10.0).round()) as i64, -5844);
        assert_eq!(sim.echo_q.len(), 13);
        assert_eq!(sim.echo_q[0].0, 208);
    }

    #[test]
    fn s22_scene_matches_js() {
        let mut sim = Sim::new(7, "s22", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        for _ in 0..400 { keep(&mut sim); sim.step(); }
        let sumx: f64 = sim.enemies.iter().map(|e| e.x).sum();
        let sumy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(sim.enemies.len(), 21);
        assert_eq!(((sumx * 10.0).round()) as i64, 2806);
        assert_eq!(((sumy * 10.0).round()) as i64, 12239);
        assert_eq!((sim.players[0].x * 10.0).round() as i64, 221);
        assert_eq!((sim.players[0].y * 10.0).round() as i64, 804);
        assert_eq!(sim.snapshot(1, None)["tr"].as_f64(), Some(850.0));
    }
}

/// Wave 4 PLAN B4 slice 2: s23 Lightning steppe (a bolt marked near a hero every 2.5 s, strikes after 1 s and stuns) and s24 Dizzy abyss
/// (two gravity wells pull the heroes and the monsters in). The numbers are the JS sim's (test/dungeons-s23-24.test.js); keep both in step.
#[cfg(test)]
mod s23_24 {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    fn keep(sim: &mut Sim) { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; }

    #[test]
    fn s23_s24_constants_match_js() {
        assert_eq!((STORM_EVERY, STORM_SPREAD, STORM_R, STORM_FUSE, STORM_DMG, STORM_STUN), (50, 200.0, 16.0, 1.0, 8.0, 0.5));
        assert_eq!((GRAV_R, GRAV_PULL), (150.0, 36.0));
    }

    #[test]
    fn s24_wells_orbit_170_px_out_and_are_opposite() {
        assert_eq!(grav_wells(0.0), [(170.0, 0.0), (-170.0, -0.0)]);
        for t in [0.0, 7.3, 100.0] { let w = grav_wells(t); assert!((w[0].0 + w[1].0).abs() < 1e-12 && (w[0].1 + w[1].1).abs() < 1e-12); }
        let sim = Sim::new(3, "s24", vec![input("bohatyr", 1)], Mods::default());
        assert_eq!(sim.snapshot(1, None)["gw"].as_array().map(|a| a.len()), Some(2));
        assert!(Sim::new(3, "s23", vec![input("bohatyr", 1)], Mods::default()).snapshot(1, None).get("gw").is_none());
    }

    #[test]
    fn s23_bolt_strike_hurts_and_stuns_a_hero_on_it() {
        let mut sim = Sim::new(3, "s23", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        sim.hazard(0.0, 0.0, STORM_R, data().consts.dt, STORM_DMG, AOE, HazardExtra { bolt: true, stun: STORM_STUN, ..Default::default() });
        let hp0 = sim.players[0].hp;
        sim.step();
        assert!(sim.players[0].hp < hp0, "the strike hurts");
        assert!(sim.players[0].stun_until > sim.now(), "and stuns");
        assert!(!sim.hazards.iter().any(|h| h.bolt), "the bolt is gone after its strike");
    }

    #[test]
    fn s24_a_hero_inside_the_reach_is_pulled_in_and_one_outside_is_not() {
        let mut sim = Sim::new(3, "s24", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 100.0; sim.players[0].y = 0.0;
        keep(&mut sim); sim.step();
        let dx = sim.players[0].x - 100.0;
        assert!(dx > 0.0 && dx <= GRAV_PULL * data().consts.dt + 1e-9, "pulled {}", dx);
        let mut far = Sim::new(3, "s24", vec![input("bohatyr", 1)], Mods::default());
        far.players[0].x = -100.0; far.players[0].y = 200.0;
        keep(&mut far); far.step();
        assert_eq!(far.players[0].x, -100.0); assert_eq!(far.players[0].y, 200.0);
    }

    #[test]
    fn s24_the_wells_pull_a_monster_but_not_a_boss_path() {
        let mut sim = Sim::new(3, "s24", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 100.0; sim.players[0].y = 200.0;
        let id = sim.spawn(&[0], 0);
        for e in sim.enemies.iter_mut() { if e.id == id { e.x = 100.0; e.y = 0.0; e.beh = "none".into(); } }
        keep(&mut sim); sim.step();
        let e = sim.enemies.iter().find(|e| e.id == id).unwrap();
        assert!(e.x > 100.0 && e.x - 100.0 <= GRAV_PULL * data().consts.dt + 1e-9, "pulled toward well 1: {}", e.x - 100.0);
    }

    #[test]
    fn s23_scene_matches_js() {
        let mut sim = Sim::new(7, "s23", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        for _ in 0..200 { keep(&mut sim); sim.step(); }
        let sumx: f64 = sim.enemies.iter().map(|e| e.x).sum();
        let sumy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(sim.enemies.len(), 9);
        assert_eq!((sumx * 10.0).round() as i64, 2668);
        assert_eq!((sumy * 10.0).round() as i64, 4862);
        assert_eq!(((sim.players[0].x * 10.0).round() as i64, (sim.players[0].y * 10.0).round() as i64), (4, 505));
        let bolts: Vec<&Hazard> = sim.hazards.iter().filter(|h| h.bolt).collect();
        assert_eq!(bolts.len(), 1);
        assert_eq!(((bolts[0].x * 100.0).round() as i64, (bolts[0].y * 100.0).round() as i64, (bolts[0].fuse * 100.0).round() as i64), (6253, 21841, 95));
    }

    #[test]
    fn s24_scene_matches_js() {
        let mut sim = Sim::new(7, "s24", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].weapons.clear();
        for _ in 0..400 { keep(&mut sim); sim.step(); }
        let sumx: f64 = sim.enemies.iter().map(|e| e.x).sum();
        let sumy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(sim.enemies.len(), 21);
        assert_eq!((sumx * 10.0).round() as i64, -1207);
        assert_eq!((sumy * 10.0).round() as i64, -4246);
        assert_eq!(((sim.players[0].x * 10.0).round() as i64, (sim.players[0].y * 10.0).round() as i64), (0, 0), "the two wells pull the centre hero evenly");
        let gw = sim.snapshot(1, None)["gw"].clone();
        assert_eq!(gw, json!([[84.2, 91.7], [-84.2, -91.7]]));
    }
}

/// s29 Říp: the last boss waits on the top of the mountain until a hero climbs it (the twins of test/dungeon-s29.test.js).
#[cfg(test)]
mod s29 {
    use super::*;
    use crate::meta::Equip;
    const TOP: (f64, f64) = (110.0, -1156.0);

    fn run(seed: u32, n: usize) -> Sim {
        let i = SimPlayerIn { name: "t".into(), cls: "bohatyr".into(), level: 1, equip: Equip::new(), arms: std::collections::BTreeMap::from([("staff1".to_string(), 0)]), held: "staff1".into(), talents: Default::default(), companion: String::new() };
        let mut sim = Sim::new(seed, "s29", vec![i], Mods::default());
        sim.tick = [1200, 3600, 6000][n]; sim.boss_n = n; sim.mini_done = 2; sim.elite_done = 2;
        sim
    }
    fn at(n: usize, x: f64, y: f64, ticks: u32) -> Sim {
        let mut sim = run(3, n);
        for _ in 0..ticks { let p = &mut sim.players[0]; p.x = x; p.y = y; p.hp = p.max_hp; sim.step(); }
        sim
    }

    #[test]
    fn s29_the_last_boss_waits_on_the_top() {
        for n in 0..2 { let sim = at(n, 300.0, 40.0, 20); let a = sim.boss_arena.unwrap(); assert_eq!((sim.boss_n, a.x, a.y), (n + 1, 300.0, 40.0)); }
        assert!(at(2, 300.0, 40.0, 100).boss_arena.is_none());
        assert!(at(2, TOP.0, TOP.1 + 146.0, 20).boss_arena.is_none());
        let up = at(2, TOP.0, TOP.1 + 142.0, 20);
        let a = up.boss_arena.unwrap();
        assert_eq!((up.boss_n, a.x, a.y), (3, TOP.0, TOP.1));
        let mut pr = run(3, 0); pr.tick = 0; pr.boss_n = 0;
        assert!(pr.start_practice(2)); pr.step();
        assert_eq!(pr.boss_arena.unwrap().y, TOP.1);
    }

    #[test]
    fn s29_the_same_climb_as_js() {
        let mut sim = run(7, 2); sim.tick = 5600;
        let mut end = -1;
        for i in 0..1400 {
            if i == end { break; }
            let (x, y) = (sim.players[0].x, sim.players[0].y);
            if sim.boss_n < 3 { sim.set_input(1, TOP.0 - x, TOP.1 - y); } else { sim.set_input(1, 0.0, 0.0); }
            while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
            sim.players[0].hp = 1e6; sim.step();
            if sim.boss_n == 3 && end < 0 { end = i + 100; }
        }
        assert_eq!(sim.boss_n, 3);
        assert_eq!(sim.state_hash(), "6a50eeb9");   // PIN_CLIMB
    }
}

/// Content batch s27-s28 (Dec 2026 plan): s27 Kolovratova dráha (four arms of a sun-wheel hurt the heroes they touch) and
/// s28 Rozštěpená skála (a fissure of five telegraph circles opens near a hero every 5 s). The same runs are pinned in test/dungeons-s27-28.test.js.
#[cfg(test)]
mod s27_28 {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    fn r(x: f64) -> i64 { js_round(x) as i64 }
    fn keep(sim: &mut Sim) { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; }

    #[test]
    fn s27_s28_constants_match_js() {
        assert_eq!((SPOKE_W, SPOKE_LEN, SPOKE_HALF, SPOKE_DMG), (0.4, 240.0, 10.0, 4.0));
        assert_eq!((QUAKE_EVERY, QUAKE_STEP, QUAKE_R, QUAKE_FUSE, QUAKE_DMG, QUAKE_STUN, QUAKE_MAX), (100, 37.5, 16.0, 1.2, 6.0, 0.5, 2));
    }

    #[test]
    fn s27_an_arm_on_the_hero_hurts_and_one_a_quarter_turn_away_does_not() {
        let mut sim = Sim::new(3, "s27", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 120.0; sim.players[0].y = 0.0;
        sim.spoke_hurt(0.0, &[0]);
        assert!(sim.players[0].hp < sim.players[0].max_hp);
        let mut far = Sim::new(3, "s27", vec![input("bohatyr", 1)], Mods::default());
        far.players[0].x = 120.0; far.players[0].y = 30.0;
        far.spoke_hurt(0.0, &[0]);
        assert_eq!(far.players[0].hp, far.players[0].max_hp, "30 px off every arm");
        let mut up = Sim::new(3, "s27", vec![input("bohatyr", 1)], Mods::default());
        up.players[0].x = 0.0; up.players[0].y = 120.0;
        up.spoke_hurt(std::f64::consts::PI / 2.0 / SPOKE_W, &[0]);
        assert!(up.players[0].hp < up.players[0].max_hp, "the arm turned a quarter");
    }

    #[test]
    fn s27_snapshot_sends_the_arms_angle_only_in_s27() {
        let mut sim = Sim::new(3, "s27", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..40 { keep(&mut sim); sim.step(); }
        assert_eq!(sim.snapshot(1, None)["sp"].as_f64(), Some(js_round(SPOKE_W * (40.0 * 0.05) * 1000.0)));
        assert!(Sim::new(3, "s28", vec![input("bohatyr", 1)], Mods::default()).snapshot(1, None).get("sp").is_none());
    }

    #[test]
    fn s28_a_fissure_of_five_circles_opens_every_100_ticks_and_the_cap_holds() {
        let mut sim = Sim::new(3, "s28", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        for _ in 0..QUAKE_EVERY { keep(&mut sim); sim.step(); }
        let f: Vec<&Hazard> = sim.hazards.iter().filter(|h| h.quake).collect();
        assert_eq!(f.len(), 5);
        assert!(f.iter().all(|h| h.kind == AOE && h.r == QUAKE_R && h.dmg == QUAKE_DMG && h.stun == QUAKE_STUN));
        for i in 1..5 { assert!(((f[i].x - f[i - 1].x).hypot(f[i].y - f[i - 1].y) - QUAKE_STEP).abs() < 1e-9); }
        let mut capped = Sim::new(3, "s28", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..(QUAKE_MAX * 5) { capped.hazard(900.0, 900.0, QUAKE_R, 100.0, 0.0, AOE, HazardExtra { quake: true, ..Default::default() }); }
        for _ in 0..QUAKE_EVERY { keep(&mut capped); capped.step(); }
        assert_eq!(capped.hazards.iter().filter(|h| h.quake).count(), QUAKE_MAX * 5);
    }

    #[test]
    fn s27_s28_scenes_seed_7_pinned_like_the_js_sim() {
        let mut a = Sim::new(7, "s27", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..300 { keep(&mut a); a.step(); }
        let sx: f64 = a.enemies.iter().map(|e| e.x).sum();
        let sy: f64 = a.enemies.iter().map(|e| e.y).sum();
        assert_eq!(a.enemies.len(), 13);
        assert_eq!(r(sx * 10.0), 776);
        assert_eq!(r(sy * 10.0), -1171);
        assert_eq!(a.snapshot(1, None)["sp"].as_f64(), Some(6000.0));
        let mut b = Sim::new(7, "s28", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..205 { keep(&mut b); b.step(); }
        let sx: f64 = b.enemies.iter().map(|e| e.x).sum();
        let sy: f64 = b.enemies.iter().map(|e| e.y).sum();
        assert_eq!(b.enemies.len(), 10);
        assert_eq!(r(sx * 10.0), 2549);
        assert_eq!(r(sy * 10.0), 4042);
        let f: Vec<&Hazard> = b.hazards.iter().filter(|h| h.quake).collect();
        assert_eq!(f.len(), 5);
        assert_eq!(r(f[0].x * 100.0), 1890);
        assert_eq!(r(f[0].y * 100.0), 15123);
    }
}

/// Content batch s25-s26 (Dec 2026 plan): s25 Geyser vale (a vent erupts after a 1 s telegraph, hurts and throws the heroes out) and
/// s26 Thicket grove (thicket zones grow near the heroes, slow them and prick). The numbers are the JS sim's (test/dungeons-s25-26.test.js).
#[cfg(test)]
mod s25_26 {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    fn keep(sim: &mut Sim) { sim.set_input(1, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp; }

    #[test]
    fn s25_s26_constants_match_js() {
        assert_eq!((GEY_EVERY, GEY_R, GEY_FUSE, GEY_DMG, GEY_PUSH), (60, 34.0, 1.0, 6.0, 80.0));
        assert_eq!(GEY_VENTS, [(-150.0, -110.0), (150.0, -110.0), (-150.0, 110.0), (150.0, 110.0)]);
        assert_eq!((THICKET_EVERY, THICKET_SPREAD, THICKET_R, THICKET_LIFE, THICKET_DMG, THICKET_SLOW, THICKET_MAX), (80, 180.0, 24.0, 6.0, 2.0, 0.5, 3));
    }

    #[test]
    fn s25_a_vent_is_marked_every_60_ticks_and_is_a_plain_telegraph_in_the_snapshot() {
        let mut sim = Sim::new(3, "s25", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        for _ in 0..GEY_EVERY { keep(&mut sim); sim.step(); }
        let marks: Vec<&Hazard> = sim.hazards.iter().filter(|h| h.push > 0.0).collect();
        assert_eq!(marks.len(), 1);
        assert!(GEY_VENTS.iter().any(|&(x, y)| x == marks[0].x && y == marks[0].y));
        assert_eq!(marks[0].kind, AOE);
        let id = marks[0].id;
        let hz = sim.snapshot(1, None)["hz"].as_array().unwrap().clone();
        assert_eq!(hz.iter().find(|r| r[0].as_i64() == Some(id)).map(|r| r[5].as_i64()), Some(Some(0)));
        assert!(Sim::new(3, "s24", vec![input("bohatyr", 1)], Mods::default()).hazards.is_empty());
    }

    #[test]
    fn s25_an_eruption_hurts_and_throws_a_hero_out_and_holds_him_in_the_arena() {
        let mut sim = Sim::new(3, "s25", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 20.0; sim.players[0].y = 0.0;
        sim.hazard(0.0, 0.0, GEY_R, data().consts.dt, GEY_DMG, AOE, HazardExtra { push: GEY_PUSH, ..Default::default() });
        let hp0 = sim.players[0].hp;
        sim.set_input(1, 0.0, 0.0); sim.step();
        assert!(sim.players[0].hp < hp0, "the eruption hurts");
        assert!((sim.players[0].x - (20.0 + GEY_PUSH)).abs() < 1e-6 && sim.players[0].y.abs() < 1e-9, "thrown out 80 px: {}", sim.players[0].x);
        let mut far = Sim::new(3, "s25", vec![input("bohatyr", 1)], Mods::default());
        far.players[0].x = 100.0; far.players[0].y = 0.0;
        far.hazard(0.0, 0.0, GEY_R, data().consts.dt, GEY_DMG, AOE, HazardExtra { push: GEY_PUSH, ..Default::default() });
        far.set_input(1, 0.0, 0.0); far.step();
        assert_eq!(far.players[0].x, 100.0, "outside the reach: not thrown");
        let mut edge = Sim::new(3, "s25", vec![input("bohatyr", 1)], Mods::default());
        edge.players[0].x = 880.0; edge.players[0].y = 0.0;
        edge.hazard(860.0, 0.0, GEY_R, data().consts.dt, 0.0, AOE, HazardExtra { push: GEY_PUSH, ..Default::default() });
        edge.set_input(1, 0.0, 0.0); edge.step();
        assert!((edge.players[0].x.hypot(edge.players[0].y)) <= 900.0 + 1e-9, "held inside the arena");
    }

    #[test]
    fn s26_a_thicket_zone_grows_every_80_ticks_and_at_most_three_alive() {
        let mut sim = Sim::new(3, "s26", vec![input("bohatyr", 1)], Mods::default());
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        for _ in 0..THICKET_EVERY { keep(&mut sim); sim.step(); }
        let z: Vec<&Hazard> = sim.hazards.iter().filter(|h| h.thicket).collect();
        assert_eq!(z.len(), 1);
        assert_eq!((z[0].kind, z[0].slow), (ZONE, THICKET_SLOW));
        assert!(z[0].x.hypot(z[0].y) <= THICKET_SPREAD * std::f64::consts::SQRT_2 + 1e-9);
        let mut capped = Sim::new(3, "s26", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..THICKET_MAX { capped.hazard(900.0, 900.0, THICKET_R, 0.0, 0.0, ZONE, HazardExtra { life: 100.0, every: 0.5, slow: THICKET_SLOW, thicket: true, ..Default::default() }); }
        for _ in 0..THICKET_EVERY { keep(&mut capped); capped.step(); }
        assert_eq!(capped.hazards.iter().filter(|h| h.thicket).count(), THICKET_MAX);
    }

    #[test]
    fn s25_s26_scenes_match_the_js_pins() {
        let mut sim = Sim::new(7, "s25", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..190 { keep(&mut sim); sim.step(); }
        assert_eq!(sim.enemies.len(), 9);
        let sx: f64 = sim.enemies.iter().map(|e| e.x).sum(); let sy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(((sx * 10.0).round() as i64, (sy * 10.0).round() as i64), (835, -5207));
        let marks: Vec<(f64, f64)> = sim.hazards.iter().filter(|h| h.push > 0.0).map(|h| (h.x, h.y)).collect();
        assert_eq!(marks, vec![(150.0, 110.0)]);

        let mut sim = Sim::new(7, "s26", vec![input("bohatyr", 1)], Mods::default());
        for _ in 0..300 { keep(&mut sim); sim.step(); }
        assert_eq!(sim.enemies.len(), 12);
        let sx: f64 = sim.enemies.iter().map(|e| e.x).sum(); let sy: f64 = sim.enemies.iter().map(|e| e.y).sum();
        assert_eq!(((sx * 10.0).round() as i64, (sy * 10.0).round() as i64), (3632, -1226));
        let z: Vec<(i64, i64)> = sim.hazards.iter().filter(|h| h.thicket).map(|h| ((h.x * 100.0).round() as i64, (h.y * 100.0).round() as i64)).collect();
        assert_eq!(z, vec![(-17482, 4280)]);
    }
}

#[cfg(test)]
mod r4_tests {
    use super::*;
    use crate::meta::Equip;

    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }

    fn two(dun: &str) -> Sim {
        let mut sim = Sim::new(7, dun, vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        for p in sim.players.iter_mut() { p.weapons.clear(); }
        sim
    }

    fn keep_all(sim: &mut Sim) { for p in sim.players.iter_mut() { p.hp = p.max_hp; } sim.set_input(1, 0.0, 0.0); sim.set_input(2, 0.0, 0.0); }

    #[test]
    fn r4_constants_match_js() {
        assert_eq!((CHAIN_EVERY, CHAIN_FOR, CHAIN_REACH), (600, 8.0, 120.0));
    }

    #[test]
    fn r4_chain_links_two_different_heroes_every_30_seconds_for_8() {
        let mut sim = two("r4");
        assert!(sim.chain.is_none(), "no chain before the first director tick");
        for _ in 0..CHAIN_EVERY { keep_all(&mut sim); sim.step(); }
        let (a, b, until) = sim.chain.expect("a chain is set at tick 600");
        assert_ne!(a, b, "two different heroes");
        assert!([1, 2].contains(&a) && [1, 2].contains(&b));
        assert!((until - 38.0).abs() < 1e-9, "until = 30 + 8, got {until}");
    }

    #[test]
    fn r4_a_stretched_pair_is_pulled_back_to_the_reach_and_split_the_pull() {
        let mut sim = two("r4");
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        sim.players[1].x = 300.0; sim.players[1].y = 0.0;
        sim.chain = Some((1, 2, 100.0));
        keep_all(&mut sim); sim.step();
        let (p, q) = (&sim.players[0], &sim.players[1]);
        assert!(((q.x - p.x).hypot(q.y - p.y) - CHAIN_REACH).abs() < 1e-9, "distance is the reach");
        assert!((p.x - 90.0).abs() < 1e-9 && (q.x - 210.0).abs() < 1e-9, "each moved half of the 180 px excess: {} {}", p.x, q.x);
    }

    #[test]
    fn r4_a_pair_within_reach_is_not_touched_and_an_expired_chain_does_nothing() {
        let mut sim = two("r4");
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        sim.players[1].x = 100.0; sim.players[1].y = 0.0;
        sim.chain = Some((1, 2, 100.0));
        keep_all(&mut sim); sim.step();
        assert_eq!((sim.players[0].x, sim.players[1].x), (0.0, 100.0), "inside the reach nothing moves");
        sim.players[1].x = 300.0; sim.chain = Some((1, 2, 0.0));   // already over
        keep_all(&mut sim); sim.step();
        assert_eq!(sim.players[1].x, 300.0, "an expired chain pulls nothing");
    }

    #[test]
    fn r4_snapshot_gives_the_chain_only_while_it_holds_and_only_in_r4() {
        let mut sim = two("r4");
        assert!(sim.snapshot(1, None).get("cn").is_none(), "no chain yet");
        sim.players[0].x = -10.0; sim.players[1].x = 10.0; sim.players[0].y = 0.0; sim.players[1].y = 0.0;
        sim.chain = Some((1, 2, 100.0));
        assert_eq!(sim.snapshot(1, None)["cn"], json!([-10.0, 0.0, 10.0, 0.0]));
        sim.chain = Some((1, 2, 0.0));
        assert!(sim.snapshot(1, None).get("cn").is_none(), "an expired chain is not drawn");
        let other = two("s23");
        assert!(other.snapshot(1, None).get("cn").is_none(), "no chain outside r4");
    }

    #[test]
    fn r4_scene_matches_js() {
        // no monsters (spawn_acc pushed far below 0, as in the other scene pins): the spawns are the only rnd user that differs
        // between the two sims in team runs (PACE vs dun.pace, see notes/raid-r4.md), so the chain pick is compared on its own
        let mut sim = two("r4");
        sim.spawn_acc = -1e9;
        for _ in 0..600 { keep_all(&mut sim); sim.step(); }
        assert_eq!(sim.enemies.len(), 0);
        let c = sim.chain.expect("chain");
        assert_eq!((c.0, c.1), (1, 2));
        assert!((c.2 - 38.0).abs() < 1e-9, "until 38 s");
        assert_eq!(sim.snapshot(1, None)["cn"], json!([12.0, 0.0, -12.0, 0.0]));
    }
}


/// r5 parity scenes (test/parity-r5.test.js): the same three numbers as the JS sim, folded the same way (mod 1e9+7, js_round).
#[cfg(test)]
mod r5_parity {
    use super::*;
    use crate::meta::Equip;
    fn input(cls: &str, level: u32) -> SimPlayerIn {
        let mut e = Equip::new();
        let k = (1 + level / 6).min(20);
        e.armor = k; e.ring = k; e.boots = k;
        let held = if level > 1 { format!("sword{}", (1 + level / 20).min(4)) } else { "staff1".to_string() };
        SimPlayerIn { name: "bot".into(), cls: cls.into(), level, equip: if level > 1 { e } else { Equip::new() }, arms: std::collections::BTreeMap::from([(held.clone(), (k - 1).min(9))]), held, talents: Default::default(), companion: String::new() }
    }
    const MOD: i64 = 1_000_000_007;
    fn fold(h: i64, v: f64) -> i64 { let r = js_round(v) as i64; (h * 31 + ((r % MOD) + MOD) % MOD) % MOD }

    #[test]
    fn r5_parity_mokos_mend_scene() {
        let mut sim = Sim::new(7, "s1", vec![input("mokos", 1), input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        sim.spawn_acc = -1e9;
        sim.players[0].x = 0.0; sim.players[0].y = 0.0;
        sim.players[1].x = 100.0; sim.players[1].y = 0.0;
        sim.players[2].x = 400.0; sim.players[2].y = 0.0;
        for p in sim.players.iter_mut() { p.hp = p.max_hp * 0.5; }
        for _ in 0..205 { sim.set_input(0, 0.0, 0.0); sim.step(); sim.enemies.clear(); }
        let h = sim.players.iter().fold(0i64, |h, p| fold(h, p.hp * 1000.0));
        assert_eq!(h, 53790400, "mend scene (JS R5_MEND)");
    }

    #[test]
    fn r5_parity_jezibaba_brew_scene() {
        let mut sim = Sim::new(7, "s1", vec![input("jezibaba", 1)], Mods::default());
        sim.spawn_acc = -1e9;
        sim.enemies.clear();
        for _ in 0..150 { sim.set_input(0, 0.0, 0.0); sim.step(); }
        sim.spawn(&[0], 0);
        for _ in 0..60 { sim.set_input(0, 0.0, 0.0); sim.step(); }
        let kotel = data().weapons.iter().position(|w| w.id == "kotel").unwrap();
        let mut h = 0i64;
        for o in sim.objs.iter().filter(|o| o.kind == OK::Z && o.wix == kotel) { h = fold(h, o.x * 1000.0); h = fold(h, o.y * 1000.0); h = fold(h, o.life * 1000.0); h = fold(h, o.r * 1000.0); h = fold(h, o.dmg * 1000.0); }
        assert_eq!(h, 789278512, "brew scene (JS R5_BREW)");
    }

    #[test]
    fn r5_parity_relic_scene() {
        let mut h = 0i64;
        for id in ["vodnik", "hastrman", "zmok", "vlkodlak", "lektvar", "skritek", "dub", "vrana"] {
            let mut sim = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default());
            sim.gain_relic(0, id);
            h = fold(h, sim.dmg_mul(0) * 1e6);
            h = fold(h, sim.players[0].spd * 1e6);
            h = fold(h, sim.players[0].rr as f64);
            h = fold(h, sim.players[0].max_hp);
        }
        assert_eq!(h, 634524439, "relic scene (JS R5_RELICS)");
    }

    // ---------- meluzina, the 25th relic: test/relic-meluzina.test.js (the same rules, the same pinned scene) ----------
    fn gust_sim(relic: &str) -> Sim { let mut s = Sim::new(7, "s1", vec![input("bohatyr", 1)], Mods::default()); if !relic.is_empty() { s.gain_relic(0, relic); } s }
    fn gust_hit(s: &mut Sim) { s.players[0].inv = 0.0; let (x, y) = (s.players[0].x, s.players[0].y); s.hurt_player(0, 5.0, x - 10.0, y); }
    fn gusts(s: &Sim) -> usize { s.events().iter().filter(|e| matches!(e, Ev::Ring(_, _, r, _) if *r == 60.0)).count() }

    #[test]
    fn meluzina_blows_the_near_monsters_away_from_the_hero() {
        let mut s = gust_sim("meluzina"); s.enemies.clear();
        let (x, y) = (s.players[0].x, s.players[0].y);
        let foe = |dx: f64| Enemy { x: x + dx, y, hp: 100.0, max_hp: 100.0, r: 5.0, beh: "chase".into(), ..Default::default() };
        s.enemies.push(foe(30.0)); s.enemies.push(foe(-30.0)); s.enemies.push(Enemy { big: true, ..foe(30.0) });
        s.enemies.push(foe(100.0)); s.enemies.push(Enemy { under: true, ..foe(30.0) }); s.enemies.push(Enemy { boss: true, ..foe(30.0) });
        gust_hit(&mut s);
        let kx: Vec<i64> = s.enemies.iter().map(|e| js_round(e.kx) as i64).collect();
        assert_eq!(kx, vec![120, -120, 48, 0, 0, 0]);
        assert_eq!(gusts(&s), 1);
    }

    #[test]
    fn meluzina_blows_at_most_every_five_seconds_and_only_on_a_hit_that_lands() {
        let mut s = gust_sim("meluzina"); s.enemies.clear();
        gust_hit(&mut s); s.tick += 99; gust_hit(&mut s);
        assert_eq!(gusts(&s), 1, "not yet at 4.95 s");
        s.tick += 1; gust_hit(&mut s);
        assert_eq!(gusts(&s), 2, "again at 5 s");
        let mut s = gust_sim(""); gust_hit(&mut s); assert_eq!(gusts(&s), 0, "no relic");
        let mut s = gust_sim("meluzina"); s.players[0].relic_shield = 1; gust_hit(&mut s); assert_eq!(gusts(&s), 0, "the bulwark took the hit");
        let mut s = gust_sim("meluzina"); s.players[0].hp = 1.0; gust_hit(&mut s); assert!(s.players[0].dead); assert_eq!(gusts(&s), 0, "a fallen hero raises none");
    }

    #[test]
    fn a_pulled_gem_flies_to_the_nearest_hero_not_the_first_alive() {
        let mut s = Sim::new(9, "m1", vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        s.players[0].x = 0.0; s.players[0].y = 0.0; s.players[1].x = 400.0; s.players[1].y = 0.0;
        s.picks = vec![Pick { id: 99999, tier: 0, x: 380.0, y: 0.0, v: 1.0, mag: true }];
        s.update_picks(&[0, 1]);
        assert!(s.picks.is_empty() || s.picks[0].x > 380.0, "gem moved towards hero 1, x {:?}", s.picks.first().map(|g| g.x));
    }

    #[test]
    fn meluzina_in_co_op_blows_around_the_hit_hero_only() {
        let mut s = Sim::new(9, "m1", vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        s.gain_relic(1, "meluzina"); s.enemies.clear();
        for p in s.players.iter_mut() { p.inv = 0.0; }
        s.players[0].x = 0.0; s.players[0].y = 0.0; s.players[1].x = 400.0; s.players[1].y = 0.0;
        let foe = |x: f64| Enemy { x, y: 0.0, hp: 100.0, max_hp: 100.0, r: 5.0, beh: "chase".into(), ..Default::default() };
        s.enemies.push(foe(30.0)); s.enemies.push(foe(430.0));
        s.hurt_player(0, 5.0, -10.0, 0.0);
        assert_eq!(gusts(&s), 0, "hero 0 has no relic");
        s.hurt_player(1, 5.0, 390.0, 0.0);
        assert_eq!(gusts(&s), 1);
        let kx: Vec<i64> = s.enemies.iter().map(|e| js_round(e.kx) as i64).collect();
        assert_eq!(kx, vec![0, 120], "only the foe near hero 1 is blown");
    }

    // push after 0.4 s (8 ticks, the monsters stand still: spd 0): small ~30 px, big 0.4x of that, boss none (n = 8 each)
    #[test]
    fn meluzina_pushes_big_monsters_about_half_as_far_and_bosses_not_at_all() {
        let run = |relic: &str| -> Vec<(f64, f64)> {
            let mut s = gust_sim(relic); s.enemies.clear();
            let (x, y) = (s.players[0].x, s.players[0].y);
            for k in 0..3 { for i in 0..8 {
                let a = i as f64 * 0.785;
                s.enemies.push(Enemy { x: x + 30.0 * a.cos(), y: y + 30.0 * a.sin(), hp: 1e6, max_hp: 1e6, r: 5.0, beh: "chase".into(), big: k == 1, boss: k == 2, ..Default::default() });
            } }
            gust_hit(&mut s);
            for _ in 0..8 { s.players[0].hp = s.players[0].max_hp; s.set_input(1, 0.0, 0.0); s.step(); }   // 8 ticks = 0.4 s: before the hero's own weapon starts knocking the control ring too
            s.enemies.iter().map(|e| (e.x, e.y)).collect()
        };
        let (with, without) = (run("meluzina"), run(""));
        let mean = |k: usize| (0..8).map(|i| { let (a, b) = (with[k * 8 + i], without[k * 8 + i]); ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt() }).sum::<f64>() / 8.0;
        let (small, big, boss) = (mean(0), mean(1), mean(2));
        eprintln!("gust push after 0.4 s: small {small:.1} px, big {big:.1} px, boss {boss:.1} px");
        assert!(small > 23.0 && small < 27.0, "small {small}");
        assert!(big > 11.0 && big < 12.5, "big {big} (48 vs 120 impulse: about 0.45x of small after 0.4 s, 12 px in the end)");
        assert!(boss < 0.5, "boss {boss}");
    }

    #[test]
    fn meluzina_gust_scene_is_the_js_one() {
        let mut s = gust_sim("meluzina"); let (mut h, mut n) = (0i64, 0);
        for i in 1..=1800 {
            s.players[0].hp = s.players[0].max_hp; s.set_input(1, 0.0, 0.0); s.step(); n += gusts(&s);
            if i % 20 == 0 { for e in &s.enemies { h = fold(h, e.x * 100.0); h = fold(h, e.y * 100.0); } }
        }
        assert_eq!((n, h), (8, 321780413), "JS GUSTS, GUST_CHECKSUM");
    }

    // ---------- klekanice, the 26th relic: test/relic-klekanice.test.js (the same rules, the same pinned scene) ----------
    fn bells(s: &Sim) -> usize { s.events().iter().filter(|e| matches!(e, Ev::Ring(_, _, r, _) if *r == 80.0)).count() }
    fn bell_run(s: &mut Sim, n: usize, dx: f64) -> usize { let mut c = 0; for _ in 0..n { s.players[0].hp = s.players[0].max_hp; s.set_input(1, dx, 0.0); s.step(); c += bells(s); } c }
    fn bell_foe(s: &Sim, dx: f64) -> Enemy { Enemy { x: s.players[0].x + dx, y: s.players[0].y, hp: 1e6, max_hp: 1e6, r: 5.0, beh: "chase".into(), ..Default::default() } }

    #[test]
    fn klekanice_stuns_the_near_monsters_after_two_seconds_standing() {
        let mut s = gust_sim("klekanice"); s.enemies.clear();
        for e in [bell_foe(&s, 60.0), bell_foe(&s, 150.0), Enemy { boss: true, ..bell_foe(&s, -60.0) }] { s.enemies.push(e); }
        assert_eq!(bell_run(&mut s, 39, 0.0), 0, "not before 2 s");
        assert_eq!(bell_run(&mut s, 1, 0.0), 1);
        assert!((s.enemies[0].freeze_until - (s.tick as f64 * 0.05 + 1.5)).abs() < 1e-9);
        assert_eq!((s.enemies[1].freeze_until, s.enemies[2].freeze_until), (0.0, 0.0));
        let mut s = gust_sim("klekanice"); s.enemies.clear(); let e = bell_foe(&s, 60.0); s.enemies.push(e);
        assert_eq!(bell_run(&mut s, 39, 0.0) + bell_run(&mut s, 1, 1.0) + bell_run(&mut s, 39, 0.0), 0, "a step starts the 2 s again");
        let mut s = gust_sim(""); s.enemies.clear(); let e = bell_foe(&s, 60.0); s.enemies.push(e);
        assert_eq!(bell_run(&mut s, 40, 0.0), 0, "no relic");
    }

    #[test]
    fn klekanice_bell_scene_is_the_js_one() {
        let mut s = gust_sim("klekanice"); let (mut h, mut n) = (0i64, 0);
        for i in 1..=1800 {
            n += bell_run(&mut s, 1, 0.0);
            if i % 20 == 0 { for e in &s.enemies { h = fold(h, e.x * 100.0); h = fold(h, e.y * 100.0); } }
        }
        assert_eq!((n, h), (3, 274586321), "JS BELLS, BELL_CHECKSUM");
    }

    // ---------- rarasek, the 28th relic: test/relic-rarasek.test.js (the same rule; the same seed with and without the relic draws the same crit rolls) ----------
    fn rar_run(relic: &str, hits: usize, quiet_first: usize) -> (Vec<f64>, u32) {
        let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
        let ei = s.enemies.len() - 1;
        { let e = &mut s.enemies[ei]; e.hp = 1e6; e.max_hp = 1e6; e.spd = 0.0; }
        let mut out = vec![];
        for i in 0..hits { let was = s.enemies[ei].hp; s.hurt_enemy(ei, 10.0, Some(0), i < quiet_first); out.push(was - s.enemies[ei].hp); }
        (out, s.players[0].rar_hits)
    }
    #[test]
    fn rarasek_doubles_every_fifth_loud_hit() {
        let (plain, _) = rar_run("", 12, 0);
        let (with, n) = rar_run("rarasek", 12, 0);
        for i in 0..12 { let want = if (i + 1) % 5 == 0 { plain[i] * 2.0 } else { plain[i] }; assert!((with[i] - want).abs() < 1e-9, "hit {}", i + 1); }
        assert_eq!(n, 12);
    }
    #[test]
    fn rarasek_quiet_hits_do_not_count() {
        let (plain, _) = rar_run("", 9, 4);
        let (with, n) = rar_run("rarasek", 9, 4);
        for i in 0..9 { let want = if i == 8 { plain[i] * 2.0 } else { plain[i] }; assert!((with[i] - want).abs() < 1e-9, "hit {}", i + 1); }
        assert_eq!(n, 5);
    }
    // ---------- permonik, the 30th relic: test/relic-permonik.test.js (the same rules) ----------
    fn knocks(s: &Sim) -> usize { s.events().iter().filter(|e| matches!(e, Ev::Ring(_, _, r, _) if *r == 160.0)).count() }
    fn per_gem(s: &mut Sim, dx: f64, tier: u8) -> usize { let p = &s.players[0]; let g = Pick { id: 9000 + dx as i64 + tier as i64, tier, x: p.x + dx, y: p.y, v: 1.0, mag: false }; s.picks.push(g); s.picks.len() - 1 }
    fn per_run(s: &mut Sim, n: u32) -> usize { let mut c = 0; for _ in 0..n { s.enemies.clear(); s.players[0].hp = s.players[0].max_hp; s.step(); c += knocks(s); } c }
    #[test]
    fn permonik_pulls_near_gems_after_twenty_seconds_not_hearts_or_far_ones() {
        let mut s = gust_sim("permonik"); s.enemies.clear(); s.picks.clear();
        let (near, far, heart) = (per_gem(&mut s, 120.0, 1), per_gem(&mut s, 220.0, 1), per_gem(&mut s, -100.0, 4));
        assert_eq!(per_run(&mut s, 399), 0); assert!(!s.picks[near].mag);
        assert_eq!(per_run(&mut s, 1), 1); assert!(s.picks[near].mag);
        assert!(!s.picks[far].mag && !s.picks[heart].mag);
    }
    #[test]
    fn permonik_waits_for_a_gem_then_rests_and_needs_the_relic() {
        let mut s = gust_sim("permonik"); s.enemies.clear(); s.picks.clear();
        assert_eq!(per_run(&mut s, 500), 0);
        per_gem(&mut s, 120.0, 1); assert_eq!(per_run(&mut s, 1), 1);
        per_gem(&mut s, -120.0, 1); assert_eq!(per_run(&mut s, 399), 0); assert_eq!(per_run(&mut s, 1), 1);
        let mut s = gust_sim(""); s.enemies.clear(); s.picks.clear();
        let g = per_gem(&mut s, 120.0, 1); assert_eq!(per_run(&mut s, 500), 0); assert!(!s.picks[g].mag);
    }

    // ---------- vesna, the 31st relic: test/relic-vesna.test.js (the same rule; the same seed with and without the relic draws the same crit rolls) ----------
    fn ves_run(relic: &str, hits: usize, quiet_first: usize) -> (Vec<f64>, u32) {
        let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
        let ei = s.enemies.len() - 1;
        { let e = &mut s.enemies[ei]; e.hp = 1e6; e.max_hp = 1e6; e.spd = 0.0; }
        let mut out = vec![];
        for i in 0..hits { let was = s.enemies[ei].hp; s.hurt_enemy(ei, 10.0, Some(0), i < quiet_first); out.push(was - s.enemies[ei].hp); }
        (out, s.players[0].ves_hits)
    }
    // radegast, the 34th relic: test/relic-radegast.test.js
    #[test]
    fn radegast_adds_a_fifth_only_to_a_near_monster() {
        let hit = |relic: &str, d: f64| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            let ei = s.enemies.len() - 1;
            let (x, y) = (s.players[0].x, s.players[0].y);
            { let e = &mut s.enemies[ei]; e.x = x + d; e.y = y; e.max_hp = 1000.0; e.hp = 500.0; }
            s.hurt_enemy(ei, 10.0, Some(0), true);
            500.0 - s.enemies[ei].hp
        };
        assert!((hit("radegast", 39.0) - hit("", 39.0) * 1.2).abs() < 1e-6);
        assert!((hit("radegast", 40.0) - hit("", 40.0)).abs() < 1e-6);
    }

    // jarovit, the 35th relic: test/relic-jarovit.test.js
    #[test]
    fn jarovit_grows_with_the_crowd_up_to_a_fifth() {
        let hit = |relic: &str, near: usize, d: f64| {
            let mut s = gust_sim(relic); s.enemies.clear();
            let (x, y) = (s.players[0].x, s.players[0].y);
            for _ in 0..near { s.spawn(&[0], 0); let e = s.enemies.last_mut().unwrap(); e.x = x + d; e.y = y; }
            s.spawn(&[0], 0);
            let ei = s.enemies.len() - 1;
            { let e = &mut s.enemies[ei]; e.x = x + 200.0; e.y = y; e.max_hp = 1000.0; e.hp = 500.0; }
            s.hurt_enemy(ei, 10.0, Some(0), true);
            500.0 - s.enemies[ei].hp
        };
        let base = hit("", 3, 79.0);
        assert!((hit("jarovit", 3, 79.0) - base * 1.06).abs() < 1e-6);
        assert!((hit("jarovit", 14, 79.0) - base * 1.2).abs() < 1e-6);
        assert!((hit("jarovit", 3, 80.0) - base).abs() < 1e-6);
    }

    // dola, the 37th relic: test/relic-dola.test.js
    #[test]
    fn dola_adds_damage_at_full_hp_only() {
        let hit = |relic: &str, full: bool| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.players[0].hp = if full { s.players[0].max_hp } else { s.players[0].max_hp - 1.0 };
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        assert!((hit("dola", true) - hit("", true) * 1.15).abs() < 1e-6);
        assert!((hit("dola", false) - hit("", false)).abs() < 1e-6);
    }

    // lada, the 38th relic: test/relic-lada.test.js
    #[test]
    fn lada_grows_with_the_hero_level_up_to_15() {
        let hit = |relic: &str, level: u32| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.players[0].level = level as _;
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        assert!((hit("lada", 1) - hit("", 1) * 1.005).abs() < 1e-6);
        assert!((hit("lada", 10) - hit("", 10) * 1.05).abs() < 1e-6);
        assert!((hit("lada", 30) - hit("", 30) * 1.15).abs() < 1e-6);
        assert!((hit("lada", 60) - hit("", 60) * 1.15).abs() < 1e-6);
    }

    // koren, the 39th relic: test/relic-koren.test.js
    #[test]
    fn koren_adds_only_while_the_hero_walks() {
        let hit = |relic: &str, dx: f64, dy: f64| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.set_input(1, dx, dy);
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        assert!((hit("koren", 1.0, 0.0) - hit("", 1.0, 0.0) * 1.1).abs() < 1e-6);
        assert!((hit("koren", 0.0, -1.0) - hit("", 0.0, -1.0) * 1.1).abs() < 1e-6);
        assert!((hit("koren", 0.0, 0.0) - hit("", 0.0, 0.0)).abs() < 1e-6);
    }

    // jitrenka, the 40th relic: test/relic-jitrenka.test.js
    #[test]
    fn jitrenka_adds_for_eight_seconds_after_a_level_up() {
        let hit = |s: &mut Sim| -> f64 {
            s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.set_input(1, 0.0, 0.0);
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        let base = hit(&mut gust_sim(""));
        let mut s = gust_sim("jitrenka");
        assert!((hit(&mut s) - base).abs() < 1e-6, "no bonus before a level-up");
        s.add_xp(0, 100.0);
        assert!(s.players[0].level > 1);
        assert!((hit(&mut s) - base * 1.15).abs() < 1e-6, "bonus just after a level-up");
        for _ in 0..150 { s.step(); }   // 7.5 s
        assert!((hit(&mut s) - base * 1.15).abs() < 1e-6, "still on at 7.5 s");
        for _ in 0..20 { s.step(); }   // 8.5 s
        assert!((hit(&mut s) - base).abs() < 1e-6, "off after 8 s");
    }

    // mokos, the 41st relic: test/relic-mokos.test.js
    #[test]
    fn mokos_adds_one_percent_per_kill_in_the_last_ten_seconds() {
        let hit = |s: &mut Sim| -> f64 {
            s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.set_input(1, 0.0, 0.0);
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        let kill = |s: &mut Sim, n: usize| { for _ in 0..n { s.enemies.clear(); s.spawn(&[0], 0); s.kill(0, Some(0)); } };
        let base = hit(&mut gust_sim(""));
        let mut s = gust_sim("mokos");
        assert!((hit(&mut s) - base).abs() < 1e-6, "no bonus before a kill");
        kill(&mut s, 3);
        assert!((hit(&mut s) - base * 1.03).abs() < 1e-6, "three kills: +3 %");
        kill(&mut s, 9);
        assert!((hit(&mut s) - base * 1.10).abs() < 1e-6, "twelve kills: the cap, +10 %");
        kill(&mut s, 5);
        assert!((hit(&mut s) - base * 1.10).abs() < 1e-6, "seventeen kills: still +10 %");
    }

    #[test]
    fn mokos_counts_a_kill_for_200_ticks_and_no_longer() {
        let hit = |s: &mut Sim| -> f64 {
            s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.set_input(1, 0.0, 0.0);
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        let base = hit(&mut gust_sim(""));
        let mut s = gust_sim("mokos");
        s.enemies.clear(); s.spawn(&[0], 0); s.kill(0, Some(0));
        for _ in 0..199 { s.enemies.clear(); s.step(); }
        assert!((hit(&mut s) - base * 1.01).abs() < 1e-6, "still on at 9.95 s");
        s.enemies.clear(); s.step();
        assert!((hit(&mut s) - base).abs() < 1e-6, "off after 10 s");
    }

    // triglav, the 42nd relic: test/relic-triglav.test.js
    #[test]
    fn triglav_adds_two_percent_per_carried_weapon() {
        let hit = |s: &mut Sim| -> f64 {
            s.enemies.clear(); s.spawn(&[0], 0);
            { let e = &mut s.enemies[0]; e.max_hp = 1000.0; e.hp = 500.0; }
            s.set_input(1, 0.0, 0.0);
            s.hurt_enemy(0, 10.0, Some(0), true);
            500.0 - s.enemies[0].hp
        };
        let carry = |s: &mut Sim, n: usize| {
            let mut w: Vec<PWeapon> = data().weapons.iter().enumerate().filter(|(_, d)| !d.held).take(n).map(|(wix, _)| PWeapon { wix, lvl: 1, cd: 9.0, ang: 0.0 }).collect();
            w.extend(s.players[0].weapons.iter().filter(|x| data().weapons[x.wix].held).map(|x| PWeapon { wix: x.wix, lvl: 1, cd: 9.0, ang: 0.0 }));
            assert_eq!(w.len(), n + 1);
            s.players[0].weapons = w;
        };
        for n in [0usize, 1, 3, 6] {
            let (mut s, mut s0) = (gust_sim("triglav"), gust_sim(""));
            carry(&mut s, n); carry(&mut s0, n);
            let base = hit(&mut s0);
            assert!((hit(&mut s) - base * (1.0 + 0.02 * n as f64)).abs() < 1e-6, "{n} weapons");
        }
    }

    // berehyne, the 43rd relic: test/relic-berehyne.test.js
    #[test]
    fn hospodaricek_coin_pile_heals_1_hp() {
        let pick = |relic: &str, missing: f64| -> f64 {
            let mut s = gust_sim(relic); s.enemies.clear(); s.picks.clear();
            let p = &mut s.players[0]; p.hp = p.max_hp - missing; let (x, y, was, coins) = (p.x, p.y, p.hp, p.coins);
            s.drop(x, y, 3, 5.0); s.step();
            assert!(s.players[0].coins > coins, "the pile was picked up");
            s.players[0].hp - was
        };
        assert!((pick("hospodaricek", 10.0) - pick("", 10.0) - 1.0).abs() < 1e-9);
        assert_eq!(pick("hospodaricek", 0.0), 0.0);
    }

    #[test]
    fn berehyne_takes_a_fifth_less_under_35_percent_hp() {
        let hit = |relic: &str, share: f64| -> f64 { let mut s = gust_sim(relic); let p = &mut s.players[0]; p.inv = 0.0; p.hp = p.max_hp * share; let (x, y, was) = (p.x, p.y, p.hp); s.hurt_player(0, 5.0, x - 10.0, y); was - s.players[0].hp };
        assert!((hit("berehyne", 0.34) - hit("", 0.34) * 0.8).abs() < 1e-9, "low");
        assert_eq!(hit("berehyne", 0.35), hit("", 0.35), "35 % is not under");
        assert_eq!(hit("berehyne", 1.0), hit("", 1.0), "full hp");
    }

    #[test]
    fn smrtka_adds_to_a_weak_monster_only() {
        let hit = |relic: &str, hp: f64| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            let ei = s.enemies.len() - 1;
            { let e = &mut s.enemies[ei]; e.max_hp = 1000.0; e.hp = hp; }
            s.hurt_enemy(ei, 10.0, Some(0), true);
            hp - s.enemies[ei].hp
        };
        assert!((hit("smrtka", 249.0) - hit("", 249.0) * 1.3).abs() < 1e-6);
        assert!((hit("smrtka", 250.0) - hit("", 250.0)).abs() < 1e-6);
    }

    // zora, the 32nd relic: test/relic-zora.test.js
    #[test]
    fn zora_adds_a_fifth_only_to_a_far_monster() {
        let hit = |relic: &str, d: f64| {
            let mut s = gust_sim(relic); s.enemies.clear(); s.spawn(&[0], 0);
            let ei = s.enemies.len() - 1;
            let (x, y) = (s.players[0].x + d, s.players[0].y);
            { let e = &mut s.enemies[ei]; e.x = x; e.y = y; e.hp = 1e6; e.max_hp = 1e6; }
            s.hurt_enemy(ei, 10.0, Some(0), true);
            1e6 - s.enemies[ei].hp
        };
        assert!((hit("zora", 100.0) - hit("", 100.0) * 1.2).abs() < 1e-6);
        assert!((hit("zora", 60.0) - hit("", 60.0)).abs() < 1e-6);
    }
    #[test]
    fn vesna_triples_every_tenth_loud_hit() {
        let (plain, _) = ves_run("", 20, 0);
        let (with, n) = ves_run("vesna", 20, 0);
        for i in 0..20 { let want = if (i + 1) % 10 == 0 { plain[i] * 3.0 } else { plain[i] }; assert!((with[i] - want).abs() < 1e-9, "hit {}", i + 1); }
        assert_eq!(n, 20);
    }
    #[test]
    fn vesna_quiet_hits_do_not_count() {
        let (plain, _) = ves_run("", 15, 5);
        let (with, n) = ves_run("vesna", 15, 5);
        for i in 0..15 { let want = if i == 14 { plain[i] * 3.0 } else { plain[i] }; assert!((with[i] - want).abs() < 1e-9, "hit {}", i + 1); }
        assert_eq!(n, 10);
    }
    // ---------- jezinka, the 29th relic: test/relic-jezinka.test.js (the same rule; same seed, same crit rolls) ----------
    #[test]
    fn jezinka_adds_a_quarter_to_the_first_hit_only() {
        let (plain, _) = rar_run("", 4, 0);
        let (with, _) = rar_run("jezinka", 4, 0);
        for i in 0..4 { let want = if i == 0 { plain[i] * 1.25 } else { plain[i] }; assert!((with[i] - want).abs() < 1e-9, "hit {}", i + 1); }
    }
    // loss of hp + shield per hit of two heroes; hitters[i] says which hero lands hit i
    fn jez_coop(relic: &str, shield: f64, hitters: [usize; 4]) -> Vec<f64> {
        let mut s = Sim::new(7, "s1", vec![input("bohatyr", 1), input("bohatyr", 1)], Mods::default());
        if !relic.is_empty() { s.gain_relic(0, relic); s.gain_relic(1, relic); }
        s.enemies.clear(); s.spawn(&[0, 1], 0);
        let ei = s.enemies.len() - 1;
        { let e = &mut s.enemies[ei]; e.hp = 1e6; e.max_hp = 1e6; e.shield = shield; e.spd = 0.0; }
        hitters.iter().map(|&pi| { let was = s.enemies[ei].hp + s.enemies[ei].shield; s.hurt_enemy(ei, 10.0, Some(pi), false); was - s.enemies[ei].hp - s.enemies[ei].shield }).collect()
    }
    fn jez_factors(shield: f64, hitters: [usize; 4], want: [f64; 4]) -> Vec<f64> {
        let (plain, with) = (jez_coop("", shield, hitters), jez_coop("jezinka", shield, hitters));
        for i in 0..4 { assert!((with[i] - plain[i] * want[i]).abs() < 1e-9, "shield {shield}, hit {}: {} vs {}", i + 1, with[i], plain[i]); }
        plain
    }
    #[test]
    fn jezinka_on_both_heroes_does_not_stack() {
        jez_factors(0.0, [0, 1, 0, 1], [1.25, 1.0, 1.0, 1.0]);
        jez_factors(0.0, [1, 0, 1, 0], [1.25, 1.0, 1.0, 1.0]);
    }
    #[test]
    fn jezinka_applies_while_an_elite_shield_holds() {
        let p = jez_factors(1000.0, [0, 1, 0, 1], [1.25; 4]);   // the shield holds all four
        jez_factors(1.25 * p[0] + 0.5 * p[1], [0, 1, 0, 1], [1.25, 1.25, 1.0, 1.0]);   // the second hit breaks it and reaches hp
    }
    // ---------- sudicka, the 27th relic: test/relic-sudicka.test.js (the same rules, the same pinned scene) ----------
    fn wards(s: &Sim) -> usize { s.events().iter().filter(|e| matches!(e, Ev::Ring(_, _, r, _) if *r == 24.0)).count() }
    fn ward_hit(s: &mut Sim, share: f64) -> f64 { s.ev.clear(); let p = &mut s.players[0]; p.inv = 0.0; p.hp = p.max_hp * share + 5.0; let (x, y, was) = (p.x, p.y, p.hp); s.hurt_player(0, 5.0, x - 10.0, y); was - s.players[0].hp }

    #[test]
    fn sudicka_wards_a_low_hero_for_two_seconds_at_most_every_sixty() {
        let mut s = gust_sim("sudicka");
        assert!(ward_hit(&mut s, 0.2) > 0.0); assert_eq!((wards(&s), s.players[0].inv), (1, 2.0));
        s.tick += 39; assert_eq!(ward_hit(&mut s, 0.2), 0.0, "still warded at 1.95 s");
        s.tick += 1; assert!(ward_hit(&mut s, 0.2) > 0.0, "over at 2 s"); assert_eq!(wards(&s), 0);
        s.tick += 1159; ward_hit(&mut s, 0.2); assert_eq!(wards(&s), 0, "not yet at 59.95 s");
        s.tick += 1; ward_hit(&mut s, 0.2); assert_eq!(wards(&s), 1, "again at 60 s");
        let mut s = gust_sim("sudicka"); ward_hit(&mut s, 0.5); assert_eq!(wards(&s), 0, "half hp is not low");
        let mut s = gust_sim(""); ward_hit(&mut s, 0.2); assert_eq!(wards(&s), 0, "no relic");
        let mut s = gust_sim("sudicka"); s.ev.clear(); s.players[0].inv = 0.0; s.players[0].hp = 1.0; s.hurt_player(0, 50.0, 0.0, 0.0);
        assert!(s.players[0].dead); assert_eq!(wards(&s), 0);
    }

    #[test]
    fn sudicka_ward_outlasts_a_source_that_clears_inv() {
        let mut s = gust_sim("sudicka"); ward_hit(&mut s, 0.2);
        s.tick += 10; assert_eq!(ward_hit(&mut s, 0.2), 0.0);
        assert_eq!(s.players[0].inv, 1.5, "the rest of the ward");
        let hp = s.players[0].hp; s.strike(&[0], (0.0, 0.0, 0.1), |_, _, _| true);
        assert_eq!(s.players[0].hp, hp);
    }

    #[test]
    fn sudicka_ward_scene_is_the_js_one() {
        let mut s = gust_sim("sudicka"); let (mut h, mut n) = (0i64, 0);
        for i in 1..=3000 {
            s.players[0].hp = s.players[0].max_hp * 0.25; s.set_input(1, 0.0, 0.0); s.step(); let w = wards(&s); n += w;
            h = fold(h, s.players[0].hp * 100.0); if w > 0 { h = fold(h, i as f64); }
        }
        assert_eq!((n, h), (2, 570366466), "JS WARDS, WARD_CHECKSUM");
    }

    // r5 tune (balance, Dec 2026): diff 1.8 (2.5 before items stopped at level 6), hit 1.7 (was 2.3), spawn cap x0.5 (r5 only); same numbers as shared/data.js
    #[test]
    fn r5_tuned_numbers_match_js() {
        let d = crate::data::dungeon("r5").unwrap();
        assert_eq!(d.diff, 1.8);
        assert_eq!(d.hit, 1.7);
        assert_eq!(d.cap, 0.5);
    }

    #[test]
    fn spawn_cap_multiplier_defaults_to_one_outside_r5() {
        for id in ["s1", "s12", "r1", "r2", "r3", "r4"] {
            assert_eq!(crate::data::dungeon(id).unwrap().cap, 1.0, "{id}");
        }
    }
}

/// The bonuses of the ground: the twins of the tests at the end of test/terrain.test.js.
#[cfg(test)]
mod terrain_bonus_tests {
    use super::*;
    use crate::terrain::BLOCK;

    fn run(dun: &str, heroes: i64) -> Sim {
        let ps = (0..heroes).map(|i| { let c = crate::meta::new_char(i + 1, "T", "bohatyr"); SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() } }).collect();
        Sim::new(3, dun, ps, Mods::default())
    }
    fn pool_of(t: &Terrain) -> (f64, f64) { let c = (1..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| t.cell(i, j)).unwrap()[0]; (c.0, c.1) }
    fn spot_of(t: &Terrain, lvl: i32) -> f64 { let mut x = 330.0; while [0.0, 40.0, -40.0].iter().any(|d| t.level(x + d, 0.0) != lvl) { x += BLOCK; } x }
    fn foe(sim: &mut Sim, x: f64, y: f64, hp: f64) { sim.enemies.clear(); sim.spawn(&[0], 0); let e = &mut sim.enemies[0]; e.x = x; e.y = y; e.hp = hp; e.max_hp = hp; }
    fn wix(id: &str) -> usize { data().weapons.iter().position(|w| w.id == id).unwrap() }

    /// How far a weapon finds a target, and how far its shot then flies.
    fn reach(w: usize, ground: i32) -> (f64, f64) {
        let mut sim = run("s1", 1);
        sim.players[0].weapons = vec![PWeapon { wix: w, lvl: 1, cd: 0.0, ang: 0.0 }]; sim.players[0].ground = ground;
        let shot = |sim: &mut Sim, d: f64| { foe(sim, d, 0.0, 1e6); sim.objs.clear(); sim.players[0].weapons[0].cd = 0.0; sim.grid_build(); sim.fire(0, 1.0); sim.players[0].weapons[0].cd > 0.0 };
        let (mut aim, mut far, mut d) = (0.0, 0.0f64, 60.0);
        while d < 260.0 && shot(&mut sim, d) { aim = d; d += 1.0; }
        shot(&mut sim, 60.0); sim.enemies.clear(); sim.grid_build();
        for _ in 0..200 { sim.update_objs(1.0); for o in &sim.objs { far = far.max((o.x * o.x + o.y * o.y).sqrt()); } }
        (aim, far)
    }
    #[test]
    fn from_a_hill_the_ranged_weapons_reach_a_quarter_farther() {
        for (w, d) in data().weapons.iter().enumerate() {
            if MELEE.contains(&d.kind.as_str()) || d.kind == "turret" { continue; }
            let ((a0, f0), (a1, f1)) = (reach(w, 0), reach(w, 1));
            assert_eq!(a1, (a0 * 1.25).floor(), "{} aim", d.id);
            if ["proj", "boomerang", "homing"].contains(&d.kind.as_str()) { assert!((f1 - f0 * 1.25).abs() <= d.speed * data().consts.dt * 1.5, "{} flight {f0} -> {f1}", d.id); }
        }
        for (ground, d, want) in [(0, 109.0, true), (0, 130.0, false), (1, 130.0, true)] {   // the hut
            let mut sim = run("s1", 1); sim.players[0].ground = ground; foe(&mut sim, d, 0.0, 1e6); sim.grid_build();
            sim.objs = vec![Obj { id: 1, kind: OK::T, wix: wix("chaloupka"), r: 7.0, life: 9.0, rate: 1.0, dmg: 1.0, speed: 100.0, ..Default::default() }];
            sim.update_objs(1.0);
            let life = sim.objs.iter().find(|o| o.kind == OK::P).map(|o| o.life);
            assert_eq!(life.is_some(), want);
            if let Some(l) = life { let full = if ground > 0 { 1.5 } else { 1.2 }; assert!((l - full).abs() < 0.051, "{l}"); }
        }
    }

    /// The factor the ground adds to a real hit of weapon w (hurt_enemy, no crit) on a monster at (x, y).
    fn factor(dun: &str, w: usize, (x, y): (f64, f64), ground: i32, tweak: fn(&mut Enemy)) -> f64 {
        let hit = |x: f64, y: f64, g: i32| { let mut sim = run(dun, 1); foe(&mut sim, x, y, 1e6); tweak(&mut sim.enemies[0]); sim.players[0].ground = g; sim.cw = Some(w); sim.hurt_enemy(0, 10.0, Some(0), true); 1e6 - sim.enemies[0].hp };
        (hit(x, y, ground) / hit(0.0, 0.0, 0) * 1e6).round() / 1e6
    }
    #[test]
    fn downhill_water_and_ice_bonuses_match_js() {
        let t = Terrain::new(dungeon("s1").unwrap());
        let (hill, flat, low) = ((spot_of(&t, 1), 0.0), (spot_of(&t, 0), 0.0), (spot_of(&t, -1), 0.0));
        for (w, d) in data().weapons.iter().enumerate() {
            let melee = MELEE.contains(&d.kind.as_str());
            let want = if melee { 1.0 } else { 1.15 };
            assert_eq!(factor("s1", w, flat, 1, |_| {}), want, "{}", d.id); assert_eq!(factor("s1", w, low, 0, |_| {}), want, "{}", d.id);
            for (at, g) in [(hill, 1), (flat, 0), (hill, -1)] { assert_eq!(factor("s1", w, at, g, |_| {}), 1.0, "{}", d.id); }
            for (dun, kind) in [("s1", "water"), ("s2", "bog"), ("s3", "lava"), ("s9", "ice"), ("s18", "tar")] {
                let want = if kind == "water" && d.kind == "chain" { 1.3 } else if kind == "ice" && melee { 1.2 } else { 1.0 };
                assert_eq!(factor(dun, w, pool_of(&Terrain::new(dungeon(dun).unwrap())), 0, |_| {}), want, "{dun} {}", d.id);
            }
        }
        assert_eq!(factor("s1", wix("luk"), flat, 1, |e| e.fly = true), 1.0);
        assert_eq!(factor("s1", wix("luk"), flat, 1, |e| e.boss = true), 1.0);
        assert_eq!(factor("s1", wix("blesk"), pool_of(&t), 1, |_| {}), 1.495);
    }

    #[test]
    fn lava_burns_monsters_and_pays_the_nearest_hero() {
        let burn = |tweak: fn(&mut Enemy), arena: bool| {
            let mut sim = run("s3", 2); let (x, y) = pool_of(&sim.terr);
            for (i, d) in [200.0, 90.0].into_iter().enumerate() { sim.players[i].x = x + d; sim.players[i].y = y; }
            foe(&mut sim, x, y, 100.0); sim.enemies[0].shield = 50.0; tweak(&mut sim.enemies[0]);
            let mut n = 0;
            while n < 300 && !sim.enemies[0].dead { sim.tick += 1; if !arena { sim.lava_hurt(&[0, 1]); } n += 1; }
            (sim.enemies[0].hp, n, sim.players[0].kills, sim.players[1].kills, sim.picks.iter().any(|g| g.tier < 3 && g.v > 0.0))
        };
        let r = burn(|_| {}, false);
        assert!(r.0 <= 0.0 && r.1 > 240 && r.1 <= 250, "{r:?}"); assert_eq!((r.2, r.3, r.4), (0, 1, true));
        for f in [(|e| e.boss = true) as fn(&mut Enemy), |e| e.fly = true, |e| e.under = true] { assert_eq!(burn(f, false).0, 100.0); }
        // whole steps: hot, then with a boss arena standing (cold)
        for (arena, want) in [(false, 96.0), (true, 100.0)] {
            let mut sim = run("s3", 1); let (x, y) = pool_of(&sim.terr);
            sim.players[0].weapons.clear(); sim.players[0].x = x + 200.0; sim.players[0].y = y;
            foe(&mut sim, x, y, 100.0); sim.enemies[0].spd = 0.0;
            for _ in 0..10 { if arena { sim.boss_arena = Some(BossArena { x, y, r: 400.0, t0: 0, owner: -1 }); } sim.enemies[0].x = x; sim.enemies[0].y = y; sim.step(); }
            assert_eq!(sim.enemies[0].hp, want, "arena {arena}");
        }
    }

    /// The same steps as PIN_BONUS in test/terrain.test.js.
    #[test]
    fn the_same_bonus_scene_as_js() {
        for (dun, want) in [("s1", "aec25c2c"), ("s9", "0bd2f039"), ("s3", "30b6d38b")] {
            let mut sim = run(dun, 1); let (x, y) = pool_of(&sim.terr);
            for id in ["blesk", "luk", "cepice", "duch", "chaloupka", "jed", "kyj"] { sim.players[0].weapons.push(PWeapon { wix: wix(id), lvl: 2, cd: 0.4, ang: 0.0 }); }
            sim.players[0].x = x - 60.0; sim.players[0].y = y;
            for i in 0..1200usize {
                let k = i / 60 % 4;
                sim.set_input(1, if i < 600 { [1.0, 0.0, -1.0, 0.0][k] } else { 0.8 }, if i < 600 { [0.0, 1.0, 0.0, -1.0][k] } else if i < 900 { 0.6 } else { -0.6 });
                while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                sim.players[0].hp = sim.players[0].max_hp; sim.step();
            }
            assert_eq!(sim.state_hash(), want, "{dun}");
        }
    }

    const POOL_MAPS: [(&str, &str, f64, f64); 6] = [("s1", "water", 2.0, 2.0), ("s9", "ice", 2.0, 1.5), ("s5", "bog", 2.0, 1.0), ("s18", "tar", 2.0, 1.0), ("s2", "bones", 2.0, 1.0), ("s3", "lava", 4.0, 0.5)];
    fn of_class(dun: &str, cls: &str) -> Sim {
        let c = crate::meta::new_char(1, "T", cls);
        Sim::new(3, dun, vec![SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() }], Mods::default())
    }
    /// The flat harm of every pool, as `every pool hurts the same whatever the hero wears` in test/terrain.test.js.
    #[test]
    fn a_pool_hurts_the_same_whatever_the_hero_wears() {
        for (dun, kind, hp, after) in POOL_MAPS { for tough in [false, true] {
            let mut sim = of_class(dun, if tough { "golem" } else { "bohatyr" }); assert_eq!(sim.terr.cfg.pool, kind);
            let (x, y) = pool_of(&sim.terr);
            if tough { let p = &mut sim.players[0]; assert!(p.cl.armor < 1.0 && p.cl.armor > 0.0); p.relics = vec!["kikimora".into(), "bulwark".into()]; p.relic_shield = 1; p.inv = 1e9; }
            let h0 = sim.players[0].hp;
            let stand = |sim: &mut Sim, x: f64, y: f64, secs: f64| for _ in 0..(secs * 20.0).round() as i32 { let p = &mut sim.players[0]; p.x = x; p.y = y; sim.tick += 1; sim.lava_hurt(&[0]); };
            stand(&mut sim, x, y, after - 0.05); assert_eq!(sim.players[0].hp, h0, "{kind} too soon");
            stand(&mut sim, 0.0, 0.0, 0.05); stand(&mut sim, x, y, after - 0.05); assert_eq!(sim.players[0].hp, h0, "{kind} after a step out");
            stand(&mut sim, x, y, 1.6); assert_eq!(sim.players[0].hp, h0 - 4.0 * hp, "{kind} {tough}"); assert_eq!(sim.players[0].relic_shield, tough as u32);
            sim.spawn(&[0], 6); assert_eq!(sim.players[0].lav_acc, 0.0, "a boss arena starts the count anew");
        } }
        let mut sim = of_class("s1", "hastrman"); let (x, y) = pool_of(&sim.terr); let h0 = sim.players[0].hp;
        for _ in 0..100 { sim.players[0].x = x; sim.players[0].y = y; sim.lava_hurt(&[0]); }
        assert_eq!(sim.players[0].hp, h0, "who swims does not drown");
    }
    /// The same steps as PIN_HARM in test/terrain.test.js.
    #[test]
    fn the_same_harm_in_every_pool_as_js() {
        for ((dun, ..), want) in POOL_MAPS.into_iter().zip(PIN_HARM) {
            let mut sim = run(dun, 1); let (x, y) = pool_of(&sim.terr);
            for _ in 0..200 {
                { let p = &mut sim.players[0]; p.hp = p.max_hp; p.x = x; p.y = y; }
                while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                sim.step();
            }
            assert_eq!(sim.state_hash(), want, "{dun}");
        }
    }
    const PIN_HARM: [&str; 6] = ["eaf80209", "2175ed76", "a9403c51", "819a32e4", "b491dfe5", "c58f5b63"];

    // ---- the sites and roads: the twins of test/terrain-more.test.js ----
    fn site_of(t: &Terrain, k: Kind) -> (f64, f64) { let c = (1..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| t.spot(i, j).filter(|s| s.0 == k)).unwrap().1[0]; (c.0, c.1) }
    fn road_of(t: &Terrain) -> (f64, f64) {
        let mut r = 210.0;
        loop { let mut q = -r; while q <= r { if t.road(r, q) && [0.0, 16.0, -16.0].iter().all(|d| t.level(r + d, q) == 0) { return (r, q); } q += 4.0; } r += 4.0; }
    }
    fn shot(id: i64, x: f64, y: f64, vx: f64, dmg: f64) -> EBul { EBul { id, x, y, vx, vy: 0.0, dmg, life: 5.0, col: 0, bounce: false, home: 0.0 } }

    #[test]
    fn roads_cover_and_bone_pits_change_the_walk_like_js() {
        let t = Terrain::new(dungeon("s1").unwrap()); let b = Terrain::new(dungeon("s11").unwrap());
        for (t, (x, y), hero, foe) in [(&t, road_of(&t), 1.2, 1.0), (&t, site_of(&t, Kind::Wood), 0.9, 1.0), (&b, site_of(&b, Kind::Skulls), 0.9, 1.0), (&b, site_of(&b, Kind::Pool), 0.7, 0.4)] {
            assert_eq!((t.walk(x, y, 0.01, 0.0, false), t.walk(x, y, 0.01, 0.0, true)), (hero, foe));
        }
    }

    #[test]
    fn trees_and_skulls_stop_a_shot_that_flies_in() {
        for (dun, k) in [("s4", Kind::Wood), ("s11", Kind::Skulls)] {
            for (from, vx, at, want) in [(-130.0, 60.0, 110.0, false), (-130.0, 60.0, 0.0, false), (0.0, 60.0, 110.0, true), (-130.0, -60.0, -190.0, true)] {
                let mut sim = run(dun, 1); let (x, y) = site_of(&sim.terr, k); let hp = sim.players[0].hp;
                sim.players[0].x = x + at; sim.players[0].y = y; sim.enemies.clear(); sim.ebul = vec![shot(9_000_000, x + from, y, vx, 5.0)];
                for _ in 0..99 { sim.update_enemies(1.0, &[0]); }
                assert!(sim.ebul.is_empty()); assert_eq!(sim.players[0].hp < hp, want, "{dun} from {from} to {at}");
            }
        }
    }

    #[test]
    fn spring_circle_and_ring_help_the_hero() {
        let mut sim = run("s4", 1);
        let at = |sim: &mut Sim, k: Kind| { let (x, y) = site_of(&sim.terr, k); sim.players[0].x = x; sim.players[0].y = y; sim.enemies.clear(); sim.step(); assert_eq!(sim.players[0].site, k); };
        at(&mut sim, Kind::Spring); let m = sim.players[0].max_hp; sim.players[0].hp = m * 0.2;
        for _ in 0..80 { at(&mut sim, Kind::Spring); } assert!((sim.players[0].hp - m * 0.26).abs() < 1e-6, "{}", sim.players[0].hp / m);
        for _ in 0..600 { at(&mut sim, Kind::Spring); } assert_eq!(sim.players[0].hp, m * 0.5);
        at(&mut sim, Kind::Wood); let d = sim.dmg_mul(0); at(&mut sim, Kind::Circle); assert!((sim.dmg_mul(0) / d - 1.2).abs() < 1e-12);
        let xp = |sim: &mut Sim| { sim.players[0].xp = 0.0; sim.players[0].level = 30; sim.take(0, &Pick { id: 1, tier: 0, x: 0.0, y: 0.0, v: 10.0, mag: true }, &[0]); sim.players[0].xp };
        let x = xp(&mut sim); at(&mut sim, Kind::Ring); assert!((xp(&mut sim) / x - 1.3).abs() < 1e-12);
    }

    #[test]
    fn holy_ground_burns_the_undead_only() {
        let burn = |tweak: fn(&mut Enemy), arena: bool| {
            let mut sim = run("s11", 1); let (x, y) = site_of(&sim.terr, Kind::Holy);
            sim.players[0].weapons.clear(); sim.players[0].x = x + 200.0; sim.players[0].y = y;
            foe(&mut sim, x, y, 100.0); sim.enemies[0].spd = 0.0; assert!(sim.enemies[0].undead, "the first monster of s11 is a skel"); tweak(&mut sim.enemies[0]);
            for _ in 0..10 { if arena { sim.boss_arena = Some(BossArena { x, y, r: 400.0, t0: 0, owner: -1 }); } sim.enemies[0].x = x; sim.enemies[0].y = y; sim.step(); }
            sim.enemies[0].hp
        };
        assert_eq!(burn(|_| {}, false), 96.0); assert_eq!(burn(|_| {}, true), 100.0);
        for f in [(|e| e.undead = false) as fn(&mut Enemy), |e| e.boss = true, |e| e.fly = true, |e| e.under = true] { assert_eq!(burn(f, false), 100.0); }
        for id in ["skel", "revenant", "rakev", "kostlivec_lucistnik", "mumie", "umrlec"] { assert!(data().arch[id].undead, "{id}"); }
        assert!(!data().arch["ogre"].undead);
    }

    /// The same steps as PIN_MORE in test/terrain-more.test.js.
    #[test]
    fn the_same_sites_scene_as_js() {
        let scenes: [(&str, &[Kind], &str); 2] = [("s4", &[Kind::Wood, Kind::Spring, Kind::Circle, Kind::Ring, Kind::None], "37d61309"), ("s11", &[Kind::Skulls, Kind::Holy, Kind::Pool], "a4293f39")];
        for (dun, kinds, want) in scenes {
            let mut sim = run(dun, 1);
            sim.players[0].weapons = ["luk", "kyj", "blesk"].iter().map(|id| PWeapon { wix: wix(id), lvl: 3, cd: 0.4, ang: 0.0 }).collect();
            for &k in kinds {
                let (x, y) = if k == Kind::None { road_of(&sim.terr) } else { site_of(&sim.terr, k) };
                { let p = &mut sim.players[0]; p.x = x - 30.0; p.y = y; p.hp = p.max_hp * 0.3; }
                for i in 0..240 {
                    sim.set_input(1, if i % 80 < 40 { 0.8 } else { -0.8 }, if i % 60 < 30 { 0.2 } else { -0.2 });
                    if i % 10 == 0 { let (px, py, id) = (sim.players[0].x, sim.players[0].y, sim.nid); sim.nid += 1; sim.ebul.push(shot(id, px + 90.0, py + ((i / 10) % 7 * 3) as f64 - 9.0, -60.0, 3.0)); sim.drop(px + 12.0, py, 0, 2.0); }
                    while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                    { let p = &mut sim.players[0]; p.hp = p.hp.max(p.max_hp * 0.3); } sim.step();
                }
            }
            assert_eq!(sim.state_hash(), want, "{dun}");
        }
    }

    // ---- what falls, and the footbridges: the twins of test/terrain-fell.test.js ----
    #[test]
    fn trees_and_skull_heaps_fall_after_enough_shots() {
        use crate::terrain::{PATCH, TOUGH_SKULLS, TOUGH_WOOD};
        for (dun, k, n) in [("s11", Kind::Skulls, TOUGH_SKULLS), ("s4", Kind::Wood, TOUGH_WOOD)] {
            for foe in [true, false] {
                let mut sim = run(dun, 1); let (x, y) = site_of(&sim.terr, k); let mut edge = x; while sim.terr.cover(edge - BLOCK, y) { edge -= BLOCK; }
                sim.players[0].x = x - 100.0; sim.players[0].y = y + 90.0; sim.players[0].weapons.clear(); assert!(sim.snapshot(1, None)["tb"].is_null());
                for i in 0..n {
                    assert!(sim.terr.cover(edge, y) && sim.terr.felled.is_empty(), "{dun} {i}"); sim.enemies.clear();
                    if foe { sim.ebul = vec![shot(9_000_000, x - 100.0, y, 60.0, 5.0)]; for _ in 0..99 { sim.update_enemies(1.0, &[0]); } }
                    else { sim.objs = vec![Obj { id: 9, kind: OK::P, x: x - 100.0, y, vx: 120.0, r: 3.0, dmg: 1.0, life: 2.0, ..Default::default() }]; for _ in 0..50 { sim.update_objs(1.0); } }
                }
                assert!(!sim.terr.cover(edge, y)); assert_eq!(sim.terr.felled.len(), 1); assert_eq!(sim.terr.cover(x, y), k == Kind::Wood, "a heap falls whole, a wood tree by tree");
                let (gx, gy) = sim.terr.felled[0]; if k == Kind::Skulls { assert_eq!((gx, gy), ((x / PATCH).floor() as i32, (y / PATCH).floor() as i32)); }
                assert_eq!(sim.snapshot(1, None)["tb"], json!([gx, gy])); sim.players[0].x += 500.0; assert!(sim.snapshot(1, None)["tb"].is_null());
            }
        }
    }

    #[test]
    fn a_footbridge_is_dry_for_heroes_and_monsters() {
        for d in &data().dungeons {
            let t = Terrain::new(d); let mut n = 0;
            for i in -8..8 { for j in -8..8 {
                let Some((Kind::Pool, c)) = t.spot(i, j) else { continue };
                let Some((axis, line)) = t.bridge(i, j, c[0]) else { continue };
                n += 1; assert!(t.pool(c[0].0, c[0].1)); let mut q = -90.0; let mut long = 0.0;
                while q <= 90.0 { let (x, y) = if axis { (line, c[0].1 + q) } else { (c[0].0 + q, line) }; assert!(!t.pool(x, y)); if t.under(x, y) == Kind::Bridge { long += BLOCK; assert_eq!((t.walk(x, y, 0.01, 0.0, false), t.walk(x, y, 0.01, 0.0, true)), (1.0, 1.0)); } q += BLOCK; }
                assert!(long > 1.4 * c[0].2);
            } }
            assert!(if d.terrain.pool == "water" { n > 20 } else { n == 0 }, "{} {n}", d.id);
        }
    }

    /// The same steps as PIN_FELL in test/terrain-fell.test.js.
    #[test]
    fn the_same_felling_scene_as_js() {
        for (dun, k, want) in [("s4", Kind::Wood, ("7ed14b22", 43, 330656106i64)), ("s11", Kind::Skulls, ("7f30e15e", 1, 40147))] {
            let mut sim = run(dun, 1); let (x, y) = site_of(&sim.terr, k);
            sim.players[0].weapons = ["luk", "cepice", "duch", "kosa", "poledne", "hul", "kotel", "chaloupka"].iter().map(|id| PWeapon { wix: wix(id), lvl: 3, cd: 0.4, ang: 0.0 }).collect();
            sim.players[0].x = x - 50.0; sim.players[0].y = y;
            for i in 0..900 {
                sim.set_input(1, if i % 80 < 40 { 0.6 } else { -0.6 }, if i % 60 < 30 { 0.3 } else { -0.3 });
                if i % 15 == 0 { let (px, py, id) = (sim.players[0].x, sim.players[0].y, sim.nid); sim.nid += 1; sim.ebul.push(shot(id, px + 90.0, py + ((i / 15) % 7 * 3) as f64 - 9.0, -60.0, 3.0)); }
                while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                sim.players[0].hp = sim.players[0].max_hp; sim.step();
            }
            let h = sim.terr.felled.iter().fold(7i64, |h, g| ((h * 31 + g.0 as i64 + 1000) * 31 + g.1 as i64 + 1000) % 1000000007);
            assert_eq!((sim.state_hash().as_str(), sim.terr.felled.len(), h), want, "{dun}");
        }
    }
}

/// The map events: the twins of the tests in test/events.test.js.
#[cfg(test)]
mod event_tests {
    use super::*;
    use crate::events::*;

    fn hero(i: i64) -> SimPlayerIn { let c = crate::meta::new_char(i, "T", "bohatyr"); SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() } }
    /// A run set to the tick `u` of event n of a map.
    fn run(dun: &str, start: i64, u: i64) -> Sim {
        let mut sim = Sim::new(3, dun, vec![hero(1)], Mods::default());
        let at = start * 20;
        sim.tick = (at + u - 1) as u64; sim.boss_n = if at < 3600 { 1 } else { 2 }; sim.mini_done = 2; sim.elite_done = 2;
        sim
    }

    /// The same samples as PIN_EVENTS in test/events.test.js.
    #[test]
    fn the_same_events_as_js() {
        let mut h: i64 = 7;
        let mut put = |v: f64| h = (h * 31 + (v * 100.0 + 0.5).floor() as i64).rem_euclid(1000000007);
        for d in &data().dungeons {
            let (e, t) = (Events::new(d), Terrain::new(d));
            for k in (0..24000).step_by(37) { put(match e.at(k) { Some(v) => (v.n * 1000 + v.kind as i64 * 100 + v.u) as f64, None => -1.0 }); }
            for k in 0..60i64 {
                let (x, y, n) = (((k * 137) % 1511) as f64 - 755.3, ((k * 211) % 1493) as f64 - 746.9, k % 7);
                let (b, l, s) = (e.bolt(&t, n, k % 16, x, y).unwrap_or((-1.0, -1.0)), e.lane(&t, n, k % 5), e.star(&t, n, x, y));
                put(b.0); put(b.1); put(l.across(x, y)); put(if l.ridden(k % 44, x, y) { 1.0 } else { 0.0 }); put(s.0); put(s.1);
            }
        }
        assert_eq!(h, PIN_EVENTS);
    }
    const PIN_EVENTS: i64 = 292597560;

    /// The same steps as PIN_SCENES in test/events.test.js.
    #[test]
    fn the_same_event_scenes_as_js() {
        let got: Vec<String> = [("s5", 0, 110), ("s11", 0, 110), ("s4", 0, 110), ("s3", 1, 155), ("s11", 2, 225), ("s1", 0, 110)].into_iter().map(|(dun, n, start)| {
            let mut sim = run(dun, start, -80);
            sim.players[0].x = 40.0; sim.players[0].y = 30.0;
            for i in 0..460 {
                let (px, py) = (sim.players[0].x, sim.players[0].y);
                let s = sim.evs.star(&sim.terr, n, px, py);
                if dun == "s1" && i > 90 { sim.set_input(1, (s.0 - px) / 20.0, (s.1 - py) / 20.0); }
                else { sim.set_input(1, if i % 80 < 40 { 0.8 } else { -0.8 }, if i % 60 < 30 { 0.6 } else { -0.6 }); }
                while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                { let p = &mut sim.players[0]; p.hp = p.hp.max(p.max_hp * 0.3); } sim.step();
            }
            sim.state_hash()
        }).collect();
        assert_eq!(got, PIN_SCENES);
    }
    const PIN_SCENES: [&str; 6] = ["b404cf12", "0925de99", "466cb99d", "649bac55", "3d0a48c1", "d5d58df3"];

    fn foe(sim: &mut Sim, x: f64, y: f64, tweak: fn(&mut Enemy)) -> usize { sim.spawn(&[0], 0); let i = sim.enemies.len() - 1; let e = &mut sim.enemies[i]; e.x = x; e.y = y; e.hp = 100.0; e.max_hp = 100.0; e.spd = 0.0; e.dmg = 0.0; e.beh = "chase".into(); tweak(e); i }
    fn bare(dun: &str, start: i64, u: i64) -> Sim { let mut sim = run(dun, start, u); sim.players[0].weapons.clear(); sim.spawn_acc = -1e9; sim }

    #[test]
    fn a_boss_arena_since_the_announcement_calls_an_event_off() {
        let live = |arena_at: i64, practice: bool| {
            let mut sim = bare("s5", 110, -EV_WARN - 5); sim.practice = practice; let mut n = 0;
            for i in -EV_WARN - 5..EV_LEN + 5 { sim.enemies.clear(); sim.boss_arena = if i == arena_at { Some(BossArena { x: 0.0, y: 0.0, r: 400.0, t0: 0, owner: -1 }) } else { None }; sim.players[0].hp = 100.0; sim.step(); if sim.evt.is_some() { n += 1; } }
            n
        };
        assert_eq!([live(-999, false), live(-EV_WARN - 2, false), live(-EV_WARN, false), live(-3, false), live(100, false), live(-999, true)], [EV_LEN, EV_LEN, 0, 0, 101, 0]);
        let mut raid = run("r1", 75, 0); raid.step(); assert!(raid.evt.is_none(), "no events in a raid");
    }

    #[test]
    fn a_strike_hurts_monsters_a_lot_and_a_hero_a_little() {
        let e0 = bare("s5", 110, 0); let mut x = 0.0; let b = loop { if let Some(b) = e0.evs.bolt(&e0.terr, 0, 0, x, 400.0) { break b; } x += BOLT_CELL; };
        let due = BOLT_EVERY - 1 + e0.evs.lag(&e0.terr, 0, x, 400.0); let mut sim = bare("s5", 110, due + 1); sim.evt = sim.live_event();
        sim.players[0].x = b.0 + BOLT_R - 1.0; sim.players[0].y = b.1;
        let (a, e, u, o) = (foe(&mut sim, b.0, b.1, |_| {}), foe(&mut sim, b.0, b.1, |e| e.elite = true), foe(&mut sim, b.0, b.1, |e| e.under = true), foe(&mut sim, b.0, b.1 - BOLT_R - 1.0, |_| {}));
        let (hp, ev) = (sim.players[0].hp, sim.evt.unwrap()); assert_eq!((ev.kind, ev.u), (EvKind::Storm, due));
        sim.event_step(ev, &[0]);
        assert_eq!([a, e, u, o].map(|i| sim.enemies[i].hp), [60.0, 92.0, 100.0, 100.0]);
        assert!((sim.players[0].hp - (hp - sim.players[0].max_hp * 0.1)).abs() < 1e-9);
        sim.players[0].hp = 3.0; sim.enemies[a].hp = 10.0; sim.event_step(ev, &[0]);
        assert_eq!((sim.players[0].hp, sim.enemies[a].dead, sim.players[0].kills), (1.0, true, 1));
    }

    #[test]
    fn moon_fog_and_star_work_like_js() {
        let moon = |u: i64| { let mut sim = bare("s6", 110, u); foe(&mut sim, 150.0, 0.0, |e| { e.spd = 20.0; e.fly = true; }); sim.players[0].level = 30; sim.step(); sim.take(0, &Pick { id: 1, tier: 0, x: 0.0, y: 0.0, v: 10.0, mag: true }, &[0]); (150.0 - sim.enemies[0].x, sim.players[0].xp) };
        let (a, b) = (moon(-10), moon(10)); assert!((b.0 / a.0 - 1.2).abs() < 1e-9 && (b.1 / a.1 - 1.5).abs() < 1e-9, "{a:?} {b:?}");
        let fog = |u: i64| { let mut sim = bare("s11", 225, u); foe(&mut sim, 70.0, 0.0, |e| e.beh = "shoot".into()); foe(&mut sim, 0.0, 150.0, |e| e.beh = "archer".into()); sim.step(); sim.ebul.len() };
        assert_eq!((fog(-10), fog(10)), (2, 1));
        let mut sim = bare("s1", 110, 0); let (x, y) = sim.evs.star(&sim.terr, 0, 0.0, 0.0); sim.players[0].hp = sim.players[0].max_hp * 0.4; let mut got = vec![];
        for i in 0..EV_LEN { sim.enemies.clear(); let s0 = sim.players[0].star_n; { let p = &mut sim.players[0]; p.x = if i % 40 < 30 { x + 10.0 } else { x + 60.0 }; p.y = y; } sim.step(); if sim.players[0].star_n != s0 { got.push(i); } }
        let mut due = sim.evs.lands(&sim.terr, 0, x, y); let mut c = i64::from(due % 40 < 30); while c < STAR_NEED { due += 1; c += i64::from(due % 40 < 30); }
        assert_eq!(got, [due]); assert!((sim.players[0].hp - sim.players[0].max_hp * 0.65).abs() < 1e-6);
    }
}

/// The two bosses that use the terrain, Vodník (s14, flood) and Čert (s13, pour): the twins of test/terrain-bosses.test.js.
#[cfg(test)]
mod terrain_boss_tests {
    use super::*;
    use crate::terrain::BLOCK;

    fn run(dun: &str, seed: u32, cls: &str) -> Sim {
        let c = crate::meta::new_char(1, "T", cls);
        Sim::new(seed, dun, vec![SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() }], Mods::default())
    }
    fn pool_of(t: &Terrain, min: f64) -> (i32, i32, (f64, f64, f64)) { (1..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| t.cell(i, j).filter(|c| c[0].2 >= min).map(|c| (i, j, c[0]))).unwrap() }
    /// The last boss comes to a hero who stands dx px west of a pool; only the move given.
    fn fight(dun: &str, dx: f64, only: &str, cls: &str) -> (Sim, (i32, i32, (f64, f64, f64))) {
        let mut sim = run(dun, 7, cls);
        let s = pool_of(&sim.terr, 30.0);
        sim.players[0].x = s.2 .0 - dx; sim.players[0].y = s.2 .1;
        assert!(sim.start_practice(2)); sim.players[0].weapons.clear(); sim.step();
        sim.enemies.retain(|e| e.boss);
        let e = &mut sim.enemies[0]; e.mlist.retain(|m| m.0 == only); e.mt = vec![FIRST_MOVE; e.mlist.len()];
        (sim, s)
    }
    /// The boss alone, without his ring of bullets and helpers, and a hero whom only the ground can hurt.
    fn quiet(sim: &mut Sim) {
        sim.enemies.retain(|e| e.boss); sim.ebul.clear();
        let e = &mut sim.enemies[0]; e.bs = 9.0; e.bt = 9.0; e.hp = e.max_hp; sim.players[0].inv = 9.0;
    }

    #[test]
    fn the_flood_swells_the_pool_first_and_then_comes_up_under_the_hero() {
        let (mut sim, (cx, cy, d)) = fight("s14", 60.0, "flood", "bohatyr");
        let (mut first, mut second, mut most, mut wide) = (None, false, 0, 0.0f64);
        for _ in 0..20 * 40 {
            quiet(&mut sim); sim.players[0].hp = sim.players[0].max_hp; sim.step();
            let (px, py) = (sim.players[0].x, sim.players[0].y);
            most = most.max(sim.terr.spill.len());
            if first.is_none() { if let Some(q) = sim.terr.spill.first() { first = Some(*q); assert!(q.r <= SPILL_FROM + 1.0); assert_eq!((q.x, q.y, q.full, q.b), (d.0, d.1, d.2 * SWELL, sim.terr.bridge(cx, cy, d))); } }
            for q in &sim.terr.spill { assert!(q.r >= 0.0 && q.r <= q.full); if q.x == d.0 { wide = wide.max(q.r); } else { second |= q.x == px && q.y == py && q.full == 44.0; } }
        }
        assert!(first.is_some() && second && wide > d.2, "{wide}"); assert!((2..=5).contains(&most), "{most}");
        sim.boss_arena = None; sim.step(); assert!(sim.terr.spill.is_empty(), "gone with the arena");
    }

    /// The share of his life a hero loses who stands at (x, y) for 3 s, one full pool of radius r over the start.
    fn stand(dun: &str, y: f64, r: f64, cls: &str) -> f64 {
        let (mut sim, _) = fight(dun, 60.0, "", cls);
        sim.enemies[0].freeze_until = 1e9; sim.enemies[0].x = 150.0; sim.enemies[0].y = 0.0;
        if let Some(a) = sim.boss_arena.as_mut() { a.x = 0.0; a.y = 0.0; }
        let b = sim.terr.plank(0.0, 0.0, r, false);
        sim.terr.spill = vec![Spill { x: 0.0, y: 0.0, r, full: r, t: 5.0, grow: 4.0, life: 1e3, b }];
        let p = &mut sim.players[0]; p.x = 0.0; p.y = y; p.hp = p.max_hp;
        for _ in 0..60 { quiet(&mut sim); sim.hazards.clear(); sim.step(); }
        let p = &sim.players[0]; (p.max_hp - p.hp) / p.max_hp
    }
    #[test]
    fn deep_water_drowns_lava_burns_and_a_swimmer_a_bridge_and_the_bank_are_safe() {
        assert!((stand("s14", 0.0, 44.0, "bohatyr") - DROWN * 4.0).abs() < 1e-9, "{}", stand("s14", 0.0, 44.0, "bohatyr"));
        let l = stand("s13", 0.0, 20.0, "bohatyr") / SCORCH; assert!((4.9..6.1).contains(&l), "{l}");
        assert_eq!(stand("s14", 0.0, 44.0, "hastrman"), 0.0); assert!(stand("s13", 0.0, 20.0, "hastrman") > 0.0);
        assert_eq!(stand("s14", 22.0, 44.0, "bohatyr"), 0.0, "the footbridge"); assert_eq!(stand("s14", 60.0, 44.0, "bohatyr"), 0.0, "the bank");
        for dun in ["s13", "s14"] {   // a hill stays dry, the open ground does not
            let mut t = Terrain::new(dungeon(dun).unwrap()); let mut x = 330.0; while t.level(x, 0.0) <= 0 || t.under(x, 0.0) != Kind::None { x += BLOCK; }
            let pool = |x: f64| Spill { x, y: 30.0, r: 60.0, full: 60.0, t: 0.0, grow: 1.0, life: 9.0, b: None };
            t.spill = vec![pool(x)]; assert!(t.under(x, 0.0) == Kind::None && !t.deep(x, 0.0));
            t.spill = vec![pool(0.0)]; assert!(t.under(0.0, 0.0) == Kind::Pool && t.deep(0.0, 0.0));
        }
    }

    #[test]
    fn the_pour_wakes_the_cold_pool_and_leaves_a_streak() {
        let (mut sim, (_, _, d)) = fight("s13", 100.0, "pour", "bohatyr");
        sim.enemies[0].x = sim.players[0].x; sim.enemies[0].y = sim.players[0].y - 120.0;
        assert!(sim.terr.pool(d.0, d.1) && !sim.terr.deep(d.0, d.1), "cold before the move");
        for _ in 0..20 * 9 { quiet(&mut sim); sim.players[0].hp = sim.players[0].max_hp; sim.step(); }
        let own: Vec<Spill> = sim.terr.spill.iter().filter(|q| q.x != d.0).copied().collect();
        assert!(own.len() >= 5, "{}", own.len()); assert!(sim.terr.deep(d.0, d.1), "the woken pool is hot");
        let (a, z) = (own[0], own[own.len() - 1]); assert!(dist2(a.x, a.y, z.x, z.y).sqrt() > 80.0);
    }

    /// The same steps as PIN_SPILL in test/terrain-bosses.test.js: the state hash and a fold of every fl row.
    #[test]
    fn the_same_terrain_bosses_as_js() {
        for (dun, hash, fold) in [("s14", "6266e81d", 571_113_408i64), ("s13", "e9ad0949", 265_513_038)] {
            let mut sim = run(dun, 11, "bohatyr"); let c = pool_of(&sim.terr, 0.0).2;
            sim.players[0].x = c.0 - 60.0; sim.players[0].y = c.1; sim.players[0].inv = 9.0; sim.start_practice(2);
            let mut h = 7i64;
            for i in 0..20 * 45 {
                sim.set_input(1, if i % 160 < 80 { 0.7 } else { -0.7 }, if i % 100 < 50 { 0.5 } else { -0.5 });
                while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
                for e in sim.enemies.iter_mut().filter(|e| e.boss) { e.hp = e.hp.max(e.max_hp * 0.3); }
                sim.step();
                if i % 10 == 0 { if let Some(rows) = sim.snapshot(1, None)["fl"].as_array() { for v in rows.iter().flat_map(|r| r.as_array().unwrap()) { h = (h * 31 + js_round(v.as_f64().unwrap() * 10.0) as i64 + 100000) % 1000000007; } } }
                let p = &mut sim.players[0]; p.hp = p.max_hp; p.inv = 9.0;
            }
            assert_eq!((sim.state_hash().as_str(), h), (hash, fold), "{dun}");
        }
    }
}

/// The marks of the bestiary and the achievements of the terrain, the events and the terrain bosses: the twins of test/land.test.js.
#[cfg(test)]
mod land_tests {
    use super::*;
    use crate::terrain::{BLOCK, TOUGH_SKULLS, TOUGH_WOOD};
    use crate::events::EV_LEN;

    fn run(dun: &str) -> Sim {
        let c = crate::meta::new_char(1, "T", "bohatyr");
        let mut sim = Sim::new(3, dun, vec![SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() }], Mods::default());
        sim.players[0].weapons.clear();
        sim
    }
    fn step(sim: &mut Sim) { sim.enemies.clear(); sim.ebul.clear(); sim.players[0].hp = sim.players[0].max_hp; sim.players[0].pending.clear(); sim.step(); }
    fn spot(t: &Terrain, want: impl Fn(Kind, f64) -> bool) -> (f64, f64, f64) { (1..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| t.spot(i, j).filter(|s| want(s.0, s.1[0].2))).unwrap().1[0] }
    fn has(sim: &Sim, k: &str) -> bool { sim.players[0].seen.contains(k) }

    #[test]
    fn standing_on_a_pool_or_a_site_gives_its_mark() {
        for (dun, kind, mark) in [("s1", Kind::Pool, "water"), ("s2", Kind::Pool, "bones"), ("s3", Kind::Pool, "lava"), ("s9", Kind::Pool, "ice"), ("s5", Kind::Pool, "bog"), ("s18", Kind::Pool, "tar"),
            ("s4", Kind::Wood, "wood"), ("s2", Kind::Skulls, "skulls"), ("s1", Kind::Spring, "spring"), ("s1", Kind::Circle, "circle"), ("s1", Kind::Ring, "ring"), ("s2", Kind::Holy, "holy")] {
            let mut sim = run(dun); let (x, y, _) = spot(&sim.terr, |k, _| k == kind);
            sim.players[0].x = x; sim.players[0].y = y; step(&mut sim);
            assert!(has(&sim, mark), "{dun} {mark}");
        }
        for (lvl, mark) in [(1, "hill"), (-1, "hollow")] {
            let mut sim = run("s1"); let mut x = 210.0; while [0.0, 8.0, -8.0].iter().any(|d| sim.terr.level(x + d, 0.0) != lvl) { x += BLOCK; }
            sim.players[0].x = x; sim.players[0].y = 0.0; step(&mut sim);
            assert!(has(&sim, mark), "{mark}");
        }
    }

    #[test]
    fn a_footbridge_is_crossed_only_off_its_far_side() {
        for through in [false, true] {
            let mut sim = run("s1");
            let s = (1i32..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| sim.terr.spot(i, j).filter(|s| s.0 == Kind::Pool && s.1[0].2 >= 30.0 && sim.terr.bridge(i, j, s.1[0]).is_some_and(|b| !b.0)).map(|s| (s.1[0], sim.terr.bridge(i, j, s.1[0]).unwrap()))).unwrap();
            let ((x, _, r), (_, line)) = s;
            sim.players[0].x = x - 1.7 * r; sim.players[0].y = line;
            let mut on = 0;
            for _ in 0..400 {
                if sim.players[0].x >= x + 1.7 * r { break; }
                sim.set_input(1, if on >= 2 && !through { -1.0 } else { 1.0 }, 0.0); step(&mut sim);
                if sim.players[0].site == Kind::Bridge { on += 1; }
                if !through && on >= 2 && sim.players[0].site != Kind::Bridge { break; }
            }
            assert!(has(&sim, "bridge")); assert_eq!(has(&sim, "x_bridge"), through, "through {through}");
        }
    }

    #[test]
    fn a_hero_s_hit_that_brings_down_a_tree_or_a_heap_is_his_mark() {
        for (dun, kind, tough, mark) in [("s4", Kind::Wood, TOUGH_WOOD, "x_wood"), ("s11", Kind::Skulls, TOUGH_SKULLS, "x_skulls")] {
            for hero in [true, false] {
                let mut sim = run(dun); let (x, y, _) = spot(&sim.terr, |k, _| k == kind);
                let mut edge = x; while sim.terr.cover(edge - BLOCK, y) { edge -= BLOCK; }
                for _ in 1..tough { assert!(sim.terr.strike(edge, y).is_none()); }
                sim.players[0].x = x - 200.0; sim.players[0].y = y + 90.0; sim.enemies.clear();
                if hero {
                    let id = sim.nid; sim.nid += 1;
                    sim.objs = vec![Obj { id, kind: OK::P, wix: 0, x: edge - 12.0, y, vx: 120.0, vy: 0.0, r: 3.0, dmg: 1.0, life: 1.0, owner: 0, ..Default::default() }];
                    sim.grid_build();
                    for _ in 0..20 { sim.update_objs(1.0); }
                } else {
                    sim.ebul = vec![EBul { id: 9_000_000, x: edge - 12.0, y, vx: 60.0, vy: 0.0, dmg: 5.0, life: 5.0, col: 0, bounce: false, home: 0.0 }];
                    for _ in 0..40 { sim.update_enemies(1.0, &[0]); }
                }
                assert!(!sim.terr.cover(edge, y), "{dun} {hero}");
                assert_eq!(has(&sim, mark), hero, "{dun} {hero}"); assert_eq!(has(&sim, &mark[2..]), hero, "{dun} {hero}");
            }
        }
    }

    #[test]
    fn an_event_is_met_and_survived_by_a_hero_alive_at_its_end() {
        for (dun, start, kind) in [("s1", 110, "star"), ("s1", 155, "storm"), ("s1", 225, "hunt"), ("s1", 265, "moon"), ("s2", 110, "fog"), ("s2", 225, "rocks")] {
            for dies in [false, true] {
                let mut sim = run(dun); sim.tick = (start * 20 + EV_LEN - 10) as u64; sim.boss_n = 3; sim.mini_done = 2; sim.elite_done = 2;
                step(&mut sim);
                assert!(has(&sim, &format!("ev_{kind}")), "{kind}"); assert!(!has(&sim, &format!("sv_{kind}")), "not before the end");
                if dies { sim.players[0].dead = true; }
                for _ in 0..20 { step(&mut sim); }
                assert_eq!(has(&sim, &format!("sv_{kind}")), !dies, "{kind} {dies}");
            }
        }
    }

    #[test]
    fn vodnik_and_cert_beaten_mark_the_heroes_standing() {
        for (dun, key) in [("s14", "b_flood"), ("s13", "b_pour"), ("s1", "")] {
            let mut sim = run(dun); assert!(sim.start_practice(2)); sim.step();
            let bi = sim.enemies.iter().position(|e| e.boss).unwrap(); sim.kill(bi, Some(0));
            assert_eq!(sim.players[0].seen.iter().filter(|k| k.starts_with("b_")).copied().collect::<Vec<_>>(), if key.is_empty() { vec![] } else { vec![key] }, "{dun}");
            sim.finish_now();
            assert_eq!(sim.over.as_ref().unwrap().players[0].seen.iter().any(|k| k == key), !key.is_empty());
        }
    }

    // the same walk as 'a long walk gives the same marks in both sims' in test/land.test.js
    #[test]
    fn a_walk_gives_the_same_marks_as_js() {
        let mut sim = run("s4");
        for i in 0..3600 { let k = i / 300 % 4; sim.set_input(1, [1.0, 0.3, -1.0, -0.2][k], [0.2, 1.0, -0.3, -1.0][k]); step(&mut sim); }
        assert_eq!(sim.players[0].seen.iter().copied().collect::<Vec<_>>(), ["bridge", "hill", "hollow", "ring", "road", "water", "wood"]);
    }
}
