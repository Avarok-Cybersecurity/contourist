# 01: Interface

contourist is a drop-in replacement for the npm package potrace 2.1.8. Its
public interface is potrace's, unchanged: the same four exports, the same two
classes with the same keys, constants, defaults and messages, the same callback
order and timing, and the same SVG text. The intended differences are listed in
docs/COMPAT.md: two defect fixes, and Jimp being optional. This document says where each part of
that interface is defined in the code, so that there is one place to change it.

## The one-line migration

```js
const potrace = require('@avarok/contourist'); // was require('potrace')
```

The package is CommonJS, like potrace, and has no dependencies. It decodes PNG
and JPEG files to the pixels of Jimp 0.14, which potrace uses, and calls Jimp,
when the user has installed it, for any other. Requires Node.js 20 or later.

## Single sources

| What | Defined in | Derived from it |
|------|------------|-----------------|
| Option names, defaults, TypeScript types, descriptions | `js/options.js` (`POTRACE_OPTIONS`, `POSTERIZER_OPTIONS`) | `_params` defaults, `setParameters`, `js/index.d.ts` (by `scripts/gen-types.mjs`) |
| Options that only change the printed fill | `js/options.js` (`FILL_ONLY_OPTIONS`) | when the traced paths are kept |
| Constants (`THRESHOLD_AUTO`, `TURNPOLICY_*`, `FILL_*`, …) | `js/options.js` | class statics, declarations |
| Error messages | `js/options.js` (`ERRORS`) | every throw |
| Turn-policy names and their order | `js/options.js` (`TURN_POLICIES`) | the policy code passed to the engine |

`npm run check:types` regenerates the declarations in memory and fails if the
committed `js/index.d.ts` differs, then compiles `test/types-usage.ts` against
them with `--strict`.

## Modules

| Module | Role |
|--------|------|
| `js/index.js` | the four exports |
| `js/potrace.js` | the `Potrace` class: parameters, loading, lazy path building, output |
| `js/posterizer.js` | the `Posterizer` class: steps, colour stops, layers |
| `js/stops.js` | the Posterizer's pure rules: stops, colour ranges, colour, intensity |
| `js/histogram.js` | the histogram class potrace keeps at `lib/types/Histogram` |
| `js/bitmap.js` | the luminance bitmap kept as `_luminanceData` |
| `js/svg.js` | SVG element and document text |
| `js/load.js` | input to RGBA: decoded image, Buffer, path or URL |
| `js/jimp.js` | Jimp, if the user has installed it, or the error that names it |
| `js/engine.js` | potrace's options as numbers; inflates PNG data |
| `js/wasm.js` | the only module that calls WebAssembly |

## Behaviour worth knowing

- Tracing runs in WebAssembly on every render, but potrace's lazy-processing
  contract is kept: `_bmToPathlist` and `_processPath` run on the first render
  after a load or a change of a tracing parameter, and the image traced then is
  the one rendered until a tracing parameter changes (a kept defect).
- An image that is already decoded, such as a Jimp instance, loads synchronously; every other input completes later.
- A decode failure reaches the callback as `err` (potrace throws it uncaught).
- A width-1 image is traced (potrace never returns for most of them).

## Rust API

`contourist-core` exposes `path_data(levels, w, h, &TraceParams, Polarity, sx,
sy) -> Result<String, UnclosedPath>`: the `d` attribute of one traced layer,
from 8-bit luminance. It also exposes the histogram, automatic threshold and
multilevel search the JavaScript layer calls. `contourist-decode` exposes
`jpeg::decode(bytes) -> Option<Rgba>`, and for PNG `png::compressed` and
`png::pixels`, between which the caller inflates the data. Neither crate
performs I/O.
