# Announcing contourist 0.1.0: a drop-in replacement for potrace that traces 2.2× faster

contourist 0.1.0 is a drop-in replacement for the npm package potrace 2.1.8: it traces real photographs and drawings to SVG 2.2× faster than potrace end to end on one thread (38.9 ms against 85.4 ms per image, Apple M3 Max, Node 22.23.2) and posterizes 8.3× faster, with byte-for-byte the same SVG.

By [Thomas Braun](https://thomaspbraun.com), founder of Avarok Cybersecurity and creator of the Citadel Protocol. Published 2026-12-24.

contourist turns raster images into SVG outlines under the same `trace()` and `posterize()`
functions, `Potrace` and `Posterizer` classes, options, constants, callbacks and output as
[potrace](https://www.npmjs.com/package/potrace) 2.1.8. potrace's own 42-test suite passes
unmodified against it. The tracer is written in Rust and compiled to WebAssembly, so there is no
native build step. Install it with `npm install --save-exact @avarok/contourist@0.1.1`
([npm](https://www.npmjs.com/package/@avarok/contourist)); it needs Node.js 20 or newer and is
licensed MIT OR Apache-2.0.

## What is contourist?

contourist vectorises bitmaps: it thresholds an image, finds the outlines of its shapes and fits
smooth Bézier curves to them, and writes an SVG. Posterize does the same for several grey levels and
stacks them. That is the job potrace does for logos, scans, icons and silhouettes in Node.js, and
contourist does it with potrace's interface and potrace's output.

```js
const potrace = require('@avarok/contourist');
const fs = require('node:fs');

potrace.trace('logo.png', { threshold: 128, color: '#b43c0a' }, (err, svg) => {
  if (err) throw err;
  fs.writeFileSync('logo.svg', svg);
});

potrace.posterize('photo.jpg', { steps: 4 }, (err, svg) => { /* layered SVG */ });
```

contourist is an independent implementation of potrace 2.1.8's public interface, written from a
behavioural specification of it, Peter Selinger's published description of the tracing algorithm
and the SVG standard. It contains no code from potrace, and owes that interface and the test suite it
is checked against to potrace and its authors.

## How do I switch from potrace to contourist?

Change one `require`. Nothing else has to change:

```diff
- const potrace = require('potrace');
+ const potrace = require('@avarok/contourist');
```

In `package.json`, replace `"potrace": "^2.1.8"` with `"@avarok/contourist": "0.1.1"`. Every
export, option, constant, method and error has a row in
[the compatibility notes](https://contourist.avarok.net/docs/compat/), including the two behaviours
contourist fixes on purpose: a one-pixel-wide image returns its SVG instead of running out of
memory, and an image that cannot be decoded reaches your callback instead of being thrown as an
uncaught exception.

## How much faster is contourist than potrace?

| workload | threads | contourist 0.1.0 | potrace 2.1.8 | contourist × |
|---|---:|---:|---:|---:|
| end to end (file in, SVG out) | 1 | 38.9 ms | 85.4 ms | 2.20× |
| already-decoded image | 1 | 23.2 ms | 58.6 ms | 2.53× |
| posterize, 4 steps | 1 | 105 ms | 871 ms | 8.29× |
| end to end | 4 | 47.7 ms | 126 ms | 2.64× |
| end to end | 16 | 109 ms | 344 ms | 3.15× |

Times are milliseconds per image in one thread. With worker threads, each worker traces the images
in parallel; potrace's time per image grows faster than contourist's as workers are added. The six
inputs are four public-domain images from Wikimedia Commons (the Earth from Apollo 17, Hokusai's
Great Wave, an electron micrograph and a Gray's Anatomy plate), fetched by URL and checked by
SHA-256, and two generated images.

## Why is it faster?

potrace is pure JavaScript, working pixel by pixel in JavaScript objects. contourist keeps the
decoding and moves everything after it into WebAssembly:

- **The same pixels.** Images are decoded as potrace decodes them (Jimp 0.14); PNG goes through a
  WebAssembly decoder that is checked against Jimp's pixels on random files.
- **One call per image.** The RGBA buffer is copied into WebAssembly memory once; luminance,
  thresholds, path decomposition, polygon optimisation, curve fitting and SVG writing all happen there.
- **Flat data.** The bitmap is packed, and paths and curves live in flat arrays rather than objects.
- **One histogram for posterize.** Every layer is computed from a single histogram of the image.
- **Exact numbers.** A formatter that rounds exactly like JavaScript's `toFixed` writes the SVG.

The design is written up in [the design notes](https://contourist.avarok.net/docs/design/).

## How do we know the output is identical?

- **potrace's own tests.** potrace 2.1.8's test suite is fetched at job time and run unmodified
  against contourist in CI: 42 passing.
- **A behaviour corpus.** 1,258 recorded behaviours of potrace, covering every option and value,
  both classes, PNG and JPEG input, run as tests.
- **Differential tests.** Random images with random options are traced by both libraries and
  compared byte for byte: 10,000 images, plus 3,000 on a fresh seed range, with no difference.
- **Bit-level checks.** Scaling the output by 2^50 makes every bit of every control point visible
  in the SVG; at that scale all 8,588 outlines of 1,200 images agree with potrace bit for bit.
- **The benchmark itself.** Before anything is timed, both libraries' output must be identical on
  every input and workload, or the run stops.
- **Negative controls.** Each check was run once against deliberately broken code and shown to fail.
  The record is in [the proof chapter](https://contourist.avarok.net/docs/design/04-proof/).

## How was it measured?

Everything ran on one machine: an Apple M3 Max (16 cores, 64 GB), Darwin 27.2.0 arm64, with Node
22.23.2. `bench/run.mjs` measures contourist 0.1.0 and potrace 2.1.8 at pinned versions. Each cell is
the median of 5 fresh processes; each process warms up with one pass over the inputs on every
thread, then times one more pass. The run waits while the 1-minute load average is above 8; the
highest seen was 7.96. The raw data is one JSON line per process in
[`bench/results/2026-12-24-apple-m3-max.jsonl`](https://github.com/Avarok-Cybersecurity/contourist/blob/HEAD/bench/results/2026-12-24-apple-m3-max.jsonl).
The method is in [the benchmark chapter](https://contourist.avarok.net/docs/design/05-bench/).

## What do these numbers not prove?

- **One machine.** Every number comes from one Apple M3 Max under macOS. CI runs the tests on Linux,
  macOS and Windows with Node 20 and 22, but the speed was not measured there.
- **Decoding is unchanged.** For a large JPEG, Jimp's decoder is most of the time, and contourist
  does not shorten it; the end-to-end gain is smaller than the tracing gain.
- **No known difference is not proof of none.** The suite, the corpus and the differential tests found
  no output difference; that does not prove there are none.
- **Defects are kept.** potrace has four behaviours that look like defects, such as a pixel in the
  last column joining the next row's first pixel. contourist keeps them so the output stays identical.
- **Option strings are not escaped.** `color` and `background` go into the SVG as given, as in
  potrace; do not pass strings from untrusted users there.

## Who builds contourist?

[contourist](https://contourist.avarok.net) is an open-source project of
[Avarok Cybersecurity](https://avarok.net), written by Thomas Braun. Avarok's main product is
[Citadel Workspace](https://work.avarok.net), a post-quantum, peer-to-peer collaborative workspace
built on the Citadel Protocol. contourist owes its interface and the test suite it is checked against
to potrace and its authors.

The source, issues and changelog are on
[GitHub](https://github.com/Avarok-Cybersecurity/contourist). Release notes and benchmark updates are
posted on [X at @tbraun96](https://x.com/tbraun96).
