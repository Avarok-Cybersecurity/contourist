//! Small plane-geometry helpers over `(f64, f64)` points.

use crate::math::sqrt;

pub type Pt = (f64, f64);

/// The point `t` of the way from `a` to `b`.
pub fn lerp(t: f64, a: Pt, b: Pt) -> Pt {
    (a.0 + t * (b.0 - a.0), a.1 + t * (b.1 - a.1))
}

/// Twice the signed area of the triangle `p0 p1 p2`.
pub fn dpara(p0: Pt, p1: Pt, p2: Pt) -> f64 {
    let (x1, y1) = (p1.0 - p0.0, p1.1 - p0.1);
    let (x2, y2) = (p2.0 - p0.0, p2.1 - p0.1);
    x1 * y2 - x2 * y1
}

/// Cross product of the vectors `p0 p1` and `p2 p3`.
pub fn cprod(p0: Pt, p1: Pt, p2: Pt, p3: Pt) -> f64 {
    let (x1, y1) = (p1.0 - p0.0, p1.1 - p0.1);
    let (x2, y2) = (p3.0 - p2.0, p3.1 - p2.1);
    x1 * y2 - x2 * y1
}

/// Dot product of the vectors `p0 p1` and `p0 p2`.
pub fn iprod(p0: Pt, p1: Pt, p2: Pt) -> f64 {
    let (x1, y1) = (p1.0 - p0.0, p1.1 - p0.1);
    let (x2, y2) = (p2.0 - p0.0, p2.1 - p0.1);
    x1 * x2 + y1 * y2
}

/// Dot product of the vectors `p0 p1` and `p2 p3`.
pub fn iprod1(p0: Pt, p1: Pt, p2: Pt, p3: Pt) -> f64 {
    let (x1, y1) = (p1.0 - p0.0, p1.1 - p0.1);
    let (x2, y2) = (p3.0 - p2.0, p3.1 - p2.1);
    x1 * x2 + y1 * y2
}

pub fn dist(a: Pt, b: Pt) -> f64 {
    sqrt((a.0 - b.0) * (a.0 - b.0) + (a.1 - b.1) * (a.1 - b.1))
}

/// The point at parameter `t` of the cubic Bezier `p0 p1 p2 p3`.
pub fn bezier(t: f64, p0: Pt, p1: Pt, p2: Pt, p3: Pt) -> Pt {
    let s = 1.0 - t;
    let f = |a: f64, b: f64, c: f64, d: f64| {
        s * s * s * a + 3.0 * (s * s * t) * b + 3.0 * (t * t * s) * c + t * t * t * d
    };
    (f(p0.0, p1.0, p2.0, p3.0), f(p0.1, p1.1, p2.1, p3.1))
}

/// The parameter in `[0, 1]` where the Bezier's tangent is parallel to `q0 q1`, if any.
pub fn tangent_param(p0: Pt, p1: Pt, p2: Pt, p3: Pt, q0: Pt, q1: Pt) -> Option<f64> {
    let a = cprod(p0, p1, q0, q1);
    let b = cprod(p1, p2, q0, q1);
    let c = cprod(p2, p3, q0, q1);
    let qa = a - 2.0 * b + c;
    let qb = -2.0 * a + 2.0 * b;
    let qc = a;
    let d = qb * qb - 4.0 * qa * qc;
    if qa == 0.0 || d < 0.0 {
        return None;
    }
    let s = sqrt(d);
    let r1 = (-qb + s) / (2.0 * qa);
    let r2 = (-qb - s) / (2.0 * qa);
    if (0.0..=1.0).contains(&r1) {
        Some(r1)
    } else if (0.0..=1.0).contains(&r2) {
        Some(r2)
    } else {
        None
    }
}
