# potrace 2.1.8: behavioural specification, overview

This directory is a black-box specification of the npm package **potrace 2.1.8**
(published 2020-07-29, licence GPL-2.0, author "mattmc", repository
`github.com/tooolbox/node-potrace`). It is written for the implementer of
**contourist**, a clean-room replacement (Rust compiled to WebAssembly behind a
JavaScript API, MIT OR Apache-2.0).

The spec author worked only from the package's public metadata and README, the
community type definitions, published papers, and the package's observed
behaviour when called from Node. The spec author did not read potrace's
implementation or test sources. `SOURCES.md` lists every source and the one
accidental exposure.

## Documents

| File | Content |
|------|---------|
| `00-overview.md` | Purpose, runtime, module format, exports, Jimp, inputs (this file) |
| `01-api.md` | Every export, class, method, option, constant, callback and error |
| `02-bitmap.md` | Luminance, alpha, threshold, auto threshold, blackOnWhite, image-edge quirk |
| `03-paths.md` | turdSize, turnPolicy, alphaMax, optCurve, optTolerance, with exact SVG |
| `04-svg.md` | Exact SVG text, number formatting, getPathTag versus getSymbol |
| `05-posterize-a.md`, `05-posterize-b.md` | The Posterizer: steps, ranges, fill colour, opacity |
| `06-edge-cases.md` | Empty, white, black, 1-pixel, huge, transparent; bad input; async order |
| `performance-claims.md` | Documented claims and measured throughput |
| `test-suite.md` | How to run potrace's own test suite against a replacement |
| `golden/` | 91 input images and `golden.jsonl` (1258 recorded cases) |
| `harness/` | The spec author's scripts that generate `golden/` and the timings |
| `SOURCES.md` | Sources, harness, clean-room statement, disclosure |

The specification uses MUST for anything a replacement needs for
byte-identical output. "Observed" marks facts measured with the harness.

## What the package does

potrace converts a raster image to an SVG document. The conversion has three
stages:

1. Decode the input with Jimp.
2. Reduce it to one luminance value (0..255) per pixel, then to a 1-bit bitmap
   by comparing with a threshold.
3. Trace the bitmap into closed outlines made of cubic Bezier curves and
   straight corners, and print them as a single SVG `<path>`.

Observed outputs match the algorithm in Peter Selinger's paper "Potrace: a
polygon-based tracing algorithm" (2003). The README credits a JavaScript port by
kilobtye. The steps the observed output matches are:

- path decomposition with a turn policy;
- despeckling (turdSize);
- optimal polygon;
- vertex adjustment;
- corner detection with alphaMax and curve smoothing;
- optional curve optimisation with a tolerance.

`03-paths.md` says how far that match goes.

A second mode, **posterize**, traces the image several times at different
thresholds and stacks the layers as semi-transparent paths of the same colour.
The result is a few-tone illustration (`05-posterize-a.md`).

## Runtime

- Observed on Node v22.23.2 (darwin arm64). package.json declares no `engines`
  field. The package uses only ordinary CommonJS and callbacks, and nothing
  observed depends on the Node version.
- Error messages quoted from V8 come from Node 22. Older engines word them
  differently: `Cannot read properties of null (reading 'width')` is
  `Cannot read property 'width' of null` on Node 14 and earlier.
- The package is **CommonJS only**: `main` is `lib/index.js`. It has no `exports`
  map, no ESM entry and no bundled `.d.ts`. `require('potrace')` returns a
  plain object. Under ESM, `import potrace from 'potrace'` gets the same object
  as default export, and named imports work through Node's CJS interop.
- Its only dependency is `jimp ^0.14.0`, which resolved to jimp 0.14.0 with
  pngjs 3.4.0 and jpeg-js 0.4.4.
- The community package `@types/potrace` 2.1.5 provides type definitions.
  `01-api.md` lists where those types disagree with observed behaviour.

## Exports

`Object.keys(require('potrace'))`, in this order:

| Key | Type | `.length` |
|-----|------|-----------|
| `trace` | function | 3 |
| `posterize` | function | 3 |
| `Potrace` | constructor | 1 |
| `Posterizer` | constructor | 1 |

The package exports nothing else. The README's examples use `potrace.Posterize`
and `setParameter`, but these do not exist (`potrace.Posterize` is
`undefined`). The real names are `Posterizer` and `setParameters`. Constants
are static properties of the two constructors (`01-api.md`).

## Jimp dependency

Every input goes through Jimp 0.14. The observed behaviour is consistent with
these public Jimp calls:

- `Jimp.read(input)` for a path, URL or Buffer;
- reading `image.bitmap.{width,height,data}`, which is RGBA, 4 bytes per pixel,
  row-major.

A Jimp instance passed in is used directly, without being copied or decoded
again. The image is never resized, colour-converted or flipped. Decoding
details (gamma, colour profiles, JPEG IDCT rounding) are Jimp's. A replacement
that wants byte-identical output on JPEG and PNG inputs MUST decode to the same
RGBA bytes as Jimp 0.14 (jpeg-js 0.4.4 for JPEG, pngjs 3.4.0 for PNG). The
golden corpus includes ten JPEGs encoded by jpeg-js, to pin this down.

## Accepted inputs

The first argument of `trace`, `posterize` and `loadImage` was observed to behave
as follows:

| Input | Result |
|-------|--------|
| Relative or absolute path to PNG, JPEG, BMP | Traced |
| Path to GIF or TIFF | Traced (Jimp 0.14 reads both) |
| `Buffer` holding PNG, JPEG or BMP bytes | Traced |
| `ArrayBuffer` of the same bytes | Traced |
| A Jimp instance | Traced, and `loadImage`'s callback runs **synchronously** |
| `http://` URL | Downloaded by Jimp, then traced |
| Missing file, empty Buffer, garbage bytes, 404 URL, `file://` URL, `data:` URI | Callback never called; asynchronous uncaught `TypeError` (`06-edge-cases.md`) |
| `Uint8Array`, number, `undefined`, plain object, bitmap-like object | Callback never called; unhandled rejection from Jimp |
| `null` | Callback never called; unhandled rejection |

The README says inputs may be "a Buffer, local path or a url string" in "PNG,
JPEG or BMP", or a Jimp instance. That matches the first six rows.

## Coordinate system and output

- SVG user units equal image pixels. x grows to the right and y grows
  **downward**: row 0 is at the top and nothing is flipped.
- Outline coordinates lie on pixel corners (integers) or on curve points
  between them.
- `width`/`height` options scale the coordinates and the root element's size
  (`04-svg.md`).
- All output is one string. Nothing is streamed, and nothing is written to disk.

## Scope notes for the implementer

- The `_`-prefixed members (`01-api.md`) are reachable but undocumented. The
  package's own test suite requires deep module paths and may call some of
  them (`test-suite.md`). Matching documented behaviour plus the golden corpus
  is the main goal. Providing those internals is a separate compatibility
  choice.
- The spec author recorded several defects as behaviour, because callers can
  observe them:
  - the image-edge wrap (`02-bitmap.md`);
  - width-1 images that never finish (`06-edge-cases.md`);
  - `spread` throwing;
  - callbacks never called on decode failure.

  Each document marks these so the lead can decide whether contourist copies
  them.
