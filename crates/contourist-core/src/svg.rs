//! SVG path data text for traced outlines.

use crate::fixed::push_coord;
use crate::geom::Pt;
use crate::smooth::{Segment, Tag};
use alloc::string::String;
use alloc::vec::Vec;

fn push_point(out: &mut String, p: Pt, sx: f64, sy: f64) {
    push_coord(out, p.0 * sx);
    out.push(' ');
    push_coord(out, p.1 * sy);
}

/// Appends the `d` attribute value for `outlines`, with x scaled by `sx` and y by `sy`.
pub fn push_path_data(out: &mut String, outlines: &[Vec<Segment>], sx: f64, sy: f64) {
    let mut first = true;
    for segs in outlines {
        let Some(last) = segs.last() else { continue };
        if !first {
            out.push(' ');
        }
        first = false;
        out.push_str("M ");
        push_point(out, last.end, sx, sy);
        for s in segs {
            match s.tag {
                Tag::Curve => {
                    out.push_str(" C ");
                    push_point(out, s.c1, sx, sy);
                    out.push_str(", ");
                    push_point(out, s.c2, sx, sy);
                    out.push_str(", ");
                    push_point(out, s.end, sx, sy);
                }
                Tag::Corner => {
                    out.push_str(" L ");
                    push_point(out, s.vertex, sx, sy);
                    out.push(' ');
                    push_point(out, s.end, sx, sy);
                }
            }
        }
    }
}
