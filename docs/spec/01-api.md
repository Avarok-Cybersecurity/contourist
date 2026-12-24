# 01: API surface

Every fact below was observed with the harness on potrace 2.1.8 (Node 22).

## Module functions

### `trace(input, [options], callback)` — `.length` 3

- Creates a `Potrace` with `options`, loads `input` and calls
  `callback(err, svg, instance)`. On success `err` is `null`, `svg` is the full
  document (the same string as `instance.getSVG()`), and `instance` is the
  `Potrace`.
- The two-argument form `trace(input, callback)` works. `options` may also be
  `null` or `undefined`.
- Returns `undefined`. It never returns a Promise.
- Invalid options throw **synchronously** from `trace` itself, before any
  loading happens. The thrown errors are the same as `setParameters` throws,
  listed below.
- With no callback, the load still runs. When it completes, an asynchronous
  uncaught `TypeError: cb is not a function` is raised.
- A failed load (for example a decode error) never calls the callback
  (`06-edge-cases.md`).

### `posterize(input, [options], callback)` — `.length` 3

- The same contract as `trace`, with a `Posterizer`: `callback(err, svg,
  posterizer)`.
- `options` may be omitted, `null` or `undefined`.

## Class `Potrace`

- `new Potrace([options])`, `.length` 1. Calling it without `new` throws
  `TypeError` (`this.setParameters is not a function`).
- `instance instanceof Potrace` is true. The prototype has no own
  `constructor` property, so `instance.constructor === Object`.
- Own enumerable instance keys, in order:
  1. `_luminanceData` (`null` until loaded)
  2. `_pathlist`
  3. `_imageLoadingIdentifier`
  4. `_imageLoaded`
  5. `_processed`
  6. `_params`
- Static own properties (`Object.getOwnPropertyNames`):
  - `length`, `name` (`"Potrace"`), `prototype`
  - `COLOR_AUTO` = `'auto'`
  - `COLOR_TRANSPARENT` = `'transparent'`
  - `THRESHOLD_AUTO` = `-1`
  - `TURNPOLICY_BLACK` = `'black'`
  - `TURNPOLICY_WHITE` = `'white'`
  - `TURNPOLICY_LEFT` = `'left'`
  - `TURNPOLICY_RIGHT` = `'right'`
  - `TURNPOLICY_MINORITY` = `'minority'`
  - `TURNPOLICY_MAJORITY` = `'majority'`
- Prototype own methods, in definition order (name/`.length`):
  `_bmToPathlist/0`, `_processPath/0`, `_validateParameters/1`,
  `_processLoadedImage/1`, `loadImage/2`, `setParameters/1`, `getPathTag/2`,
  `getSymbol/1`, `getSVG/0`.

### Potrace options and defaults

`instance._params` straight after `new Potrace()`:

| Option | Type | Default | Validation |
|--------|------|---------|------------|
| `turnPolicy` | string | `'minority'` | Must be one of the six policies, or `null` |
| `turdSize` | number | `2` | None |
| `alphaMax` | number | `1` | None |
| `optCurve` | boolean | `true` | Must be `typeof === 'boolean'` |
| `optTolerance` | number | `0.2` | None |
| `threshold` | number | `-1` (auto) | See below |
| `blackOnWhite` | boolean | `true` | None (used for truthiness) |
| `color` | string | `'auto'` | None |
| `background` | string | `'transparent'` | None |
| `width` | number or null | `null` | None |
| `height` | number or null | `null` | None |

- Unknown keys are ignored. They are not copied into `_params`.
- `null` or `undefined` for `threshold` is accepted, but neither means auto:
  - `null` traces like threshold 0.
  - `undefined` makes every pixel foreground, in both polarities.

  `02-bitmap.md` explains why both follow from the comparison rule.

### `setParameters(params)` — `.length` 1

- Merges the known keys of `params` into the current parameters and returns
  `undefined`.
- Later calls keep earlier values that the new object does not mention.
- `setParameters(undefined)` and `setParameters(null)` throw `TypeError`
  (`Cannot read properties of undefined (reading 'hasOwnProperty')`, or
  `of null`).
- Changing a parameter after loading takes effect on the next `get*` call. An
  output can be regenerated with different parameters without loading again.

Errors thrown, all of class `Error`:

| Condition | Message (exact) |
|-----------|-----------------|
| `turnPolicy` not in the six values (and not `null`) | `Bad turnPolicy value. Allowed values are: 'black', 'white', 'left', 'right', 'minority', 'majority'` |
| `threshold` not accepted | `Bad threshold value. Expected to be an integer in range 0..255` |
| `optCurve` not boolean | `'optCurve' must be Boolean` |

Accepted thresholds:

- `-1`;
- any number in 0..255, including non-integers such as `127.5`, despite the
  message;
- `null` and `undefined`.

Rejected thresholds: `-2`, `-0.5`, `255.5`, `256`, `NaN`, `Infinity`, `"128"`,
`true`.

### `loadImage(input, callback)` — `.length` 2

- Loads the input (see `00-overview.md` for the input types). Calls
  `callback.call(instance, err)` with exactly one argument: `null` on success,
  or an `Error`.
- Returns `undefined`.
- With a Jimp instance the callback runs before `loadImage` returns. With any
  other input it runs later.
- Suppose a second `loadImage` starts before the first finishes. The first
  callback then receives `Error('Another image was loaded instead')`, and the
  instance holds the second image.
- With no callback, a successful asynchronous load raises an uncaught
  `TypeError: Cannot read properties of undefined (reading 'call')`.
- `@types/potrace` declares the callback as `(potrace, error)`. That is wrong:
  the instance is `this` and the error is the only argument.

### `getSVG()` — `.length` 0

Returns the complete document (`04-svg.md`). Called before a successful load,
it throws `TypeError: Cannot read properties of null (reading 'width')`.

### `getPathTag(fillColor, scale)` — `.length` 2

- Returns just the `<path …/>` element (`04-svg.md`).
- `fillColor`:
  - omitted or `'auto'`: the resolved `color` option;
  - any other value: printed as is (`undefined` passed explicitly prints
    `fill="undefined"`).
- `scale`:
  - an object `{x, y}` multiplies the coordinates;
  - `null` or omitted means unscaled;
  - a bare number, or an object without `y`, prints `NaN` for the missing
    factor's coordinates.
- `@types/potrace` types `scale` as `number`. A number actually yields NaN
  coordinates.
- Before load it throws `Error('Image should be loaded first')`.

### `getSymbol(id)` — `.length` 1

- Returns `<symbol viewBox="0 0 W H" id="ID"><path … fill="" …/></symbol>`.
- `id` is inserted as `String(id)` without escaping.
- Before load it throws the same `TypeError` as `getSVG`.

## Class `Posterizer`

- `new Posterizer([options])`, `.length` 1.
- Instance keys:
  1. `_potrace` (an inner `Potrace`)
  2. `_calculatedThreshold`
  3. `_params`
- Static properties: the nine `Potrace` constants (same values) plus:
  - `STEPS_AUTO` = `-1`
  - `FILL_SPREAD` = `'spread'`
  - `FILL_DOMINANT` = `'dominant'`
  - `FILL_MEDIAN` = `'median'`
  - `FILL_MEAN` = `'mean'`
  - `RANGES_AUTO` = `'auto'`
  - `RANGES_EQUAL` = `'equal'`

  That makes 19 own property names, counting `length`, `name` and `prototype`.
- Prototype own methods (name/`.length`): `_addExtraColorStop/1`,
  `_calcColorIntensity/1`, `_getImageHistogram/0`, `_getRanges/0`,
  `_getRangesAuto/0`, `_getRangesEquallyDistributed/0`, `_paramSteps/1`,
  `_paramThreshold/0`, `_pathTags/1`, `loadImage/2`, `setParameters/1`,
  `getSymbol/1`, `getSVG/0`. There is **no** `getPathTag`.

### Posterizer options and defaults

| Option | Type | Default | Validation |
|--------|------|---------|------------|
| `threshold` | number | `-1` | As for Potrace |
| `blackOnWhite` | boolean | `true` | None |
| `steps` | number or array | `-1` (auto) | See below |
| `background` | string | `'transparent'` | None |
| `fillStrategy` | string | `'dominant'` | None |
| `rangeDistribution` | string | `'auto'` | None |

- All Potrace options (`turnPolicy`, `turdSize`, `alphaMax`, `optCurve`,
  `optTolerance`, `color`, `width`, `height`) are forwarded to the inner
  Potrace and validated there. So `trace`'s errors are thrown by `posterize`
  too.
- `width` and `height` have no observed effect on Posterizer output
  (`05-posterize-b.md`).
- `Posterizer.setParameters(undefined)` and `setParameters(null)` do not throw.

Rules for `steps`:

- Numbers 1..255 are accepted, including non-integers such as `2.5`.
- `0`, `null`, `undefined` and `NaN` are accepted.
- Any array is accepted without validation.
- Rejected, with `Error("Bad 'steps' value")`: `-1` (so `STEPS_AUTO` cannot be
  passed explicitly; omit the key instead), `-0.5`, `0.5`, `255.5`, `256`,
  `Infinity`, `true`, `"3"`.

### Methods

- `loadImage(input, callback)`: the same contract as `Potrace.loadImage`.
- `getSVG()` returns the layered document. Before load it throws `TypeError:
  Cannot read properties of null (reading 'width')`.
- `getSymbol(id)`: as `Potrace.getSymbol`, with all layers inside.
- With `fillStrategy: 'spread'`, both throw `TypeError: Cannot read properties
  of null (reading 'getStats')`. Through `posterize()` this surfaces as an
  asynchronous uncaught exception, and the callback is never called.
- With `steps: 5` and automatic ranges, the package prints
  `[Warning]: Threshold computation for more than 5 levels may take a long time`
  via `console.log` (stdout).

## Callback summary

| Call | Callback signature | `this` | Sync? |
|------|--------------------|--------|-------|
| `trace` | `(err, svg, potrace)` | not specified | async, or sync for a Jimp input |
| `posterize` | `(err, svg, posterizer)` | not specified | async, or sync for a Jimp input |
| `loadImage` | `(err)` | the instance | async, or sync for a Jimp input |

## Counts

- 4 module exports.
- 2 classes.
- 9 public methods: Potrace has 5 (`loadImage`, `setParameters`, `getSVG`,
  `getPathTag`, `getSymbol`) and Posterizer has 4.
- 11 Potrace options plus 3 Posterizer-only options (`steps`, `fillStrategy`,
  `rangeDistribution`). That makes 14 distinct option names.
- 16 distinct constants.

## Disagreements in `@types/potrace` 2.1.5 (for awareness)

- `turdPolicy` is a typo for `turnPolicy`.
- `width` and `height` are missing.
- `ArrayBuffer` input is missing.
- The `loadImage` callback order is wrong.
- `getPathTag`'s `scale` is typed `number`.
