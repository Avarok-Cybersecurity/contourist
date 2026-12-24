//! Whole-pipeline path data on small bitmaps whose exact output the spec records.

use contourist_core::{Polarity, TraceParams, TurnPolicy, path_data};

fn params(turd_size: f64) -> TraceParams {
    TraceParams {
        turn_policy: TurnPolicy::Minority,
        turd_size,
        alpha_max: 1.0,
        opt_curve: true,
        opt_tolerance: 0.2,
    }
}

/// Levels from rows of '#' (0, foreground) and '.' (255).
fn bitmap(rows: &[&str]) -> (Vec<u8>, usize, usize) {
    let levels = rows
        .iter()
        .flat_map(|r| r.bytes().map(|b| if b == b'#' { 0 } else { 255 }))
        .collect();
    (levels, rows[0].len(), rows.len())
}

fn trace(rows: &[&str], p: &TraceParams) -> String {
    let (levels, w, h) = bitmap(rows);
    path_data(
        &levels,
        w,
        h,
        p,
        Polarity {
            threshold: 128.0,
            black_on_white: true,
        },
        1.0,
        1.0,
    )
    .expect("closed paths")
}

#[test]
fn a_single_pixel_is_a_small_circle() {
    assert_eq!(
        trace(&["#"], &params(0.0)),
        "M 0 0.500 C 0 0.775, 0.225 1, 0.500 1 C 0.775 1, 1 0.775, 1 0.500 C 1 0.225, 0.775 0, 0.500 0 C 0.225 0, 0 0.225, 0 0.500"
    );
}

#[test]
fn the_default_turd_size_drops_a_single_pixel() {
    assert_eq!(trace(&["...", ".#.", "..."], &params(2.0)), "");
}

#[test]
fn a_square_in_a_frame() {
    let want = "M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2";
    assert_eq!(trace(&["....", ".##.", ".##.", "...."], &params(2.0)), want);
}

#[test]
fn scaling_happens_before_formatting() {
    let (levels, w, h) = bitmap(&["....", ".##.", ".##.", "...."]);
    let polarity = Polarity {
        threshold: 128.0,
        black_on_white: true,
    };
    let d = path_data(&levels, w, h, &params(2.0), polarity, 7.5, 11.25).unwrap();
    assert_eq!(
        d,
        "M 7.500 22.500 C 7.500 28.687, 10.875 33.750, 15 33.750 C 19.125 33.750, 22.500 28.687, 22.500 22.500 C 22.500 16.313, 19.125 11.250, 15 11.250 C 10.875 11.250, 7.500 16.313, 7.500 22.500"
    );
}

#[test]
fn a_ring_prints_its_outline_then_its_hole() {
    let rows = ["#####", "#...#", "#...#", "#...#", "#####"];
    let (levels, w, h) = bitmap(&rows);
    let framed: Vec<u8> = std::iter::repeat_n(255, w + 2)
        .chain(levels.chunks(w).flat_map(|r| {
            std::iter::once(255)
                .chain(r.iter().copied())
                .chain(std::iter::once(255))
        }))
        .chain(std::iter::repeat_n(255, w + 2))
        .collect();
    let polarity = Polarity {
        threshold: 128.0,
        black_on_white: true,
    };
    let d = path_data(&framed, w + 2, h + 2, &params(2.0), polarity, 1.0, 1.0).unwrap();
    assert_eq!(
        d,
        "M 1 3.500 C 1 5.500, 1.500 6, 3.500 6 C 5.500 6, 6 5.500, 6 3.500 C 6 1.500, 5.500 1, 3.500 1 C 1.500 1, 1 1.500, 1 3.500 M 2 3.500 C 2 4.325, 2.675 5, 3.500 5 C 4.325 5, 5 4.325, 5 3.500 C 5 2.675, 4.325 2, 3.500 2 C 2.675 2, 2 2.675, 2 3.500"
    );
}

#[test]
fn a_pixel_on_the_right_edge_joins_the_start_of_the_next_row() {
    assert_eq!(
        trace(&["...#", "#...", "...."], &params(0.0)),
        "M 3.333 0.667 C 3.700 1.033, 4.300 1.033, 4.667 0.667 C 5.033 0.300, 4.733 -0, 4 -0 C 3.267 -0, 2.967 0.300, 3.333 0.667"
    );
}

#[test]
fn a_fully_black_image_wraps_at_every_row_end() {
    assert_eq!(
        trace(&["##", "##"], &params(2.0)),
        "M 0 1 C 0 1.550, 0.423 2, 0.941 2 C 1.459 2, 2.160 1.550, 2.500 1 C 2.840 0.450, 2.416 0, 1.559 0 C 0.702 0, 0 0.450, 0 1"
    );
}

#[test]
fn polarity_and_nan_thresholds() {
    let levels = [10u8, 200];
    let bow = |t: f64| {
        path_data(
            &levels,
            2,
            1,
            &params(0.0),
            Polarity {
                threshold: t,
                black_on_white: true,
            },
            1.0,
            1.0,
        )
    };
    let wob = |t: f64| {
        path_data(
            &levels,
            2,
            1,
            &params(0.0),
            Polarity {
                threshold: t,
                black_on_white: false,
            },
            1.0,
            1.0,
        )
    };
    assert_eq!(
        bow(f64::NAN).unwrap(),
        bow(255.0).unwrap(),
        "NaN makes every pixel foreground"
    );
    assert_eq!(wob(f64::NAN).unwrap(), wob(0.0).unwrap());
    assert_ne!(bow(100.0).unwrap(), wob(100.0).unwrap());
}

// potrace never returns for a width-1 column with a foreground pixel below the first row;
// contourist traces it as a well-formed result.
#[test]
fn width_one_columns_terminate() {
    for rows in [
        &[".", "#"][..],
        &["#", "#"],
        &[".", "#", "."],
        &["#", "#", "#"],
    ] {
        let d = trace(rows, &params(0.0));
        assert!(d.starts_with("M "), "{rows:?} gave {d:?}");
    }
}

#[test]
fn alpha_max_zero_prints_corners_only() {
    let mut p = params(2.0);
    p.alpha_max = 0.0;
    let d = trace(&["....", ".##.", ".##.", "...."], &p);
    assert!(d.contains(" L ") && !d.contains(" C "), "{d}");
}

#[test]
fn a_level_equal_to_the_threshold_is_foreground() {
    let at = |levels: [u8; 2], threshold: f64, black_on_white: bool| {
        let polarity = Polarity {
            threshold,
            black_on_white,
        };
        path_data(&levels, 2, 1, &params(0.0), polarity, 1.0, 1.0).unwrap()
    };
    let left_pixel = at([0, 255], 128.0, true);
    assert_eq!(at([128, 129], 128.0, true), left_pixel);
    assert_eq!(at([127, 128], 128.0, false), at([0, 255], 128.0, false));
    assert_eq!(at([129, 128], 129.0, false), left_pixel);
}
