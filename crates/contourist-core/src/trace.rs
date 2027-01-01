//! The tracing pipeline from luminance to outlines.

use crate::adjust::adjust_vertices;
use crate::bitmap::Bitmap;
use crate::decompose::{TurnPolicy, UnclosedPath, decompose};
use crate::histogram::{Histogram, auto_threshold};
use crate::opticurve::optimise;
use crate::polygon::{Sums, best_polygon};
use crate::smooth::{Segment, smooth};
use alloc::vec::Vec;

/// The options that shape outlines. Values are the caller's, unvalidated, as numbers.
#[derive(Clone, Copy, Debug)]
pub struct TraceParams {
    pub turn_policy: TurnPolicy,
    pub turd_size: f64,
    pub alpha_max: f64,
    pub opt_curve: bool,
    pub opt_tolerance: f64,
}

/// Which pixels are foreground: `threshold` is the effective threshold (never the automatic
/// marker), compared raw.
#[derive(Clone, Copy, Debug)]
pub struct Polarity {
    pub threshold: f64,
    pub black_on_white: bool,
}

/// The effective threshold: `requested`, or the automatic one when it is -1.
pub fn effective_threshold(requested: f64, hist: &Histogram) -> f64 {
    if requested == -1.0 {
        f64::from(auto_threshold(hist))
    } else {
        requested
    }
}

pub fn threshold_bitmap(levels: &[u8], w: usize, h: usize, p: Polarity) -> Bitmap {
    let t = p.threshold;
    if p.black_on_white {
        Bitmap::from_levels(levels, w, h, |l| t.is_nan() || f64::from(l) <= t)
    } else {
        Bitmap::from_levels(levels, w, h, |l| t.is_nan() || f64::from(l) >= t)
    }
}

/// Outlines of the foreground of `bm`, in path order.
pub fn trace_bitmap(bm: &Bitmap, p: &TraceParams) -> Result<Vec<Vec<Segment>>, UnclosedPath> {
    let paths = decompose(bm, p.turn_policy, p.turd_size)?;
    Ok(paths
        .iter()
        .map(|path| {
            let sums = Sums::new(&path.pts);
            let poly = best_polygon(&path.pts, &sums);
            let vertices = adjust_vertices(&path.pts, &sums, &poly);
            let segs = smooth(&vertices, p.alpha_max);
            if p.opt_curve {
                optimise(&segs, p.opt_tolerance)
            } else {
                segs
            }
        })
        .collect())
}
