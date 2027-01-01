# contourist — design

contourist is an independent implementation of the `potrace` 2.1.8 npm interface (`trace`,
`posterize`, the `Potrace` and `Posterizer` classes, their options and constants) with the same SVG
output, written from the behavioural specification in [`docs/spec/`](spec/00-overview.md), the
published description of the tracing algorithm and the SVG standard (clean room; see `NOTICE`).

| Chapter | Content |
|---|---|
| [01-interface](design/01-interface.md) | the API being matched; the table is [COMPAT.md](COMPAT.md) |
| [02-architecture](design/02-architecture.md) | the Rust core, the WebAssembly boundary, the JS layer |
| [03-speed](design/03-speed.md) | the speed thesis and predicted numbers |
| [04-proof](design/04-proof.md) | golden corpus, upstream suite, differential and property tests, controls |
| [05-bench](design/05-bench.md) | benchmark method |

## In one paragraph

PNG and JPEG files are decoded to exactly the pixels of Jimp 0.14 (MIT), the decoder potrace uses;
Jimp itself, when installed, decodes the rest. From the file to the SVG everything runs in Rust compiled to
WebAssembly: decoding, luminance and thresholding, histogram and automatic thresholds, path decomposition,
polygon optimisation, curve fitting and SVG text, in one call per image over the RGBA buffer. The
JS layer keeps potrace's classes, options, callbacks and errors.

## Decisions on recorded defects

Behaviour that changes the SVG is matched, because the output is the contract: the right-edge
wrap, `fillStrategy: 'spread'` throwing, `posterize` ignoring `width`/`height`. Hangs and crashes
are not copied: width-1 images return a result instead of exhausting memory, and a decode failure
reaches the callback instead of escaping as an uncaught exception. Each is a row in COMPAT.md.

## Laws

SBIO (pure core over byte slices; I/O only in the JS layer), SSOT (one options table drives
defaults, validation and the TypeScript types), PCND (defaults are the interface's, held once),
files ≤ 250 lines, no `unsafe`, no test-only code in shipped code.
