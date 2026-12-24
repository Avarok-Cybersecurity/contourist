# 05b: Posterizer: layer colour, opacity and output

`05-posterize-a.md` gives the ordered list of stops `s_0, s_1, …, s_{n-1}`.
Stop `s_0` is the widest layer: the highest stop for bow true, the lowest for
bow false. This part turns each stop into a layer.

## Layer bitmaps

Layer `i` is the image traced exactly as `Potrace` would trace it with
`threshold = s_i` (the raw double, not rounded), plus all the Potrace options
(`turdSize`, `turnPolicy`, `alphaMax`, `optCurve`, `optTolerance`,
`blackOnWhite`). Its path data is byte-identical to
`Potrace.getPathTag()` at that threshold. Layers are printed in list order, so
the widest and lightest layer comes first.

## Colour range of each layer

Each layer is given a range of luminance levels, from which its colour is
taken. Let `R = Math.round`.

| | Layer i < n-1 | Last layer (i = n-1) |
|---|---|---|
| bow true | `[R(s_{i+1}) + 1, R(s_i)]` | `[0, R(s_{n-1})]` |
| bow false | `[R(s_i), R(s_{i+1}) - 1]` | `[R(s_{n-1}), 255]` |

If a range comes out with `lo > hi`, the colour computation throws
`Error('Invalid range "lo...hi"')`, with both numbers printed as integers.
This happens when two stops round to the same integer. Examples:

- equal ranges with T = 2 and 4 steps (`Invalid range "3...2"`);
- the array `[100, 100.4]`.

Through `posterize()` this error is an asynchronous uncaught exception, and
the callback is never called. Via `getSVG()` it is thrown synchronously.

## Colour statistic (`fillStrategy`)

`h` is the luminance histogram and `[a, b]` is the layer's range.

- **`'mean'`**: `sum(v*h[v]) / sum(h[v])` over `a..b`, as a raw double (not
  rounded). A range with no pixels leads to intensity 0, and the layer is
  omitted.
- **`'median'`**:
  1. Sort the levels `a..b` by count ascending; levels with equal counts stay
     in ascending level order.
  2. Accumulate their counts.
  3. Return the first level at which the cumulative count reaches at least
     `floor(N/2)`, where `N` is the range's total.

  This can return a level whose count is zero.
- **`'dominant'`** (default):
  1. Let `t = min(5, b - a)`.
  2. For each candidate `c` in `a..b`, sum `h` over the window
     `[c - floor(t/2), c + max(t-1, 0)]`. The window may reach outside
     `[a, b]`, and counts there are included.
  3. If the window reaches below 0 or above 255, its sum is `NaN`, and that
     candidate can never win.
  4. Choose the candidate with the largest sum. Break ties by the larger own
     count `h[c]`, then by the earliest candidate.
  5. If the best sum is 0, the result is "no colour" (-1).
- **`'spread'`**: always throws
  `TypeError: Cannot read properties of null (reading 'getStats')` from
  `getSVG`/`getSymbol` (see `01-api.md`). The README's description of `spread`
  cannot be observed.
- **Unrecognised string** (for example `'foo'`):
  - layer 0 always gets intensity 0, so it is omitted;
  - every later layer's raw colour is its range's lower bound `a`, before the
    clamp below.

## Clamp for layers after the first

For `i >= 1`, with every strategy (including an unrecognised one):

1. Work in a mirrored space, `m(x) = bow ? 255 - x : x`. In that space the
   stop's own end of the range is the low end: `ma = bow ? 255 - b : a` and
   `mb = bow ? 255 - a : b`.
2. Let `lim = ma + (mb - ma) * 0.1`.
3. If `m(colour) < lim`, replace the colour with `R(lim)` mapped back:
   `bow ? 255 - R(lim) : R(lim)`.

Put another way, a layer's colour may not sit within the 10% of its range
nearest its own stop. The rule was fitted on the three strategies across 2160
cases, with 100% agreement.

## Intensity and omission

```
intensity = bow ? (255 - colour) / 255 : colour / 255
```

A layer is **omitted** if any of these holds:

- its colour range is empty of pixels: no colour, so intensity 0;
- its intensity is 0, meaning colour 255 with bow true or colour 0 with bow
  false;
- its path data is empty.

## Opacity

Opacities are chosen so that the stacked layers reach each layer's intensity.
The fitted rule matched 60 of 60 cases:

```
D = 0
for each printed layer, in order:
    alpha = (intensity - D) / (1 - D)
    print alpha.toFixed(3) as fill-opacity
    D = 1 - (1 - D) * (1 - Number(alpha.toFixed(3)))
```

The update of `D` uses the **rounded** printed opacity, so rounding errors
carry forward. Every layer is filled with the resolved `color`: `black`, or
`white` when bow is false, unless `color` is set.

## Exact outputs (12x4 image of `05-posterize-a.md`)

Default options. The stops are `[200, 120, 40, 1]`. The layer for stop 1 is
empty, so it is omitted.

```
<svg xmlns="http://www.w3.org/2000/svg" width="12" height="4" viewBox="0 0 12 4" version="1.1">
	<path fill-opacity="0.216" d="M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2 M 5 2 C 5 2.550, 5.450 3, 6 3 C 6.550 3, 7 2.550, 7 2 C 7 1.450, 6.550 1, 6 1 C 5.450 1, 5 1.450, 5 2 M 9 2 C 9 2.550, 9.450 3, 10 3 C 10.550 3, 11 2.550, 11 2 C 11 1.450, 10.550 1, 10 1 C 9.450 1, 9 1.450, 9 2" stroke="none" fill="black" fill-rule="evenodd"/>
	<path fill-opacity="0.440" d="M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2 M 5 2 C 5 2.550, 5.450 3, 6 3 C 6.550 3, 7 2.550, 7 2 C 7 1.450, 6.550 1, 6 1 C 5.450 1, 5 1.450, 5 2" stroke="none" fill="black" fill-rule="evenodd"/>
	<path fill-opacity="0.678" d="M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2" stroke="none" fill="black" fill-rule="evenodd"/>
</svg>
```

Worked through:

1. Layer 0 has range [121, 200]. The dominant colour is 200, so intensity
   55/255 = 0.2157 and alpha is 0.216.
2. Layer 1 has range [41, 120], and the dominant colour is 120. In mirrored
   space that is 135, below lim = 135 + 79·0.1 = 142.9. The clamp gives 143,
   so the colour is 112 and the intensity 0.5608. Alpha is
   (0.5608 − 0.2157)/(1 − 0.2157) = 0.440.
3. Layer 2 has range [2, 40]. The colour 40 is clamped to 36, so the intensity
   is 0.8588. Then D = 0.56096 and alpha is 0.678.

With `{steps:3, threshold:220, rangeDistribution:'equal'}` the stops are
`[220, 146.67, 73.33]`. The same three paths print, with opacities `0.216`,
`0.400` and `0.667`. Layer 1's colour 120 is not clamped, because it is outside
the 10% band of [74, 147]. `fillStrategy:'mean'` gives the same text here,
because each range holds one level. `steps:[100,180], threshold:250` also gives
opacities `0.216`, `0.400`, `0.667`. Adding `background:'#ffffff'` inserts
`\t<rect x="0" y="0" width="100%" height="100%" fill="#ffffff" />` after the
`svg` line.

`getSymbol('s')` with `{steps:2, threshold:220, rangeDistribution:'equal'}`:

```
<symbol viewBox="0 0 12 4" id="s"><path fill-opacity="0.529" d="M 1 2 … M 9 2 C 9 2.550, 9.450 3, 10 3 C 10.550 3, 11 2.550, 11 2 C 11 1.450, 10.550 1, 10 1 C 9.450 1, 9 1.450, 9 2" stroke="none" fill="" fill-rule="evenodd"/><path fill-opacity="0.667" d="M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2" stroke="none" fill="" fill-rule="evenodd"/></symbol>
```

The `…` above stands for the same text as the default output's first layer;
the full string is in the golden corpus under `Posterizer.getSymbol`. The
two-step equal stops here are `[220, 110]`.

- Layer 0's range [111, 220] holds levels 120 and 200, with equal counts. The
  dominant rule's tie goes to the earlier candidate, 120, giving intensity
  135/255 and opacity `0.529`.
- Layer 1's range [0, 110] gives colour 40 (no clamp), intensity 215/255 and
  opacity `0.667`.

## Options that do not affect the Posterizer

- `width` and `height` are ignored. The output always has the image size and
  unscaled coordinates.
- `color` sets every layer's fill. `background` adds the `rect`.
  `getSymbol` uses neither.

## Defaults end to end

With no options, `posterize()` does the following:

1. Finds T with `multi(2)` and takes the upper value.
2. Takes 4 steps.
3. Finds 4 automatic stops over the whole range.
4. Uses dominant colours with the clamp.
5. Stacks the layers lightest first.
6. Fills them `black` with transparent background.

On a 256x256 photograph-like image this took about 650 ms
(`performance-claims.md`).
