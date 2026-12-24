//! The multilevel search against an exhaustive lexicographic scan with a strict comparison.

use contourist_core::histogram::{Histogram, Tables};
use contourist_core::multilevel::multilevel;
use proptest::prelude::*;

/// Every ascending k-tuple in `lo..=hi-2`, keeping a tuple only when it beats the best so far,
/// which starts at 0.
fn exhaustive(tables: &Tables, k: usize, lo: usize, hi: usize) -> Vec<u8> {
    let k = k.min((hi as isize - lo as isize - 1).max(0) as usize);
    if k == 0 {
        return Vec::new();
    }
    let mut best = Vec::new();
    let mut best_value = 0.0;
    let mut t: Vec<usize> = (lo..lo + k).collect();
    loop {
        let mut value = tables.score(lo, t[0]);
        for w in t.windows(2) {
            value += tables.score(w[0] + 1, w[1]);
        }
        value += tables.score(t[k - 1] + 1, hi);
        if value > best_value {
            best_value = value;
            best = t.iter().map(|&x| x as u8).collect();
        }
        let mut i = k;
        loop {
            if i == 0 {
                return best;
            }
            i -= 1;
            if t[i] < hi - 2 - (k - 1 - i) {
                t[i] += 1;
                for j in i + 1..k {
                    t[j] = t[j - 1] + 1;
                }
                break;
            }
        }
    }
}

fn histogram(pairs: &[(u8, u64)], extra_zero: u64) -> Histogram {
    let mut counts = [0u64; 256];
    for &(v, n) in pairs {
        counts[usize::from(v)] += n;
    }
    counts[0] += extra_zero;
    let total = counts.iter().sum();
    Histogram::from_counts(counts, total)
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(400))]
    #[test]
    fn matches_the_exhaustive_scan(
        pairs in prop::collection::vec((0u8..40, 1u64..9), 1..7),
        zeros in 0u64..4,
        k in 1usize..4,
        lo in 1usize..6,
        span in 0usize..30,
    ) {
        let h = histogram(&pairs, zeros);
        let tables = Tables::new(&h);
        let hi = (lo + span).min(255);
        prop_assert_eq!(multilevel(&tables, k, lo, hi), exhaustive(&tables, k, lo, hi));
    }
}

#[test]
fn a_histogram_scoring_zero_everywhere_gives_no_thresholds() {
    let h = histogram(&[(0, 10)], 0);
    assert!(multilevel(&Tables::new(&h), 2, 1, 255).is_empty());
}

#[test]
fn narrow_ranges_clamp_the_count() {
    let h = histogram(&[(1, 3), (2, 3), (3, 3), (200, 3)], 0);
    let t = Tables::new(&h);
    assert_eq!(multilevel(&t, 4, 1, 3).len(), 1);
    assert!(multilevel(&t, 4, 1, 2).is_empty());
}
