// Deterministic sin, cos, atan2 and pow: only + - * / and floor, so shared/sim.js and server-rs/src/det.rs give the same bits.
// V8's Math.sin/cos/atan2/pow and glibc's (Rust's f64 methods) differ by one ulp for some inputs; the one-ulp gap grows into a
// drift between the two sims within seconds. Keep this file and server-rs/src/det.rs in step (same operations, same order).
const PI = 3.141592653589793, HALF_PI = 1.5707963267948966, QUARTER_PI = 0.7853981633974483;
const TWO_OVER_PI = 0.6366197723675814;
const PIO2_HI = 1.5707963267341256, PIO2_LO = 6.077100506506192e-11;   // pi/2 in two parts (HI has 33 bits, so n * HI is exact for small n)
const SQRT2_HALF = 0.7071067811865476, TAN_PI8 = 0.41421356237309503;
const LN2 = 0.6931471805599453, LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10;
const INV_FACT = [1.0, 1.0, 0.5, 0.16666666666666666, 0.041666666666666664, 0.008333333333333333, 0.001388888888888889, 0.0001984126984126984, 2.48015873015873e-05, 2.7557319223985893e-06, 2.755731922398589e-07, 2.505210838544172e-08, 2.08767569878681e-09, 1.6059043836821613e-10, 1.1470745597729725e-11, 7.647163731819816e-13, 4.779477332387385e-14, 2.8114572543455206e-15, 1.5619206968586225e-16, 8.22063524662433e-18, 4.110317623312165e-19, 1.9572941063391263e-20, 8.896791392450574e-22, 3.8681701706306835e-23, 1.6117375710961184e-24];   // 1/k!

// sin(r) and cos(r) for |r| <= pi/4 (Taylor, Horner)
function sinR(r) { const u = r * r; let p = 0; for (let k = 10; k >= 0; k--) p = p * u + (k & 1 ? -INV_FACT[2 * k + 1] : INV_FACT[2 * k + 1]); return r * p; }
function cosR(r) { const u = r * r; let p = 0; for (let k = 11; k >= 0; k--) p = p * u + (k & 1 ? -INV_FACT[2 * k] : INV_FACT[2 * k]); return p; }

export function dsin(x) {
  const n = Math.floor(x * TWO_OVER_PI + 0.5), r = (x - n * PIO2_HI) - n * PIO2_LO;
  switch (((n % 4) + 4) % 4) { case 0: return sinR(r); case 1: return cosR(r); case 2: return -sinR(r); default: return -cosR(r); }
}
export function dcos(x) {
  const n = Math.floor(x * TWO_OVER_PI + 0.5), r = (x - n * PIO2_HI) - n * PIO2_LO;
  switch (((n % 4) + 4) % 4) { case 0: return cosR(r); case 1: return -sinR(r); case 2: return -cosR(r); default: return sinR(r); }
}

// atan(t) for 0 <= t <= 1: one half-angle step (t > tan(pi/8)), then a 20-term series
function atanR(t) {
  let add = 0;
  if (t > TAN_PI8) { t = (t - 1) / (t + 1); add = QUARTER_PI; }
  const u = t * t; let p = 0;
  for (let k = 19; k >= 0; k--) p = p * u + (k & 1 ? -1 : 1) / (2 * k + 1);
  return add + t * p;
}
export function datan2(y, x) {
  const xNeg = x < 0 || Object.is(x, -0), yNeg = y < 0 || Object.is(y, -0);
  if (x === 0 && y === 0) return xNeg ? (yNeg ? -PI : PI) : (yNeg ? -0 : 0);
  const ax = Math.abs(x), ay = Math.abs(y);
  let a = ay > ax ? HALF_PI - atanR(ax / ay) : atanR(ay / ax);
  if (xNeg) a = PI - a;
  return yNeg ? -a : a;
}

// ln(x) for x > 0: x = m * 2^e with m in [sqrt(2)/2, sqrt(2)), then 2 * atanh((m-1)/(m+1)) by series
function lnD(x) {
  let m = x, e = 0;
  while (m >= 1.4142135623730951) { m *= 0.5; e += 1; }
  while (m < SQRT2_HALF) { m *= 2; e -= 1; }
  const s = (m - 1) / (m + 1), u = s * s; let p = 0;
  for (let k = 14; k >= 0; k--) p = p * u + 1 / (2 * k + 1);
  return e * LN2_HI + (e * LN2_LO + 2 * s * p);
}
// exp(z): z = k ln2 + r, then Taylor for r, then scale by 2^k (exact)
function expD(z) {
  const k = Math.floor(z / LN2 + 0.5), r = (z - k * LN2_HI) - k * LN2_LO;
  let v = 0; for (let j = 14; j >= 0; j--) v = v * r + INV_FACT[j];
  if (k > 0) for (let i = 0; i < k; i++) v *= 2; else for (let i = 0; i < -k; i++) v *= 0.5;
  return v;
}
// x^y: integer exponents by repeated squaring (any sign of x), others as exp(y ln x) with x > 0
export function dpow(x, y) {
  if (y === 0) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (Number.isInteger(y) && Math.abs(y) < 1e9) {
    let r = 1, b = x, n = Math.abs(y);
    while (n > 0) { if (n % 2 === 1) r *= b; b *= b; n = Math.floor(n / 2); }
    return y < 0 ? 1 / r : r;
  }
  return expD(y * lnD(x));
}
