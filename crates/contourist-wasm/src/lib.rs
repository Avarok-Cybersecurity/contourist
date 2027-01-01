//! The WebAssembly entry points of contourist, called by `js/wasm.js`: one call per traced
//! layer or decoded file. Arguments are numbers; everything longer goes through `memory`.
//!
//! No function is marked for export here, because this crate forbids what Rust requires for it:
//! `scripts/build-wasm.sh` names every `extern "C"` function of this crate to the linker, and
//! `js/wasm.js` finds them by the end of their Rust names.
#![forbid(unsafe_code)]

mod memory;

use contourist_core::histogram::{self, Histogram, Tables};
use contourist_core::{Polarity, TraceParams, TurnPolicy, luminance, multilevel};
use contourist_decode::{Rgba, jpeg, png};
use memory::{Buffers, reserve, with};

pub extern "C" fn reserve_bytes(len: usize) -> usize {
    with(|b| reserve(&mut b.bytes, len))
}

pub extern "C" fn reserve_more(len: usize) -> usize {
    with(|b| reserve(&mut b.more, len))
}

pub extern "C" fn reserve_counts(len: usize) -> usize {
    with(|b| reserve(&mut b.counts, len))
}

pub extern "C" fn out_address() -> usize {
    with(|b| b.out.as_ptr().expose_provenance())
}

pub extern "C" fn out_length() -> usize {
    with(|b| b.out.len())
}

pub extern "C" fn numbers_address() -> usize {
    with(|b| b.numbers.as_ptr().expose_provenance())
}

pub extern "C" fn numbers_length() -> usize {
    with(|b| b.numbers.len())
}

pub extern "C" fn image_width() -> u32 {
    with(|b| b.width)
}

pub extern "C" fn image_height() -> u32 {
    with(|b| b.height)
}

/// Gives every buffer back once JavaScript has copied what it needs.
pub extern "C" fn release() {
    with(|b| *b = Buffers::default());
}

/// Luminance (one byte per pixel) of the row-major RGBA in `bytes`, composited over white.
pub extern "C" fn luminance_of_rgba() {
    with(|b| b.out = luminance::luminance_of_rgba(&b.bytes));
}

/// Pixel counts per level of the luminance in `bytes` (256 numbers).
pub extern "C" fn histogram_of() {
    with(|b| {
        let counts = Histogram::of(&b.bytes).counts;
        b.numbers = counts.iter().map(|&c| c as f64).collect();
    });
}

fn from_counts(counts: &[f64], total: f64) -> Histogram {
    let mut c = [0u64; 256];
    for (slot, &v) in c.iter_mut().zip(counts) {
        *slot = v as u64;
    }
    Histogram::from_counts(c, total as u64)
}

/// The automatic threshold of `Potrace` for the histogram in `counts`.
pub extern "C" fn auto_threshold(total: f64) -> u32 {
    with(|b| u32::from(histogram::auto_threshold(&from_counts(&b.counts, total))))
}

/// Up to `k` ascending thresholds in `lo..=hi-2` (`1 <= lo`, `hi <= 255`) maximising the summed
/// class scores; none when no tuple scores above 0.
pub extern "C" fn multilevel_thresholds(total: f64, k: u32, lo: u32, hi: u32) {
    with(|b| {
        let tables = Tables::new(&from_counts(&b.counts, total));
        b.out = multilevel::multilevel(&tables, k as usize, lo as usize, hi as usize);
    });
}

/// Every class score of the histogram in `counts`, `numbers[u * 256 + v]`.
pub extern "C" fn score_table(total: f64) {
    with(|b| {
        b.numbers = histogram::score_table(&Tables::new(&from_counts(&b.counts, total)));
    });
}

/// Turn policy by code: black, white, left, right, minority, majority, then any other value.
fn turn_policy(code: u32) -> TurnPolicy {
    match code {
        0 => TurnPolicy::Black,
        1 => TurnPolicy::White,
        2 => TurnPolicy::Left,
        3 => TurnPolicy::Right,
        4 => TurnPolicy::Minority,
        _ => TurnPolicy::Majority,
    }
}

/// Path data of the luminance in `bytes` (`w * h`) traced at `threshold`, coordinates
/// multiplied by `sx, sy`. False when a traced path did not close.
#[allow(clippy::too_many_arguments)]
pub extern "C" fn path_data(
    w: u32,
    h: u32,
    turn_policy_code: u32,
    turd_size: f64,
    alpha_max: f64,
    opt_curve: u32,
    opt_tolerance: f64,
    threshold: f64,
    black_on_white: u32,
    sx: f64,
    sy: f64,
) -> bool {
    let params = TraceParams {
        turn_policy: turn_policy(turn_policy_code),
        turd_size,
        alpha_max,
        opt_curve: opt_curve != 0,
        opt_tolerance,
    };
    let polarity = Polarity {
        threshold,
        black_on_white: black_on_white != 0,
    };
    with(|b| {
        let (w, h) = (w as usize, h as usize);
        contourist_core::path_data(&b.bytes, w, h, &params, polarity, sx, sy)
            .map(|path| b.out = path.into_bytes())
            .is_ok()
    })
}

fn keep(b: &mut Buffers, image: Option<Rgba>) -> bool {
    let Some(image) = image else { return false };
    (b.width, b.height, b.out) = (image.width, image.height, image.data);
    true
}

/// Decodes the JPEG file in `bytes`. False when it is not one read here.
pub extern "C" fn decode_jpeg() -> bool {
    with(|b| {
        let image = jpeg::decode(&b.bytes);
        keep(b, image)
    })
}

/// Leaves the compressed stream of the PNG file in `bytes` in `out`, and returns how many bytes
/// it must inflate to; 0 when the file is not one read here.
pub extern "C" fn png_compressed() -> usize {
    with(|b| {
        png::compressed(&b.bytes).map_or(0, |c| {
            b.out = c.stream;
            c.inflated_len
        })
    })
}

/// Decodes the PNG file in `bytes`, whose inflated stream is in `more`.
pub extern "C" fn png_pixels() -> bool {
    with(|b| {
        let inflated = std::mem::take(&mut b.more);
        let image = png::pixels(&b.bytes, inflated);
        keep(b, image)
    })
}
