//! Deterministic sin, cos, atan2 and pow: the twin of shared/det.js (same operations, same order, so the same bits).
//! Only + - * / and floor are used. Rust's f64 methods (glibc) and V8's Math.* differ by one ulp for some inputs, and that gap
//! grows into a drift between the JS and the Rust sim within seconds, so the sims call these instead.

const PI: f64 = 3.141592653589793;
const HALF_PI: f64 = 1.5707963267948966;
const QUARTER_PI: f64 = 0.7853981633974483;
const TWO_OVER_PI: f64 = 0.6366197723675814;
const PIO2_HI: f64 = 1.5707963267341256;
const PIO2_LO: f64 = 6.077100506506192e-11;
const SQRT2: f64 = 1.4142135623730951;
const SQRT2_HALF: f64 = 0.7071067811865476;
const TAN_PI8: f64 = 0.41421356237309503;
const LN2: f64 = 0.6931471805599453;
const LN2_HI: f64 = 0.6931471803691238;
const LN2_LO: f64 = 1.9082149292705877e-10;
const INV_FACT: [f64; 25] = [1.0, 1.0, 0.5, 0.16666666666666666, 0.041666666666666664, 0.008333333333333333, 0.001388888888888889, 0.0001984126984126984, 2.48015873015873e-05, 2.7557319223985893e-06, 2.755731922398589e-07, 2.505210838544172e-08, 2.08767569878681e-09, 1.6059043836821613e-10, 1.1470745597729725e-11, 7.647163731819816e-13, 4.779477332387385e-14, 2.8114572543455206e-15, 1.5619206968586225e-16, 8.22063524662433e-18, 4.110317623312165e-19, 1.9572941063391263e-20, 8.896791392450574e-22, 3.8681701706306835e-23, 1.6117375710961184e-24];   // 1/k!

fn sin_r(r: f64) -> f64 {
    let u = r * r; let mut p = 0.0;
    for k in (0..=10usize).rev() { let c = INV_FACT[2 * k + 1]; p = p * u + if k & 1 == 1 { -c } else { c }; }
    r * p
}
fn cos_r(r: f64) -> f64 {
    let u = r * r; let mut p = 0.0;
    for k in (0..=11usize).rev() { let c = INV_FACT[2 * k]; p = p * u + if k & 1 == 1 { -c } else { c }; }
    p
}
pub fn dsin(x: f64) -> f64 {
    let n = (x * TWO_OVER_PI + 0.5).floor();
    let r = (x - n * PIO2_HI) - n * PIO2_LO;
    match (n as i64).rem_euclid(4) { 0 => sin_r(r), 1 => cos_r(r), 2 => -sin_r(r), _ => -cos_r(r) }
}
pub fn dcos(x: f64) -> f64 {
    let n = (x * TWO_OVER_PI + 0.5).floor();
    let r = (x - n * PIO2_HI) - n * PIO2_LO;
    match (n as i64).rem_euclid(4) { 0 => cos_r(r), 1 => -sin_r(r), 2 => -cos_r(r), _ => sin_r(r) }
}
fn atan_r(t: f64) -> f64 {
    let (mut t, mut add) = (t, 0.0);
    if t > TAN_PI8 { t = (t - 1.0) / (t + 1.0); add = QUARTER_PI; }
    let u = t * t; let mut p = 0.0;
    for k in (0..=19usize).rev() { let c = 1.0 / (2 * k + 1) as f64; p = p * u + if k & 1 == 1 { -c } else { c }; }
    add + t * p
}
pub fn datan2(y: f64, x: f64) -> f64 {
    let x_neg = x < 0.0 || (x == 0.0 && x.is_sign_negative());
    let y_neg = y < 0.0 || (y == 0.0 && y.is_sign_negative());
    if x == 0.0 && y == 0.0 { return if x_neg { if y_neg { -PI } else { PI } } else if y_neg { -0.0 } else { 0.0 }; }
    let (ax, ay) = (x.abs(), y.abs());
    let mut a = if ay > ax { HALF_PI - atan_r(ax / ay) } else { atan_r(ay / ax) };
    if x_neg { a = PI - a; }
    if y_neg { -a } else { a }
}
fn ln_d(x: f64) -> f64 {
    let (mut m, mut e) = (x, 0.0f64);
    while m >= SQRT2 { m *= 0.5; e += 1.0; }
    while m < SQRT2_HALF { m *= 2.0; e -= 1.0; }
    let s = (m - 1.0) / (m + 1.0); let u = s * s; let mut p = 0.0;
    for k in (0..=14usize).rev() { p = p * u + 1.0 / (2 * k + 1) as f64; }
    e * LN2_HI + (e * LN2_LO + 2.0 * s * p)
}
fn exp_d(z: f64) -> f64 {
    let k = (z / LN2 + 0.5).floor();
    let r = (z - k * LN2_HI) - k * LN2_LO;
    let mut v = 0.0;
    for j in (0..=14usize).rev() { v = v * r + INV_FACT[j]; }
    if k > 0.0 { for _ in 0..(k as i64) { v *= 2.0; } } else { for _ in 0..((-k) as i64) { v *= 0.5; } }
    v
}
pub fn dpow(x: f64, y: f64) -> f64 {
    if y == 0.0 { return 1.0; }
    if x == 0.0 { return if y > 0.0 { 0.0 } else { f64::INFINITY }; }
    if y.fract() == 0.0 && y.abs() < 1e9 {
        let (mut r, mut b, mut n) = (1.0f64, x, y.abs() as u64);
        while n > 0 { if n % 2 == 1 { r *= b; } b *= b; n /= 2; }
        return if y < 0.0 { 1.0 / r } else { r };
    }
    exp_d(y * ln_d(x))
}

/// The method form, so sim code reads `a.dsin()` like it read `a.sin()`.
pub trait Det {
    fn dsin(self) -> f64;
    fn dcos(self) -> f64;
    fn datan2(self, x: f64) -> f64;
    fn dpow(self, y: f64) -> f64;
}
impl Det for f64 {
    fn dsin(self) -> f64 { dsin(self) }
    fn dcos(self) -> f64 { dcos(self) }
    fn datan2(self, x: f64) -> f64 { datan2(self, x) }
    fn dpow(self, y: f64) -> f64 { dpow(self, y) }
}

#[cfg(test)]
mod tests {
    use super::*;
    // the same inputs and bits as test/det-drift.test.js
    fn bits(x: f64) -> String { format!("{:016x}", x.to_bits()) }
    #[test]
    fn the_same_bits_as_the_js_det() {
        let t = [0.1, 1.0, 2.5, -3.7, 100.25, 0.0, 6.283, 1e-9, 12345.678, -0.75];
        let sin: Vec<String> = t.iter().map(|&x| bits(dsin(x))).collect();
        assert_eq!(sin, ["3fb98eaecb8bcb2c", "3feaed548f090cee", "3fe326af0dcfcab0", "3fe0f46aec2e1b41", "bfd1bf00980dc35d", "0000000000000000", "bf2849e08aff9bed", "3e112e0be826d695", "bfe687d5890974a5", "bfe5cffc16bf8f0e"]);
        let cos: Vec<String> = t.iter().map(|&x| bits(dcos(x))).collect();
        assert_eq!(cos, ["3fefd712f9a817c0", "3fe14a280fb5068c", "bfe9a2f7ef858b7d", "bfeb23a2ad7dd937", "3feebec72ba6b0ec", "3ff0000000000000", "3feffffff6c8424f", "3ff0000000000000", "3fe6b94c3bbe24b8", "3fe769fec655211f"]);
        let at: Vec<String> = [(0.0, 0.0), (1.0, 1.0), (-1.0, 0.0), (0.0, -1.0), (-3.0, 4.0), (0.3, -2.1), (5.0, 1e-6), (-0.0, -1.0)]
            .iter().map(|&(y, x)| bits(datan2(y, x))).collect();
        assert_eq!(at, ["0000000000000000", "3fe921fb54442d18", "bff921fb54442d18", "400921fb54442d18", "bfe4978fa3269ee1", "4007ff6067fcc98a", "3ff921fb1e9447e3", "c00921fb54442d18"]);
        let q = [(0.95, 7.0), (1.7, 0.5), (3.3, 1.15), (0.5, 0.25), (2.2, -3.0), (7.0, 1.25), (1.7, 0.25), (40.0, 1.4)];
        let pw: Vec<String> = q.iter().map(|&(x, y)| bits(dpow(x, y))).collect();
        assert_eq!(pw, ["3fe658c775099758", "3ff4dc87d61451da", "400f93e6a4282dc8", "3feae89f995ad3ae", "3fb80ac5565befd6", "4026c5a6806d0cb2", "3ff2450d41a4f50e", "4065de03899d7652"]);
    }
}
