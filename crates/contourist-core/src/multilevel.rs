//! The multilevel threshold search: `k` thresholds maximising the summed class scores, with
//! the lexicographically first maximiser winning, as an exhaustive ascending scan with a strict
//! comparison would choose. Sums are formed left to right, like that scan.

use crate::histogram::Tables;
use alloc::vec;
use alloc::vec::Vec;

/// Thresholds `lo <= t1 < ... < tk' <= hi - 2` maximising
/// `score(lo, t1) + score(t1 + 1, t2) + ... + score(tk' + 1, hi)`, with `k' = min(k, hi-lo-1)`.
/// Only a strictly positive maximum counts: when every tuple scores 0 the result is empty.
/// Requires `1 <= lo` and `hi <= 255`.
#[expect(
    clippy::needless_range_loop,
    reason = "the tables are indexed by level on both axes"
)]
pub fn multilevel(tables: &Tables, k: usize, lo: usize, hi: usize) -> Vec<u8> {
    let k = k.min((hi as isize - lo as isize - 1).max(0) as usize);
    if k == 0 || hi < 2 || lo > hi - 2 {
        return Vec::new();
    }
    let top = hi - 2;
    let neg = f64::NEG_INFINITY;
    // prefix[s][t]: best left-to-right sum of the first s+1 classes, the last ending at t.
    let mut prefix = vec![[neg; 256]; k];
    for t in lo..=top {
        prefix[0][t] = tables.score(lo, t);
    }
    for s in 1..k {
        for t in lo + s..=top {
            let mut best = neg;
            for u in lo + s - 1..t {
                best = best.max(prefix[s - 1][u] + tables.score(u + 1, t));
            }
            prefix[s][t] = best;
        }
    }
    // suffix[s][t]: best sum of the classes after threshold s when it sits at t (for pruning).
    let mut suffix = vec![[neg; 256]; k];
    for t in lo..=top {
        suffix[k - 1][t] = tables.score(t + 1, hi);
    }
    for s in (0..k - 1).rev() {
        for t in lo + s..=top {
            let mut best = neg;
            for u in t + 1..=top {
                best = best.max(tables.score(t + 1, u) + suffix[s + 1][u]);
            }
            suffix[s][t] = best;
        }
    }
    let mut max = neg;
    for t in lo + k - 1..=top {
        max = max.max(prefix[k - 1][t] + tables.score(t + 1, hi));
    }
    if max.is_nan() || max <= 0.0 {
        return Vec::new();
    }
    let slack = 1e-9 * max.abs() + 1e-12;
    let mut picked = Vec::with_capacity(k);
    let search = Search {
        tables,
        k,
        lo,
        hi,
        top,
        suffix: &suffix,
        max,
        slack,
    };
    if search.first(0, lo, 0.0, &mut picked) {
        picked.iter().map(|&t| t as u8).collect()
    } else {
        Vec::new()
    }
}

struct Search<'a> {
    tables: &'a Tables,
    k: usize,
    lo: usize,
    hi: usize,
    top: usize,
    suffix: &'a [[f64; 256]],
    max: f64,
    slack: f64,
}

impl Search<'_> {
    /// Depth-first in ascending order; true once a tuple reaching exactly `max` is found.
    fn first(&self, s: usize, from: usize, sum: f64, picked: &mut Vec<usize>) -> bool {
        let start = if s == 0 { self.lo } else { from + 1 };
        let class_lo = if s == 0 { self.lo } else { from + 1 };
        for t in start..=self.top - (self.k - 1 - s) {
            let partial = if s == 0 {
                self.tables.score(self.lo, t)
            } else {
                sum + self.tables.score(class_lo, t)
            };
            if partial + self.suffix[s][t] < self.max - self.slack {
                continue;
            }
            picked.push(t);
            let found = if s + 1 == self.k {
                partial + self.tables.score(t + 1, self.hi) == self.max
            } else {
                self.first(s + 1, t, partial, picked)
            };
            if found {
                return true;
            }
            picked.pop();
        }
        false
    }
}
