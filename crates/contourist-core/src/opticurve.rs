//! Curve optimisation: runs of convex curve segments that turn by less than 179 degrees are
//! replaced by single Bezier segments of the same enclosed area, where every tangency check
//! stays within the tolerance. The fewest segments win, then the least penalty.

use crate::geom::{Pt, bezier, cprod, dist, dpara, iprod, iprod1, lerp, tangent_param};
use crate::math::sqrt;
use crate::smooth::{Segment, Tag};
use alloc::vec;
use alloc::vec::Vec;

/// `Math.cos(179 * Math.PI / 180)`, which `core` cannot compute.
const COS_179_DEGREES: f64 = -0.9998476951563913;

fn sign(x: f64) -> i8 {
    if x > 0.0 {
        1
    } else if x < 0.0 {
        -1
    } else {
        0
    }
}

struct Candidate {
    pen: f64,
    c1: Pt,
    c2: Pt,
    alpha: f64,
}

struct Context<'a> {
    segs: &'a [Segment],
    v: &'a [Pt],
    conv: Vec<i8>,
    areac: Vec<f64>,
    tolerance: f64,
    cos179: f64,
}

/// The optimised outline. Its first segment starts where segment 0 of `segs` ends.
pub fn optimise(segs: &[Segment], tolerance: f64) -> Vec<Segment> {
    let m = segs.len();
    let v: Vec<Pt> = segs.iter().map(|s| s.vertex).collect();
    let conv = (0..m)
        .map(|i| match segs[i].tag {
            Tag::Curve => sign(dpara(v[(i + m - 1) % m], v[i], v[(i + 1) % m])),
            Tag::Corner => 0,
        })
        .collect();
    let mut areac = vec![0.0; m + 1];
    let mut area = 0.0;
    for i in 0..m {
        let i1 = (i + 1) % m;
        if segs[i1].tag == Tag::Curve {
            let a = segs[i1].alpha;
            area += 0.3 * a * (4.0 - a) * dpara(segs[i].end, v[i1], segs[i1].end) / 2.0;
            area += dpara(v[0], segs[i].end, segs[i1].end) / 2.0;
        }
        areac[i + 1] = area;
    }
    let cx = Context {
        segs,
        v: &v,
        conv,
        areac,
        tolerance,
        cos179: COS_179_DEGREES,
    };
    let mut prev = vec![0usize; m + 1];
    let mut pen = vec![0.0f64; m + 1];
    let mut len = vec![0usize; m + 1];
    let mut opt: Vec<Option<Candidate>> = (0..=m).map(|_| None).collect();
    for j in 1..=m {
        prev[j] = j - 1;
        pen[j] = pen[j - 1];
        len[j] = len[j - 1] + 1;
        for i in (0..j.saturating_sub(1)).rev() {
            let Some(c) = cx.candidate(i, j) else { break };
            if len[j] > len[i] + 1 || (len[j] == len[i] + 1 && pen[j] > pen[i] + c.pen) {
                prev[j] = i;
                pen[j] = pen[i] + c.pen;
                len[j] = len[i] + 1;
                opt[j] = Some(c);
            }
        }
    }
    let mut out = Vec::with_capacity(len[m]);
    let mut j = m;
    while j > 0 {
        let i = prev[j];
        let orig = segs[j % m];
        out.push(match (&opt[j], i + 1 == j) {
            (Some(c), false) => Segment {
                tag: Tag::Curve,
                c1: c.c1,
                c2: c.c2,
                alpha: c.alpha,
                ..orig
            },
            _ => orig,
        });
        j = i;
    }
    out.reverse();
    out
}

impl Context<'_> {
    fn at(&self, k: usize) -> Pt {
        self.v[k % self.v.len()]
    }

    fn end(&self, k: usize) -> Pt {
        self.segs[k % self.segs.len()].end
    }

    /// A single curve replacing segments `i+1..=j`, or `None` when the run cannot be merged.
    fn candidate(&self, i: usize, j: usize) -> Option<Candidate> {
        let m = self.v.len();
        let conv = self.conv[(i + 1) % m];
        if conv == 0 {
            return None;
        }
        let first = dist(self.at(i), self.at(i + 1));
        for k in i..j {
            let (k1, k2) = (self.at(k + 1), self.at(k + 2));
            if self.conv[(k + 1) % m] != conv
                || sign(cprod(self.at(i), self.at(i + 1), k1, k2)) != conv
                || iprod1(self.at(i), self.at(i + 1), k1, k2) < first * dist(k1, k2) * self.cos179
            {
                return None;
            }
        }
        let (p0, p1, p2, p3) = (self.end(i), self.at(i + 1), self.at(j), self.end(j));
        // A run that wraps past segment 0 takes the whole outline's area last, after the
        // difference: added in another order, the sum rounds differently.
        let mut area = self.areac[j % m] - self.areac[i] - dpara(self.v[0], p0, p3) / 2.0;
        if j >= m {
            area += self.areac[m];
        }
        let a1 = dpara(p0, p1, p2);
        let a2 = dpara(p0, p1, p3);
        let a3 = dpara(p0, p2, p3);
        let a4 = a1 + a3 - a2;
        if a2 == a1 {
            return None;
        }
        let t = a3 / (a3 - a4);
        let s = a2 / (a2 - a1);
        let tri = a2 * t / 2.0;
        if tri == 0.0 {
            return None;
        }
        let alpha = 2.0 - sqrt(4.0 - area / tri / 0.3);
        let c1 = lerp(t * alpha, p0, p1);
        let c2 = lerp(s * alpha, p3, p2);
        let mut pen = 0.0;
        for k in i + 1..j {
            let (a, b) = (self.at(k), self.at(k + 1));
            let tt = tangent_param(p0, c1, c2, p3, a, b)?;
            let pt = bezier(tt, p0, c1, c2, p3);
            let d = dist(a, b);
            if d == 0.0 {
                return None;
            }
            let d1 = dpara(a, b, pt) / d;
            if d1.abs() > self.tolerance || iprod(a, b, pt) < 0.0 || iprod(b, a, pt) < 0.0 {
                return None;
            }
            pen += d1 * d1;
        }
        for k in i..j {
            let (a, b) = (self.end(k), self.end(k + 1));
            let tt = tangent_param(p0, c1, c2, p3, a, b)?;
            let pt = bezier(tt, p0, c1, c2, p3);
            let d = dist(a, b);
            if d == 0.0 {
                return None;
            }
            let mut d1 = dpara(a, b, pt) / d;
            let mut d2 = dpara(a, b, self.at(k + 1)) / d * (0.75 * self.segs[(k + 1) % m].alpha);
            if d2 < 0.0 {
                d1 = -d1;
                d2 = -d2;
            }
            if d1 < d2 - self.tolerance {
                return None;
            }
            if d1 < d2 {
                pen += (d1 - d2) * (d1 - d2);
            }
        }
        Some(Candidate { pen, c1, c2, alpha })
    }
}
