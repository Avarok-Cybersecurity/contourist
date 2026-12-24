# Performance: documented claims and black-box measurements

## Claims in potrace's documentation

The README and package.json for potrace 2.1.8 make only these speed-related
statements:

1. On the Posterizer's default configuration (auto `steps`, auto `threshold`,
   auto `rangeDistribution`), four thresholds are computed with the multilevel
   thresholding algorithm. The README says: "Calculation of 4 thresholds takes
   3-5 seconds on average laptop."
2. On `RANGES_AUTO`: it is the "preferable method for already posterized
   sources, but takes long time to calculate 5 or more thresholds (exponential
   time complexity)".
3. At runtime, the package prints
   `[Warning]: Threshold computation for more than 5 levels may take a long time`
   for automatic ranges with 5 steps.

The docs make no claim about tracing throughput itself.

## Machine and method

- Apple M3 Max (16 cores, 64 GB), macOS (Darwin 27), Node v22.23.2,
  potrace 2.1.8, jimp 0.14.0. Single-threaded: potrace uses no workers.
- Harness: `perf.js` in the spec author's scratch harness (`SOURCES.md`).
- Input images are generated in memory and encoded to PNG with Jimp:
  - **photo-like**: smooth bilinear value noise over a 12x12 grid, greyscale;
  - **line-art**: the spec author's 5x7 glyphs "CONTOUR", tiled, black on
    white.
- Each figure is the **median of 5 runs** in one process, with the warm-up
  included in the 5.
- **Decode** = `await Jimp.read(pngBuffer)`.
- **Trace** = `new Potrace()`, `loadImage(jimpInstance)` (synchronous), then
  `getSVG()`.
- **Posterize** = the same with
  `new Posterizer({steps: 3, rangeDistribution: 'equal'})`, which avoids the
  exponential range search.
- Decode and trace are timed separately. The trace time includes luminance
  conversion, automatic threshold, tracing and SVG serialisation.

## Results

| Image | Size | PNG bytes | Decode ms | Trace ms | SVG bytes | Posterize (3, equal) ms | SVG bytes |
|-------|------|-----------|-----------|----------|-----------|-------------------------|-----------|
| photo-like | 256x256 | 85,406 | 5.6 | 4.0 | 8,374 | 7.6 | 20,946 |
| photo-like | 640x480 | 254,507 | 12.9 | 10.1 | 10,582 | 16.5 | 26,976 |
| photo-like | 1200x630 | 471,532 | 24.4 | 19.8 | 13,744 | 34.6 | 33,883 |
| photo-like | 1920x1080 | 985,972 | 56.6 | 53.8 | 13,499 | 81.9 | 36,918 |
| line-art | 256x256 | 1,604 | 2.3 | 1.8 | 11,361 | 1.9 | 11,382 |
| line-art | 640x480 | 6,047 | 5.2 | 9.4 | 57,708 | 11.0 | 57,729 |
| line-art | 1200x630 | 13,213 | 9.5 | 23.2 | 136,556 | 24.4 | 136,577 |
| line-art | 1920x1080 | 34,971 | 23.8 | 69.5 | 409,643 | 69.4 | 409,664 |

What the table shows:

- **Throughput.** Tracing runs at roughly 15 to 40 megapixels per second on
  photo-like input, and slower on outline-heavy line art. Line-art trace time
  grows with the total outline length (SVG size), not just with pixel count.
- **Decode.** Decoding is a comparable cost: 30% to 60% of the total for
  photo-like PNGs.
- **Posterize.** Equal ranges with 3 steps cost about 1.5 to 2 times a single
  trace on photo-like images. On line art the layers coincide, so the extra
  cost is small.

## Automatic ranges (the documented slow path)

256x256 photo-like image, one run each, decode excluded:

| Configuration | Time |
|---------------|------|
| `{steps: 2}` (auto ranges) | 4 ms |
| `{steps: 3}` (auto ranges) | 17 ms |
| `{steps: 4}` (auto ranges) | 648 ms |
| `{}` (all defaults: 4 auto steps) | 649 ms |

- The time is dominated by the range search, which does not depend on image
  size. It grows by roughly 40x per extra level.
- The README's "3-5 seconds" for 4 thresholds is about 5 to 8 times slower than
  this machine. That is consistent with a 2019-era laptop and an older V8.
- With 5 auto steps the package warns, and the search would take on the order
  of 30 seconds or more extrapolated. The spec author did not run it to
  completion in the benchmark. The golden corpus contains only two 5-step auto
  cases, on images with few distinct levels.

## Large images

`06-edge-cases.md` reports that a 4000x4000 checkerboard traces in 1.36 s
(434 MB RSS), and an 8000x8000 one in 8.2 s (1.49 GB RSS).

## Notes for comparison benchmarks

- Compare decode and trace separately. If contourist keeps Jimp for decoding,
  only the trace column changes.
- Equal-range posterize and the automatic range search are separate workloads.
  The second is algorithmic: a polynomial-time search with the same
  lexicographically first maximiser (`05-posterize-a.md`) changes its
  complexity class, not just its constant factor.
- Use the same images. `perf.js` regenerates them deterministically: the seeds
  are derived from width and height.
