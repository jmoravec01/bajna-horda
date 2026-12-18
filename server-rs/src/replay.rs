// Run replay (port of shared/replay.js): the input log of a solo run and the state hash the client checks it with.
// The log is the same JSON the browser writes (Recorder.finish), so the client's Replayer plays a server log unchanged.
// Nothing here touches the profile, XP or coins. In memory only: a log lives on the room until its run ends.
use crate::sim::{Mods, Sim, SimPlayerIn};
use serde_json::{json, Value};

/// The log version (shared/replay.js: v: 1).
pub const LOG_V: u64 = 1;

/// The hero as the browser's log keeps it (checkHero in shared/replay-file.js): id and xp are for the .horde export only.
pub fn hero_json(id: i64, xp: i64, p: &SimPlayerIn) -> Value {
    json!({"id": id, "name": p.name, "cls": p.cls, "level": p.level, "xp": xp,
        "equip": {"armor": p.equip.armor, "ring": p.equip.ring, "boots": p.equip.boots},
        "arms": p.arms, "held": p.held, "talents": p.talents, "companion": p.companion})
}

/// The mods as the browser's log keeps them: null for a run without curses or a mutator, else the ten keys the sim reads.
pub fn mods_json(m: &Mods, custom: bool) -> Value {
    if !custom { return Value::Null; }
    json!({"hp": m.hp, "dmg": m.dmg, "spd": m.spd, "spawn": m.spawn, "php": m.php, "pdmg": m.pdmg,
        "noHeal": m.no_heal, "pspd": m.pspd, "kHeal": m.k_heal, "eliteRush": m.elite_rush})
}

/// A JS number as JSON.stringify writes it (ECMAScript Number::toString): the shortest digits, JS layout. Non-finite -> null, -0 -> 0.
pub fn js_num(x: f64) -> String {
    if !x.is_finite() { return "null".into(); }
    if x == 0.0 { return "0".into(); }
    let s = format!("{:e}", x);                       // shortest round-trip digits, e.g. "-1.25e-7"
    let (mant, exp) = s.split_once('e').expect("exp");
    let exp: i32 = exp.parse().expect("exp int");
    let (neg, mant) = match mant.strip_prefix('-') { Some(m) => (true, m), None => (false, mant) };
    let digits: String = mant.chars().filter(|c| *c != '.').collect();
    let k = digits.len() as i32;
    let n = exp + 1;                                  // the decimal point sits after n digits
    let body = if k <= n && n <= 21 {
        format!("{}{}", digits, "0".repeat((n - k) as usize))
    } else if 0 < n && n <= 21 {
        format!("{}.{}", &digits[..n as usize], &digits[n as usize..])
    } else if -6 < n && n <= 0 {
        format!("0.{}{}", "0".repeat((-n) as usize), digits)
    } else {
        let e = n - 1;
        let m = if k == 1 { digits.clone() } else { format!("{}.{}", &digits[..1], &digits[1..]) };
        format!("{}e{}{}", m, if e < 0 { '-' } else { '+' }, e.abs())
    };
    if neg { format!("-{}", body) } else { body }
}

/// FNV-1a (32 bit) over the bytes of `s`, as 8 lower-case hex digits (the same as stateHash in shared/replay.js).
pub fn fnv1a_hex(s: &str) -> String {
    let mut h: u32 = 0x811c_9dc5;
    for b in s.bytes() { h ^= b as u32; h = h.wrapping_mul(0x0100_0193); }
    format!("{:08x}", h)
}

/// Records one solo run as it is played (Recorder in shared/replay.js). Events are keyed by the sim tick
/// the action reached: the move before the step from that tick, a level-up choice applied at that tick.
pub struct Recorder {
    seed: u32, dun: String, hero: Value, mods: Value, skin: String, comp: String,
    ev: Vec<Value>, last: Option<(f64, f64)>,
}

impl Recorder {
    pub fn new(seed: u32, dun: &str, hero: Value, mods: Value, skin: String, comp: String) -> Recorder {
        Recorder { seed, dun: dun.to_string(), hero, mods, skin, comp, ev: vec![], last: None }
    }
    /// A move (stored only on change; a NaN move is not stored, the sim ignores it too).
    pub fn dir(&mut self, k: u64, dx: f64, dy: f64) {
        if !dx.is_finite() || !dy.is_finite() { return; }
        if self.last == Some((dx, dy)) { return; }
        self.last = Some((dx, dy));
        self.ev.push(json!([k, "d", dx, dy]));
    }
    /// A level-up choice: name is "choose", "banish" (with the card index) or "reroll" (no index).
    pub fn act(&mut self, k: u64, name: &str, i: i64) {
        self.ev.push(match name {
            "reroll" => json!([k, "r"]),
            "banish" => json!([k, "b", i]),
            _ => json!([k, "c", i]),
        });
    }
    /// The finished log: the same keys as Recorder.finish in shared/replay.js.
    pub fn finish(&self, sim: &Sim) -> Value {
        json!({"v": LOG_V, "seed": self.seed, "dun": self.dun, "char": self.hero, "mods": self.mods, "skin": self.skin, "comp": self.comp,
            "ticks": sim.tick, "hash": sim.state_hash(), "ev": self.ev})
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn js_numbers_print_like_javascript() {
        // the cases JSON.stringify writes differently from Rust's Display
        assert_eq!(js_num(0.0), "0");
        assert_eq!(js_num(-0.0), "0");
        assert_eq!(js_num(1.0), "1");
        assert_eq!(js_num(-2.5), "-2.5");
        assert_eq!(js_num(100.0), "100");
        assert_eq!(js_num(0.001), "0.001");
        assert_eq!(js_num(1e-7), "1e-7");
        assert_eq!(js_num(1e21), "1e+21");
        assert_eq!(js_num(1.5e20), "150000000000000000000");
        assert_eq!(js_num(0.1 + 0.2), "0.30000000000000004");
        assert_eq!(js_num(f64::NAN), "null");
    }

    #[test]
    fn fnv_matches_the_js_reference() {
        // FNV-1a 32 of "" is the offset basis; of "a" is the classic test vector
        assert_eq!(fnv1a_hex(""), "811c9dc5");
        assert_eq!(fnv1a_hex("a"), "e40c292c");
    }

    /// A scripted solo run as the room records it: seed 7, s1, a level-4 bohatyr, moves changing every 60 ticks,
    /// level-up choices (reroll, banish, pick) applied at the tick they come. The log is pinned here and replayed by
    /// test/replay-server.test.js (the same JSON, the same hash): the Rust sim and the JS sim must agree on the run.
    fn scene_log() -> (Sim, Value) {
        let c = crate::meta::new_char(1, "Test", "bohatyr");
        let p = SimPlayerIn { name: c.name.clone(), cls: c.cls.clone(), level: 4, equip: c.equip.clone(), arms: c.arms.clone(), held: c.held.clone(), talents: Default::default(), companion: String::new() };
        let hero = hero_json(1, 0, &p);
        let mut sim = Sim::new(7, "s1", vec![p], Mods::default());
        let mut rec = Recorder::new(7, "s1", hero, mods_json(&Mods::default(), false), String::new(), String::new());
        let dirs = [(1.0, 0.0), (0.0, 1.0), (-0.6, 0.8), (0.0, 0.0), (1.0, 0.0), (-1.0, -1.0)];
        let mut acts = 0u32;
        for i in 0..1200u64 {
            let (dx, dy) = dirs[(i / 60) as usize % dirs.len()];
            rec.dir(sim.tick, dx, dy);
            sim.set_input(1, dx, dy);
            let mut guard = 0;
            while !sim.players[0].pending.is_empty() && guard < 20 {
                guard += 1;
                let n = acts; acts += 1; let t = sim.tick;
                if n % 4 == 0 && sim.reroll(1) { rec.act(t, "reroll", 0); continue; }
                if n % 7 == 6 && sim.banish(1, 0) { rec.act(t, "banish", 0); continue; }
                let k = (n % 3) as i64;
                if sim.choose(1, k) { rec.act(t, "choose", k); }
            }
            sim.step();
        }
        let log = rec.finish(&sim);
        (sim, log)
    }

    #[test]
    fn a_server_log_carries_its_hash_and_the_choices() {
        let (_sim, log) = scene_log();
        assert_eq!(log["ticks"], 1200);
        let ev = log["ev"].as_array().expect("ev");
        assert!(ev.iter().any(|e| e[1] == "d"), "moves recorded");
        assert!(ev.iter().any(|e| e[1] == "c"), "a pick recorded");
        // the pinned hash of the scene (the same number as the replay check in test/replay-server.test.js)
        assert_eq!(log["hash"], SCENE_HASH);
    }

    const SCENE_HASH: &str = "47e1fb87";
}
