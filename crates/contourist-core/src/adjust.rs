//! Vertex adjustment: each polygon vertex moves to the point of its unit square nearest (in
//! summed squared distance) to the best-fit lines of its two adjacent polygon edges.

use crate::math::sqrt;
use crate::polygon::Sums;
use alloc::vec::Vec;

type Quad = [[f64; 3]; 3];

/// Adjusted vertices of `poly` (ascending point indices of the closed path `pts`).
pub fn adjust_vertices(pts: &[(i64, i64)], sums: &Sums, poly: &[usize]) -> Vec<(f64, f64)> {
    let n = pts.len();
    let m = poly.len();
    let (x0, y0) = (pts[0].0 as f64, pts[0].1 as f64);
    let forms: Vec<Quad> = (0..m)
        .map(|k| {
            let i = poly[k];
            let j = poly[(k + 1) % m];
            line_form(sums, i, if j <= i { j + n } else { j })
        })
        .collect();
    (0..m)
        .map(|k| {
            let mut q = [[0.0; 3]; 3];
            let before = &forms[(k + m - 1) % m];
            for r in 0..3 {
                for c in 0..3 {
                    q[r][c] = before[r][c] + forms[k][r][c];
                }
            }
            let p = pts[poly[k]];
            let s = ((p.0 as f64) - x0, (p.1 as f64) - y0);
            let (wx, wy) = minimise_in_square(q, s);
            (wx + x0, wy + y0)
        })
        .collect()
}

/// The quadratic form of squared distance to the best-fit line of points `i..=j`.
fn line_form(sums: &Sums, i: usize, j: usize) -> Quad {
    let m = sums.range(i, j);
    let k = m.count;
    let (cx, cy) = (m.x / k, m.y / k);
    let mut a = (m.x2 - m.x * m.x / k) / k;
    let b = (m.xy - m.x * m.y / k) / k;
    let mut c = (m.y2 - m.y * m.y / k) / k;
    let lambda = (a + c + sqrt((a - c) * (a - c) + 4.0 * b * b)) / 2.0;
    a -= lambda;
    c -= lambda;
    let (dx, dy) = if a.abs() >= c.abs() {
        let l = sqrt(a * a + b * b);
        if l != 0.0 {
            (-b / l, a / l)
        } else {
            (0.0, 0.0)
        }
    } else {
        let l = sqrt(c * c + b * b);
        if l != 0.0 {
            (-c / l, b / l)
        } else {
            (0.0, 0.0)
        }
    };
    let (v0, v1) = (dy, -dx);
    let v = [v0, v1, -v1 * cy - v0 * cx];
    let d = v[0] * v[0] + v[1] * v[1];
    let mut q = [[0.0; 3]; 3];
    if d != 0.0 {
        for r in 0..3 {
            for c in 0..3 {
                q[r][c] = v[r] * v[c] / d;
            }
        }
    }
    q
}

fn quad_at(q: &Quad, x: f64, y: f64) -> f64 {
    let v = [x, y, 1.0];
    let mut sum = 0.0;
    for r in 0..3 {
        for c in 0..3 {
            sum += v[r] * q[r][c] * v[c];
        }
    }
    sum
}

fn minimise_in_square(mut q: Quad, s: (f64, f64)) -> (f64, f64) {
    let w = loop {
        let det = q[0][0] * q[1][1] - q[0][1] * q[1][0];
        if det != 0.0 {
            break (
                (-q[0][2] * q[1][1] + q[1][2] * q[0][1]) / det,
                (q[1][0] * q[0][2] - q[0][0] * q[1][2]) / det,
            );
        }
        // Parallel lines: add a line through the square's centre, across them.
        let v = if q[0][0] > q[1][1] {
            [-q[0][1], q[0][0]]
        } else if q[1][1] != 0.0 {
            [-q[1][1], q[1][0]]
        } else {
            [1.0, 0.0]
        };
        let d = v[0] * v[0] + v[1] * v[1];
        let v = [v[0], v[1], -v[1] * s.1 - v[0] * s.0];
        for r in 0..3 {
            for c in 0..3 {
                q[r][c] += v[r] * v[c] / d;
            }
        }
    };
    if (w.0 - s.0).abs() <= 0.5 && (w.1 - s.1).abs() <= 0.5 {
        return w;
    }
    let mut best = s;
    let mut min = quad_at(&q, s.0, s.1);
    let mut consider = |x: f64, y: f64| {
        let cand = quad_at(&q, x, y);
        if cand < min {
            min = cand;
            best = (x, y);
        }
    };
    if q[0][0] != 0.0 {
        for z in 0..2 {
            let y = s.1 - 0.5 + z as f64;
            let x = -(q[0][1] * y + q[0][2]) / q[0][0];
            if (x - s.0).abs() <= 0.5 {
                consider(x, y);
            }
        }
    }
    if q[1][1] != 0.0 {
        for z in 0..2 {
            let x = s.0 - 0.5 + z as f64;
            let y = -(q[1][0] * x + q[1][2]) / q[1][1];
            if (y - s.1).abs() <= 0.5 {
                consider(x, y);
            }
        }
    }
    for l in 0..2 {
        for z in 0..2 {
            consider(s.0 - 0.5 + l as f64, s.1 - 0.5 + z as f64);
        }
    }
    best
}
