//! Luminance and the automatic threshold, on the pixel and histogram examples of the spec.

use contourist_core::histogram::{Histogram, auto_threshold};
use contourist_core::luminance::{js_round, luminance, luminance_of_rgba};

#[test]
fn single_pixel_examples() {
    let cases = [
        ([255, 0, 0, 255], 54),
        ([0, 255, 0, 255], 182),
        ([0, 0, 255, 255], 18),
        ([128, 128, 128, 255], 128),
        ([0, 0, 0, 0], 255),
        ([0, 0, 0, 128], 127),
        ([255, 255, 255, 0], 255),
        ([255, 0, 0, 128], 154),
        ([10, 200, 30, 77], 222),
        ([2, 1, 0, 255], 1),
        ([0, 0, 7, 255], 1),
        // 0.7153 * 72 = 51.5016 and 0.7153 * 216 = 154.5048: one ulp-scale change to the green
        // weight moves these across a rounding boundary.
        ([0, 72, 0, 255], 52),
        ([0, 216, 0, 255], 155),
    ];
    for ([r, g, b, a], want) in cases {
        assert_eq!(luminance(r, g, b, a), want, "rgba {r},{g},{b},{a}");
    }
}

#[test]
fn whole_buffers_ignore_a_trailing_partial_pixel() {
    assert_eq!(
        luminance_of_rgba(&[0, 0, 0, 255, 255, 255, 255, 255, 9]),
        vec![0, 255]
    );
}

#[test]
fn rounding_is_half_up() {
    assert_eq!(js_round(2.5), 3.0);
    assert_eq!(js_round(2.4999999999999996), 2.0);
    assert_eq!(js_round(0.0), 0.0);
}

fn levels(pairs: &[(u8, usize)]) -> Vec<u8> {
    pairs
        .iter()
        .flat_map(|&(v, n)| std::iter::repeat_n(v, n))
        .collect()
}

#[test]
fn automatic_threshold_examples() {
    // Level sets with equal counts, and the threshold the spec records (the smallest t of a tie).
    assert_eq!(
        auto_threshold(&Histogram::of(&levels(&[(254, 5), (255, 5)]))),
        1
    );
    assert_eq!(
        auto_threshold(&Histogram::of(&levels(&[(253, 5), (254, 5), (255, 5)]))),
        253
    );
    assert_eq!(
        auto_threshold(&Histogram::of(&levels(&[(100, 5), (254, 5), (255, 5)]))),
        100
    );
}

#[test]
fn level_zero_is_outside_the_tables() {
    let with_zero = auto_threshold(&Histogram::of(&levels(&[(0, 9), (1, 5), (2, 5)])));
    let without = auto_threshold(&Histogram::of(&levels(&[(1, 5), (2, 5)])));
    assert!(with_zero >= 1 && without >= 1);
    assert_eq!(with_zero, without);
}
