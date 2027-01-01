<div align="center">

<picture>
<source media="(prefers-color-scheme: dark)" srcset="assets/mark-ondark.svg"> <img src="assets/mark.svg"
alt="contourist" height="72">
</picture>

# contourist

**A drop-in replacement for potrace 2.1: bitmap to SVG tracing for Node.js, with a Rust core in WebAssembly.**

The same `trace()` and `posterize()` functions, `Potrace` and `Posterizer` classes, options, constants, callbacks and
SVG output as potrace 2.1.8, byte for byte. potrace's own test suite passes unmodified against contourist.
MIT OR Apache-2.0.

[![npm](https://img.shields.io/npm/v/@avarok/contourist?style=flat-square&color=806000)](https://www.npmjs.com/package/@avarok/contourist)
[![CI](https://img.shields.io/github/actions/workflow/status/Avarok-Cybersecurity/contourist/ci.yml?branch=main&label=CI&style=flat-square)](https://github.com/Avarok-Cybersecurity/contourist/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue?style=flat-square)](#license)
[![node](https://img.shields.io/badge/node->=20-339933?style=flat-square)](#compatibility)
[![drop-in](https://img.shields.io/badge/potrace%202.1.8-suite%20passing-806000?style=flat-square)](docs/COMPAT.md)
[![speed](https://img.shields.io/badge/2.4%C3%97%20faster%20than-potrace-806000?style=flat-square)](#benchmarks)

[Quick start](#quick-start) · [Migrating from potrace](#migrating-from-potrace) · [Benchmarks](#benchmarks) ·
[Limits](#what-this-does-not-prove) · [FAQ](#questions-people-ask) · Website: [contourist.avarok.net](https://contourist.avarok.net)

</div>

---

**Status.** Version 0.2.1.

**What it is.** contourist turns a raster image (PNG, JPEG, an already-decoded Jimp image, or with Jimp installed
BMP, GIF and TIFF) into an
SVG of smooth outlines, either a single traced shape or a stack of posterized grey levels. It is a drop-in
replacement for [potrace](https://www.npmjs.com/package/potrace) 2.1.8 on npm: the same functions, the same classes
and every option, constant, method, callback and error, and byte-for-byte the same SVG.

**Why it exists.** potrace is the usual way to vectorise logos, scans, icons and silhouettes in Node.js, and it is
pure JavaScript: thresholding, path walking, curve fitting and SVG writing happen pixel by pixel in JavaScript
objects, and it installs 76 other packages. contourist does the same work in Rust compiled to WebAssembly, from reading
the PNG or JPEG file to writing the SVG, and [installs nothing else](docs/DEPENDENCIES.md).

**How fast.** On a GitHub runner (AMD EPYC 9V74), tracing six photographs and drawings end to end (file bytes in, SVG
out) is **2.4× faster than potrace 2.1.8** on one thread (56.4 ms against 137 ms per image), 2.2× when the image is already
decoded, and **6.7× faster at posterizing** (166 ms against 1,122 ms). With 4 worker threads it is 3.4× faster. That runner
gave the lowest figures of the three measured. The output is checked identical before anything is timed. Every number is in the table below and in the raw JSON lines.

## Quick start

```sh
npm install --save-exact @avarok/contourist@0.2.1
```

```js
const potrace = require('@avarok/contourist');
const fs = require('node:fs');

potrace.trace('logo.png', { threshold: 128, color: '#806000' }, (err, svg) => {
  if (err) throw err;
  fs.writeFileSync('logo.svg', svg);
});

const trace = new potrace.Potrace({ turdSize: 4, optTolerance: 0.4 });
trace.loadImage('scan.jpg', (err) => {
  if (err) throw err;
  console.log(trace.getPathTag());   // just the <path> element
});

potrace.posterize('photo.jpg', { steps: 4 }, (err, svg) => { /* layered SVG */ });
```

TypeScript declarations ship with the package.

## Migrating from potrace

Change the `require`:

```diff
- const potrace = require('potrace');
+ const potrace = require('@avarok/contourist');
```

In `package.json`, replace `"potrace": "^2.1.8"` with `"@avarok/contourist": "0.2.1"`.
The pin is exact, so no later version reaches you before you choose it.

**Do you trace BMP, GIF or TIFF files?** Then also run `npm install --save-exact jimp@0.14.0`. potrace brings Jimp and the
75 packages under it; contourist reads PNG and JPEG itself and uses Jimp, if you have installed it, for everything else.
Without it, such a file gives your callback an error that says so (`err.code` is `ERR_JIMP_NOT_INSTALLED`). The same
goes for damaged PNG and JPEG files. If your own code calls `require('jimp')`, add Jimp for that too: it may have been
there only because potrace brought it.

Item-by-item status,
including the two behaviours contourist fixes on purpose (a one-pixel-wide image no longer hangs, and a decode
error reaches your callback instead of being thrown uncaught): [docs/COMPAT.md](docs/COMPAT.md).

## Benchmarks

`bench/run.mjs` times contourist and potrace 2.1.8 in fresh processes, after checking that both produce identical
SVG for every input and workload. The photographs and drawings are public-domain images from Wikimedia Commons,
fetched by URL and checked by SHA-256 ([bench/inputs.json](bench/inputs.json)). Method:
[docs/design/05-bench.md](docs/design/05-bench.md).

<!-- bench:start (generated by scripts/bench-charts.mjs; do not edit) -->
Machine: AMD EPYC 9V74 80-Core Processor, 4 cores, 16 GB, Linux 7.0.0-1024-azure x64, Node 22.24.0. Each cell is the median of 5 fresh processes; each process warms up with one pass over the 6 inputs on every thread, then times one more pass. Highest 1-minute load during the run: 3.05. Images/s counts the images finished by all threads together; ms/image is wall time per image in one thread. A ratio is contourist's images/s divided by the other library's (above 1× means contourist is faster). Both libraries printed identical SVG for every input before anything was timed. Raw data: [`bench/results/2027-01-01-github-linux-x64.jsonl`](bench/results/2027-01-01-github-linux-x64.jsonl), [`bench/results/2027-01-01-github-linux-arm64.jsonl`](bench/results/2027-01-01-github-linux-arm64.jsonl), [`bench/results/2027-01-01-github-macos-arm64.jsonl`](bench/results/2027-01-01-github-macos-arm64.jsonl).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bench-single-dark.svg">
  <img src="assets/bench-single.svg" alt="one-thread workloads: images per second, as in the table below" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/bench-threads-dark.svg">
  <img src="assets/bench-threads.svg" alt="end to end at 1, 2, 4 threads: images per second, as in the table below" width="100%">
</picture>

| workload | threads | contourist 0.2.0 images/s | ms/image | potrace 2.1.8 images/s | ms/image | contourist × |
|---|---:|---:|---:|---:|---:|---:|
| end to end | 1 | 17.7/s | 56.4 ms | 7.32/s | 137 ms | 2.42× |
| decoded input | 1 | 23.5/s | 42.6 ms | 10.7/s | 93.6 ms | 2.20× |
| posterize, 4 steps | 1 | 6.01/s | 166 ms | 0.89/s | 1122 ms | 6.75× |
| end to end | 2 | 34.9/s | 57.4 ms | 12.4/s | 161 ms | 2.81× |
| end to end | 4 | 43.5/s | 91.9 ms | 12.8/s | 312 ms | 3.39× |

The same on each GitHub runner, against potrace 2.1.8 and against contourist 0.1.1:

| workload | threads | Linux x86-64, AMD EPYC 9V74: × potrace 2.1.8 | Linux x86-64, AMD EPYC 9V74: × 0.1.1 | Linux arm64: × potrace 2.1.8 | Linux arm64: × 0.1.1 | macOS arm64, Apple M1: × potrace 2.1.8 | macOS arm64, Apple M1: × 0.1.1 |
|---|---:|---:|---:|---:|---:|---:|---:|
| end to end | 1 | 2.42× | 1.23× | 2.58× | 1.33× | 3.11× | 1.41× |
| decoded input | 1 | 2.20× | 0.99× | 2.32× | 1.00× | 2.93× | 1.06× |
| posterize, 4 steps | 1 | 6.75× | 1.07× | 8.59× | 1.10× | 11.51× | 1.15× |
| end to end | 2 | 2.81× | 1.28× | 2.96× | 1.37× | 3.09× | 1.31× |
| end to end | 4 | 3.39× | 1.30× | 4.04× | 1.41× | 3.92× | 1.26× |
<!-- bench:end -->

### How it compares

| library | version measured | API | licence | how it traces | [dependencies](docs/DEPENDENCIES.md), all levels |
|---|---|---|---|---|---:|
| **contourist** | 0.2.0 | potrace 2.1 | MIT OR Apache-2.0 | Rust in WebAssembly, one call per image; same pixels as potrace | 0 |
| potrace (npm) | 2.1.8 | potrace | GPL-2.0 | pure JavaScript, per-pixel objects | 76 |

Other tracers, such as `imagetracerjs` and VTracer, trace colour images with different algorithms and output; they
are not drop-in replacements and were not measured.

## What this does not prove

- The speed was measured on three GitHub runners (two Linux, one macOS) with Node 22 and at most 4 threads. They are
  virtual machines that share their host. Windows, Node 20 and larger machines were not measured.
- The trace step alone is no faster than in 0.1.1; the gain of 0.2.0 comes from reading PNG and JPEG files.
- The PNG and JPEG readers are compared with Jimp on thousands of random files of every kind, whole and damaged. A
  camera or program may still write something that none of them has; such a file goes to Jimp or gives an error.
- Output equality is checked by potrace's own suite (42 tests), 1,258 recorded behaviours and differential tests on
  random images (10,000 in CI and locally, plus 3,000 more on a fresh seed range). No difference is known; that does
  not prove there are none.
- potrace keeps four behaviours that look like defects, such as a pixel in the last column joining the next row's
  first pixel. contourist keeps them so the output stays identical; they are listed in
  [docs/COMPAT.md](docs/COMPAT.md#recorded-defects).

## Compatibility

Node.js 20 or newer, on any platform: the package is JavaScript plus one WebAssembly module, with no native build
step and no dependency. Jimp 0.14 is optional. Every public name, option, constant and error is listed in
[docs/COMPAT.md](docs/COMPAT.md).

## How it works

PNG and JPEG files are decoded in WebAssembly (Node's own zlib inflates PNG data) to exactly the pixels of Jimp 0.14, the
decoder potrace uses; any other file goes to Jimp if it is installed. The Rust core computes
luminance and the threshold (including potrace's automatic threshold), packs the bitmap, decomposes it into paths,
optimises each polygon, fits and merges Bézier curves, and writes the SVG text with a number formatter that rounds
exactly like JavaScript's `toFixed`. Posterize computes every layer from one histogram. The JavaScript layer keeps
potrace's classes, option checks, callbacks and errors. Design notes: [docs/DESIGN.md](docs/DESIGN.md).

## Questions people ask

**Is contourist faster than potrace?** Yes: 2.4× end to end and 6.7× at posterizing on one thread, and 3.4× with 4
worker threads, on a GitHub runner (AMD EPYC 9V74), with identical output; see [Benchmarks](#benchmarks).

**Is contourist a drop-in replacement for potrace?** Yes. `require('@avarok/contourist')` gives the same functions,
classes, options and SVG as potrace 2.1.8, and potrace's own test suite (42 tests) passes unmodified against it. The
differences are listed in [docs/COMPAT.md](docs/COMPAT.md).

**How do I migrate from potrace?** Change one `require` (see [Migrating](#migrating-from-potrace)).

**Can I use it in a commercial or closed-source project?** Yes. contourist is MIT OR Apache-2.0, at your option.
potrace is GPL-2.0; contourist is an independent implementation and contains none of its code ([NOTICE](NOTICE)).

**Is it safe on untrusted images?** The Rust core forbids `unsafe` code and is fuzzed by property tests; WebAssembly
memory is bounds-checked. The `color` and `background` options are written into the SVG as given, as in potrace,
so do not pass them strings from untrusted users ([SECURITY.md](SECURITY.md)).

**Does it run in the browser?** The published package targets Node.js. The core has no Node dependency, so a browser
build is possible; it is not shipped yet.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) (private advisories).

## License

Licensed under either of [Apache License, Version 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT) at your option.
Unless you explicitly state otherwise, any contribution intentionally submitted for inclusion in contourist by you, as
defined in the Apache-2.0 license, shall be dual licensed as above, without any additional terms or conditions. See
[NOTICE](NOTICE) for how it was written and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for third-party parts.

---
<!-- more-software:begin -->Enjoy superior, free, open-source, non-GPL licensed software? Consider following Thomas Braun
([GitHub](https://github.com/tbraun96) ◆ [thomaspbraun.com](https://thomaspbraun.com) ◆ [LinkedIn](https://linkedin.com/in/tpbraun) ◆ [Medium Blog](https://blog.thomaspbraun.com/)).
Here's a list of more software: [leafmark](https://leafmark.avarok.net) (PDF to Markdown) ◆ [scribal](https://scribal.avarok.net) (HTML to Markdown) ◆ [perennial](https://perennial.avarok.net) (persistent collections) ◆ [tinto](https://tinto.avarok.net) (terminal colours) ◆ [heic-rs](https://heic-rs.avarok.net) (HEIC codec) ◆ [heapdex](https://heapdex.avarok.net) (indexed priority queue) ◆ [glance](https://glance.avarok.net/) (accessibility checker) ◆ [swath](https://swath.avarok.net) (image processing) ◆ [figtrim](https://figtrim.avarok.net) (short float formatting) ◆ [hueline](https://hueline.avarok.net) (ANSI to HTML) ◆ [spanwise](https://spanwise.avarok.net) (intervals for Python) ◆ [vtgrid](https://vtgrid.avarok.net) (terminal screen for Python) ◆ [geocrumb](https://geocrumb.avarok.net) (geohashes for Python) ◆ [flintstack](https://flintstack.avarok.net) (flame graphs) ◆ [atlas](https://atlasinference.io) (LLM inference engine) ◆ [dgx-vllm](https://github.com/Avarok-Cybersecurity/dgx-vllm) (vLLM for DGX) ◆ [Citadel Workspace](https://work.avarok.net) (post-quantum workspace) ◆ [Citadel Protocol SDK](https://avarok.net) (post-quantum encryption SDK) ◆ [vortex](https://vortex.avarok.net) (worker pool) ◆ [zstd-rs](https://zstd-rs.avarok.net) (Zstandard codec) ◆ [rsadb](https://rsadb.avarok.net) (Android Debug Bridge client) ◆ [lattice-db](https://avarok-cybersecurity.github.io/lattice-db/) (graph and vector database) ◆ [rillz](https://github.com/Avarok-Cybersecurity/rillz) (small-frame lossless codec) ◆ [geoharness](https://geo.avarok.net) (site build and deploy) ◆ [ccox](https://github.com/Avarok-Cybersecurity/ccox) (code compliance checks) ◆ [atsgate](https://ats.express) (resume scorer)<!-- more-software:end -->
