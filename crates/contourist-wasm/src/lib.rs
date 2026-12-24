//! wasm-bindgen bindings of contourist-core: one call per traced layer, over buffers the
//! JavaScript layer owns. No state lives on the WebAssembly side between calls.
#![forbid(unsafe_code)]

use contourist_core::histogram::{self, Histogram, Tables};
use contourist_core::{Polarity, TraceParams, TurnPolicy, luminance, multilevel};
use wasm_bindgen::prelude::*;

/// Luminance (one byte per pixel) of a row-major RGBA buffer, composited over white.
#[wasm_bindgen]
pub fn luminance_of_rgba(rgba: &[u8]) -> Vec<u8> {
    luminance::luminance_of_rgba(rgba)
}

/// Pixel counts per level of a luminance buffer (256 entries).
#[wasm_bindgen]
pub fn histogram_of(levels: &[u8]) -> Vec<f64> {
    Histogram::of(levels)
        .counts
        .iter()
        .map(|&c| c as f64)
        .collect()
}

fn from_counts(counts: &[f64], total: f64) -> Histogram {
    let mut c = [0u64; 256];
    for (slot, &v) in c.iter_mut().zip(counts) {
        *slot = v as u64;
    }
    Histogram::from_counts(c, total as u64)
}

/// The automatic threshold of `Potrace` for a histogram.
#[wasm_bindgen]
pub fn auto_threshold(counts: &[f64], total: f64) -> u8 {
    histogram::auto_threshold(&from_counts(counts, total))
}

/// Up to `k` ascending thresholds in `lo..=hi-2` (`1 <= lo`, `hi <= 255`) maximising the summed
/// class scores; empty when no tuple scores above 0.
#[wasm_bindgen]
pub fn multilevel_thresholds(counts: &[f64], total: f64, k: u32, lo: u32, hi: u32) -> Vec<u8> {
    let tables = Tables::new(&from_counts(counts, total));
    multilevel::multilevel(&tables, k as usize, lo as usize, hi as usize)
}

/// Every class score of a histogram, `table[u * 256 + v]`.
#[wasm_bindgen]
pub fn score_table(counts: &[f64], total: f64) -> Vec<f64> {
    histogram::score_table(&Tables::new(&from_counts(counts, total)))
}

/// Turn policy by code: black, white, left, right, minority, majority, then any other value.
fn turn_policy(code: u8) -> TurnPolicy {
    match code {
        0 => TurnPolicy::Black,
        1 => TurnPolicy::White,
        2 => TurnPolicy::Left,
        3 => TurnPolicy::Right,
        4 => TurnPolicy::Minority,
        _ => TurnPolicy::Majority,
    }
}

/// Path data of `levels` (`w * h`) traced at `threshold`, coordinates multiplied by `sx, sy`.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn path_data(
    levels: &[u8],
    w: u32,
    h: u32,
    turn_policy_code: u8,
    turd_size: f64,
    alpha_max: f64,
    opt_curve: bool,
    opt_tolerance: f64,
    threshold: f64,
    black_on_white: bool,
    sx: f64,
    sy: f64,
) -> Result<String, JsError> {
    let params = TraceParams {
        turn_policy: turn_policy(turn_policy_code),
        turd_size,
        alpha_max,
        opt_curve,
        opt_tolerance,
    };
    let polarity = Polarity {
        threshold,
        black_on_white,
    };
    contourist_core::path_data(levels, w as usize, h as usize, &params, polarity, sx, sy)
        .map_err(|_| JsError::new("contourist: a traced path did not close"))
}

/// An image decoded by the fast path.
#[wasm_bindgen]
pub struct DecodedImage {
    width: u32,
    height: u32,
    data: Vec<u8>,
}

#[wasm_bindgen]
impl DecodedImage {
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.width
    }

    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.height
    }

    /// The RGBA bytes, moved out of the image.
    pub fn take_data(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.data)
    }
}

/// Decodes a PNG with exactly Jimp 0.14's pixels, or returns `undefined` when the file is
/// not one the fast path is verified on.
#[wasm_bindgen]
pub fn decode_png(bytes: &[u8]) -> Option<DecodedImage> {
    contourist_decode::decode_png(bytes).map(|img| DecodedImage {
        width: img.width,
        height: img.height,
        data: img.data,
    })
}
