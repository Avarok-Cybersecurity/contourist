//! Luminance histogram, its cumulative tables and the between-class criterion used by the
//! automatic thresholds (Liao, Chen and Chung's modified between-class variance).

use alloc::vec;
use alloc::vec::Vec;

/// Pixel counts per luminance level.
#[derive(Clone, Debug)]
pub struct Histogram {
    pub counts: [u64; 256],
    pub total: u64,
}

impl Histogram {
    pub fn of(luminance: &[u8]) -> Self {
        let mut counts = [0u64; 256];
        for &l in luminance {
            counts[usize::from(l)] += 1;
        }
        Histogram {
            counts,
            total: luminance.len() as u64,
        }
    }

    /// A histogram from explicit counts and a total, which need not equal their sum.
    pub fn from_counts(counts: [u64; 256], total: u64) -> Self {
        Histogram { counts, total }
    }
}

/// Cumulative probability and first-moment tables over levels 1..=255. Level 0 is not part
/// of the tables (its pixels still count in the total).
pub struct Tables {
    p: [f64; 256],
    s: [f64; 256],
}

impl Tables {
    pub fn new(h: &Histogram) -> Self {
        let n = h.total as f64;
        let mut p = [0.0f64; 256];
        let mut s = [0.0f64; 256];
        for v in 1..256 {
            let pv = h.counts[v] as f64 / n;
            p[v] = p[v - 1] + pv;
            s[v] = s[v - 1] + v as f64 * pv;
        }
        Tables { p, s }
    }

    /// The class score of levels `u..=v`: zero for an empty or single-level class, and for a
    /// class starting at level 0, which the tables do not cover.
    pub fn score(&self, u: usize, v: usize) -> f64 {
        if u >= v || u == 0 {
            return 0.0;
        }
        let dp = self.p[v] - self.p[u - 1];
        if dp == 0.0 {
            return 0.0;
        }
        let ds = self.s[v] - self.s[u - 1];
        ds * ds / dp
    }
}

/// The automatic threshold of `Potrace`: the first `t` in 1..=254 maximising
/// `score(1, t) + score(t + 1, 255)`.
pub fn auto_threshold(h: &Histogram) -> u8 {
    let tables = Tables::new(h);
    let mut best = 1usize;
    let mut best_value = f64::NEG_INFINITY;
    for t in 1..=254 {
        let value = tables.score(1, t) + tables.score(t + 1, 255);
        if value > best_value {
            best_value = value;
            best = t;
        }
    }
    best as u8
}

/// Every class score, `table[u * 256 + v]` for `u..=v`.
pub fn score_table(tables: &Tables) -> Vec<f64> {
    let mut table = vec![0.0; 256 * 256];
    for u in 1..256 {
        for v in u + 1..256 {
            table[u * 256 + v] = tables.score(u, v);
        }
    }
    table
}
