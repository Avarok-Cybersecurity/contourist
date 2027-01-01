//! Decimal text for numbers, reproducing ECMAScript `Number.prototype.toFixed(3)`.
//!
//! `toFixed` rounds the exact binary value of the double, and an exact tie goes to the larger
//! magnitude. Rust's `{:.3}` rounds ties to even, so the rounding is done here on integers.

use alloc::format;
use alloc::string::String;
use core::fmt::Write;

/// Appends `x.toFixed(3)`.
pub fn push_fixed3(out: &mut String, x: f64) {
    if !x.is_finite() {
        push_js_string(out, x);
        return;
    }
    let mut v = x;
    if v < 0.0 {
        out.push('-');
        v = -v;
    }
    if v >= 1e21 {
        push_js_string(out, v);
        return;
    }
    let n = thousandths(v);
    match u64::try_from(n) {
        Ok(n) => {
            push_u64(out, n / 1000);
            let f = n % 1000;
            out.push('.');
            out.push(char::from(b'0' + (f / 100) as u8));
            out.push(char::from(b'0' + (f / 10 % 10) as u8));
            out.push(char::from(b'0' + (f % 10) as u8));
        }
        Err(_) => {
            let _ = write!(out, "{}.{:03}", n / 1000, n % 1000);
        }
    }
}

/// Appends the decimal digits of `n`.
fn push_u64(out: &mut String, mut n: u64) {
    let mut digits = [0u8; 20];
    let mut at = digits.len();
    loop {
        at -= 1;
        digits[at] = b'0' + (n % 10) as u8;
        n /= 10;
        if n == 0 {
            break;
        }
    }
    for &d in &digits[at..] {
        out.push(char::from(d));
    }
}

/// Appends a path coordinate: `x.toFixed(3)` with a trailing `.000` removed.
pub fn push_coord(out: &mut String, x: f64) {
    let start = out.len();
    push_fixed3(out, x);
    if out[start..].ends_with(".000") {
        out.truncate(out.len() - 4);
    }
}

/// `round(v * 1000)` of the exact value of `v` (0 <= v < 1e21), ties away from zero.
fn thousandths(v: f64) -> u128 {
    let bits = v.to_bits();
    let exp_bits = ((bits >> 52) & 0x7ff) as i32;
    let frac = bits & ((1u64 << 52) - 1);
    let (mant, exp) = if exp_bits == 0 {
        (frac, -1074)
    } else {
        (frac | (1u64 << 52), exp_bits - 1075)
    };
    let num = u128::from(mant) * 1000;
    if exp >= 0 {
        return num << exp;
    }
    let shift = exp.unsigned_abs();
    if shift >= 128 {
        return 0;
    }
    let q = num >> shift;
    let r = num - (q << shift);
    let half = 1u128 << (shift - 1);
    q + u128::from(r >= half)
}

/// Appends ECMAScript `Number::toString(x)` for the values `toFixed` passes through to it:
/// non-finite values and magnitudes of 1e21 or more (always in exponent form).
fn push_js_string(out: &mut String, x: f64) {
    if x.is_nan() {
        out.push_str("NaN");
    } else if x.is_infinite() {
        out.push_str(if x > 0.0 { "Infinity" } else { "-Infinity" });
    } else {
        let s = format!("{x:e}");
        match s.split_once('e') {
            Some((digits, exp)) if !exp.starts_with('-') => {
                out.push_str(digits);
                out.push_str("e+");
                out.push_str(exp);
            }
            _ => out.push_str(&s),
        }
    }
}
