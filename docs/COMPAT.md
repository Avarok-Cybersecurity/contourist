# Compatibility with potrace 2.1.8

This table lists every export, option, constant, method, error and recorded
defect of the npm package potrace 2.1.8, and says whether contourist behaves
the same. "Same" means the same value, the same text or the same timing, checked
by the test named in the last column or by the golden, differential and upstream
suites (docs/design/04-proof.md). Moving from potrace is a one-line change:
`require('potrace')` becomes `require('@avarok/contourist')`.

## Exports and classes

| Item | contourist | Checked by |
|------|------------|------------|
| `trace(input, [options], callback)`, length 3 | same | api-potrace "exports" |
| `posterize(input, [options], callback)`, length 3 | same | api-posterizer "posterize() hands back" |
| `Potrace` class, length 1, throws `TypeError` without `new` | same | api-potrace |
| `Posterizer` class, length 1 | same | api-posterizer "interface shape" |
| Export order `trace, posterize, Potrace, Posterizer` | same | api-potrace "exports" |
| `instance.constructor === Object` (no own `constructor`) | same | api-potrace "instances" |
| Potrace instance keys and order | same | api-potrace "instances" |
| Posterizer instance keys and order | same | api-posterizer "interface shape" |
| Histogram class (`lib/types/Histogram` in potrace) | same, at `js/histogram.js` | histogram.test, upstream suite |
| TypeScript declarations | differs: shipped (`js/index.d.ts`), with the correct callback and `scale` types | check:types |

## Constants

| Constant | Value | contourist |
|----------|-------|------------|
| `COLOR_AUTO` | `'auto'` | same |
| `COLOR_TRANSPARENT` | `'transparent'` | same |
| `THRESHOLD_AUTO` | `-1` | same |
| `TURNPOLICY_BLACK`, `_WHITE`, `_LEFT`, `_RIGHT`, `_MINORITY`, `_MAJORITY` | the policy names | same |
| `STEPS_AUTO` (Posterizer) | `-1` | same |
| `FILL_SPREAD`, `FILL_DOMINANT`, `FILL_MEDIAN`, `FILL_MEAN` | the strategy names | same |
| `RANGES_AUTO`, `RANGES_EQUAL` | `'auto'`, `'equal'` | same |
| Posterizer has 19 own property names | | same |
| `Histogram.MODE_LUMINANCE`, `MODE_R`, `MODE_G`, `MODE_B` | | same |

## Options

| Option | Default | contourist |
|--------|---------|------------|
| `turnPolicy` | `'minority'` | same, including `null` and `''` accepted and traced like `'left'` |
| `turdSize` | `2` | same, including NaN keeping every path |
| `alphaMax` | `1` | same |
| `optCurve` | `true` | same |
| `optTolerance` | `0.2` | same |
| `threshold` | `-1` | same, including `127.5`, `null` (like 0) and `undefined` (every pixel foreground) |
| `blackOnWhite` | `true` | same (truthiness) |
| `color` | `'auto'` | same |
| `background` | `'transparent'` | same |
| `width`, `height` | `null` | same, printed as given and scaling each axis |
| `steps` (Posterizer) | `-1` | same, including arrays, `2.5`, the clamp to the level count and the five-step warning |
| `fillStrategy` (Posterizer) | `'dominant'` | same |
| `rangeDistribution` (Posterizer) | `'auto'` | same, an unknown string behaving like `'equal'` |
| Unknown option keys | ignored | same |

## Methods

| Method | contourist | Checked by |
|--------|------------|------------|
| `Potrace#loadImage(input, cb)`: callback `(err)` with `this` the instance; sync for a Jimp image, later otherwise | same | api-potrace "a Jimp instance loads synchronously" |
| A second `loadImage` before the first ends: first gets `Another image was loaded instead` | same | api-potrace "a superseded load" |
| `Potrace#setParameters(params)`: merges known keys; `null`/`undefined` throw `TypeError` | same | api-potrace "validation errors" |
| `Potrace#getSVG()` | same text | golden, differential |
| `Potrace#getPathTag(fillColor, scale)`: `'auto'`, explicit `undefined`, number scale printing NaN | same | api-potrace "getSVG, getPathTag and getSymbol text" |
| `Potrace#getSymbol(id)` | same | api-potrace |
| Paths built lazily through `_bmToPathlist` and `_processPath`, kept until a tracing parameter changes | same | api-potrace "the path list is built on the first render", upstream suite |
| `Posterizer#loadImage`, `setParameters` (`null` allowed), `getSVG`, `getSymbol` | same | api-posterizer, golden |
| Posterizer has no `getPathTag` | same | api-posterizer |
| Private prototype methods of both classes, names and lengths | same | api-potrace "constants and prototype methods" |
| Histogram `getStats`, `autoThreshold`, `multilevelThresholding`, `getDominantColor`, `_thresholdingBuildLookupTable` | same | histogram.test |

## Errors

| Condition | Message | contourist |
|-----------|---------|------------|
| Bad `turnPolicy` | `Bad turnPolicy value. Allowed values are: 'black', 'white', 'left', 'right', 'minority', 'majority'` | same |
| Bad `threshold` | `Bad threshold value. Expected to be an integer in range 0..255` | same |
| `optCurve` not boolean | `'optCurve' must be Boolean` | same |
| Bad `steps` | `Bad 'steps' value` | same |
| `getPathTag` before load | `Image should be loaded first` | same |
| `getSVG`, `getSymbol` before load | `TypeError: Cannot read properties of null (reading 'width')` | same |
| Superseded load | `Another image was loaded instead` | same |
| Colour stops that collide | `Invalid range "lo...hi"` | same, including equal stops at threshold 0 (or 255 for light on dark) with automatic steps |
| Histogram from an unsupported source | `Unsupported image source` | same |
| `trace`/`posterize` without a callback | uncaught `TypeError: cb is not a function` after the load | same |
| `loadImage` without a callback | uncaught `TypeError: Cannot read properties of undefined (reading 'call')` | same |
| Decode failure | potrace: an uncaught exception, callback never called | **differs**: see "decode errors reach the callback" below |

## Recorded defects

Six behaviours of potrace 2.1.8 look like defects. contourist keeps four, so that
output stays byte-identical, and fixes the two that cannot be relied on. Each has
a test of the same name in `test/compat-defects.test.js` or the Rust tests.

| Defect | contourist | Test |
|--------|------------|------|
| The image-edge wrap: a pixel in the last column joins the first pixel of the next row | same (kept) | "kept: the image-edge wrap…", `a_pixel_on_the_right_edge_joins_the_start_of_the_next_row` |
| `fillStrategy: 'spread'` throws `Cannot read properties of null (reading 'getStats')` from every render | same (kept) | "kept: fillStrategy 'spread' throws…" |
| The Posterizer ignores `width` and `height` | same (kept) | "kept: the Posterizer ignores width and height" |
| A second image keeps the first image's paths until a tracing parameter changes (found while running the upstream suite, which depends on it) | same (kept) | "kept: a second image keeps the first image's paths…" |
| A width-1 image with a foreground pixel below the first row never returns | **differs (fixed)**: it is traced and returns | "fixed: a width-1 image…", `width_one_columns_terminate` |
| A decode failure is an uncaught exception and the callback is never called | **differs (fixed)**: the error is passed to the callback (`trace`, `posterize`, `loadImage`) | "fixed: a decode failure reaches the callback as err" |

## Inputs and decoding

| Item | contourist |
|------|------------|
| PNG and JPEG files, as a path, URL, Buffer or ArrayBuffer | same |
| BMP, GIF and TIFF files | **differs**: same once you run `npm install --save-exact jimp@0.14.0`. Without Jimp the callback gets an error that says so, with `code` `ERR_JIMP_NOT_INSTALLED`. potrace brings Jimp and the 75 packages under it; contourist has no dependencies. Tests: `test/without-jimp.test.js` |
| PNG and JPEG files that are damaged, and animated PNGs | **differs**: same with Jimp installed (most of them fail there too). Without it, the error above |
| Pixels of decoded images | same: contourist's own PNG and JPEG readers are checked against Jimp 0.14, and leave to it any file they are not sure of |
| A Jimp instance | same |
| An image from another copy or version of Jimp, or any object with a `bitmap` of `width`, `height` and RGBA `data` | **differs**: accepted, where potrace rejects what its own copy of Jimp did not make |
| `require('jimp')` in your own code | **differs**: install Jimp yourself; contourist no longer brings it |
| URL inputs (an `http(s)://` string, or `{ url, headers }`) | **differs**: fetched with Node's `fetch` instead of through Jimp and phin. The SVG is the same, and a body that is not an image fails at decoding as before; but request headers no longer follow a redirect to another origin (potrace resends them, GHSA-x565-32qp-m3vf), and a network failure's error message is fetch's. Tests: `test/url-inputs.test.js` |

## Output

| Item | contourist |
|------|------------|
| SVG documents, path data and number formatting | same, byte for byte, on all 1,258 golden cases and on every random differential case (10,000 images, seeds 1 to 10,000) |
| Engine requirement | Node.js 20 or later (potrace: any) |
