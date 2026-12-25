//! The lay of the land: the twin of shared/terrain.js (the same operations in the same order, so the same bits). See the notes there.
use crate::data::{Dungeon, TerrainCfg};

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
const SHORE: f64 = 22.0;
const RAMP: f64 = 120.0;

fn hash(x: i32, y: i32, s: i32) -> f64 {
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

pub struct Terrain { pub cfg: TerrainCfg, salt: i32 }

impl Terrain {
    pub fn new(dun: &Dungeon) -> Terrain {
        let salt = dun.id.bytes().fold(0x811c9dc5u32 as i32, |s, c| (s ^ c as i32).wrapping_mul(0x01000193));
        Terrain { cfg: dun.terrain.clone(), salt }
    }
    /// The pool of a cell: three overlapping discs (x, y, r), the first is the biggest; None = no pool.
    pub fn cell(&self, cx: i32, cy: i32) -> Option<[(f64, f64, f64); 3]> {
        let h = |k: i32| hash(cx, cy, self.salt.wrapping_add(k));
        if h(1) >= self.cfg.n { return None; }
        let r = 22.0 + 16.0 * h(2);
        let m = 1.35 * r + SHORE;
        let x = cx as f64 * CELL + m + h(3) * (CELL - 2.0 * m);
        let y = cy as f64 * CELL + m + h(4) * (CELL - 2.0 * m);
        if (x * x + y * y).sqrt() < SAFE_R + 1.7 * r { return None; }
        let off = |k: i32| (h(k) * 2.0 - 1.0) * 0.75 * r;
        Some([(x, y, r), (x + off(5), y + off(6), 0.6 * r), (x + off(7), y + off(8), 0.6 * r)])
    }
    fn shore(&self, x: f64, y: f64) -> f64 {
        let mut d: f64 = 1e9;
        if let Some(c) = self.cell((x / CELL).floor() as i32, (y / CELL).floor() as i32) {
            for (px, py, r) in c { d = d.min(((x - px) * (x - px) + (y - py) * (y - py)).sqrt() - r); }
        }
        d
    }
    pub fn pool(&self, x: f64, y: f64) -> bool { self.shore(block(x), block(y)) < 0.0 }
    /// -1 hollow, 0 flat, 1 hill.
    pub fn level(&self, x: f64, y: f64) -> i32 {
        let (x, y) = (block(x), block(y));
        let mut f = clamp1(((x * x + y * y).sqrt() - SAFE_R) / RAMP);
        if f == 0.0 { return 0; }
        f *= clamp1(self.shore(x, y) / SHORE);
        let (u, v) = (x * 0.8 + y * 0.6, y * 0.8 - x * 0.6);
        let e = (noise(u, v, 150.0, self.salt.wrapping_add(11)) * 0.75 + noise(u, v, 55.0, self.salt.wrapping_add(12)) * 0.25 - 0.5) * f;
        if e > self.cfg.hill { 1 } else if e < -self.cfg.hill { -1 } else { 0 }
    }
    /// The speed factor of a walker at (x, y) heading (dx, dy): the slope, then the pool.
    pub fn walk(&self, x: f64, y: f64, dx: f64, dy: f64) -> f64 {
        let (a, b) = (self.level(x - dx * LOOK, y - dy * LOOK), self.level(x + dx * LOOK, y + dy * LOOK));
        let m = if b > a { UP } else if b < a { DOWN } else { 1.0 };
        if self.pool(x, y) { m * (1.0 - self.cfg.slow) } else { m }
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
                h = (h * 31 + (t.level(x, y) as i64 + 1) * 2 + t.pool(x, y) as i64) % 1000000007;
                h = (h * 31 + (t.walk(x, y, a / 50.0, 1.0 - (a / 50.0).abs()) * 1000.0 + 0.5).floor() as i64) % 1000000007;
            }
        }
        assert_eq!(h, PIN_TERRAIN);
    }
    const PIN_TERRAIN: i64 = 141294408;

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
        assert_eq!(sim.state_hash(), "f0602571");
    }
}
