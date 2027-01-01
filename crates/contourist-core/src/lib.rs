//! contourist-core: the tracing engine behind contourist. Pure functions over byte slices; the
//! JavaScript layer does all I/O.
#![forbid(unsafe_code)]
#![cfg_attr(not(feature = "std"), no_std)]

extern crate alloc;

use alloc::string::String;

pub mod adjust;
pub mod bitmap;
pub mod decompose;
pub mod fixed;
pub mod geom;
pub mod histogram;
pub mod luminance;
mod math;
pub mod multilevel;
pub mod opticurve;
pub mod polygon;
pub mod smooth;
pub mod svg;
pub mod trace;

pub use decompose::{TurnPolicy, UnclosedPath};
pub use trace::{Polarity, TraceParams};

/// Path data (`d`) of the luminance image `levels` (`w * h` bytes) traced with `params` at
/// `polarity`, coordinates scaled by `sx`, `sy`.
pub fn path_data(
    levels: &[u8],
    w: usize,
    h: usize,
    params: &TraceParams,
    polarity: Polarity,
    sx: f64,
    sy: f64,
) -> Result<String, UnclosedPath> {
    let bm = trace::threshold_bitmap(levels, w, h, polarity);
    let outlines = trace::trace_bitmap(&bm, params)?;
    let mut out = String::new();
    svg::push_path_data(&mut out, &outlines, sx, sy);
    Ok(out)
}
