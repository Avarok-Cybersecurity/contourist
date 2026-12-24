//! `push_fixed3` and `push_coord` against V8's `toFixed(3)` (fixture from
//! scripts/gen-tofixed-fixture.mjs) and against the formatting table of the spec.

use contourist_core::fixed::{push_coord, push_fixed3};

fn fixed3(x: f64) -> String {
    let mut s = String::new();
    push_fixed3(&mut s, x);
    s
}

fn coord(x: f64) -> String {
    let mut s = String::new();
    push_coord(&mut s, x);
    s
}

#[test]
fn every_fixture_value_matches_v8() {
    let text = include_str!("fixtures/tofixed.txt");
    let mut checked = 0;
    for line in text.lines() {
        let (bits, want) = line.split_once(' ').expect("hex then text");
        let x = f64::from_bits(u64::from_str_radix(bits, 16).expect("hex bits"));
        assert_eq!(fixed3(x), want, "toFixed(3) of {x:e} (bits {bits})");
        checked += 1;
    }
    assert!(checked > 18_000, "fixture unexpectedly short: {checked}");
}

#[test]
fn exact_ties_round_away_from_zero() {
    assert_eq!(fixed3(0.0625), "0.063");
    assert_eq!(fixed3(-0.0625), "-0.063");
    assert_eq!(fixed3(0.3125), "0.313");
}

#[test]
fn near_ties_follow_the_exact_binary_value() {
    assert_eq!(fixed3(28.6875 - 1e-12), "28.687");
    assert_eq!(fixed3(1.0005), "1.000");
}

#[test]
fn coordinates_drop_only_a_whole_zero_fraction() {
    assert_eq!(coord(2.0), "2");
    assert_eq!(coord(0.5), "0.500");
    assert_eq!(coord(-0.0001), "-0");
    assert_eq!(coord(-0.0), "0");
    assert_eq!(coord(1e20), "100000000000000000000");
    assert_eq!(coord(3e21), "3e+21");
    assert_eq!(coord(f64::NAN), "NaN");
    assert_eq!(coord(f64::NEG_INFINITY), "-Infinity");
}
