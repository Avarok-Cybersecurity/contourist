# 04: Proof

This document lists what shows that contourist matches potrace 2.1.8 and why
each check can be believed. Every check below was first seen to fail: the
negative control applied a deliberate fault to the code the check guards, the
check went red, and the fault was reverted with the check green again. A check
that has never failed proves nothing, so the controls are recorded next to the
checks.

## The checks

| Check | Command | Result on this branch |
|-------|---------|-----------------------|
| Golden replay: the spec author's 1,258 recorded cases (`docs/spec/golden/`), every input, option set and output byte | `node --test test/golden.test.js` | 1,258 identical |
| Differential: 5,000 generated images (PNG and JPEG, shapes, gradients, noise, every colour type) with random trace and posterize options, against potrace 2.1.8 run as a black box | `node compat/differential/run.mjs --count 5000`, and again with `--seed 5001` | 5,000 of 5,000 identical in each range |
| Decode differential against Jimp 0.14: 3,000 random PNGs of every colour type, bit depth, interlace, palette, tRNS and gAMA; 3,000 random JPEGs, baseline and progressive, of every sampling, with restarts, Adobe segments and EXIF; and all of them damaged | `node compat/decode/run.mjs --count 3000` | no pixel differs; every undamaged file is read unless Jimp fails on it too (182 JPEGs with restarts) |
| Without Jimp: the package alone in a directory traces PNG and JPEG files, and names Jimp for others | `node --test test/without-jimp.test.js` | ok |
| potrace's own mocha suite, fetched at run time, through shims | `bash compat/run-upstream-suite.sh --expect 42` | `42 passing` |
| JavaScript interface tests | `npm test` | 1,313 pass, 0 fail |
| Rust unit, property and fuzz tests | `cargo test --workspace` | 36 pass |
| Declarations | `npm run check:types` | current, and `test/types-usage.ts` compiles with `--strict` |
| Guards: files ≤ 250 lines, `forbid(unsafe_code)`, no local paths | `bash scripts/guards.sh` | clear |
| Licences and advisories | `cargo deny check` | ok |
| Packed tarball installs and runs | `bash scripts/pack-smoke.sh` | ok |
| Benchmark table and charts generated from the results | `node scripts/bench-charts.mjs --check` | current |

The differential generator caps automatic posterize steps at 4, because potrace
spends more than 30 seconds an image on five or more automatic levels. Explicit
step counts and arrays are not capped. Any difference fails the run.

## Curve optimisation at the last bit

Curve optimisation has to match potrace bit for bit, not just to three
decimals. Some merge tests are degenerate: an edge runs parallel to the
candidate curve's chord, so the tangency equation is quadratic only by rounding
noise, and whether a merge is accepted turns on the last bits of its control
points. Two orders of evaluation mattered:

- The area of a run that wraps past segment 0 is the difference of the
  cumulative areas at the wrapped index, with the outline's total added last.
- The distance to a corner's control point is divided by the edge length first,
  then multiplied by `0.75 · alpha`, computed as one factor.

Both were found by scaling outputs by 2^50 (`width` and `height` set to 2^50
times the image size). At that scale the printed coordinates show every bit of
each control point, so contourist's and potrace's intermediate values could be
compared directly. Over 1,200 differential images at that scale, all 8,588
outlines are now bit-identical. Before the change, 175 differed in the last
bits of a curve that wraps past segment 0. `test/opticurve-rounding.test.js`
holds two of these outlines with potrace's output.

## Negative controls

| Check | Fault applied | Result with the fault |
|-------|---------------|-----------------------|
| api-posterizer "equal stops at the ends of the scale" | the earlier equal-stops rule (stops filtered to > 0, the threshold always first) | 1 failure |
| golden replay and differential | edge midpoints as `lerp(0.5, a, b)` or `(a + b) / 2` instead of measured from the next vertex | golden 1,207 or 1,211 instead of 1,254 (measured before the curve-optimisation fixes); differential seeds 178, 4075, 4890 differ |
| golden replay; opticurve-rounding seed 579 | a wrapping run's area as `areac[j] - areac[i] - d/2` | 4 golden failures (26, 136, 437, 586) and seed 579 |
| opticurve-rounding seed 1781 | the corner distance as `dpara / d * 0.75 * alpha` | seed 1781 fails |
| stops.test "the clamp compares against the rounded limit" | the clamp limit left unrounded | fails |
| stops.test "equal stops keep potrace's exact doubles" | light-on-dark stops computed as `T + step·k` | fails |
| upstream suite; compat-defects "kept: a second image keeps the first image's paths" | loading an image resets the processed flag | upstream 40 passing, 2 failing; the compat test fails |
| decode differential | 16-bit samples as `v >> 8` | 174 of 500 files differ, exit 1 |
| decode differential, JPEG (400 files) | cos(pi/16) as 4016/4096 instead of 4017 | 221 differ, exit 1 |
| decode differential, JPEG (400 files) | the blue share of green as 0.34414 instead of 0.3441363 | 11 differ, exit 1 |
| decode differential, JPEG (400 files) | restart intervals in which Jimp loses count decoded rather than declined | 27 differ, exit 1 |
| decode differential, JPEG (400 files) | the last entry of a name kept instead of the first; a date Jimp fails on accepted | 3 and 6 differ, exit 1 |
| decode differential, damaged PNG (400 files) | chunk checksums not compared | 12 differ, exit 1 |
| check-no-dependencies | a crate added to contourist-wasm | "contourist-wasm links other crates", exit 1 |
| load.test "PNGs of every colour type…" | red and blue swapped for RGB PNGs | fails. The golden PNGs alone did not catch this, so the 300 written PNGs were added |
| trace "a_level_equal_to_the_threshold_is_foreground" | `l <= t` changed to `l < t` | fails |
| luminance "single_pixel_examples" | green weight 0.7153 → 0.7152 | fails. The first attempt passed unnoticed, so the cases G = 72 and G = 216, which straddle a rounding boundary, were added |
| fixed (toFixed fixture) | ties rounded to even on `v × 1000` instead of the exact value | 3 of 4 tests fail |
| multilevel | an all-zero score accepted as a maximum; the ascending search started one level late | 2 of 3 tests fail, each fault |
| no-panic fuzz | an `assert!(w != 3)` placed in `path_data` | found, shrunk to width 3 |
| trace "width_one_columns_terminate" (the fixed hang) | the edge wrap enabled for width-1 images | never finishes; killed at 120 s |
| golden replay; differential | the last posterize range starting at 1 instead of 0 | 121 golden failures; 42 of 600 differential cases differ, exit 1 |
| check:types | an option description edited without regenerating | "js/index.d.ts is stale" |
| guards | `js/svg.js` padded to 288 lines | fails |
| bench-charts --check | a number in the generated table edited by hand | "stale: docs/design/05-bench.md" |
| pack smoke | `NOTICE` removed from the package's files list | "the tarball lacks package/NOTICE" |

Each control was applied by a script that refuses to run if the fault text is
missing, that checks the file changed, and that restores the original and
checks it byte for byte afterwards, so a control cannot quietly leave a fault
behind or report on unchanged code.

## Clean room

The implementation was written from `docs/spec/` (the spec author's record of
potrace's behaviour, observed as a black box), Selinger's paper and the SVG
standard. potrace's source and tests and the C potrace sources were never
opened. The differential test and the benchmark call potrace 2.1.8 as an
installed black box (`compat/oracle/`, exact pins). The upstream suite is
downloaded when it runs: only its `test/` folder is extracted, and the run
prints only mocha's summary line and, with `--titles`, the titles and first
assertion lines of failing tests. The suite is deleted afterwards and never
committed. The sources of Jimp 0.14
and exif-parser (MIT) and jpeg-js (BSD-3-Clause and Apache-2.0) were read to
match their decoding; NOTICE says what follows them.
