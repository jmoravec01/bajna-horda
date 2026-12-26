//! Map events: the twin of shared/events.js (the same operations in the same order, so the same bits). See the notes there.
use crate::data::Dungeon;
use crate::terrain::{hash, Terrain};

const SEC: i64 = 20;
pub const EV_LEN: i64 = 20 * SEC;
pub const EV_WARN: i64 = 3 * SEC;
const EV_AT_SINGLE: [i64; 4] = [110, 155, 225, 265];
const EV_AT_MULTI: [i64; 5] = [75, 215, 290, 420, 500];
const EV_EVERY: i64 = 90;
pub const BOLT_EVERY: i64 = 24;
#[cfg(test)]
pub const BOLT_SEEN: i64 = 20;
pub const BOLT_N: i64 = 15;
pub const BOLT_CELL: f64 = 110.0;
const BOLT_SHARE: f64 = 0.6;
pub const BOLT_R: f64 = 24.0;
pub const WAVE: i64 = 80;
pub const LANE_SEEN: i64 = 28;
const LANE_GAP: f64 = 200.0;
pub const LANE_HALF: f64 = 20.0;
const RIDE: f64 = 14.0;
pub const RIDE_N: i64 = 44;
const RIDERS: i32 = 4;
const RIDER_GAP: f64 = 32.0;
const LANE_SHIFT: f64 = 231.0;
/// what a strike takes, as a share of max hp: from a monster, a big one, a hero
pub const HIT_STORM: (f64, f64, f64) = (0.4, 0.08, 0.1);
pub const HIT_HUNT: (f64, f64, f64) = (0.15, 0.03, 0.05);
pub const MOON_SPEED: f64 = 1.2;
pub const MOON_XP: f64 = 1.5;
pub const FOG_FAR: f64 = 90.0;
const STAR_CELL: f64 = 300.0;
pub const STAR_FALL: i64 = 40;
const STAR_SPREAD: f64 = 100.0;
pub const STAR_R: f64 = 26.0;
pub const STAR_NEED: i64 = 60;
pub const STAR_HEAL: f64 = 0.25;
pub const STAR_XP: f64 = 0.5;

fn modulo(a: f64, m: f64) -> f64 { a - (a / m).floor() * m }

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum EvKind { Storm, Rocks, Hunt, Moon, Fog, Star }
impl EvKind {
    /// its two marks (SEEN_KEYS): met, lived through
    pub fn marks(self) -> (&'static str, &'static str) { match self { EvKind::Storm => ("ev_storm", "sv_storm"), EvKind::Rocks => ("ev_rocks", "sv_rocks"), EvKind::Hunt => ("ev_hunt", "sv_hunt"), EvKind::Moon => ("ev_moon", "sv_moon"), EvKind::Fog => ("ev_fog", "sv_fog"), EvKind::Star => ("ev_star", "sv_star") } }
    fn of(id: &str) -> EvKind { match id { "storm" => EvKind::Storm, "rocks" => EvKind::Rocks, "hunt" => EvKind::Hunt, "moon" => EvKind::Moon, "fog" => EvKind::Fog, "star" => EvKind::Star, _ => panic!("no such event: {id}") } }
}
/// The event of a tick: which one of the run, its kind, the ticks since its start (negative while it is announced).
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct MapEvent { pub n: i64, pub kind: EvKind, pub u: i64 }
/// The parallel lanes of one wave of the hunt: the way they run, how far they are off the middle, where the riders start.
#[derive(Clone, Copy)]
pub struct Lane { c: f64, s: f64, off: f64, from: f64 }

pub struct Events { list: Vec<EvKind>, at: &'static [i64], late: i64 }

impl Events {
    pub fn new(dun: &Dungeon) -> Events {
        let multi = dun.mode == "multi";
        Events { list: dun.events.iter().map(|e| EvKind::of(e)).collect(), at: if multi { &EV_AT_MULTI } else { &EV_AT_SINGLE }, late: if multi { 660 } else { 390 } }
    }
    pub fn at(&self, tick: i64) -> Option<MapEvent> {
        if self.list.is_empty() { return None; }
        let mut n = 0;
        while n < self.at.len() && tick >= self.at[n] * SEC + EV_LEN { n += 1; }
        let mut start = if n < self.at.len() { self.at[n] * SEC } else { self.late * SEC };
        let mut m = n as i64;
        if n == self.at.len() { let k = ((tick - EV_LEN - start).div_euclid(EV_EVERY * SEC) + 1).max(0); m += k; start += k * EV_EVERY * SEC; }
        if tick >= start - EV_WARN { Some(MapEvent { n: m, kind: self.list[m as usize % self.list.len()], u: tick - start }) } else { None }
    }
    fn roll(&self, t: &Terrain, cx: i32, cy: i32, n: i64, s: i64, k: i64) -> f64 { hash(cx, cy, t.salt.wrapping_add((5000 + n * 256 + s * 8 + k) as i32)) }
    pub fn bolt(&self, t: &Terrain, n: i64, s: i64, x: f64, y: f64) -> Option<(f64, f64)> {
        let (cx, cy) = ((x / BOLT_CELL).floor(), (y / BOLT_CELL).floor());
        let (ix, iy, w) = (cx as i32, cy as i32, BOLT_CELL - 2.0 * BOLT_R);
        if self.roll(t, ix, iy, n, s, 0) >= BOLT_SHARE { return None; }
        Some((cx * BOLT_CELL + BOLT_R + self.roll(t, ix, iy, n, s, 1) * w, cy * BOLT_CELL + BOLT_R + self.roll(t, ix, iy, n, s, 2) * w))
    }
    pub fn lag(&self, t: &Terrain, n: i64, x: f64, y: f64) -> i64 { (self.roll(t, (x / BOLT_CELL).floor() as i32, (y / BOLT_CELL).floor() as i32, n, 0, 6) * BOLT_EVERY as f64).floor() as i64 }
    pub fn falls(&self, t: &Terrain, n: i64, u: i64, x: f64, y: f64) -> Option<(f64, f64)> {
        let v = u - self.lag(t, n, x, y);
        if v >= 0 && v / BOLT_EVERY < BOLT_N && v % BOLT_EVERY == BOLT_EVERY - 1 { self.bolt(t, n, v / BOLT_EVERY, x, y) } else { None }
    }
    pub fn lands(&self, t: &Terrain, n: i64, x: f64, y: f64) -> i64 { STAR_FALL + (self.roll(t, (x / STAR_CELL).floor() as i32, (y / STAR_CELL).floor() as i32, n, 0, 7) * STAR_SPREAD).floor() as i64 }
    pub fn lane(&self, t: &Terrain, n: i64, s: i64) -> Lane {
        let m = self.roll(t, 1, 0, n, s, 3) * 0.7 - 0.35;
        let d = (1.0 + m * m).sqrt() * if self.roll(t, 2, 0, n, s, 3) < 0.5 { -1.0 } else { 1.0 };
        Lane { c: 1.0 / d, s: m / d, off: self.roll(t, 3, 0, n, s, 3) * LANE_GAP, from: self.roll(t, 4, 0, n, s, 3) * RIDE * RIDE_N as f64 }
    }
    fn star_of(&self, t: &Terrain, n: i64, cx: f64, cy: f64) -> (f64, f64) {
        let (ix, iy) = (cx as i32, cy as i32);
        let (mut x, mut y) = (0.0, 0.0);
        for k in 0..4 {
            x = (cx + 0.25 + self.roll(t, ix, iy, n, k, 4) * 0.5) * STAR_CELL; y = (cy + 0.25 + self.roll(t, ix, iy, n, k, 5) * 0.5) * STAR_CELL;
            if t.shore(x, y).0 >= STAR_R + 4.0 { break; }
        }
        (x, y)
    }
    pub fn star(&self, t: &Terrain, n: i64, x: f64, y: f64) -> (f64, f64) {
        let (cx, cy) = ((x / STAR_CELL).floor(), (y / STAR_CELL).floor());
        let (mut best, mut bd) = ((0.0, 0.0), f64::INFINITY);
        for i in [-1.0, 0.0, 1.0] { for j in [-1.0, 0.0, 1.0] {
            let s = self.star_of(t, n, cx + i, cy + j);
            let d = (s.0 - x) * (s.0 - x) + (s.1 - y) * (s.1 - y);
            if d < bd { bd = d; best = s; }
        } }
        best
    }
}
impl Lane {
    pub fn across(&self, x: f64, y: f64) -> f64 { modulo(y * self.c - x * self.s - self.off + LANE_GAP / 2.0, LANE_GAP) - LANE_GAP / 2.0 }
    /// The way out of the lane for a bot: a unit vector across it.
    #[cfg(test)]
    pub fn side(&self) -> (f64, f64) { (-self.s, self.c) }
    pub fn ridden(&self, r: i64, x: f64, y: f64) -> bool {
        if self.across(x, y).abs() >= LANE_HALF { return false; }
        let k = ((y * self.c - x * self.s - self.off + LANE_GAP / 2.0) / LANE_GAP).floor();
        let a = modulo(x * self.c + y * self.s - self.from - RIDE * r as f64 - LANE_SHIFT * k, RIDE * RIDE_N as f64);
        (0..RIDERS).any(|i| modulo(a + i as f64 * RIDER_GAP, RIDE * RIDE_N as f64) < RIDE)
    }
}
