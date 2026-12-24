# 02: From pixels to a bitmap

All rules here were fitted to observed output and then checked exhaustively
or on large random samples. The counts are given with each rule.

## Luminance

Jimp decodes the image to RGBA bytes (`R, G, B, A`, each 0..255). potrace turns
each pixel into one integer luminance `L` in 0..255:

```
Y = 0.2126*R + 0.7153*G + 0.0721*B          (IEEE double, summed left to right)
L = Math.round(255 - (255 - Y) * A / 255)   (round half up, as JavaScript Math.round)
```

- The green weight is **0.7153**, not the Rec. 709 value 0.7152. The three
  weights sum to exactly 1.
- `Y` is **not** rounded before alpha is applied.
- Alpha composites the pixel over **white**: a fully transparent pixel has
  L = 255, whatever its colour.
- The spec author checked this formula against the package for all 16,777,216
  opaque RGB triples, plus 8.4 million random RGBA samples, and found 0
  mismatches. Algebraically equal rearrangements gave the same results on these
  samples. The order above is the one the spec author recommends.
- The luminance buffer is exposed as `instance._luminanceData`, with keys
  `_histogram`, `width`, `height`, `size`, `arrayBuffer` and `data`. `data` is a
  `Uint8Array` of `w*h` luminance values, row-major.

Pixel experiments (one pixel each, read back from `_luminanceData.data`):

| RGBA | Y and alpha result before rounding | L |
|------|-------------------------------------|---|
| 255,0,0,255 | 54.2130 | 54 |
| 0,255,0,255 | 182.4015 | 182 |
| 0,0,255,255 | 18.3855 | 18 |
| 128,128,128,255 | 128.0000 | 128 |
| 0,0,0,0 | 255.0000 | 255 |
| 0,0,0,128 | 127.0000 | 127 |
| 255,255,255,0 | 255.0000 | 255 |
| 255,0,0,128 | 154.2128 | 154 |
| 10,200,30,77 | 222.4936 | 222 |
| 2,1,0,255 | 1.1405 | 1 |
| 0,0,7,255 | 0.5047 | 1 |

## Threshold and polarity

Let `T` be the effective threshold: the option value, or the automatic value
below when the option is `-1`. A pixel is **foreground** (traced) when:

| `blackOnWhite` | Foreground when |
|----------------|-----------------|
| truthy (default) | `L <= T` |
| falsy | `L >= T` |

- T is compared raw. A non-integer threshold such as 127.5 behaves as its floor
  for integer luminance, because `L <= 127.5` holds exactly when `L <= 127`.
- The rule is observed to act as "not on the background side". The background
  side is `L > T` for blackOnWhite and `L < T` otherwise. So when T is
  `undefined`, every comparison is false and every pixel is foreground, in both
  polarities. `null` behaves as 0, through JavaScript's relational coercion.
- With `blackOnWhite: false`, `color: 'auto'` resolves to `white`. Otherwise it
  resolves to `black`.
- Threshold 255 with blackOnWhite makes every pixel foreground. Threshold 0
  with blackOnWhite false does the same.

## Automatic threshold (`threshold: -1`) for `Potrace`

The README names Liao, Chen and Chung, "A Fast Algorithm for Multilevel
Thresholding" (J. Inf. Sci. Eng. 17, 2001). That paper maximises the modified
between-class variance `sum over classes of S(class)^2 / P(class)`, using
lookup tables of cumulative sums. The observed threshold is that criterion with
one threshold, plus three quirks. A replacement MUST reproduce all three.

Definitions, with `h[v]` the number of pixels with luminance v and `N` the
total pixel count. All pixels count, including fully transparent ones, which
have L = 255.

```
p[v]  = h[v] / N                       for v = 0..255
P[0]  = 0,  S[0] = 0
P[v]  = P[v-1] + p[v]                  for v = 1..255
S[v]  = S[v-1] + v * p[v]              for v = 1..255
H(u, v) = 0                                    if u >= v
        = 0                                    if P[v] - P[u-1] == 0
        = (S[v]-S[u-1])^2 / (P[v]-P[u-1])      otherwise
T = the first t in 1..254 (ascending) that maximises H(1, t) + H(t+1, 255),
    with a strict > comparison so that the earliest maximum wins
```

Quirks:

1. **Level 0 is excluded.** The cumulative tables start at level 1, so pixels
   of luminance 0 contribute nothing to either class. They still count in `N`.
2. **Single-level classes score 0.** `H(u, u)` is 0 rather than
   `S^2/P` for that level. So for example the class `[255..255]` never
   contributes.
3. **The first maximum wins.** Ties, which are common on images with few
   distinct levels, resolve to the smallest t.

The same T is used for both polarities.

Verification:

- 1193 random histograms (of 6 shapes) matched, with 0 failures.
- 1200 tie-prone histograms (2 to 5 sparse levels) also matched with 0
  failures.

Each case was measured by finding which explicit thresholds reproduce the
automatic output byte for byte.

Examples observed on images whose only levels are the ones listed (equal
counts):

| Levels present | Automatic T (or the range of T giving identical output) |
|----------------|----------------------------------------------------------|
| 254, 255 | any T <= 253 (both levels background; quirk 2 makes all t tie, so t = 1) |
| 253, 254, 255 | 253 |
| 100, 254, 255 | 100 to 253 (equivalent outputs; the model gives 100) |
| 1, 2 | 2 or more (everything foreground) |
| 0, 1, 2 | 2 or more (quirk 1: level 0 is ignored) |

The Posterizer computes a **different** automatic threshold
(`05-posterize-a.md`).

## Histogram object (informational)

`_luminanceData._histogram` is built lazily. Its prototype exposes:

- `_createArray/1`, `_collectValuesJimp/2`, `_collectValuesBitmap/1`,
  `_getSortedIndexes/1`, `_thresholdingBuildLookupTable/0`;
- `multilevelThresholding/3`, `autoThreshold/2`, `getDominantColor/3`,
  `getStats/3`.

Its count array is a `Uint8Array` for small images and a `Uint16Array` for
larger ones. The spec author did not pin down the switch point.

`getStats` returns:

```
{levels:{mean, median, stdDev, unique}, pixelsPerLevel:{mean, median, peak}, pixels}
```

Here `pixelsPerLevel.mean` = pixels/255 and `pixelsPerLevel.median` =
pixels/unique. Only the Posterizer's colour statistics depend on this object,
and those are specified directly in `05-posterize-b.md`.

## The bitmap and the image-edge wrap

The traced bitmap has the image's size. Each bitmap pixel is addressed by its
**linear index** `i = y*w + x`, with no separate check on x. The observed rule
is:

> A lookup of pixel (x, y) returns foreground iff `0 <= y*w + x < w*h` and the
> pixel at that linear index is foreground.

So the column just right of the image (`x = w`) reads as the first pixel of the
next row, `(0, y+1)`. The column left of it (`x = -1`) reads as `(w-1, y-1)`.
Rows above and below the image read as background. Consequences, all visible
in the golden corpus (`edge_*`, `black_*`):

- A foreground pixel on the right edge is joined to a foreground pixel at the
  start of the next row. The outline runs past `x = w`.
  - Example, `edge_wrap_pair`: a 4x3 image with pixels (3,0) and (0,1) gives
    **one** path covering x 3..5, y 0..1.
  - The pixel (0,1) is consumed as part of that path, and it is not traced
    again at its real position. Output with turdSize 0:
    `M 3.333 0.667 C 3.700 1.033, 4.300 1.033, 4.667 0.667 C 5.033 0.300, 4.733 -0, 4 -0 C 3.267 -0, 2.967 0.300, 3.333 0.667`.
- When a path is extracted, the pixels inside it are inverted (the published
  algorithm's "invert the interior" step). This also works on linear indices:
  the inversion of a row segment that crosses x = w continues on the next row.
- Fully black images do not give a plain rectangle. For example, `black_2x2`
  gives
  `M 0 1 C 0 1.550, 0.423 2, 0.941 2 C 1.459 2, 2.160 1.550, 2.500 1 C 2.840 0.450, 2.416 0, 1.559 0 C 0.702 0, 0 0.450, 0 1`.
- Width-1 images with a foreground pixel below row 0 never finish
  (`06-edge-cases.md`).

The spec author considers this a defect of the package. It is specified here
because it decides every output where foreground touches the left or right
border. The corpus's `edge_*` and `black_*` cases pin it down.

## Summary of the pipeline before tracing

1. Decode with Jimp to RGBA.
2. Compute L per pixel (formula above).
3. If threshold is -1, compute T from the histogram of L.
4. Foreground = `!(L > T)` for blackOnWhite, else `!(L < T)`.
5. Trace with linear-index lookups (`03-paths.md`).
