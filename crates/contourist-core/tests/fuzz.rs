//! No input makes the core panic or fail to close a path: random bitmaps of every small size,
//! with ordinary and degenerate option values.

use contourist_core::{Polarity, TraceParams, TurnPolicy, path_data};
use proptest::prelude::*;

fn odd_number() -> impl Strategy<Value = f64> {
    prop_oneof![
        -5.0f64..300.0,
        Just(f64::NAN),
        Just(f64::INFINITY),
        Just(f64::NEG_INFINITY),
        Just(0.0),
        Just(-0.0),
    ]
}

fn policy() -> impl Strategy<Value = TurnPolicy> {
    prop_oneof![
        Just(TurnPolicy::Black),
        Just(TurnPolicy::White),
        Just(TurnPolicy::Left),
        Just(TurnPolicy::Right),
        Just(TurnPolicy::Minority),
        Just(TurnPolicy::Majority),
    ]
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(600))]
    #[test]
    fn never_panics(
        (w, h, levels) in (0usize..14, 0usize..14).prop_flat_map(|(w, h)| {
            (Just(w), Just(h), prop::collection::vec(prop_oneof![Just(0u8), Just(255u8), any::<u8>()], w * h))
        }),
        turn_policy in policy(),
        turd_size in odd_number(),
        alpha_max in odd_number(),
        opt_curve in any::<bool>(),
        opt_tolerance in odd_number(),
        threshold in odd_number(),
        black_on_white in any::<bool>(),
        sx in odd_number(),
        sy in odd_number(),
    ) {
        let params = TraceParams { turn_policy, turd_size, alpha_max, opt_curve, opt_tolerance };
        let polarity = Polarity { threshold, black_on_white };
        let d = path_data(&levels, w, h, &params, polarity, sx, sy);
        prop_assert!(d.is_ok(), "unclosed path for {}x{} {:?}", w, h, levels);
        let d = d.unwrap();
        prop_assert!(d.is_empty() || d.starts_with("M "));
    }
}
