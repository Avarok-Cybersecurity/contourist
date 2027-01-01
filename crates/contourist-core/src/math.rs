//! The floating-point functions the tracer needs that Rust keeps in `std`. With the feature `std`
//! they are the machine's own instructions; without it, the functions of `soft` below, which give
//! the same bits.

#[cfg(feature = "std")]
pub fn sqrt(x: f64) -> f64 {
    x.sqrt()
}

#[cfg(feature = "std")]
pub fn floor(x: f64) -> f64 {
    x.floor()
}

#[cfg(not(feature = "std"))]
pub use soft::{floor, sqrt};

#[cfg(any(test, not(feature = "std")))]
mod soft {
    const MANTISSA_BITS: u32 = 52;
    const MANTISSA: u64 = (1 << MANTISSA_BITS) - 1;
    const BIAS: i32 = 1023;

    fn power_of_two(exponent: i32) -> f64 {
        f64::from_bits(((exponent + BIAS) as u64) << MANTISSA_BITS)
    }

    /// The square root, rounded to nearest, from the integer root of the mantissa.
    pub fn sqrt(x: f64) -> f64 {
        if x == 0.0 || x.is_nan() || x == f64::INFINITY {
            return x;
        }
        if x < 0.0 {
            return f64::NAN;
        }
        if x < f64::MIN_POSITIVE {
            return sqrt(x * power_of_two(108)) * power_of_two(-54);
        }
        let bits = x.to_bits();
        let mut mantissa = u128::from(bits & MANTISSA | (MANTISSA + 1));
        let mut exponent = (bits >> MANTISSA_BITS) as i32 - BIAS - MANTISSA_BITS as i32;
        if exponent % 2 != 0 {
            mantissa <<= 1;
            exponent -= 1;
        }
        // 56 more bits give a root of 55 bits: two beyond the result's 53, the last of which also
        // records that the root is not exact, so that the conversion below rounds correctly.
        let n = mantissa << 56;
        let root = n.isqrt();
        let root = root as u64 | u64::from(root * root != n);
        root as f64 * power_of_two(exponent / 2 - 28)
    }

    /// The largest integer not above `x`.
    pub fn floor(x: f64) -> f64 {
        // From 2^52 on every number is an integer.
        if x.is_nan() || x.abs() >= power_of_two(52) {
            return x;
        }
        let whole = x as i64 as f64;
        let down = if whole > x { whole - 1.0 } else { whole };
        down.copysign(x)
    }
}

#[cfg(test)]
mod tests {
    use super::soft;
    use proptest::prelude::*;

    fn same(x: f64) {
        for (name, ours, std) in [
            ("sqrt", soft::sqrt(x), x.sqrt()),
            ("floor", soft::floor(x), x.floor()),
        ] {
            assert!(
                ours.to_bits() == std.to_bits() || ours.is_nan() && std.is_nan(),
                "{name}({x:e}): {ours:e}, not {std:e}"
            );
        }
    }

    #[test]
    fn edges_have_the_bits_of_std() {
        for x in [
            0.0,
            0.5,
            1.0,
            1.5,
            2.0,
            4.0,
            1e-310,
            5e-324,
            f64::MIN_POSITIVE,
            f64::MAX,
            f64::INFINITY,
            f64::NAN,
        ] {
            same(x);
            same(-x);
        }
        for n in 0..100_000u32 {
            same(f64::from(n));
            same(f64::from(n).next_up());
            same(f64::from(n).next_down());
        }
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(20_000))]
        #[test]
        fn any_number_has_the_bits_of_std(bits: u64, small in -1e6..1e6f64) {
            same(f64::from_bits(bits));
            same(small);
        }
    }
}
