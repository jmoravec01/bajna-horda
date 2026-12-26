//! The lay of the land: the twin of shared/terrain.js (the same operations in the same order, so the same bits). See the notes there.
use crate::data::{Dungeon, TerrainCfg};
use std::collections::{HashMap, HashSet};

pub const BLOCK: f64 = 4.0;
const SAFE_R: f64 = 200.0;
const LOOK: f64 = 16.0;
const UP: f64 = 0.75;
const DOWN: f64 = 1.15;
pub const HILL_PICK: f64 = 1.2;
pub const HILL_REACH: f64 = 1.15;
pub const HILL_RANGE: f64 = 1.25;
pub const DOWNHILL: f64 = 1.15;
pub const WET_SHOCK: f64 = 1.3;
pub const ICE_BLOW: f64 = 1.2;
pub const MELEE: [&str; 3] = ["sweep", "pulse", "orbit"];
pub const LAVA_EVERY: f64 = 0.5;
pub const LAVA_FOE: f64 = 0.04;
pub const CELL: f64 = 220.0;
const ROAD_FAST: f64 = 1.2;
const COVER_SLOW: f64 = 0.1;
pub const SPRING_HEAL: f64 = 0.015;
pub const SPRING_TO: f64 = 0.5;
pub const CIRCLE_DMG: f64 = 1.2;
pub const RING_XP: f64 = 1.3;
pub const HOLY_FOE: f64 = 0.04;
const ROAD_EACH: f64 = 3.0;
const ROAD_HALF: f64 = 12.0;
const ROAD_BEND: f64 = 60.0;
const SHORE: f64 = 22.0;
const RAMP: f64 = 120.0;
const RISE_DRY: f64 = 205.0;
pub const PATCH: f64 = 12.0;
pub const TOUGH_WOOD: u32 = 4;
pub const TOUGH_SKULLS: u32 = 8;
pub const SPILL_FROM: f64 = 6.0;
pub const SPILL_DRY: f64 = 1.5;
pub const SWELL: f64 = 1.5;
pub const BREATH: f64 = 1.5;
pub const DROWN: f64 = 0.03;
pub const SCORCH: f64 = 0.04;
const BRIDGE_R: f64 = 30.0;
const BRIDGE_HALF: f64 = 8.0;

pub fn hash(x: i32, y: i32, s: i32) -> f64 {
    let mut h = (x.wrapping_mul(0x27d4eb2d) ^ y.wrapping_mul(0x165667b1) ^ s) as u32;
    h = (h ^ (h >> 15)).wrapping_mul(0x2c1b3c6d);
    h = (h ^ (h >> 12)).wrapping_mul(0x297a2d39);
    (h ^ (h >> 15)) as f64 / 4294967296.0
}
fn block(v: f64) -> f64 { ((v / BLOCK).floor() + 0.5) * BLOCK }
fn clamp1(v: f64) -> f64 { v.max(0.0).min(1.0) }
fn noise(x: f64, y: f64, size: f64, s: i32) -> f64 {
    let (gx, gy) = ((x / size).floor(), (y / size).floor());
    let (u, v) = (x / size - gx, y / size - gy);
    let (a, b) = (u * u * (3.0 - 2.0 * u), v * v * (3.0 - 2.0 * v));
    let (ix, iy) = (gx as i32, gy as i32);
    let (p, q, r, t) = (hash(ix, iy, s), hash(ix + 1, iy, s), hash(ix, iy + 1, s), hash(ix + 1, iy + 1, s));
    let (top, low) = (p + (q - p) * a, r + (t - r) * a);
    top + (low - top) * b
}

/// What lies on a spot of ground: nothing, the dungeon's pool, or a site.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind { None, Pool, Wood, Skulls, Spring, Circle, Ring, Holy, Bridge }
impl Kind {
    fn of(id: &str) -> Kind { match id { "wood" => Kind::Wood, "skulls" => Kind::Skulls, "spring" => Kind::Spring, "circle" => Kind::Circle, "ring" => Kind::Ring, "holy" => Kind::Holy, _ => panic!("no such site: {id}") } }
    /// SHAPE: the smallest radius, what the hash adds to it, three discs (true) or one
    fn shape(self) -> (f64, f64, bool) { match self { Kind::Pool => (22.0, 16.0, true), Kind::Wood => (34.0, 14.0, true), Kind::Skulls => (20.0, 10.0, true), Kind::Spring => (16.0, 0.0, false), Kind::Circle => (34.0, 0.0, false), Kind::Ring => (24.0, 0.0, false), Kind::Holy => (30.0, 8.0, false), Kind::None | Kind::Bridge => (0.0, 0.0, false) } }
    fn cover(self) -> bool { self == Kind::Wood || self == Kind::Skulls }
    /// the mark of a site (SEEN_KEYS)
    pub fn mark(self) -> &'static str { match self { Kind::Wood => "wood", Kind::Skulls => "skulls", Kind::Spring => "spring", Kind::Circle => "circle", Kind::Ring => "ring", Kind::Holy => "holy", Kind::Bridge => "bridge", Kind::None | Kind::Pool => "" } }
}
type Discs = [(f64, f64, f64); 3];

/// A pool a boss pours over the ground (spill in shared/sim.js): r = its radius now, full = the one it spreads to in `grow` s; b = its footbridge (as bridge gives it).
#[derive(Clone, Copy, Debug)]
pub struct Spill { pub x: f64, pub y: f64, pub r: f64, pub full: f64, pub t: f64, pub grow: f64, pub life: f64, pub b: Option<(bool, f64)> }

/// hits = the hits so far per patch; gone = the patches of the felled trees and broken skull heaps, felled = the same in the order they fell.
pub struct Terrain { pub cfg: TerrainCfg, pub salt: i32, sites: Vec<(Kind, f64)>, first: [f64; 2], covers: bool, hits: HashMap<(i32, i32), u32>, gone: HashSet<(i32, i32)>, pub felled: Vec<(i32, i32)>, pub spill: Vec<Spill> }

impl Terrain {
    /// the dungeon's pool kind as a mark (SEEN_KEYS)
    pub fn pool_kind(&self) -> &'static str { match self.cfg.pool.as_str() { "water" => "water", "lava" => "lava", "ice" => "ice", "bog" => "bog", "tar" => "tar", "bones" => "bones", k => panic!("no such pool: {k}") } }
    pub fn new(dun: &Dungeon) -> Terrain {
        let salt = dun.id.bytes().fold(0x811c9dc5u32 as i32, |s, c| (s ^ c as i32).wrapping_mul(0x01000193));
        let h = |k: i32| (hash(7, k, salt) * ROAD_EACH).floor();
        let sites: Vec<(Kind, f64)> = dun.terrain.sites.iter().map(|(id, share)| (Kind::of(id), *share)).collect();
        Terrain { cfg: dun.terrain.clone(), salt, covers: sites.iter().any(|s| s.0.cover()), sites, first: [h(1), h(2)], hits: HashMap::new(), gone: HashSet::new(), felled: vec![], spill: vec![] }
    }
    /// The pool of a cell: three overlapping discs (x, y, r), the first is the biggest; None = no pool.
    #[cfg(test)]
    pub fn cell(&self, cx: i32, cy: i32) -> Option<Discs> { self.spot(cx, cy).and_then(|(k, d)| if k == Kind::Pool { Some(d) } else { None }) }
    /// A map with a mountain (s29): 1 = the mountain, -1 = the valley, 0 = the plain; see zone in shared/terrain.js.
    fn zone(&self, c: &crate::data::Rise, x: f64, y: f64, m: f64) -> i32 {
        let (dx, dy) = (x - c.x, y - c.y);
        let w = (noise(x, y, 150.0, self.salt.wrapping_add(11)) - 0.5) * 80.0;
        if (dx * dx + dy * dy).sqrt() + w < c.r + m { 1 } else if y + w > c.low.0 && y + w < c.low.1 { -1 } else { 0 }
    }
    /// What lies in a cell, with its three discs (a site of one disc has two empty ones).
    pub fn spot(&self, cx: i32, cy: i32) -> Option<(Kind, Discs)> {
        let h = |k: i32| hash(cx, cy, self.salt.wrapping_add(k));
        let mut k = Kind::Pool;
        let z = self.cfg.rise.as_ref().map_or(0, |c| self.zone(c, (cx as f64 + 0.5) * CELL, (cy as f64 + 0.5) * CELL, RISE_DRY));
        if let Some(c) = self.cfg.rise.as_ref().filter(|c| z > 0 && (c.x / CELL).floor() as i32 == cx && (c.y / CELL).floor() as i32 == cy) { return Some((Kind::Circle, [(c.x, c.y, Kind::Circle.shape().0), (c.x, c.y, 0.0), (c.x, c.y, 0.0)])); }
        let mut u = h(1) - match z { -1 => 1.0, 1 => 0.0, _ => self.cfg.n };
        if u >= 0.0 {
            k = Kind::None;
            for &(id, share) in &self.sites { if u < share { k = id; break; } u -= share; }
            if k == Kind::None { return None; }
        }
        let (r0, dr, wide) = k.shape();
        let r = r0 + dr * h(2);
        let m = if wide { 1.35 } else { 1.0 } * r + SHORE;
        let x = cx as f64 * CELL + m + h(3) * (CELL - 2.0 * m);
        let y = cy as f64 * CELL + m + h(4) * (CELL - 2.0 * m);
        if (x * x + y * y).sqrt() < if k == Kind::Pool { SAFE_R } else { self.cfg.clear } + 1.7 * r { return None; }
        if !wide { return Some((k, [(x, y, r), (x, y, 0.0), (x, y, 0.0)])); }
        let off = |k: i32| (h(k) * 2.0 - 1.0) * 0.75 * r;
        Some((k, [(x, y, r), (x + off(5), y + off(6), 0.6 * r), (x + off(7), y + off(8), 0.6 * r)]))
    }
    /// The px from the edge of the cell's pool or site (negative inside it; 1e9 = the cell has none), and its kind.
    pub fn shore(&self, x: f64, y: f64) -> (f64, Kind) {
        let mut d: f64 = 1e9;
        let mut kind = Kind::None;
        if let Some((k, c)) = self.spot((x / CELL).floor() as i32, (y / CELL).floor() as i32) {
            kind = k;
            for (px, py, r) in c { d = d.min(((x - px) * (x - px) + (y - py) * (y - py)).sqrt() - r); }
        }
        (d, kind)
    }
    /// The footbridge of a pool whose biggest disc is d: (true = it runs along y, its middle line), see makeCell in shared/terrain.js.
    pub fn bridge(&self, cx: i32, cy: i32, (x, y, r): (f64, f64, f64)) -> Option<(bool, f64)> {
        self.plank(x, y, r, hash(cx, cy, self.salt.wrapping_add(9)) >= 0.5)
    }
    /// The footbridge of a water pool of radius r, along the axis given.
    pub fn plank(&self, x: f64, y: f64, r: f64, axis: bool) -> Option<(bool, f64)> {
        if self.cfg.pool != "water" || r < BRIDGE_R { return None; }
        Some((axis, if axis { x } else { y } + 0.5 * r))
    }
    /// What is under (x, y) now: a bridge over a pool, nothing where a tree or a skull heap is gone.
    pub fn under(&self, x: f64, y: f64) -> Kind {
        let k = self.ground(x, y);
        if self.spill.is_empty() || (k != Kind::None && k != Kind::Pool) { return k; }
        let s = self.spilt(x, y);
        if s == Kind::None { k } else { s }
    }
    /// What a boss's pools make of open ground at (x, y): Pool, Bridge or None. Hills stay dry.
    fn spilt(&self, x: f64, y: f64) -> Kind {
        let (x, y) = (block(x), block(y));
        let mut k = Kind::None;
        for s in &self.spill {
            if (x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) >= s.r * s.r { continue; }
            if s.b.is_some_and(|(axis, line)| (if axis { x } else { y } - line).abs() < BRIDGE_HALF) { k = Kind::Bridge; break; }
            k = Kind::Pool;
        }
        if k != Kind::None && self.level(x, y) > 0 { Kind::None } else { k }
    }
    /// In a boss's pool: deep water or hot lava (a natural pool under it counts too, its footbridge does not).
    pub fn deep(&self, x: f64, y: f64) -> bool { !self.spill.is_empty() && self.under(x, y) == Kind::Pool && self.spilt(x, y) == Kind::Pool }
    /// The same as under without the boss's pools.
    fn ground(&self, x: f64, y: f64) -> Kind {
        let (d, k) = self.shore(block(x), block(y));
        if d >= 0.0 { return Kind::None; }
        if k == Kind::Pool && self.cfg.pool == "water" {
            let (cx, cy) = ((block(x) / CELL).floor() as i32, (block(y) / CELL).floor() as i32);
            if let Some((axis, line)) = self.spot(cx, cy).and_then(|(_, c)| self.bridge(cx, cy, c[0])) { if (block(if axis { x } else { y }) - line).abs() < BRIDGE_HALF { return Kind::Bridge; } }
        }
        if !self.gone.is_empty() && k.cover() && self.gone.contains(&self.patch(k, x, y)) { return Kind::None; }
        k
    }
    /// The patch of a wood or a skull heap that a hit at (x, y) counts for (a heap falls as a whole).
    fn patch(&self, k: Kind, x: f64, y: f64) -> (i32, i32) {
        let (px, py) = if k == Kind::Skulls { let c = self.spot((block(x) / CELL).floor() as i32, (block(y) / CELL).floor() as i32).unwrap().1[0]; (c.0, c.1) } else { (x, y) };
        ((block(px) / PATCH).floor() as i32, (block(py) / PATCH).floor() as i32)
    }
    /// One hit on the tree or the skull heap at (x, y); on open ground nothing. Gives the kind when this hit brought it down.
    pub fn strike(&mut self, x: f64, y: f64) -> Option<Kind> {
        if !self.covers { return None; }
        let k = self.under(x, y);
        if !k.cover() { return None; }
        let g = self.patch(k, x, y);
        let n = self.hits.entry(g).or_insert(0);
        *n += 1;
        if *n >= if k == Kind::Wood { TOUGH_WOOD } else { TOUGH_SKULLS } && self.gone.insert(g) { self.felled.push(g); return Some(k); }
        None
    }
    /// A blow from (x, y) in the direction (dx, dy): it hits the first tree or skull heap within reach.
    pub fn chop(&mut self, x: f64, y: f64, dx: f64, dy: f64, reach: f64) -> Option<Kind> {
        if !self.covers { return None; }
        let mut q = 0.0;
        while q <= reach { if self.cover(x + dx * q, y + dy * q) { return self.strike(x + dx * q, y + dy * q); } q += BLOCK; }
        None
    }
    pub fn pool(&self, x: f64, y: f64) -> bool { self.under(x, y) == Kind::Pool }
    pub fn cover(&self, x: f64, y: f64) -> bool { self.covers && self.under(x, y).cover() }
    /// How far a road along cell line k is off its line in the middle of cell row j (see bend in shared/terrain.js).
    fn bend(&self, axis: i32, k: i32, j: i32) -> f64 {
        let (mut lo, mut hi) = (-ROAD_BEND, ROAD_BEND);
        let line = k as f64 * CELL;
        for i in j - 1..=j + 1 {
            let (a, b) = if axis == 1 { (self.spot(i, k - 1), self.spot(i, k)) } else { (self.spot(k - 1, i), self.spot(k, i)) };
            let at = |c: (f64, f64, f64)| if axis == 1 { c.1 } else { c.0 };
            if let Some((_, d)) = a { for c in d { lo = lo.max(at(c) + c.2 - line + ROAD_HALF + 4.0); } }
            if let Some((_, d)) = b { for c in d { hi = hi.min(at(c) - c.2 - line - ROAD_HALF - 4.0); } }
        }
        lo + (hi - lo) * hash(k, j, self.salt.wrapping_add(21 + axis))
    }
    pub fn road(&self, x: f64, y: f64) -> bool {
        if !self.cfg.road { return false; }
        let (x, y) = (block(x), block(y));
        if x * x + y * y < self.cfg.clear * self.cfg.clear { return false; }
        for axis in 0..2 {
            let (p, q) = if axis == 1 { (y, x) } else { (x, y) };
            let first = self.first[axis as usize];
            let k = ((p / CELL - first) / ROAD_EACH + 0.5).floor() * ROAD_EACH + first;
            let d = p - k * CELL;
            if d.abs() >= ROAD_BEND + ROAD_HALF { continue; }
            let g = q / CELL - 0.5;
            let j = g.floor();
            let u = g - j;
            let (a, b) = (self.bend(axis, k as i32, j as i32), self.bend(axis, k as i32, j as i32 + 1));
            if (d - (a + (b - a) * (u * u * (3.0 - 2.0 * u)))).abs() < ROAD_HALF { return true; }
        }
        false
    }
    /// -1 hollow, 0 flat, 1 hill.
    pub fn level(&self, x: f64, y: f64) -> i32 {
        let (x, y) = (block(x), block(y));
        let mut f = clamp1(((x * x + y * y).sqrt() - SAFE_R) / RAMP);
        if f == 0.0 { return 0; }
        if let Some(c) = &self.cfg.rise { let z = self.zone(c, x, y, 0.0); return if z < 0 && self.shore(x, y).0 < 6.0 { 0 } else { z }; }
        f *= clamp1(self.shore(x, y).0 / SHORE);
        let (u, v) = (x * 0.8 + y * 0.6, y * 0.8 - x * 0.6);
        let e = (noise(u, v, 150.0, self.salt.wrapping_add(11)) * 0.75 + noise(u, v, 55.0, self.salt.wrapping_add(12)) * 0.25 - 0.5) * f;
        if e > self.cfg.hill { 1 } else if e < -self.cfg.hill { -1 } else { 0 }
    }
    /// The speed factor of a walker at (x, y) heading (dx, dy): the slope, then the pool, and for a hero the cover or the road (foe = a monster).
    pub fn walk(&self, x: f64, y: f64, dx: f64, dy: f64, foe: bool) -> f64 {
        let (a, b) = (self.level(x - dx * LOOK, y - dy * LOOK), self.level(x + dx * LOOK, y + dy * LOOK));
        let m = if b > a { UP } else if b < a { DOWN } else { 1.0 };
        let k = self.under(x, y);
        if k == Kind::Pool { return m * (1.0 - if foe { self.cfg.foe } else { self.cfg.slow }); }
        if foe { return m; }
        if k.cover() { m * (1.0 - COVER_SLOW) } else if k == Kind::None && self.road(x, y) { m * ROAD_FAST } else { m }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::data::data;

    /// The same samples as test/terrain.test.js (PIN_TERRAIN).
    #[test]
    fn the_same_ground_as_js() {
        let mut h: i64 = 7;
        for d in &data().dungeons {
            let t = Terrain::new(d);
            for k in 0..400i64 {
                let (x, y, a) = (((k * 37) % 2003) as f64 - 1001.7, ((k * 91) % 1999) as f64 - 999.3, k as f64 * 0.25 - 50.0);
                h = (h * 31 + (t.level(x, y) as i64 + 1) * 16 + t.under(x, y) as i64 * 2 + t.road(x, y) as i64) % 1000000007;
                for foe in [false, true] { h = (h * 31 + (t.walk(x, y, a / 50.0, 1.0 - (a / 50.0).abs(), foe) * 1000.0 + 0.5).floor() as i64) % 1000000007; }
            }
        }
        assert_eq!(h, PIN_TERRAIN);
    }
    const PIN_TERRAIN: i64 = 428064229;

    /// The same steps as the walk in test/terrain.test.js (PIN_WALK).
    #[test]
    fn the_same_walk_over_lava_and_hills_as_js() {
        use crate::sim::{Mods, Sim, SimPlayerIn};
        let c = crate::meta::new_char(1, "T", "bohatyr");
        let p = SimPlayerIn { name: c.name, cls: c.cls, level: c.level, equip: c.equip, arms: c.arms, held: c.held, talents: Default::default(), companion: String::new() };
        let mut sim = Sim::new(3, "s3", vec![p], Mods::default());
        let t = Terrain::new(crate::data::dungeon("s3").unwrap());
        let (x, y, _) = (1..).flat_map(|i| (-i..=i).map(move |j| (i, j))).find_map(|(i, j)| t.cell(i, j)).unwrap()[0];
        sim.players[0].x = x - 120.0; sim.players[0].y = y;
        for i in 0..900 {
            sim.set_input(1, if i < 100 { 1.0 } else if i < 200 { 0.0 } else { 0.8 }, if i < 200 { 0.0 } else if i < 550 { 0.6 } else { -0.6 });
            while !sim.players[0].pending.is_empty() { sim.choose(1, 0); }
            sim.step();
            if i % 20 == 0 { sim.players[0].hp = sim.players[0].max_hp; }
        }
        assert_eq!(sim.state_hash(), "ece3c696");
    }
}
