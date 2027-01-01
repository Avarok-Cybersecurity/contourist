//! Luminance of RGBA pixels composited over white, one byte per pixel.

use crate::math::floor;
use alloc::vec::Vec;

/// `Math.round` of ECMAScript for a non-negative finite value: round half up.
pub fn js_round(x: f64) -> f64 {
    let f = floor(x);
    if x - f >= 0.5 { f + 1.0 } else { f }
}

/// Luminance of one pixel: Y from the weights below, then alpha over white, then rounding.
pub fn luminance(r: u8, g: u8, b: u8, a: u8) -> u8 {
    let y = 0.2126 * f64::from(r) + 0.7153 * f64::from(g) + 0.0721 * f64::from(b);
    let l = 255.0 - (255.0 - y) * f64::from(a) / 255.0;
    js_round(l) as u8
}

/// Luminance of every pixel of a row-major RGBA buffer. A trailing partial pixel is ignored.
pub fn luminance_of_rgba(rgba: &[u8]) -> Vec<u8> {
    let (pixels, _) = rgba.as_chunks::<4>();
    pixels
        .iter()
        .map(|&[r, g, b, a]| luminance(r, g, b, a))
        .collect()
}
