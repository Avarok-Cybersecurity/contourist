//! The optimal polygon of a closed path: the fewest straight segments, then the least
//! penalty, over the possible segments of the published algorithm.

/// Prefix sums of x, y, xy, x², y² over the path points, relative to the first point.
pub struct Sums {
    x: Vec<f64>,
    y: Vec<f64>,
    xy: Vec<f64>,
    x2: Vec<f64>,
    y2: Vec<f64>,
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
        let n = pts.len();
        let mut s = Sums {
            x: vec![0.0; n + 1],
            y: vec![0.0; n + 1],
            xy: vec![0.0; n + 1],
            x2: vec![0.0; n + 1],
            y2: vec![0.0; n + 1],
        };
        for (k, &(px, py)) in pts.iter().enumerate() {
            let (x, y) = ((px - x0) as f64, (py - y0) as f64);
            s.x[k + 1] = s.x[k] + x;
            s.y[k + 1] = s.y[k] + y;
            s.xy[k + 1] = s.xy[k] + x * y;
            s.x2[k + 1] = s.x2[k] + x * x;
            s.y2[k + 1] = s.y2[k] + y * y;
        }
        s
    }

    /// Sums over the points `i..=j`, where `j` may run past the end (cyclically, `j < i + n`).
    pub fn range(&self, i: usize, j: usize) -> Moments {
        let n = self.x.len() - 1;
        let part = |v: &[f64]| {
            if j < n {
                v[j + 1] - v[i]
            } else {
                v[j - n + 1] - v[i] + v[n]
            }
        };
        Moments {
            x: part(&self.x),
            y: part(&self.y),
            xy: part(&self.xy),
            x2: part(&self.x2),
            y2: part(&self.y2),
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
    let mut reach: Vec<usize> = (0..n).map(|i| i + straight_from(pts, i)).collect();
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

fn straight_from(pts: &[(i64, i64)], i: usize) -> usize {
    let n = pts.len();
    let origin = pts[i];
    let mut dirs = 0u8;
    let mut lo: Option<(i64, i64)> = None;
    let mut hi: Option<(i64, i64)> = None;
    let mut best = 0;
    for len in 1..n {
        let prev = pts[(i + len - 1) % n];
        let cur_pt = pts[(i + len) % n];
        let (dx, dy) = (cur_pt.0 - prev.0, cur_pt.1 - prev.1);
        dirs |= match (dx, dy) {
            (1, 0) => 1,
            (0, 1) => 2,
            (-1, 0) => 4,
            _ => 8,
        };
        if dirs == 15 {
            break;
        }
        let cur = (cur_pt.0 - origin.0, cur_pt.1 - origin.1);
        if lo.is_some_and(|c| cross(c, cur) < 0) || hi.is_some_and(|c| cross(c, cur) > 0) {
            break;
        }
        best = len;
        if cur.0.abs() <= 1 && cur.1.abs() <= 1 {
            continue;
        }
        let corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)].map(|(a, b)| (cur.0 + a, cur.1 + b));
        let cw = *corners
            .iter()
            .find(|&&t| corners.iter().all(|&c| cross(t, c) >= 0))
            .unwrap_or(&cur);
        let ccw = *corners
            .iter()
            .find(|&&t| corners.iter().all(|&c| cross(t, c) <= 0))
            .unwrap_or(&cur);
        if lo.is_none_or(|c| cross(c, cw) >= 0) {
            lo = Some(cw);
        }
        if hi.is_none_or(|c| cross(c, ccw) <= 0) {
            hi = Some(ccw);
        }
    }
    best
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
    (ex * ex * a + 2.0 * ex * ey * b + ey * ey * c).sqrt()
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
    let mut count = vec![usize::MAX; n + 1];
    let mut pen = vec![0.0f64; n + 1];
    let mut prev = vec![0usize; n + 1];
    count[0] = 0;
    for j in 1..=n {
        // `reach` is non-decreasing, so the starts reaching `j` are the run just below it;
        // scanning them downwards, a tie keeps the later start.
        for i in (0..j).rev() {
            if reach[i] < j {
                break;
            }
            if count[i] == usize::MAX {
                continue;
            }
            let c = count[i] + 1;
            let p = pen[i] + penalty(pts, sums, i, j);
            if c < count[j] || (c == count[j] && p < pen[j]) {
                count[j] = c;
                pen[j] = p;
                prev[j] = i;
            }
        }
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
