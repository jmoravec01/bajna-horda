// Meta progression: character stats, levels, equipment, run rewards. Port of shared/meta.js.
use crate::data::{self, arm, class, companion, data, dungeon, dungeon_index, mode_len, skin, starter_of, talent, Arm};
use std::collections::BTreeMap;
use regex::Regex;
use std::sync::OnceLock;
use serde_json::Value;

#[derive(Clone, Debug, PartialEq)]
pub struct Equip {
    pub armor: u32,
    pub ring: u32,
    pub boots: u32,
}
impl Equip {
    pub fn new() -> Self {
        Equip { armor: 1, ring: 1, boots: 1 }
    }
    pub fn get(&self, slot: &str) -> Option<u32> {
        match slot { "armor" => Some(self.armor), "ring" => Some(self.ring), "boots" => Some(self.boots), _ => None }
    }
    pub fn set(&mut self, slot: &str, v: u32) {
        match slot { "armor" => self.armor = v, "ring" => self.ring = v, "boots" => self.boots = v, _ => {} }
    }
}

#[derive(Clone, Debug)]
pub struct Char {
    pub id: i64,
    pub name: String,
    pub cls: String,
    pub level: u32,
    pub xp: i64,
    pub equip: Equip,
    pub arms: BTreeMap<String, u32>,   // armory: weapon id -> upgrade (+0..+9)
    pub held: String,
}

#[derive(Clone, Debug)]
pub struct Profile {
    pub coins: i64,
    pub chars: Vec<Char>,
    pub single: usize,
    pub multi: usize,
    pub bag: Vec<String>,          // spare weapons (boss drops, chest loot), sold or handed to a character
    pub best: BTreeMap<String, i64>,   // fastest clear per dungeon id, in seconds
    pub auto_sell_common: bool,    // auto-sell common (tier 1, non-legendary) weapons on pickup
    pub talents: BTreeMap<String, u32>,   // shrine talents: node id -> bought level (account-wide); the a_* ids are Ascension nodes
    pub asc: u32,                  // Ascension points earned (one per ascended hero); spent = the a_* levels
    pub companion: String,         // active companion id, '' for none
    pub kills: BTreeMap<String, u64>,   // bestiary: kills per monster archetype or per boss ('b:<dungeon id>'), account-wide
    pub ach: Vec<String>,          // achievements granted (each once)
    pub weekly: Weekly,            // this week's goal progress and claims (shared/weekly.js)
    pub streak: Streak,            // daily chest: last claim day and the streak length (shared/streak.js)
    pub stats: RunStats,           // run counters for the achievements
    pub skins: Skins,              // hero skins: bought ones and the one worn ('' = the default look)
}
impl Profile {
    pub fn progress(&self, mode: &str) -> usize { if mode == "single" { self.single } else { self.multi } }
    fn set_progress(&mut self, mode: &str, v: usize) { if mode == "single" { self.single = v } else { self.multi = v } }
}

pub fn new_char(id: i64, name: &str, cls: &str) -> Char {
    Char { id, name: name.to_string(), cls: cls.to_string(), level: 1, xp: 0, equip: Equip::new(),
        arms: BTreeMap::from([(starter_of(cls), 0)]), held: starter_of(cls) }
}
pub fn new_profile() -> Profile {
    Profile { coins: 0, chars: vec![], single: 1, multi: 1, bag: vec![], best: BTreeMap::new(), auto_sell_common: false, talents: BTreeMap::new(), asc: 0, companion: String::new(), kills: BTreeMap::new(), ach: vec![], weekly: Weekly::default(), streak: fresh_streak(), stats: RunStats::default(), skins: Skins::default() }
}

pub fn valid_name(s: &str) -> bool {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| Regex::new(r"^[\p{L}\p{N} _.-]{2,16}$").unwrap()).is_match(s.trim())
}

pub fn xp_need(level: u32) -> i64 {
    js_round(60.0 + 30.0 * ((level - 1) as f64).powf(1.25)) as i64
}
pub fn upgrade_cost(lvl: u32) -> i64 {
    js_round(25.0 * (lvl as f64).powf(1.4)) as i64
}
pub fn js_round(x: f64) -> f64 { (x + 0.5).floor() }

/// Legacy characters (no armory yet) get the starter weapon at +(old weapon level - 1).
pub fn fix_arms(c: &mut Char, arms: Option<BTreeMap<String, u32>>, legacy_weapon: u32) {
    let (d, st) = (data(), starter_of(&c.cls));
    c.arms = arms.unwrap_or_else(|| BTreeMap::from([(st.clone(), legacy_weapon.max(1).saturating_sub(1).min(d.consts.max_plus))]));
    if !c.arms.contains_key(&st) {      // made when every class began with the staff: swap it for the class weapon, upgrades kept
        if let Some(plus) = c.arms.remove("staff1") { c.arms.insert(st.clone(), plus); if c.held == "staff1" { c.held = st.clone(); } }
    }
    if arm(&c.held).is_none() || !c.arms.contains_key(&c.held) {
        c.held = if c.arms.contains_key(&st) { st.clone() } else { c.arms.keys().find(|k| arm(k).is_some()).cloned().unwrap_or(st) };
    }
}
pub fn arm_of(c: &Char) -> (&'static Arm, u32) {
    let w = if c.arms.contains_key(&c.held) { arm(&c.held) } else { None }.or_else(|| arm(&starter_of(&c.cls))).expect("starter");
    (w, c.arms.get(&w.id).copied().unwrap_or(0))
}
pub fn arm_dmg(w: &Arm, plus: u32) -> f64 { w.dmg * (1.0 + 0.05 * plus as f64) }
pub fn arm_up_cost(w: &Arm, plus: u32) -> i64 { js_round(18.0 * w.tier as f64 * ((plus + 1) as f64).powf(1.5)) as i64 }
/// A sale pays a quarter of the shop price plus 30 % of what was spent on upgrades: a bad rate on purpose.
pub fn arm_sell(w: &Arm, plus: u32) -> i64 { js_round(0.25 * w.price as f64 + 0.3 * (0..plus).map(|k| arm_up_cost(w, k) as f64).sum::<f64>()) as i64 }
pub const BAG_MAX: usize = 60;

/// Check if a weapon is common (tier 1, non-legendary) and should be auto-sold.
pub fn is_common_weapon(id: &str) -> bool {
    arm(id).is_some_and(|w| w.tier == 1 && w.legend.is_none())
}

/// Auto-sell a fresh drop (boss drop, chest loot) when the setting is on: a drop is not owned by a
/// character yet, so it is sold at the drop rate (no upgrades). Returns true when it was sold.
pub fn auto_sell_drop(p: &mut Profile, id: &str) -> bool {
    if !p.auto_sell_common || !is_common_weapon(id) { return false; }
    p.coins += arm_sell(arm(id).unwrap(), 0);
    true
}

/// Puts a dropped weapon in the bag; a full bag sells it on the spot. Returns false when it was sold.
pub fn add_to_bag(p: &mut Profile, id: &str) -> bool {
    if p.bag.len() >= BAG_MAX { if let Some(w) = arm(id) { p.coins += arm_sell(w, 0); } return false; }
    p.bag.push(id.to_string()); true
}
fn random_arm(tier: u32) -> String {
    let all: Vec<&Arm> = data().arms.iter().filter(|a| a.tier == tier).collect();
    all[rand::random::<u32>() as usize % all.len()].id.clone()
}
/// What the boss itself drops on a clear: the weakest weapons (one in a single run, two in a team run, a better one now and then in the raid).
pub fn boss_drops(d: &data::Dungeon) -> Vec<String> {
    (0..if d.mode == "multi" { 2 } else { 1 }).map(|_| random_arm(if d.raid && rand::random::<f64>() < 0.35 { 2 } else { 1 })).collect()
}
/// The end chest: the dungeon's legendary weapon among a few ordinary ones.
pub fn chest_items(d: &data::Dungeon) -> Vec<String> {
    let mut v: Vec<String> = data().legend_of.get(&d.id).cloned().into_iter().collect();
    let base = if d.raid { 3 } else { 2 };
    for _ in 0..3 { v.push(random_arm(base + (rand::random::<u32>() % 2))); }
    v
}

/// buy | up | equip a held weapon; Some(error) or None after applying the change.
pub fn arm_error(p: &mut Profile, char_id: i64, op: &str, id: &str) -> Option<&'static str> {
    let Some(idx) = p.chars.iter().position(|c| c.id == char_id) else { return Some("bad") };
    let Some(w) = arm(id) else { return Some("bad") };
    let has = p.chars[idx].arms.contains_key(id);
    match op {
        "buy" => {
            if has { return Some("owned"); }
            if w.legend.is_some() { return Some("bad"); }      // a legendary weapon only drops from a chest
            if p.chars[idx].level < w.need { return Some("level"); }
            if p.coins < w.price { return Some("poor"); }
            p.coins -= w.price; p.chars[idx].arms.insert(id.to_string(), 0); None
        }
        "equip" if has => { p.chars[idx].held = id.to_string(); None }
        "sell" if has => {                // not the one in the hand, not the free starter
            if p.chars[idx].held == id || id == starter_of(&p.chars[idx].cls) { return Some("held"); }
            let plus = p.chars[idx].arms.remove(id).unwrap_or(0);
            p.coins += arm_sell(w, plus); None
        }
        "up" if has => {
            let plus = p.chars[idx].arms[id];
            if plus >= data().consts.max_plus { return Some("max"); }
            let cost = arm_up_cost(w, plus);
            if p.coins < cost { return Some("poor"); }
            p.coins -= cost; p.chars[idx].arms.insert(id.to_string(), plus + 1); None
        }
        _ => Some("bad"),
    }
}

/// take | sell | sellall on the bag; `i` is the bag slot.
pub fn bag_error(p: &mut Profile, char_id: i64, op: &str, i: usize) -> Option<&'static str> {
    match op {
        "sellall" => {
            let (keep, sold): (Vec<String>, Vec<String>) = std::mem::take(&mut p.bag).into_iter().partition(|id| arm(id).is_none_or(|w| w.legend.is_some()));
            p.coins += sold.iter().filter_map(|id| arm(id)).map(|w| arm_sell(w, 0)).sum::<i64>();
            p.bag = keep; None
        }
        "sell" => {
            let Some(w) = p.bag.get(i).and_then(|id| arm(id)) else { return Some("bad") };
            p.bag.remove(i); p.coins += arm_sell(w, 0); None
        }
        "take" => {
            let Some(idx) = p.chars.iter().position(|c| c.id == char_id) else { return Some("bad") };
            let Some(id) = p.bag.get(i).cloned() else { return Some("bad") };
            if p.chars[idx].arms.contains_key(&id) { return Some("owned"); }
            p.bag.remove(i); p.chars[idx].arms.insert(id, 0); None
        }
        _ => Some("bad"),
    }
}

pub fn power(c: &Char) -> i64 {
    let e = &c.equip;
    let (w, plus) = arm_of(c);
    100 + 10 * (c.level as i64 - 1) + 5 * ((e.armor + e.ring + e.boots) as i64 - 3) + js_round(5.0 * (arm_dmg(w, plus) - 1.0) / 0.04) as i64
}

/// Shrine talents summed per effect (port of talentFx in shared/meta.js).
#[derive(Default)]
pub struct TalentFx { pub hp: f64, pub dmg: f64, pub cd: f64, pub spd: f64, pub magnet: f64, pub reroll: f64, pub coin: f64, pub xp: f64 }
impl TalentFx {
    fn add(&mut self, fx: &str, v: f64) {
        match fx { "hp" => self.hp += v, "dmg" => self.dmg += v, "cd" => self.cd += v, "spd" => self.spd += v, "magnet" => self.magnet += v, "reroll" => self.reroll += v, "coin" => self.coin += v, "xp" => self.xp += v, _ => {} }
    }
}
pub fn talent_fx(tal: &BTreeMap<String, u32>) -> TalentFx {
    let mut f = TalentFx::default();
    for n in data().talents.iter().chain(data().ascension.iter()) {
        let l = tal.get(&n.id).copied().unwrap_or(0).min(n.max) as f64;
        if l <= 0.0 { continue; }
        f.add(&n.fx, n.per * l);
    }
    f
}
/// Ascension points left: earned minus the levels spent on the a_* nodes (port of ascPoints in shared/meta.js).
pub fn asc_points(p: &Profile) -> u32 {
    let spent: u32 = data().ascension.iter().map(|n| p.talents.get(&n.id).copied().unwrap_or(0).min(n.max)).sum();
    p.asc.saturating_sub(spent)
}
/// A max-level hero goes back to level 1 (name, gear and weapons stay); the account earns one point (port of ascendError).
pub fn ascend_error(p: &mut Profile, char_id: i64) -> Option<&'static str> {
    let max = data().consts.max_level;
    let Some(c) = p.chars.iter_mut().find(|c| c.id == char_id) else { return Some("bad") };
    if c.level < max { return Some("locked"); }
    c.level = 1; c.xp = 0; p.asc += 1; None
}
/// Buys one level of an Ascension node with a point; Some(error) or None after applying it (port of ascError).
pub fn asc_error(p: &mut Profile, id: &str) -> Option<&'static str> {
    let Some(n) = data().ascension.iter().find(|t| t.id == id) else { return Some("bad") };
    let lvl = p.talents.get(id).copied().unwrap_or(0);
    if lvl >= n.max { return Some("max"); }
    if asc_points(p) < 1 { return Some("nopts"); }
    p.talents.insert(id.to_string(), lvl + 1); None
}
pub fn talent_cost(tier: u32, lvl: u32) -> i64 { data().talent_cost * tier as i64 * lvl as i64 * lvl as i64 }

pub struct Stats { pub hp: f64, pub dmg: f64, pub spd: f64, pub cd: f64, pub magnet: f64, pub coin: f64 }
pub fn char_stats(c: &Char, tal: &BTreeMap<String, u32>, comp: &str) -> Stats {
    let e = &c.equip;
    let l = (c.level - 1) as f64;
    let (w, plus) = arm_of(c);
    let mut st = Stats {
        hp: (1.0 + 0.03 * l) * (1.0 + 0.05 * (e.armor as f64 - 1.0)),
        dmg: (1.0 + 0.04 * l) * arm_dmg(w, plus) * (1.0 + 0.02 * (e.ring as f64 - 1.0)),
        spd: 1.0 + 0.015 * (e.boots as f64 - 1.0),
        cd: 1.0 - 0.01 * (e.boots as f64 - 1.0),
        magnet: 1.0 + 0.03 * (e.ring as f64 - 1.0),
        coin: 1.0,
    };
    let mut f = talent_fx(tal);
    if let Some(k) = companion(comp) { f.add(&k.fx, k.per); }
    st.hp *= 1.0 + f.hp; st.dmg *= 1.0 + f.dmg; st.spd *= 1.0 + f.spd; st.cd *= 1.0 - f.cd; st.magnet *= 1.0 + f.magnet; st.coin = 1.0 + f.coin;
    let v = w.perk_val * (1.0 + plus as f64 / data().consts.max_plus as f64);   // the perk grows with the upgrade
    match w.perk.as_deref() {
        Some("hp") => st.hp *= 1.0 + v,
        Some("spd") => st.spd *= 1.0 + v / 2.0,
        Some("cd") => st.cd *= 1.0 - v,
        Some("magnet") => st.magnet *= 1.0 + 3.0 * v,
        _ => {}
    }
    st
}

pub struct RunResult<'a> {
    pub dungeon_id: &'a str,
    pub kills: f64,
    pub coins_picked: f64,
    pub time_sec: f64,
    pub cleared: bool,
    pub reward_mul: f64,
    pub curses: &'a [String],
    pub mutator: &'a str,   // the weekly mutator id ("" = none): an xp multiplier here
}
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Reward { pub xp: i64, pub coins: i64 }

pub fn run_reward(r: &RunResult) -> Reward {
    let d = dungeon(r.dungeon_id).expect("dungeon");
    let half = if r.cleared { 1.0 } else { 0.5 };
    let xp = ((r.time_sec * 0.4 + r.kills * 0.6 + if r.cleared { 250.0 } else { 0.0 }) * d.xp * r.reward_mul * half * mutator_xp(r.mutator)).floor();
    let coins = ((r.coins_picked + r.kills * 0.1 + if r.cleared { 60.0 } else { 0.0 }) * d.xp * r.reward_mul * half * (1.0 + curse_bonus(r.curses)) * mutator_coins(r.mutator)).floor();
    Reward { xp: xp as i64, coins: coins as i64 }
}

pub fn add_xp(c: &mut Char, xp: i64) {
    let max = data().consts.max_level;
    c.xp += xp;
    while c.level < max && c.xp >= xp_need(c.level) {
        c.xp -= xp_need(c.level);
        c.level += 1;
    }
    if c.level >= max { c.xp = 0; }
}

pub fn unlocked(p: &Profile, d: &data::Dungeon) -> bool {
    dungeon_index(d) < p.progress(&d.mode)
}

/// Applies a finished run to the profile and returns the reward (None when the character is not in the profile).
pub fn apply_run(p: &mut Profile, char_id: i64, r: &RunResult) -> Option<Reward> {
    let d = dungeon(r.dungeon_id)?;
    let idx = p.chars.iter().position(|c| c.id == char_id)?;
    let mut rew = run_reward(r);
    rew.coins = (rew.coins as f64 * mon_coin_mul(p)).floor() as i64;   // bestiary bonus
    rew.xp = (rew.xp as f64 * (1.0 + talent_fx(&p.talents).xp)).floor() as i64;   // the ascension xp node (1 when none)
    add_xp(&mut p.chars[idx], rew.xp);
    p.coins += rew.coins;
    if r.cleared {
        let i = dungeon_index(d);
        let cur = p.progress(&d.mode);
        if i + 1 >= cur && i + 1 < mode_len(&d.mode) { p.set_progress(&d.mode, i + 2); }
        let t = r.time_sec as i64;
        if t > 0 { let b = p.best.entry(d.id.clone()).or_insert(i64::MAX); if t < *b { *b = t; } }
    }
    Some(rew)
}

/// Adds one run's kills to the bestiary counters (JS shared/achievements.js recordKills).
pub fn record_kills(p: &mut Profile, kinds: &BTreeMap<String, u32>) {
    for (k, n) in kinds { *p.kills.entry(k.clone()).or_insert(0) += *n as u64; }
}

/// Bestiary reward (JS shared/achievements.js MON_GOAL/MON_STEP/MON_CAP): a monster type with 100 kills is completed.
pub fn mon_done(p: &Profile, k: &str) -> bool { p.kills.get(k).copied().unwrap_or(0) >= 100 }
pub fn mon_types(p: &Profile) -> u64 { data().arch.keys().filter(|k| mon_done(p, k)).count() as u64 }
pub fn mon_coin_mul(p: &Profile) -> f64 { 1.0 + 0.01 * mon_types(p).min(10) as f64 }

/// The numbers an achievement's `need` is checked against (JS achStats); `evo` is the run that just ended.
pub fn ach_stats(p: &Profile, evo: u32) -> BTreeMap<&'static str, u64> {
    let bosses = data().dungeons.iter().filter(|d| p.kills.get(&format!("b:{}", d.id)).is_some_and(|n| *n > 0)).count() as u64;
    let biome = data().dungeons.iter().any(|d| d.mode == "single" && d.roster.iter().all(|r| mon_done(p, &r.arch)));
    let mut st = BTreeMap::from([
        ("kills", p.kills.values().sum()), ("bosses", bosses), ("boss_all", (bosses == data().dungeons.len() as u64) as u64),
        ("clears", p.best.len() as u64), ("level", p.chars.iter().map(|c| c.level as u64).max().unwrap_or(0)),
        ("evo", (evo > 0) as u64), ("talent", p.talents.values().any(|l| *l > 0) as u64), ("companion", (!p.companion.is_empty()) as u64),
        ("types", mon_types(p)), ("biome", biome as u64),
        ("runs", p.stats.runs as u64), ("coop", p.stats.coop as u64), ("evos", p.stats.evos as u64), ("endless", p.stats.endless as u64),
        ("relics", p.stats.relics.len() as u64), ("relic3", p.stats.relic3 as u64), ("relic3clear", p.stats.relic3clear as u64),
        ("classes", data().classes.iter().filter(|c| class_unlocked(p, &c.id)).count() as u64),
    ]);
    let seen = |k: &String| p.stats.seen.contains(k) as u64;
    for k in &data().seen_keys { st.insert(k.as_str(), seen(k)); }
    st.insert("terra", data().terra_keys.iter().map(seen).sum());
    st.insert("survived", data().seen_keys.iter().filter(|k| k.starts_with("sv_")).map(seen).sum());
    st
}

/// Grants every achievement the account meets and does not have yet, paying its coins; returns the ids granted now (JS checkAchievements).
pub fn check_achievements(p: &mut Profile, evo: u32) -> Vec<String> {
    let st = ach_stats(p, evo);
    let mut got = vec![];
    for a in &data().achievements {
        let met = a.need.iter().all(|(k, n)| st.get(k.as_str()).copied().unwrap_or(0) >= *n as u64);
        if p.ach.contains(&a.id) || !met { continue; }
        p.ach.push(a.id.clone()); p.coins += a.coins; got.push(a.id.clone());
    }
    got
}

// ---- weekly goals and run counters (port of shared/weekly.js and shared/achievements.js recordRun) ----

/// This week's goal progress: `w` the ISO week it belongs to, `prog` per goal id, `got` the claimed goal ids.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Weekly { pub w: i64, pub prog: BTreeMap<String, i64>, pub got: Vec<String> }

/// Hero skins the account bought (`own`) and wears (`sel`, '' = the default look). JS: profile.skins.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Skins { pub own: Vec<String>, pub sel: String }

/// Run counters the achievements read: finished runs, co-op runs, evolved weapons, best endless seconds,
/// relics found (distinct ids, account-wide), runs ending with 3 relics worn (`relic3`), cleared runs wearing 3 (`relic3clear`).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct RunStats { pub runs: i64, pub coop: i64, pub evos: i64, pub endless: i64, pub relics: Vec<String>, pub relic3: i64, pub relic3clear: i64, pub seen: Vec<String> }

/// What a finished run tells the weekly goals and the counters (JS: the object passed to weeklyRun / recordRun).
pub struct RunInfo<'a> { pub cleared: bool, pub dun: &'a str, pub time_sec: f64, pub kills: i64, pub coins: i64, pub level: u32, pub kinds: &'a BTreeMap<String, u32>, pub coop: bool, pub evo: u32, pub endless: f64 }

pub fn fresh_weekly(week: i64) -> Weekly { Weekly { w: week, prog: BTreeMap::new(), got: vec![] } }

/// The week's three goals: an LCG seeded from the week number picks 3 distinct pool entries (JS weekGoals, same constants).
pub fn week_goals(week: i64) -> Vec<&'static data::WeeklyGoal> {
    let mut s: u32 = ((week as u32) ^ 0x5bd1_e995).wrapping_mul(0x9e37_79b1);
    let mut pool: Vec<&'static data::WeeklyGoal> = data().weekly.iter().collect();
    let mut out = vec![];
    for _ in 0..3 {
        if pool.is_empty() { break; }
        s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        out.push(pool.remove(((s >> 8) as usize) % pool.len()));
    }
    out
}

/// A saved weekly value is kept only where it makes sense (JS cleanWeekly): known goal ids, progress clamped, claims of finished goals.
pub fn clean_weekly(v: &Value) -> Weekly {
    let w = v.get("w").and_then(|x| x.as_i64()).filter(|x| *x >= 0).unwrap_or(-1);
    let mut out = fresh_weekly(w);
    if w < 0 { return out; }
    for g in &data().weekly {
        if let Some(n) = v.get("prog").and_then(|p| p.get(&g.id)).and_then(|x| x.as_f64()) {
            let n = n.floor();
            if n > 0.0 { out.prog.insert(g.id.clone(), (n as i64).min(g.target)); }
        }
    }
    if let Some(got) = v.get("got").and_then(|x| x.as_array()) {
        for id in got.iter().filter_map(|x| x.as_str()) {
            let done = data().weekly.iter().find(|g| g.id == id).is_some_and(|g| out.prog.get(id).copied().unwrap_or(0) >= g.target);
            if done && !out.got.iter().any(|x| x == id) { out.got.push(id.to_string()); }
        }
    }
    out
}

/// Clean stats from a saved value: missing or bad counters start at 0 (JS newProfile defaults).
pub fn clean_stats(v: &Value) -> RunStats {
    let n = |k: &str| v.get(k).and_then(|x| x.as_i64()).filter(|x| *x >= 0).unwrap_or(0);
    let mut relics: Vec<String> = vec![];
    for id in v.get("relics").and_then(|x| x.as_array()).into_iter().flatten().filter_map(|x| x.as_str()) {
        if !relics.iter().any(|r| r == id) { relics.push(id.to_string()); }
    }
    let mut seen: Vec<String> = vec![];
    for k in v.get("seen").and_then(|x| x.as_array()).into_iter().flatten().filter_map(|x| x.as_str()) {
        if data().seen_keys.iter().any(|s| s == k) && !seen.iter().any(|s| s == k) { seen.push(k.to_string()); }
    }
    RunStats { seen, runs: n("runs"), coop: n("coop"), evos: n("evos"), endless: n("endless"), relics, relic3: n("relic3"), relic3clear: n("relic3clear") }
}

/// The marks a finished run gave the hero (JS shared/achievements.js recordSeen): the account keeps each once.
pub fn record_seen(p: &mut Profile, marks: &[String]) {
    for k in marks { if data().seen_keys.contains(k) && !p.stats.seen.contains(k) { p.stats.seen.push(k.clone()); } }
}

/// Relic counters after one finished run (JS shared/achievements.js recordRelics): the relics the hero ended with are found;
/// wearing all max_relics at the end counts as relic3, and a clear while wearing them as relic3clear.
pub fn record_relics(p: &mut Profile, worn: &[String], cleared: bool) {
    for id in worn { if !p.stats.relics.contains(id) { p.stats.relics.push(id.clone()); } }
    if worn.len() >= data().max_relics { p.stats.relic3 += 1; if cleared { p.stats.relic3clear += 1; } }
}

/// The stored week is replaced when the week has changed; unclaimed goals of the old week lapse (JS weeklyFix).
pub fn weekly_fix(p: &mut Profile, day: i64) {
    let w = week_number(day);
    if p.weekly.w != w { p.weekly = fresh_weekly(w); }
}

/// The run counters (JS recordRun).
pub fn record_run(p: &mut Profile, r: &RunInfo) {
    p.stats.runs += 1;
    if r.coop { p.stats.coop += 1; }
    p.stats.evos += r.evo as i64;
    p.stats.endless = p.stats.endless.max(r.endless.floor() as i64);
}

/// Progress of this week's goals from one finished run (JS weeklyRun).
pub fn weekly_run(p: &mut Profile, r: &RunInfo, day: i64) {
    weekly_fix(p, day);
    let bosses = r.kinds.iter().filter(|(k, n)| k.starts_with("b:") && **n > 0).count() as i64;
    let types = r.kinds.iter().filter(|(k, n)| !k.starts_with("b:") && **n > 0).count() as i64;
    for g in week_goals(p.weekly.w) {
        let cur = p.weekly.prog.get(&g.id).copied().unwrap_or(0);
        if cur >= g.target { continue; }
        let next = match g.kind.as_str() {
            "kills" => cur + r.kills,
            "clears" => cur + r.cleared as i64,
            "clear" => cur + (r.cleared && r.dun == g.dun) as i64,
            "fast" => cur + (r.cleared && r.time_sec.floor() <= g.sec) as i64,
            "level" => cur.max(r.level as i64),
            "coins" => cur + r.coins,
            "bosses" => cur + bosses,
            "coop" => cur + r.coop as i64,
            "coopclear" => cur + (r.coop && r.cleared) as i64,
            "runs" => cur + 1,
            "types" => cur.max(types),
            _ => cur,
        };
        if next > cur { p.weekly.prog.insert(g.id.clone(), next.min(g.target)); }
    }
}

/// Claims one of this week's goals (JS weeklyClaim): Some(error) or None after paying its coins.
pub fn weekly_claim(p: &mut Profile, id: &str, day: i64) -> Option<&'static str> {
    weekly_fix(p, day);
    let Some(g) = week_goals(p.weekly.w).into_iter().find(|g| g.id == id) else { return Some("bad") };
    if p.weekly.got.iter().any(|x| x == id) { return Some("claimed"); }
    if p.weekly.prog.get(id).copied().unwrap_or(0) < g.target { return Some("locked"); }
    p.weekly.got.push(id.to_string()); p.coins += g.coins; None
}

// ---- daily chest (port of shared/streak.js): one claim per UTC day, the streak grows on consecutive days ----

pub const STREAK_CAP: i64 = 7;   // the reward stops growing after this many days in a row

/// `last` = day of the last claim (-1 = never), `n` = streak length at that claim.
#[derive(Clone, Debug, PartialEq)]
pub struct Streak { pub last: i64, pub n: i64 }

pub fn fresh_streak() -> Streak { Streak { last: -1, n: 0 } }

/// 10, 15 .. 40 coins: the reward stops growing at day 7.
pub fn streak_reward(n: i64) -> i64 { 10 + 5 * (n.clamp(1, STREAK_CAP) - 1) }

/// A saved value is kept only where it makes sense (JS cleanStreak).
pub fn clean_streak(v: &Value) -> Streak {
    let last = v.get("last").and_then(|x| x.as_i64()).filter(|x| *x >= 0).unwrap_or(-1);
    if last < 0 { return fresh_streak(); }
    let n = v.get("n").and_then(|x| x.as_i64()).filter(|x| *x > 0).unwrap_or(0);
    Streak { last, n }
}

/// The streak as shown today: 0 after a missed day (JS streakNow).
pub fn streak_now(s: &Streak, day: i64) -> i64 { if s.n > 0 && s.last >= day - 1 { s.n } else { 0 } }

/// Today's claim as (streak length, coins), or None when today is already claimed (JS streakPreview).
pub fn streak_preview(s: &Streak, day: i64) -> Option<(i64, i64)> {
    if s.last >= day { return None; }
    let n = if s.last == day - 1 { s.n + 1 } else { 1 };
    Some((n, streak_reward(n)))
}

/// Claims today's chest: Some("claimed") or None after paying the coins (JS streakClaim).
pub fn streak_claim(p: &mut Profile, day: i64) -> Option<&'static str> {
    let Some((n, coins)) = streak_preview(&p.streak, day) else { return Some("claimed") };
    p.coins += coins; p.streak = Streak { last: day, n }; None
}

/// A class is open when its dungeon is cleared through to it or its coin price is paid (JS classUnlocked).
pub fn class_unlocked(p: &Profile, cls: &str) -> bool {
    let Some(cl) = class(cls) else { return false };
    let Some(n) = cl.need.as_ref() else { return true };
    let open = dungeon(&n.dun).is_some_and(|d| dungeon_index(d) < p.progress(&d.mode));
    open || (p.coins as f64) >= n.coins
}

/// Picks the active companion ('' clears it); Some(error) or None after applying it (port of companionError).
pub fn companion_error(p: &mut Profile, id: &str) -> Option<&'static str> {
    if id.is_empty() { p.companion.clear(); return None; }
    let Some(n) = companion(id) else { return Some("bad") };
    if !p.best.contains_key(&n.dun) { return Some("locked"); }   // the dungeon must be cleared once
    p.companion = id.to_string(); None
}

/// A hero skin is unlocked by its achievement (in p.ach) or once bought (in p.skins.own). Port of skinUnlocked.
pub fn skin_unlocked(p: &Profile, id: &str) -> bool {
    let Some(s) = skin(id) else { return false };
    (!s.ach.is_empty() && p.ach.iter().any(|a| a == &s.ach)) || p.skins.own.iter().any(|o| o == id)
}

/// Buys a hero skin for its coins, or wears one ('' = the default look); Some(error) or None after applying it (port of skinError).
pub fn skin_error(p: &mut Profile, op: &str, id: &str) -> Option<&'static str> {
    match op {
        "equip" => {
            if id.is_empty() { p.skins.sel.clear(); return None; }
            if skin(id).is_none() { return Some("bad"); }
            if !skin_unlocked(p, id) { return Some("locked"); }
            p.skins.sel = id.to_string(); None
        }
        "buy" => {
            let Some(s) = skin(id) else { return Some("bad") };
            if skin_unlocked(p, id) { return Some("owned"); }
            if s.coins <= 0 { return Some("locked"); }   // achievement only
            if p.coins < s.coins { return Some("poor"); }
            p.coins -= s.coins; p.skins.own.push(id.to_string()); None
        }
        _ => Some("bad"),
    }
}

/// Buys one level of a shrine talent; Some(error) or None after applying the change (port of talentError).
pub fn talent_error(p: &mut Profile, id: &str) -> Option<&'static str> {
    let Some(n) = talent(id) else { return Some("bad") };
    let lvl = p.talents.get(id).copied().unwrap_or(0);
    if lvl >= n.max { return Some("max"); }
    let pre = data().talents.iter().find(|t| t.br == n.br && t.tier + 1 == n.tier);   // the node before it in its branch
    if pre.is_some_and(|q| p.talents.get(&q.id).copied().unwrap_or(0) < 1) { return Some("locked"); }
    let cost = talent_cost(n.tier, lvl + 1);
    if p.coins < cost { return Some("poor"); }
    p.coins -= cost; p.talents.insert(id.to_string(), lvl + 1); None
}

pub fn upgrade_equip(p: &mut Profile, char_id: i64, slot: &str) -> Option<&'static str> {
    let idx = match p.chars.iter().position(|c| c.id == char_id) { Some(i) => i, None => return Some("bad") };
    let lvl = match p.chars[idx].equip.get(slot) { Some(l) => l, None => return Some("bad") };
    if lvl >= data().consts.max_equip { return Some("max"); }
    let cost = upgrade_cost(lvl);
    if p.coins < cost { return Some("poor"); }
    p.coins -= cost;
    p.chars[idx].equip.set(slot, lvl + 1);
    None
}

pub fn create_char(p: &mut Profile, name: &str, cls: &str, id: i64) -> Option<&'static str> {
    if !valid_name(name) { return Some("name"); }
    let cl = match class(cls) { Some(c) => c, None => return Some("class") };
    if let Some(n) = cl.need.as_ref() {          // a locked class: its dungeon open or the coin price
        let open = dungeon(&n.dun).map_or(false, |d| dungeon_index(d) < p.progress(&d.mode));
        if !open && (p.coins as f64) < n.coins { return Some("locked"); }
        if p.chars.len() >= data().consts.max_chars { return Some("full"); }
        if !open { p.coins -= n.coins as i64; }
    }
    if p.chars.len() >= data().consts.max_chars { return Some("full"); }
    p.chars.push(new_char(id, name.trim(), cls));
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_daily_chest_matches_shared_streak_js() {
        assert_eq!((1..=9).map(streak_reward).collect::<Vec<_>>(), vec![10, 15, 20, 25, 30, 35, 40, 40, 40]);
        let mut p = profile(); let day = 20432;
        assert_eq!(streak_claim(&mut p, day), None);
        assert_eq!((p.streak.clone(), p.coins), (Streak { last: day, n: 1 }, 10));
        assert_eq!(streak_claim(&mut p, day), Some("claimed"), "one chest per day");
        assert_eq!(streak_now(&p.streak, day), 1);
        assert_eq!(streak_claim(&mut p, day + 1), None);
        assert_eq!((p.streak.n, p.coins), (2, 25));
        assert_eq!(streak_now(&p.streak, day + 3), 0, "a missed day shows 0");
        assert_eq!(streak_claim(&mut p, day + 3), None);
        assert_eq!((p.streak.n, p.coins), (1, 35), "the streak starts again after a missed day");
        assert_eq!(clean_streak(&serde_json::json!({"last": 5, "n": 0})), Streak { last: 5, n: 0 });
        assert_eq!(clean_streak(&serde_json::json!({"last": -4, "n": 3})), fresh_streak());
        assert_eq!(clean_streak(&serde_json::json!("x")), fresh_streak());
    }

    #[test]
    fn the_daily_seed_matches_shared_meta_js() {
        assert_eq!(daily_seed("s1", 20000), 812280617);   // the same numbers as the dailySeed test in test/meta.test.js
        assert_eq!(daily_seed("m5", 20432), 1510406567);
    }

    fn profile() -> Profile { let mut p = new_profile(); create_char(&mut p, "Kuba", "perun", 1); p }

    #[test]
    fn a_locked_class_bought_with_coins_is_charged() {
        let mut p = profile();
        let need = class("vodyanoy").unwrap().need.as_ref().unwrap().coins;
        p.coins = need as i64;
        assert_eq!(create_char(&mut p, "Voda", "vodyanoy", 2), None);
        assert_eq!(p.coins, 0);
        assert_eq!(create_char(&mut p, "Voda2", "vodyanoy", 3), Some("locked"));
    }

    #[test]
    fn keeps_the_fastest_clear_per_dungeon() {
        let mut p = profile();
        let run = |time_sec: f64, cleared: bool| RunResult { dungeon_id: "s1", kills: 10.0, coins_picked: 0.0, time_sec, cleared, reward_mul: 1.0, curses: &[], mutator: "" };
        apply_run(&mut p, 1, &run(250.0, true));
        apply_run(&mut p, 1, &run(280.0, true));
        apply_run(&mut p, 1, &run(100.0, false));
        assert_eq!(p.best.get("s1"), Some(&250));
        apply_run(&mut p, 1, &run(240.5, true));
        assert_eq!(p.best.get("s1"), Some(&240));
    }

    #[test]
    fn drops_chest_and_merchant() {
        for d in data().dungeons.iter() {
            let items = chest_items(d);
            assert_eq!(items.len(), 4, "legendary + three ordinary");
            assert_eq!(items[0], data().legend_of[&d.id]);
            assert!(items[1..].iter().all(|id| arm(id).is_some_and(|w| w.legend.is_none() && w.tier >= 2)));
            let weak = boss_drops(d);
            assert_eq!(weak.len(), if d.mode == "multi" { 2 } else { 1 });
            assert!(weak.iter().all(|id| arm(id).is_some_and(|w| w.tier <= if d.raid { 2 } else { 1 })), "the boss drops the weakest weapons");
        }
        let mut p = profile();
        for id in ["axe1", "club5", "sword2"] { add_to_bag(&mut p, id); }
        assert_eq!(bag_error(&mut p, 1, "take", 1), None);                    // the legendary club goes to the character
        assert!(p.chars[0].arms.contains_key("club5") && p.bag == ["axe1", "sword2"]);
        assert_eq!(bag_error(&mut p, 1, "take", 5), Some("bad"));
        add_to_bag(&mut p, "club5"); assert_eq!(bag_error(&mut p, 1, "take", 2), Some("owned"));
        let coins = p.coins; assert_eq!(bag_error(&mut p, 1, "sellall", 0), None);   // a legendary weapon is never sold in bulk
        assert_eq!(p.bag, ["club5"]); assert_eq!(p.coins, coins + arm_sell(arm("axe1").unwrap(), 0) + arm_sell(arm("sword2").unwrap(), 0));
        for _ in 0..BAG_MAX { add_to_bag(&mut p, "axe1"); }                    // a full bag sells the next drop at once
        let coins = p.coins; assert!(!add_to_bag(&mut p, "axe1")); assert!(p.coins > coins && p.bag.len() == BAG_MAX);
        // selling from a character: bad rate, never the held weapon or the starter
        p.coins = 1e6 as i64; p.chars[0].level = 50;
        assert_eq!(arm_error(&mut p, 1, "buy", "axe2"), None); assert_eq!(arm_error(&mut p, 1, "up", "axe2"), None);
        let paid = arm_sell(arm("axe2").unwrap(), 1); assert!(paid < arm("axe2").unwrap().price / 2);
        let c = p.coins; assert_eq!(arm_error(&mut p, 1, "sell", "axe2"), None); assert_eq!(p.coins, c + paid);
        let st = starter_of(&p.chars[0].cls); assert_eq!(arm_error(&mut p, 1, "sell", &st), Some("held"));
        assert_eq!(arm_error(&mut p, 1, "buy", "spear5"), Some("bad"));
        // the four new armory types (16 items) are in the shop as well: tier, need, price, buy, upgrade, sell
        for (id, tier, need, price) in [("sabre1", 1, 1, 120), ("sabre4", 4, 40, 6000), ("halberd2", 2, 8, 600), ("halberd3", 3, 20, 2200),
            ("gusle1", 1, 1, 120), ("gusle4", 4, 40, 6000), ("whip2", 2, 8, 600), ("whip3", 3, 20, 2200)] {
            let a = arm(id).unwrap_or_else(|| panic!("{} is not in the armory", id));
            assert_eq!((a.tier, a.need, a.price), (tier, need, price), "{}", id);
            assert!(a.legend.is_none() && a.perk.is_some(), "{}", id);
        }
        assert_eq!(arm_error(&mut p, 1, "buy", "sabre1"), None); assert_eq!(arm_error(&mut p, 1, "up", "sabre1"), None);
        let paid_new = arm_sell(arm("sabre1").unwrap(), 1);
        assert!(paid_new > 0 && paid_new < arm("sabre1").unwrap().price / 2);
        let c2 = p.coins; assert_eq!(arm_error(&mut p, 1, "sell", "sabre1"), None); assert_eq!(p.coins, c2 + paid_new);
        assert!(!p.chars[0].arms.contains_key("sabre1"));
    }
    #[test]
    fn auto_sell_common_sells_fresh_drops_only() {
        let mut p = profile();
        let coins = p.coins;
        // off by default: the caller puts every drop in the bag
        assert!(!auto_sell_drop(&mut p, "axe1"));
        assert!(add_to_bag(&mut p, "axe1"));
        assert_eq!(p.bag, ["axe1"]); assert_eq!(p.coins, coins);
        p.bag.clear();
        p.auto_sell_common = true;
        // a tier-1 non-legendary drop is sold on the spot: coins, no bag slot
        assert!(auto_sell_drop(&mut p, "axe1"));
        assert!(p.bag.is_empty()); assert_eq!(p.coins, coins + arm_sell(arm("axe1").unwrap(), 0));
        // tier 2+ and legendary drops still go to the bag
        assert!(!auto_sell_drop(&mut p, "sword2")); assert!(add_to_bag(&mut p, "sword2"));
        assert!(!auto_sell_drop(&mut p, "club5")); assert!(add_to_bag(&mut p, "club5"));
        assert_eq!(p.bag, ["sword2", "club5"]);
    }
    #[test]
    fn class_starters_and_old_staff_migration() {
        assert_eq!(starter_of("krakonos"), "hammer1");
        let mut c = new_char(1, "Tank", "krakonos"); assert_eq!((c.held.as_str(), c.arms.len()), ("hammer1", 1));
        // a character made when every class began with the staff: it becomes the class weapon, upgrades kept, idempotent
        let old = BTreeMap::from([("staff1".to_string(), 5), ("sword2".to_string(), 1)]);
        c.held = "staff1".into(); fix_arms(&mut c, Some(old), 1); let a = c.arms.clone(); fix_arms(&mut c, Some(a), 1);
        assert_eq!((c.held.as_str(), c.arms.get("hammer1").copied(), c.arms.contains_key("staff1")), ("hammer1", Some(5), false));
    }
}

/// Run curses: unknown and duplicate ids are dropped (port of cleanCurses / curseMods / curseBonus).
/// The daily seed: the same for everyone on a UTC day and dungeon (shared/meta.js has the same formula).
pub fn day_number() -> i64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| (d.as_secs() / 86400) as i64).unwrap_or(0) }
pub fn daily_seed(dun: &str, day: i64) -> u32 {
    let mut h: u32 = 2166136261;
    for c in dun.chars() { h = (h ^ (c as u32 & 0xffff)).wrapping_mul(16777619); }
    ((day as u32).wrapping_mul(1000003).wrapping_add(h)) & 0x7fffffff
}

pub const MAX_CURSES: usize = 3;   // picked curses per run (shared/data.js MAX_CURSES)
pub fn clean_curses(v: Option<&serde_json::Value>) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for id in v.and_then(|v| v.as_array()).into_iter().flatten().filter_map(|x| x.as_str()) {
        if out.len() < MAX_CURSES && data().curses.iter().any(|c| c.id == id) && !out.iter().any(|o| o == id) { out.push(id.to_string()); }
    }
    out
}
pub fn curse_mods(ids: &[String]) -> crate::sim::Mods {
    let mut m = crate::sim::Mods::default();
    for c in data().curses.iter().filter(|c| ids.contains(&c.id)) { apply_mods(&mut m, &c.mods); }
    m
}
fn apply_mods(m: &mut crate::sim::Mods, c: &crate::data::CurseMods) {
    m.hp *= c.hp.unwrap_or(1.0); m.dmg *= c.dmg.unwrap_or(1.0); m.spd *= c.spd.unwrap_or(1.0); m.spawn *= c.spawn.unwrap_or(1.0);
    m.php *= c.php.unwrap_or(1.0); m.pdmg *= c.pdmg.unwrap_or(1.0); m.no_heal |= c.no_heal.unwrap_or(false);
    m.pspd *= c.pspd.unwrap_or(1.0); if let Some(k) = c.k_heal { m.k_heal = k; } m.elite_rush |= c.elite_rush.unwrap_or(false);   // kHeal is a set value (a mutator), the rest multiply or switch on
}

// ---- weekly mutator (port of shared/meta.js mutatorOf / runMods / weekNumber / weeklyMutator) ----
pub fn mutator_of(id: &str) -> Option<&'static crate::data::Mutator> { data().mutators.iter().find(|m| m.id == id) }
pub fn mutator_xp(id: &str) -> f64 { mutator_of(id).and_then(|m| m.xp).unwrap_or(1.0) }
pub fn mutator_coins(id: &str) -> f64 { mutator_of(id).and_then(|m| m.coins).unwrap_or(1.0) }
/// the curse mods with the mutator's mods on top (the same as curse_mods when the mutator is "")
pub fn run_mods(ids: &[String], mutator: &str) -> crate::sim::Mods {
    let mut m = curse_mods(ids);
    if let Some(mu) = mutator_of(mutator) { apply_mods(&mut m, &mu.mods); }
    m.fixed()
}
pub fn week_number(day: i64) -> i64 { (day + 3).div_euclid(7) }
pub fn weekly_mutator(day: i64) -> &'static str { let n = data().mutators.len() as i64; &data().mutators[week_number(day).rem_euclid(n) as usize].id }
pub fn curse_bonus(ids: &[String]) -> f64 { data().curses.iter().filter(|c| ids.contains(&c.id)).map(|c| c.bonus).sum() }

#[cfg(test)]
mod curse_tests {
    use super::*;
    #[test]
    fn curses_scale_mods_and_coins() {
        let ids = clean_curses(Some(&serde_json::json!(["hp", "hp", "bogus", "spawn"])));
        assert_eq!(ids, vec!["hp", "spawn"]);
        let m = curse_mods(&ids);
        assert_eq!((m.hp, m.dmg, m.spawn), (1.5, 1.0, 1.5));
        assert!((curse_bonus(&ids) - 0.45).abs() < 1e-9);
        let run = |c: &[String]| run_reward(&RunResult { dungeon_id: "s1", kills: 10.0, coins_picked: 100.0, time_sec: 60.0, cleared: true, reward_mul: 1.0, curses: c, mutator: "" }).coins;
        assert!(run(&ids) > run(&[]));
    }
    #[test]
    fn curses_cap_at_three_and_the_new_handicaps() {
        let ids = clean_curses(Some(&serde_json::json!(["nope", "krehky", "hp", "dmg", "spawn"])));
        assert_eq!(ids, vec!["krehky", "hp", "dmg"]);
        assert!((curse_bonus(&ids) - 0.60).abs() < 1e-9);   // 0.15 + 0.20 + 0.25
        let m = curse_mods(&["krehky".to_string(), "bez_leceni".to_string()]);
        assert!((m.php - 0.7).abs() < 1e-9 && m.no_heal);
        assert_eq!(m.hp, 1.0);
    }
}

#[cfg(test)]
mod talent_tests {
    use super::*;
    fn profile() -> Profile { let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun")); p }

    #[test]
    fn talents_cost_requirement_max_and_poor() {
        let mut p = profile();
        assert_eq!(talent_cost(1, 1), 150); assert_eq!(talent_cost(2, 3), 2700);      // 150 * tier * level^2
        assert_eq!(talent_error(&mut p, "p2"), Some("locked"));                       // needs p1 at level 1
        assert_eq!(talent_error(&mut p, "zz"), Some("bad"));
        p.coins = 1_000_000;
        assert_eq!(talent_error(&mut p, "p1"), None); assert_eq!(p.coins, 1_000_000 - 150);
        assert_eq!(talent_error(&mut p, "p1"), None); assert_eq!(p.coins, 1_000_000 - 150 - 600);
        assert_eq!(talent_error(&mut p, "p1"), None); assert_eq!(talent_error(&mut p, "p1"), Some("max"));
        assert_eq!(talent_error(&mut p, "p2"), None);                                  // now open
        p.coins = 449;
        assert_eq!(talent_error(&mut p, "p2"), Some("poor"));                          // level 2 costs 600
        assert_eq!(talent_error(&mut p, "p3"), Some("poor"));                          // level 1 costs 450
        assert_eq!(talent_error(&mut p, "u2"), Some("locked"));                        // utility: u1 first
    }

    #[test]
    fn talent_effects_are_multipliers_with_the_same_numbers_as_js() {
        let f = talent_fx(&BTreeMap::from([("p1".to_string(), 2u32), ("u1".to_string(), 1), ("s2".to_string(), 3), ("zz".to_string(), 9)]));
        assert!((f.dmg - 0.06).abs() < 1e-12 && (f.magnet - 0.15).abs() < 1e-12 && (f.hp - 0.12).abs() < 1e-12);
        assert_eq!((f.cd, f.spd, f.reroll), (0.0, 0.0, 0.0));
        let p = profile();
        let base = char_stats(&p.chars[0], &BTreeMap::new(), "");
        let tal = char_stats(&p.chars[0], &BTreeMap::from([("p1".to_string(), 2u32), ("u1".to_string(), 1), ("s2".to_string(), 3)]), "");
        assert!((tal.dmg / base.dmg - 1.06).abs() < 1e-9 && (tal.magnet / base.magnet - 1.15).abs() < 1e-9 && (tal.hp / base.hp - 1.12).abs() < 1e-9);
        assert!((char_stats(&p.chars[0], &BTreeMap::from([("p2".to_string(), 1u32)]), "").cd / base.cd - 0.98).abs() < 1e-9);
        assert_eq!(talent_fx(&BTreeMap::from([("u2".to_string(), 2u32)])).reroll, 2.0);
    }
}

#[cfg(test)]
mod companion_tests {
    use super::*;
    #[test]
    fn companion_unlocks_by_clearing_its_dungeon_and_passives_match_js() {
        let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun"));
        assert_eq!(companion_error(&mut p, "domovoj"), Some("locked"));       // s1 not cleared yet
        assert_eq!(companion_error(&mut p, "nope"), Some("bad"));
        p.best.insert("s1".to_string(), 300);
        assert_eq!(companion_error(&mut p, "domovoj"), None); assert_eq!(p.companion, "domovoj");
        assert_eq!(companion_error(&mut p, "cerna_kocka"), Some("locked"));  // s3 not cleared
        assert_eq!(companion_error(&mut p, ""), None); assert_eq!(p.companion, "");
        // the same numbers as test/companions.test.js (parity)
        let base = char_stats(&p.chars[0], &BTreeMap::new(), "");
        assert!((char_stats(&p.chars[0], &BTreeMap::new(), "domovoj").hp / base.hp - 1.06).abs() < 1e-9);
        assert!((char_stats(&p.chars[0], &BTreeMap::new(), "cerna_kocka").coin - 1.10).abs() < 1e-9);
        assert!((char_stats(&p.chars[0], &BTreeMap::new(), "bludicka").magnet / base.magnet - 1.15).abs() < 1e-9);
        assert_eq!(base.coin, 1.0);
    }
}

#[cfg(test)]
mod achievement_tests {
    use super::*;
    #[test]
    fn achievements_grant_once_pay_their_coins_and_match_js() {
        // the same sequence as test/bestiary.test.js (parity)
        let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun"));
        record_kills(&mut p, &BTreeMap::from([("slime".to_string(), 99)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["first_kill".to_string()]);
        assert_eq!(p.coins, 50);
        assert!(check_achievements(&mut p, 0).is_empty(), "not granted twice");
        assert_eq!(p.coins, 50, "no second payment");
        record_kills(&mut p, &BTreeMap::from([("bat".to_string(), 1)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["kills_100".to_string()]);
        assert_eq!(p.coins, 150);
        record_kills(&mut p, &BTreeMap::from([("ogre".to_string(), 900)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["kills_1000".to_string(), "mon_first".to_string()]);
        assert_eq!(p.coins, 600, "an ogre with 900 kills is a completed type too");
        // bosses: one is "first boss"; all of them is "boss hunter"
        record_kills(&mut p, &BTreeMap::from([("b:s1".to_string(), 1)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["boss_first".to_string()]);
        let all: Vec<String> = data().dungeons.iter().map(|d| format!("b:{}", d.id)).collect();
        for k in &all[1..all.len() - 1] { record_kills(&mut p, &BTreeMap::from([(k.clone(), 1)])); }
        assert_eq!(check_achievements(&mut p, 0), vec!["boss_5".to_string(), "boss_15".to_string()], "all but one boss is not every boss (the v3 boss counts fire)");
        record_kills(&mut p, &BTreeMap::from([(all[all.len() - 1].clone(), 1)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["boss_all".to_string()]);
        // clear, levels, an evolved weapon in the run that just ended, a talent, a companion
        p.best.insert("s1".to_string(), 300);
        assert_eq!(check_achievements(&mut p, 0), vec!["clear".to_string()]);
        p.chars[0].level = 10;
        assert_eq!(check_achievements(&mut p, 0), vec!["level_10".to_string()]);
        p.chars[0].level = 30;
        assert_eq!(check_achievements(&mut p, 0), vec!["level_30".to_string()]);
        assert_eq!(check_achievements(&mut p, 101), vec!["evolve".to_string()]);
        p.talents.insert("p1".to_string(), 1);
        assert_eq!(check_achievements(&mut p, 0), vec!["talent".to_string()]);
        p.companion = "domovoj".to_string();
        assert_eq!(check_achievements(&mut p, 0), vec!["companion".to_string()]);
        assert_eq!(p.ach.len(), 14, "kills_10000 is out of reach here; boss_5 and boss_15 came with the v3 list");
    }
    #[test]
    fn bestiary_types_pay_a_capped_coin_bonus_and_unlock_achievements() {
        // the same numbers as test/bestiary.test.js (parity)
        let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun"));
        let r = RunResult { dungeon_id: "s1", kills: 50.0, coins_picked: 200.0, time_sec: 300.0, cleared: true, reward_mul: 1.0, curses: &[], mutator: "" };
        let base = run_reward(&r).coins;
        record_kills(&mut p, &BTreeMap::from([("slime".to_string(), 99)]));
        assert_eq!(mon_types(&p), 0, "99 is not completed");
        record_kills(&mut p, &BTreeMap::from([("slime".to_string(), 1), ("bat".to_string(), 100), ("skel".to_string(), 100)]));
        assert_eq!(check_achievements(&mut p, 0), vec!["first_kill".to_string(), "kills_100".to_string(), "mon_first".to_string()]);
        let before = p.coins;
        let got = apply_run(&mut p, 1, &r).unwrap().coins;
        assert_eq!(got, (base as f64 * 1.03).floor() as i64, "three types: +3 %");
        assert_eq!(p.coins - before, got, "the account gets the reward it reports");
        let many: BTreeMap<String, u32> = data().arch.keys().map(|k| (k.clone(), 100)).collect();
        record_kills(&mut p, &many);
        assert!(mon_types(&p) >= 12);
        assert!((mon_coin_mul(&p) - 1.10).abs() < 1e-9, "capped at +10 %");
    }
    #[test]
    fn bestiary_biome_needs_every_monster_of_one_single_dungeon() {
        let roster: Vec<String> = data().dungeons.iter().find(|d| d.id == "s1").unwrap().roster.iter().map(|r| r.arch.clone()).collect();
        let mut p = new_profile();
        record_kills(&mut p, &roster[..roster.len() - 1].iter().map(|k| (k.clone(), 100)).collect());
        assert_eq!(ach_stats(&p, 0)["biome"], 0, "one monster short");
        record_kills(&mut p, &BTreeMap::from([(roster[roster.len() - 1].clone(), 100)]));
        assert_eq!(ach_stats(&p, 0)["biome"], 1);
        assert!(check_achievements(&mut p, 0).contains(&"biome_all".to_string()));
    }
    #[test]
    fn kills_add_up_per_key_across_runs() {
        let mut p = new_profile();
        record_kills(&mut p, &BTreeMap::from([("slime".to_string(), 2), ("b:s1".to_string(), 1)]));
        record_kills(&mut p, &BTreeMap::from([("slime".to_string(), 3)]));
        assert_eq!(p.kills.get("slime"), Some(&5));
        assert_eq!(p.kills.get("b:s1"), Some(&1));
        assert_eq!(ach_stats(&p, 0)["kills"], 6);
        assert_eq!(ach_stats(&p, 0)["bosses"], 1);
    }
}

#[cfg(test)]
mod mutator_tests {
    use super::*;

    #[test]
    fn the_weekly_mutator_rotates_by_monday_week_and_matches_js() {
        // shared/meta.js: weekNumber(4) = 1 (Mon 1970-01-05), weeklyMutator(day) = MUTATORS[week % 4]
        assert_eq!(week_number(0), 0);            // Thu 1970-01-01 is still in the week before
        assert_eq!(week_number(3), 0);            // Sun 1970-01-04
        assert_eq!(week_number(4), 1);            // Mon 1970-01-05
        assert_eq!(week_number(20000), 2857);     // 2024-10-04 (Fri)
        assert_eq!(weekly_mutator(4), "glass");   // week 1 -> index 1
        assert_eq!(weekly_mutator(10), "glass");  // Sunday 1970-01-11 is the same week
        assert_eq!(weekly_mutator(11), "nohl");   // Monday after
        assert_eq!(weekly_mutator(4 + 7 * 4), "upir");    // week 5 -> index 5 (v1.2 added three; v1.3 two more: the cycle is 13 weeks)
        assert_eq!(weekly_mutator(4 + 7 * 8), "obrnenci"); // week 9 -> index 9 (was glass under the 8-week cycle)
        assert_eq!(weekly_mutator(4 + 7 * 10), "dvoji");   // v1.3: week 11 -> index 11 of 13
        assert_eq!(weekly_mutator(4 + 7 * 11), "vlci");
        assert_eq!(weekly_mutator(4 + 7 * 12), "fast");   // the cycle repeats every 13 weeks
    }

    #[test]
    fn the_mutator_mods_merge_into_the_run_and_the_xp_mutator_only_pays_less() {
        let plain = run_mods(&[], "");
        assert!((plain.spd - 1.0).abs() < 1e-9 && (plain.pdmg - 1.0).abs() < 1e-9 && !plain.no_heal);
        let glass = run_mods(&[], "glass");
        assert!((glass.pdmg - 2.0).abs() < 1e-9 && (glass.php - 0.5).abs() < 1e-9);
        assert!((run_mods(&[], "fast").spd - 2.0).abs() < 1e-9);
        assert!(run_mods(&[], "nohl").no_heal);
        let both = run_mods(&["krehky".to_string()], "glass");
        assert!((both.php - 0.5).abs() < 1e-9, "0.7 * 0.5 clamps to the 0.5 floor, as in the JS sim");
        let r = |m: &'static str| run_reward(&RunResult { dungeon_id: "s1", kills: 10.0, coins_picked: 100.0, time_sec: 60.0, cleared: true, reward_mul: 1.0, curses: &[], mutator: m });
        assert_eq!(r("slow").xp, r("").xp / 2);
        assert_eq!(r("slow").coins, r("").coins);
        assert_eq!(r("glass").xp, r("").xp);
        // v1.1: hejno, upir, lehka, elitni (appended after the old four)
        assert!((run_mods(&[], "hejno").spawn - 2.0).abs() < 1e-9 && (run_mods(&[], "hejno").hp - 0.9).abs() < 1e-9);
        let upir = run_mods(&[], "upir");
        assert!(upir.no_heal && (upir.k_heal - 0.02).abs() < 1e-9);
        assert!((run_mods(&[], "lehka").pspd - 1.6).abs() < 1e-9);
        assert!(run_mods(&[], "elitni").elite_rush && run_mods(&[], "elitni").spawn == 1.0);
        assert!(!run_mods(&[], "glass").elite_rush && run_mods(&[], "glass").k_heal == 0.0);
        // v1.2: zlatokop (fragile, coins x1.6 on the reward only), obrnenci (slow, tanky), mekke (enemy damage x0.75)
        let z = run_mods(&[], "zlatokop");
        assert!((z.php - 0.8).abs() < 1e-9 && r("zlatokop").xp == r("").xp && r("zlatokop").coins > r("").coins);
        let o = run_mods(&[], "obrnenci");
        assert!((o.spd - 0.8).abs() < 1e-9 && (o.hp - 1.2).abs() < 1e-9);
        assert!((run_mods(&[], "mekke").dmg - 0.75).abs() < 1e-9);
    }
}

#[cfg(test)]
mod weekly_tests {
    use super::*;

    fn info<'a>(kinds: &'a BTreeMap<String, u32>) -> RunInfo<'a> {
        RunInfo { cleared: true, dun: "s3", time_sec: 100.0, kills: 1000, coins: 5000, level: 30, kinds, coop: true, evo: 0, endless: 0.0 }
    }

    #[test]
    fn the_week_picks_match_the_js_weekgoals_test() {
        // shared/weekly.js weekGoals(2917) and weekGoals(2857) (test/weekly.test.js pins the same ids)
        let ids = |w: i64| week_goals(w).iter().map(|g| g.id.clone()).collect::<Vec<_>>();
        assert_eq!(ids(2917), vec!["coins1500", "clear_s3", "level10"]);
        assert_eq!(ids(2857), vec!["fast8", "coins1500", "level20"]);
        assert_eq!(week_goals(2919).len(), 3);
    }

    #[test]
    fn a_maxed_run_moves_each_goal_to_its_target_and_no_further() {
        let mut p = new_profile();
        let kinds = BTreeMap::from([("b:s3".to_string(), 1u32), ("b:s1".to_string(), 2), ("slime".to_string(), 4), ("bat".to_string(), 1), ("ogre".to_string(), 1), ("mole".to_string(), 1), ("zmok".to_string(), 1), ("imp".to_string(), 1)]);
        let day = 20432;
        weekly_run(&mut p, &info(&kinds), day);
        let want = [("kills150", 150), ("clears3", 1), ("clear_s3", 1), ("fast8", 1), ("level10", 10), ("level20", 20), ("coins1500", 1500), ("bosses3", 3), ("coop2", 1), ("coopclear", 1), ("runs5", 1), ("types6", 6)];
        for g in week_goals(p.weekly.w) {
            let w = want.iter().find(|x| x.0 == g.id).unwrap().1;
            assert_eq!(p.weekly.prog.get(&g.id).copied(), Some(g.target.min(w)), "{}", g.id);
        }
        weekly_run(&mut p, &info(&kinds), day);
        for g in week_goals(p.weekly.w) { assert!(p.weekly.prog[&g.id] <= g.target, "{} never above its target", g.id); }
    }

    #[test]
    fn a_lost_run_counts_for_nothing_but_runs_and_slow_clears_do_not_count() {
        let mut p = new_profile();
        let none = BTreeMap::new();
        let lost = RunInfo { cleared: false, dun: "s3", time_sec: 60.0, kills: 0, coins: 0, level: 1, kinds: &none, coop: false, evo: 0, endless: 0.0 };
        weekly_run(&mut p, &lost, 20432);
        for g in week_goals(p.weekly.w) { if g.kind != "runs" { assert!(!p.weekly.prog.contains_key(&g.id), "{}", g.id); } }
        let slow = RunInfo { cleared: true, dun: "s1", time_sec: 9999.0, ..lost };
        weekly_run(&mut p, &slow, 20432);
        assert!(!p.weekly.prog.contains_key("fast8"));
    }

    #[test]
    fn claims_pay_once_and_only_for_this_weeks_finished_goals() {
        let mut p = new_profile();
        let day = 20432;
        weekly_fix(&mut p, day);
        let g = week_goals(p.weekly.w)[0];
        assert_eq!(weekly_claim(&mut p, &g.id, day), Some("locked"));
        p.weekly.prog.insert(g.id.clone(), g.target);
        assert_eq!(weekly_claim(&mut p, &g.id, day), None);
        assert_eq!(p.coins, g.coins);
        assert_eq!(weekly_claim(&mut p, &g.id, day), Some("claimed"));
        assert_eq!(weekly_claim(&mut p, "nope", day), Some("bad"));
        let other = data().weekly.iter().find(|x| !week_goals(p.weekly.w).iter().any(|y| y.id == x.id)).unwrap();
        assert_eq!(weekly_claim(&mut p, &other.id, day), Some("bad"));
    }

    #[test]
    fn a_new_week_lapses_the_old_progress_and_claims() {
        let mut p = new_profile();
        weekly_fix(&mut p, 20432);
        p.weekly.prog.insert("runs5".into(), 3);
        p.weekly.got.push("runs5".into());
        weekly_fix(&mut p, 20432 + 7);
        assert_eq!(p.weekly, fresh_weekly(week_number(20432 + 7)));
    }

    #[test]
    fn saved_weekly_values_are_cleaned() {
        let g = week_goals(2919);
        let v = serde_json::json!({"w": 2919, "prog": {(g[0].id.clone()): 99999, "bogus": 4, (g[1].id.clone()): -2}, "got": [g[0].id.clone(), "bogus", g[0].id.clone()]});
        let c = clean_weekly(&v);
        assert_eq!(c.prog.get(&g[0].id).copied(), Some(g[0].target));
        assert!(!c.prog.contains_key("bogus") && !c.prog.contains_key(&g[1].id));
        assert_eq!(c.got.len(), 1, "unknown and unfinished claims dropped, duplicates removed");
        assert_eq!(clean_weekly(&serde_json::json!({})), fresh_weekly(-1));
    }

    #[test]
    fn run_counters_and_the_v3_achievements() {
        let mut p = new_profile();
        let none = BTreeMap::new();
        record_run(&mut p, &RunInfo { cleared: false, dun: "s1", time_sec: 0.0, kills: 0, coins: 0, level: 1, kinds: &none, coop: true, evo: 2, endless: 95.7 });
        assert_eq!(p.stats, RunStats { runs: 1, coop: 1, evos: 2, endless: 95, ..Default::default() });
        assert_eq!(ach_stats(&p, 0)["classes"], 14, "fourteen classes are open on a fresh account");
        p.stats = RunStats { runs: 50, coop: 10, evos: 5, endless: 180, ..Default::default() };
        let got = check_achievements(&mut p, 0);
        for id in ["runs_50", "coop_1", "coop_10", "evo_5", "endless_1", "endless_3"] { assert!(got.contains(&id.to_string()), "{id}"); }
        assert!(!got.contains(&"classes_17".to_string()));
        p.coins = 1_000_000;
        assert!(check_achievements(&mut p, 0).contains(&"classes_all".to_string()));
    }

    #[test]
    fn the_stats_and_weekly_columns_round_trip_through_the_json_shape() {
        let s = RunStats { runs: 4, coop: 1, evos: 0, endless: 61, ..Default::default() };
        assert_eq!(clean_stats(&serde_json::json!({"runs": 4, "coop": 1, "evos": 0, "endless": 61})), s);
        assert_eq!(clean_stats(&serde_json::json!({"runs": -3})), RunStats::default());
    }
}

#[cfg(test)]
mod skin_tests {
    use super::*;
    // the same cases as test/hero-skins.test.js (parity)
    fn prof() -> Profile { let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun")); p }

    #[test]
    fn skins_coin_and_achievement_unlocks_match_the_browser() {
        let mut p = prof();
        assert_eq!(skin_error(&mut p, "equip", "zlaty"), Some("locked"));
        p.coins = 399;
        assert_eq!(skin_error(&mut p, "buy", "zlaty"), Some("poor"));
        p.coins = 1000;
        assert_eq!(skin_error(&mut p, "buy", "zlaty"), None);
        assert_eq!(p.coins, 600);
        assert_eq!(p.skins.own, vec!["zlaty".to_string()]);
        assert_eq!(skin_error(&mut p, "buy", "zlaty"), Some("owned"));
        assert_eq!(skin_error(&mut p, "equip", "zlaty"), None);
        assert_eq!(p.skins.sel, "zlaty");
        // the default look is free and clears the pick
        assert_eq!(skin_error(&mut p, "equip", ""), None);
        assert_eq!(p.skins.sel, "");
        // achievement skins: locked until the achievement is in p.ach, never bought
        assert_eq!(skin_error(&mut p, "buy", "lesni"), Some("locked"));
        assert!(!skin_unlocked(&p, "lesni"));
        p.ach.push("runs_50".to_string());
        assert!(skin_unlocked(&p, "lesni"));
        assert_eq!(skin_error(&mut p, "equip", "lesni"), None);
        assert_eq!(skin_error(&mut p, "buy", "lesni"), Some("owned"));
    }

    #[test]
    fn bad_ids_and_ops_are_refused_and_change_nothing() {
        let mut p = prof();
        p.coins = 9999;
        for id in ["nope", "__proto__", "constructor"] { assert_eq!(skin_error(&mut p, "equip", id), Some("bad")); }
        assert_eq!(skin_error(&mut p, "buy", "toString"), Some("bad"));
        assert_eq!(skin_error(&mut p, "sell", "zlaty"), Some("bad"));
        assert_eq!(p.coins, 9999);
        assert_eq!(p.skins, Skins::default());
    }
}

#[cfg(test)]
mod relic_board_tests {
    use super::*;
    // the same sequence as test/relic-achievements.test.js (parity)
    #[test]
    fn relic_counters_and_achievements_match_the_js_recordrelics() {
        let mut p = new_profile();
        record_relics(&mut p, &["ember".to_string()], false);
        record_relics(&mut p, &["ember".to_string(), "swift".to_string(), "bulwark".to_string()], true);
        record_relics(&mut p, &["swift".to_string()], true);
        assert_eq!(p.stats.relics.len(), 3);
        assert_eq!(p.stats.relic3, 1);
        assert_eq!(p.stats.relic3clear, 1);
        let st = ach_stats(&p, 0);
        assert_eq!((st["relics"], st["relic3"], st["relic3clear"]), (3, 1, 1));
        let got = check_achievements(&mut p, 0);
        assert!(got.contains(&"relic_1".to_string()) && got.contains(&"relic_wear3".to_string()) && got.contains(&"relic_clear3".to_string()));
        assert!(!got.contains(&"relic_5".to_string()) && !got.contains(&"relic_all".to_string()));
        assert_eq!(p.coins, 30 + 150 + 200);
    }
    #[test]
    fn a_loss_with_three_worn_is_relic3_but_not_relic3clear() {
        let mut p = new_profile();
        record_relics(&mut p, &["ember".to_string(), "swift".to_string()], true);
        record_relics(&mut p, &["ember".to_string(), "swift".to_string(), "bulwark".to_string()], false);
        assert_eq!((p.stats.relic3, p.stats.relic3clear, p.stats.relics.len()), (1, 0, 3));
    }
    #[test]
    fn clean_stats_drops_duplicate_and_non_text_relic_ids() {
        let v = serde_json::json!({"relics": ["ember", "ember", 7, "swift"], "relic3": 2, "relic3clear": 1});
        let s = clean_stats(&v);
        assert_eq!(s.relics, vec!["ember".to_string(), "swift".to_string()]);
        assert_eq!((s.relic3, s.relic3clear), (2, 1));
    }
}

#[cfg(test)]
mod ascension_tests {
    use super::*;
    fn profile() -> Profile { let mut p = new_profile(); p.chars.push(new_char(1, "Kuba", "perun")); p }

    #[test]
    fn ascend_needs_level_100_resets_to_1_and_earns_one_point() {
        let mut p = profile();
        assert_eq!(ascend_error(&mut p, 1), Some("locked"));
        assert_eq!(ascend_error(&mut p, 9), Some("bad"));
        p.chars[0].level = 100; p.chars[0].xp = 77;
        assert_eq!(ascend_error(&mut p, 1), None);
        assert_eq!((p.chars[0].level, p.chars[0].xp, p.asc), (1, 0, 1));
        assert_eq!(asc_points(&p), 1);
    }

    #[test]
    fn ascension_nodes_cost_a_point_per_level_cap_at_max_and_are_not_shrine_talents() {
        let mut p = profile();
        assert_eq!(asc_error(&mut p, "a_dmg"), Some("nopts"));
        assert_eq!(asc_error(&mut p, "p1"), Some("bad"));                   // a shrine node is not an ascension node
        assert_eq!(talent_error(&mut p, "a_dmg"), Some("bad"));             // and an ascension node is not bought with coins
        p.asc = 4; p.coins = 1_000_000;
        for _ in 0..3 { assert_eq!(asc_error(&mut p, "a_dmg"), None); }
        assert_eq!(asc_error(&mut p, "a_dmg"), Some("max"));
        assert_eq!(asc_points(&p), 1);
        assert_eq!(p.coins, 1_000_000);
    }

    #[test]
    fn ascension_levels_feed_the_talent_effects_and_the_xp_bonus() {
        let tal = BTreeMap::from([("a_dmg".to_string(), 2u32), ("a_xp".to_string(), 3), ("a_magnet".to_string(), 9)]);
        let f = talent_fx(&tal);
        assert!((f.dmg - 0.06).abs() < 1e-9 && (f.xp - 0.15).abs() < 1e-9);
        assert!((f.magnet - 0.30).abs() < 1e-9);                            // capped at 3 levels
        let mut a = profile(); let mut b = profile();
        b.talents.insert("a_xp".to_string(), 3); b.asc = 3;
        let r = RunResult { dungeon_id: "s1", time_sec: 200.0, kills: 50.0, coins_picked: 40.0, cleared: true, reward_mul: 1.0, curses: &[], mutator: "" };
        let base = apply_run(&mut a, 1, &r).expect("reward").xp;
        let boosted = apply_run(&mut b, 1, &r).expect("reward").xp;
        assert_eq!(boosted, (base as f64 * 1.15).floor() as i64);
    }
}

#[cfg(test)]
mod land_meta_tests {
    use super::*;
    // the same sequence as the last test of test/land.test.js (parity)
    #[test]
    fn marks_and_achievements_match_the_js_recordseen() {
        let marks = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let mut p = new_profile();
        assert_eq!((ach_stats(&p, 0)["terra"], ach_stats(&p, 0)["survived"]), (0, 0));
        assert!(check_achievements(&mut p, 0).is_empty());
        record_seen(&mut p, &marks(&["hill", "water", "wood", "ev_storm", "sv_storm", "bogus"]));
        record_seen(&mut p, &marks(&["hill", "x_wood"]));
        assert_eq!(p.stats.seen, marks(&["hill", "water", "wood", "ev_storm", "sv_storm", "x_wood"]));
        assert_eq!(check_achievements(&mut p, 0), marks(&["ter_hill", "ter_water", "ter_wood", "ev_storm"]));
        assert_eq!(p.coins, 150);
        record_seen(&mut p, &data().seen_keys.clone());
        let got = check_achievements(&mut p, 0);
        assert_eq!(got.len(), 27 - 4);
        for id in ["terra_8", "terra_all", "events_all", "boss_vodnik", "boss_cert"] { assert!(got.iter().any(|g| g == id), "{id}"); }
        assert_eq!((ach_stats(&p, 0)["terra"], ach_stats(&p, 0)["survived"]), (16, 6));
        assert!(check_achievements(&mut p, 0).is_empty());
    }
    // an old account has no "seen" in its stats; unknown and repeated marks are dropped
    #[test]
    fn saved_stats_without_or_with_bad_marks_load() {
        assert!(clean_stats(&serde_json::json!({"runs": 3})).seen.is_empty());
        assert_eq!(clean_stats(&serde_json::json!({"seen": ["hill", "hill", "nope", 4]})).seen, vec!["hill".to_string()]);
    }
}
