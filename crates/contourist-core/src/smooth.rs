//! Corner detection and smoothing: each polygon vertex becomes a corner or a Bezier segment
//! between the midpoints of its two edges.

use crate::geom::{Pt, dpara, lerp};
use alloc::vec::Vec;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tag {
    Corner,
    Curve,
}

/// One segment of a smoothed outline, ending at `end`. A corner is drawn through `vertex`; a
/// curve uses the control points `c1`, `c2`.
#[derive(Clone, Copy, Debug)]
pub struct Segment {
    pub tag: Tag,
    pub c1: Pt,
    pub c2: Pt,
    pub end: Pt,
    pub vertex: Pt,
    /// The clamped smoothing parameter (curves only).
    pub alpha: f64,
}

/// Smooths the closed polygon `v`: segment `i` runs from the midpoint of edge `i-1` to the
/// midpoint of edge `i` around vertex `i`.
pub fn smooth(v: &[Pt], alpha_max: f64) -> Vec<Segment> {
    let m = v.len();
    (0..m)
        .map(|i| {
            let prev = v[(i + m - 1) % m];
            let next = v[(i + 1) % m];
            // Measured from the next vertex back: the other orders round differently.
            let end = lerp(0.5, next, v[i]);
            let denom = (next.0 - prev.0).abs() + (next.1 - prev.1).abs();
            let alpha = if denom != 0.0 {
                let dd = (dpara(prev, v[i], next) / denom).abs();
                (if dd > 1.0 { 1.0 - 1.0 / dd } else { 0.0 }) / 0.75
            } else {
                4.0 / 3.0
            };
            if alpha >= alpha_max {
                Segment {
                    tag: Tag::Corner,
                    c1: v[i],
                    c2: end,
                    end,
                    vertex: v[i],
                    alpha,
                }
            } else {
                let a = alpha.clamp(0.55, 1.0);
                Segment {
                    tag: Tag::Curve,
                    c1: lerp(0.5 + 0.5 * a, prev, v[i]),
                    c2: lerp(0.5 + 0.5 * a, next, v[i]),
                    end,
                    vertex: v[i],
                    alpha: a,
                }
            }
        })
        .collect()
}
