# 06: Edge cases, failures and asynchronous behaviour

All of this was observed on potrace 2.1.8 under Node 22. V8 error wording
differs on old Node versions (`00-overview.md`).

## Degenerate images

| Image | `trace` (defaults) | `posterize` (defaults) |
|-------|--------------------|------------------------|
| 0x0 Jimp instance | `width="0" height="0" viewBox="0 0 0 0"`, `d=""` | `<svg … width="0" …>\n</svg>` |
| 1x1 black | `d=""`: area 1 is at most turdSize 2 | `<svg …>\n</svg>` (no layers) |
| 1x1 black, turdSize 0 | the 1-pixel circle (`03-paths.md`) | |
| 1x1 white | `d=""` | no layers |
| all white (`white_8`) | `d=""` | no layers |
| all black 3x3 | the wrapped outline (see below) | no layers |
| fully transparent 3x3 | `d=""`: transparent counts as white | |
| fully transparent 3x3, blackOnWhite false | two odd wrapped subpaths (below) | |

Notes:

- An empty trace still prints the `path` element, with `d=""`. An empty
  posterize prints no `path` at all (`04-svg.md`).
- **All-black and all-white-with-inversion images.** Every pixel is foreground,
  so the image-edge wrap of `02-bitmap.md` applies at every row end. The
  output is not a rectangle.
  - `black_2x2` gives one curved blob that extends to x = 2.5.
  - A fully transparent 3x3 with `blackOnWhite: false` gives
    `M 0 1.573 C 0 2.505, 0.680 3.015, 1.667 2.823 C 4.176 2.337, 4.520 0, 2.083 0 C 0.855 0, 0 0.646, 0 1.573 M -0 2 C -0 2.733, 0.300 3.033, 0.667 2.667 C 1.033 2.300, 1.033 1.700, 0.667 1.333 C 0.300 0.967, -0 1.267, -0 2`.

  The corpus pins these down (`black_2x2`, `black_3x2`, `black_5x5`,
  `black_16`, `edge_frame`).
- Posterizing a uniform black image gives no layers with default options.

## Width-1 images never finish

A **1-pixel-wide** image with a foreground pixel in any row below the first
never returns. The process grows until V8 aborts with
`FATAL ERROR: … JavaScript heap out of memory`, about 0.3 s at a 200 MB heap
limit. Observed with turdSize 0:

| Column (top to bottom) | Result |
|------------------------|--------|
| `#` | traced |
| `#`, `.` | traced (same as the 1x1 dot) |
| `.`, `#` | never finishes |
| `#`, `#` | never finishes |
| `.`, `#`, `.` | never finishes |
| `#`, `#`, `#` | never finishes |

Two-pixel-wide images (`#.` over `#.`, `.#` over `.#`) trace normally. A
plausible reading is that the linear-index wrap makes `(1, y)` alias `(0, y+1)`,
and the path never closes. The cause cannot be confirmed without the source.
This is a defect, and the golden corpus does not include such a case (it
crashed the harness). A replacement should terminate. The lead decides whether
contourist returns an error, or a well-formed result that differs from potrace
here.

## Transparent PNGs

- Alpha composites over white before thresholding: `L = 255 - (255 - Y)·A/255`
  (`02-bitmap.md`).
- A transparent background therefore reads as white, and a semi-transparent
  black of alpha 128 reads as L = 127. The output carries no alpha
  information. The background stays transparent unless `background` is set.
- Corpus cases: `alpha_disc`, `alpha_grad`, `alpha_red_grad`,
  `alpha_semi_shapes`, `alpha_white_on_clear` (both classes, several
  thresholds).

## Very large images

There is no size limit or check. On an Apple M3 Max with Node 22, tracing a
checkerboard of 32-pixel blocks (excluding decode) gave:

| Size | Trace time | SVG size | Process RSS |
|------|------------|----------|-------------|
| 4000x4000 | 1.36 s | 654 KB | 434 MB |
| 8000x8000 | 8.2 s | 2.68 MB | 1.49 GB |

Memory grows roughly with pixel count, and SVG size with outline length. The
histogram switches its count array from `Uint8Array` to `Uint16Array` for
larger images (`02-bitmap.md`). The spec author saw no overflow at these sizes.

## Invalid options

- `turnPolicy`, `threshold` and `optCurve` (and for the Posterizer, `steps`)
  are validated. The messages are in `01-api.md`.
  - The constructors, `setParameters`, `trace` and `posterize` all throw these
    **synchronously**.
  - `trace(input, {turnPolicy:'x'}, cb)` throws before the input is touched,
    and never calls `cb`.
- Every other option is unvalidated, and odd values flow through:
  - `turdSize: -1` keeps all paths;
  - `alphaMax: 2` gives all curves;
  - `optTolerance: 3` merges aggressively;
  - `width: -10` gives negative coordinates;
  - colour strings are inserted verbatim;
  - unknown `fillStrategy` or `rangeDistribution` values behave as in
    `05-posterize-b.md`.
- `fillStrategy: 'spread'` passes validation, but every render throws
  `TypeError: Cannot read properties of null (reading 'getStats')`.
- Misspelled keys (for example `turdPolicy`, the spelling in
  `@types/potrace`) are silently ignored.

## Methods before an image is loaded

| Call | Result |
|------|--------|
| `Potrace#getSVG()` | throws `TypeError: Cannot read properties of null (reading 'width')` |
| `Potrace#getSymbol(id)` | throws the same `TypeError` |
| `Potrace#getPathTag()` | throws `Error: Image should be loaded first` |
| `Posterizer#getSVG()` / `getSymbol()` | throw the same `TypeError` as Potrace |
| `setParameters(...)` | works; it applies to the next render |

## Load failures (callback never called)

| Input | What happens |
|-------|--------------|
| Path that does not exist | asynchronous uncaught `TypeError: Cannot read properties of undefined (reading 'bitmap')` |
| Empty Buffer, garbage bytes | the same |
| HTTP 404 URL, `file://` URL, `data:` URI | the same |
| Number, `undefined`, plain object, `Uint8Array`, bitmap-like object | unhandled promise rejection: `No matching constructor overloading was found. Please see the docs for how to call the Jimp constructor.` |
| `null` | unhandled promise rejection: `Cannot read properties of null (reading 'url')` |

- In each case the user's callback is **never** called.
- The uncaught `TypeError` terminates a default Node process, unless the
  process has an `uncaughtException` handler.
- The unhandled rejection terminates the process too, under Node 15+ defaults.
- In potrace, a decode error cannot be caught with the callback. This is a
  defect. The lead decides whether contourist reports decode errors through
  the callback's `err`, as the documented signature implies.

## Asynchronous behaviour

- With a Jimp instance as input, `loadImage`, `trace` and `posterize` call
  their callback **synchronously**, before returning.
- With any other input, the callback runs later, after Jimp's promise settles.
- Results are not cached between calls. Each `getSVG()` re-renders, and a
  Posterizer re-traces every layer on every call. Changing parameters on a
  loaded instance and calling `getSVG()` again is valid and uses the new
  parameters.
- **Superseded loads.** If `loadImage` is called again before an earlier
  asynchronous load finishes:
  - the earlier callback receives `Error('Another image was loaded instead')`;
  - the later one succeeds;
  - the instance holds the later image.

  It is the only error the spec author saw the package pass to a callback.
- Missing callbacks fail when the load completes (`01-api.md`):
  - `trace`/`posterize`: `TypeError: cb is not a function`;
  - `loadImage`: `TypeError: Cannot read properties of undefined (reading 'call')`.
- Nothing returns a Promise, and `util.promisify(potrace.trace)` resolves to the
  SVG string only.
- With 5 automatic steps, the Posterizer logs a warning line to stdout with
  `console.log`.
