//! The optimal polygon of a closed path: the fewest straight segments, then the least
//! penalty, over the possible segments of the published algorithm.

use crate::math::sqrt;
use alloc::vec;
use alloc::vec::Vec;

/// Prefix sums of x, y, xy, x², y² over the path points, relative to the first point; entry
/// `k` holds the sums over points `0..k`.
pub struct Sums {
    prefix: Vec<[f64; 5]>,
}

#[derive(Clone, Copy)]
pub struct Moments {
    pub x: f64,
    pub y: f64,
    pub xy: f64,
    pub x2: f64,
    pub y2: f64,
    pub count: f64,
}

impl Sums {
    pub fn new(pts: &[(i64, i64)]) -> Self {
        let (x0, y0) = pts[0];
        let mut prefix = Vec::with_capacity(pts.len() + 1);
        let mut acc = [0.0f64; 5];
        prefix.push(acc);
        for &(px, py) in pts {
            let (x, y) = ((px - x0) as f64, (py - y0) as f64);
            acc = [
                acc[0] + x,
                acc[1] + y,
                acc[2] + x * y,
                acc[3] + x * x,
                acc[4] + y * y,
            ];
            prefix.push(acc);
        }
        Sums { prefix }
    }

    /// Sums over the points `i..=j`, where `j` may run past the end (cyclically, `j < i + n`).
    pub fn range(&self, i: usize, j: usize) -> Moments {
        let n = self.prefix.len() - 1;
        let lo = &self.prefix[i];
        let d: [f64; 5] = if j < n {
            let hi = &self.prefix[j + 1];
            core::array::from_fn(|k| hi[k] - lo[k])
        } else {
            let (hi, all) = (&self.prefix[j - n + 1], &self.prefix[n]);
            core::array::from_fn(|k| hi[k] - lo[k] + all[k])
        };
        Moments {
            x: d[0],
            y: d[1],
            xy: d[2],
            x2: d[3],
            y2: d[4],
            count: (j + 1 - i) as f64,
        }
    }
}

/// For each `i`, the furthest point `k` (unrolled, `i < k < i + n`) such that the subpath
/// from point `i` to point `k` is straight: fewer than four directions, and every later point
/// inside the direction cone that keeps the line from point `i` within max-distance 1 of each
/// earlier point. Subpaths of straight paths are straight, so `k` never exceeds the bound
/// found for any later start point.
pub fn longest_straight(pts: &[(i64, i64)]) -> Vec<usize> {
    let n = pts.len();
    let dir_bits: Vec<u8> = (0..n)
        .map(|k| {
            let (a, b) = (pts[k], pts[(k + 1) % n]);
            match (b.0 - a.0, b.1 - a.1) {
                (1, 0) => 1,
                (0, 1) => 2,
                (-1, 0) => 4,
                _ => 8,
            }
        })
        .collect();
    let mut reach: Vec<usize> = (0..n)
        .map(|i| i + straight_from(pts, &dir_bits, i))
        .collect();
    for _ in 0..2 {
        for i in (0..n).rev() {
            let next = if i + 1 == n {
                reach[0] + n
            } else {
                reach[i + 1]
            };
            reach[i] = reach[i].min(next);
        }
    }
    reach
}

fn cross(a: (i64, i64), b: (i64, i64)) -> i64 {
    a.0 * b.1 - a.1 * b.0
}

/// `dir_bits[k]` marks the direction of the step from point `k` to the next.
fn straight_from(pts: &[(i64, i64)], dir_bits: &[u8], i: usize) -> usize {
    let n = pts.len();
    let origin = pts[i];
    let mut dirs = 0u8;
    let mut constrained = false;
    let (mut lo, mut hi) = ((0, 0), (0, 0));
    let mut best = 0;
    let mut at = i;
    for len in 1..n {
        dirs |= dir_bits[at];
        at = if at + 1 == n { 0 } else { at + 1 };
        if dirs == 15 {
            break;
        }
        let cur = (pts[at].0 - origin.0, pts[at].1 - origin.1);
        if constrained && (cross(lo, cur) < 0 || cross(hi, cur) > 0) {
            break;
        }
        best = len;
        if cur.0.abs() <= 1 && cur.1.abs() <= 1 {
            continue;
        }
        let (cw, ccw) = extreme_corners(cur);
        if !constrained {
            (lo, hi, constrained) = (cw, ccw, true);
            continue;
        }
        if cross(lo, cw) >= 0 {
            lo = cw;
        }
        if cross(hi, ccw) <= 0 {
            hi = ccw;
        }
    }
    best
}

/// The corners of the 2x2 square centred on `p` that lie furthest clockwise and furthest
/// counter-clockwise as seen from the origin, which is outside the square. Of two corners in
/// line with the origin, the one first in the order (-1,-1), (1,-1), (1,1), (-1,1) is taken.
fn extreme_corners(p: (i64, i64)) -> ((i64, i64), (i64, i64)) {
    let corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)].map(|(a, b)| (p.0 + a, p.1 + b));
    let (mut cw, mut ccw) = (corners[0], corners[0]);
    for &c in &corners[1..] {
        if cross(cw, c) < 0 {
            cw = c;
        }
        if cross(ccw, c) > 0 {
            ccw = c;
        }
    }
    (cw, ccw)
}

/// Penalty of the segment from point `i` to point `j` (unrolled, `i < j <= n`): the segment's
/// length times the RMS distance of points `i..=j` from it, from the prefix sums.
pub fn penalty(pts: &[(i64, i64)], sums: &Sums, i: usize, j: usize) -> f64 {
    let n = pts.len();
    let (x0, y0) = pts[0];
    let (pi, pj) = (pts[i], pts[j % n]);
    let m = sums.range(i, j);
    let px = (pi.0 + pj.0) as f64 / 2.0 - x0 as f64;
    let py = (pi.1 + pj.1) as f64 / 2.0 - y0 as f64;
    let ey = (pj.0 - pi.0) as f64;
    let ex = -((pj.1 - pi.1) as f64);
    let a = (m.x2 - 2.0 * m.x * px) / m.count + px * px;
    let b = (m.xy - m.x * py - m.y * px) / m.count + px * py;
    let c = (m.y2 - 2.0 * m.y * py) / m.count + py * py;
    sqrt(ex * ex * a + 2.0 * ex * ey * b + ey * ey * c)
}

/// The optimal polygon as ascending point indices, starting at point 0.
pub fn best_polygon(pts: &[(i64, i64)], sums: &Sums) -> Vec<usize> {
    let n = pts.len();
    let lon = longest_straight(pts);
    let reach: Vec<usize> = (0..n)
        .map(|i| {
            let before = if i == 0 {
                lon[n - 1] - n + 1
            } else {
                lon[i - 1] - i + 1
            };
            i + (before.saturating_sub(2)).min(n - 3).max(1)
        })
        .collect();
    // count[j], the fewest segments reaching point j, never decreases with j: a start that
    // reaches j + 1 also reaches j. So the starts with the fewest segments are a contiguous
    // run at the bottom of those reaching j, and that bottom only moves up as j grows.
    let mut count = vec![0usize; n + 1];
    let mut pen = vec![0.0f64; n + 1];
    let mut prev = vec![0usize; n + 1];
    let mut first = 0;
    for j in 1..=n {
        while reach[first] < j {
            first += 1;
        }
        let fewest = count[first];
        count[j] = fewest + 1;
        let mut last = first;
        while last + 1 < j && count[last + 1] == fewest {
            last += 1;
        }
        // Scanning downwards, a tie in penalty keeps the later start.
        let mut best = f64::NAN;
        for i in (first..=last).rev() {
            let p = pen[i] + penalty(pts, sums, i, j);
            if i == last || p < best {
                best = p;
                prev[j] = i;
            }
        }
        pen[j] = best;
    }
    let mut poly = Vec::new();
    let mut j = n;
    while j > 0 {
        j = prev[j];
        poly.push(j);
    }
    poly.reverse();
    poly
}
