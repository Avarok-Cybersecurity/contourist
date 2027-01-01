# 02: Architecture

contourist has three layers. A thin CommonJS layer carries potrace's interface
and does all I/O. A WebAssembly module, built from two pure Rust crates and no
others, does the numeric work: decoding PNG and JPEG, luminance, thresholds, and
the whole tracing pipeline down to the path text. Jimp 0.14, if the user has
installed it, decodes everything else. The algorithm is the one Peter Selinger published in
"Potrace: a polygon-based tracing algorithm" (2003), written from that paper and
from the behaviour docs/spec/ records, not from any potrace source.

## Layers

```
            require('@avarok/contourist')
                        |
   js/index.js  potrace.js  posterizer.js  histogram.js   <- interface, options, I/O
                        |
            js/engine.js, js/wasm.js                       <- the only wasm caller
                        |
        crates/contourist-wasm (entry points, shared buffers)
           |                         |
 crates/contourist-core     crates/contourist-decode       <- pure, no I/O, forbid(unsafe)
```

`js/load.js` reads files and calls Jimp. Business logic never touches the file
system: the Rust crates take byte slices and return values, and the JavaScript
rule modules (`stops.js`, `svg.js`) are pure functions.

## The tracing pipeline (contourist-core)

| Stage | Module | Notes |
|-------|--------|-------|
| Luminance | `luminance.rs` | `0.2126R + 0.7153G + 0.0721B`, alpha-blended toward white, JavaScript rounding |
| Threshold | `trace.rs` | `l <= t` (or `>=`), NaN thresholds select every pixel |
| Bitmap | `bitmap.rs` | one bit a pixel; the column right of the image reads the next row (the kept edge wrap) |
| Decomposition | `decompose.rs` | paths by linear-index scanning, turn policies, despeckling by area, XOR inversion |
| Straight runs | `polygon.rs` | furthest straight point from each start, by the direction-cone test |
| Optimal polygon | `polygon.rs` | fewest segments, then least penalty; only the fewest-segment starts are scored |
| Vertex adjustment | `adjust.rs` | quadratic-form minimisation inside each vertex's unit square |
| Smoothing | `smooth.rs` | corners and Bezier segments, α clamped to [0.55, 1] |
| Curve optimisation | `opticurve.rs` | merges runs of segments into one curve within `optTolerance` |
| Text | `svg.rs`, `fixed.rs` | `toFixed(3)` exactly as V8 prints it, with trailing `.000` removed |

Floating-point operations follow the order the spec's outputs require. Two
examples: edge midpoints are measured from the next vertex back, and the
penalty uses the `(ex, ey)` form. Other orders round differently and change
printed digits.

## Decoding (contourist-decode)

A PNG is checked structurally first: signature, whole chunks, CRCs, chunk order,
no chunk a reader must understand and we do not, nothing after IEND. Node's zlib
then inflates the data, limited to the bytes the image needs, and the crate
undoes the filters and turns samples into RGBA by the rules Jimp's decoder
follows. A JPEG may be baseline, extended or progressive, with one, three or
four components and any sampling factors. T.81 leaves the rounding of the inverse
transform open, so its arithmetic is that of jpeg-js, the decoder inside Jimp.
Jimp also turns an image as its EXIF orientation says, and ignores EXIF data in
which any entry is unreadable; `exif.rs` does the same.

Anything else returns `None`: APNG, damaged files, and every JPEG that jpeg-js
itself cannot read. Such a file goes to Jimp unchanged, or to an error that names
it, so a reader here cannot change a result. Files above Jimp's limits (100
million pixels, 512 MB of working memory) count among them.

## The WebAssembly boundary

Arguments and results are numbers. Files, pixels and text go through buffers the
module owns: JavaScript asks for one by size, writes at the address it gets,
calls, and copies the output from the address and length the call left
(`memory.rs`, `js/wasm.js`). Nothing here needs `unsafe`.

Rust counts the usual mark for an exported function (`no_mangle`) as unsafe code,
which these crates forbid. So the functions are ordinary public ones, and
`scripts/build-wasm.sh` links twice: once exporting everything, to learn what
Rust called them, and once exporting only them. `js/wasm.js` takes the name from
the end of each exported symbol.

## Threads

The module is instantiated once per process or worker thread. There is no
shared state: each `worker_threads` worker that requires the package gets its
own WebAssembly instance, and the benchmark's 4- and 16-thread workloads run
that way.

## Posterize

The Posterizer chooses colour stops (`stops.js`), traces one layer per stop
through its inner `Potrace` at that stop's threshold, and writes each layer with
the opacity that composes to the layer's colour. The multilevel threshold search
(`multilevel.rs`) finds the same tuple potrace's exhaustive scan finds, using
dynamic programming, then confirms it with an exact-equality search, so the
first maximum is the one printed.

## Build

`npm run build:wasm` (`scripts/build-wasm.sh`) builds `contourist-wasm` for
`wasm32-unknown-unknown`, as above, and optimises with wasm-opt when present. The output, `js/wasm/`, is not committed;
CI builds it and `npm pack` ships it.
