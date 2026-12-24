# 05a: Posterizer: threshold, steps and colour stops

The Posterizer traces the same image several times. Each pass uses one
threshold, called a **colour stop**. The layers are stacked as semi-transparent
paths of the same colour. This part says how the stops are chosen.
`05-posterize-b.md` covers each layer's colour, opacity and output.

Notation:

- `bow` is `blackOnWhite`.
- `h` is the luminance histogram (`02-bitmap.md`).
- `multi(k, lo, hi)` is the generalised Liao search defined below.
- `R(x)` is `Math.round(x)`.

## The generalised multilevel search

The Posterizer uses the criterion from `02-bitmap.md` with `k` thresholds
instead of one. It also has the same three quirks: level 0 is absent from the
tables, single-level classes score 0, and the first maximum wins.

```
multi(k, lo, hi):
  k' = min(k, hi - lo - 1)          (fewer thresholds when the range is narrow; k' <= 0 gives [])
  choose integers lo <= t1 < t2 < ... < tk' <= hi - 2
  maximising H(lo, t1) + H(t1+1, t2) + ... + H(tk'+1, hi)
  scanning t1 ascending, then t2 ascending, and so on (lexicographic order),
  and keeping a candidate only if its sum is strictly greater than the best so far
  result: [t1, ..., tk'] ascending
```

- The tables `P` and `S` are the same full-image tables as in `02-bitmap.md`.
  They do not depend on `lo` or `hi`.
- The bound `t <= hi - 2` and the clamp of `k` were fitted on 1248
  explicit-threshold cases near the ends of the range, with 0 failures. On
  2160 automatic cases over the full range (`lo = 1`, `hi = 255`), bounds of
  253 and 254 cannot be told apart, because quirk 2 makes a class `[255..255]`
  score 0.
- A brute-force nested loop is exponential in k. The package itself warns at
  5 levels (`01-api.md`). Any search with the same result is acceptable, for
  example dynamic programming that keeps the lexicographically first maximiser.
  The README's claim that 4 levels take seconds is about the package's speed
  (`performance-claims.md`).

## Effective threshold (`_paramThreshold`)

- An explicit threshold is used as given.
- With `threshold: -1` (the default), let `[a, b] = multi(2, 1, 255)`. The
  threshold is `b` when bow is true, and `a` otherwise.
- This is not `Potrace`'s automatic threshold, which uses one level. The two
  often agree on simple images: on the 12x4 example below, both give output
  identical to T = 120. On others they differ.
- 2160 of 2160 automatic cases matched.

## Number of steps (`steps` a number, or omitted)

| `steps` | Layers requested |
|---------|------------------|
| omitted (auto), threshold auto | 4 |
| omitted (auto), threshold explicit `T` | 4 if `(bow ? T : 255 - T) > 200`, else 3 |
| 0, 1, 2, `null` | 2 |
| `NaN` | the stop list is just `[T]`, one layer (observed with T = 100) |
| 3..255 | as given; non-integers such as 2.5 are kept and used as is |
| array | see "Steps as an array" |

Out-of-range values throw (`01-api.md`).

## Colour stops for `rangeDistribution: 'auto'` (default)

When the threshold is automatic:

- `stops = multi(steps, 1, 255)`, over the whole range;
- in **descending** order when bow is true, and ascending otherwise.

2160 of 2160 cases matched.

When the threshold `T` is explicit:

- bow true: `stops = [T, ...multi(steps - 1, 1, T) in descending order]`
- bow false: `stops = [T, ...multi(steps - 1, T + 1, 255) in ascending order]`

The clamp of k in `multi` explains the short results observed near the ends:

| bow | T | steps | stops |
|-----|---|-------|-------|
| true | 2 | 2..5 | `[2]` |
| true | 3 | 3..5 | `[3, 1]` |
| true | 4 | 3..5 | `[4, 2, 1]` |
| true | 5 | 5 | `[5, 3, 2, 1]` |
| false | 253 | 2 | `[253]` |
| false | 252 | 3..5 | `[252, 253]` |
| false | 251 | 4..5 | `[251, 252, 253]` |

With `steps: 5`, the package prints the `console.log` warning quoted in
`01-api.md`.

## Colour stops for `rangeDistribution: 'equal'`

Let `T` be the effective threshold, explicit or automatic, and `n = steps`.

```
bow true:   step = T / n;          stops = [T] + [step*k for k = n-1, n-2, ... while k >= 1]
bow false:  step = (255 - T) / n;  stops = [T] + [T + step*k for k = n-1, n-2, ... while k >= 1]
```

The stops are kept as doubles. Then:

- `T` with bow true is followed by the stops in decreasing order. With bow false
  the stops are listed in increasing order, starting at T.
- Non-integer `n` works: `n = 2.5`, `T = 200`, bow true gives `[200, 120]`,
  because only k = 1.5 is at least 1 and 80 x 1.5 = 120.
- `T = 0` with bow true gives an **empty** stop list, and the output has no
  layers. The same holds for `T = 255` with bow false.
- Example, ramp image, `steps 11, T 200`, bow true:
  `[200, 181.8181818181818(4), 163.63…, …, 18.18…]`.
  The exact doubles come from `step*k` with `step = 200/11`.
- An unrecognised `rangeDistribution` string (for example `'foo'`) behaves like
  `'equal'`, with both explicit and automatic thresholds. On a ramp with
  `steps: 3` it gave `[170, 113.33, 56.67]`, the same as `'equal'`, while
  `'auto'` gave `[191, 127, 63]`.

## Steps as an array

`rangeDistribution` is ignored. Starting from the array:

1. Keep the elements `v` for which `v >= 0 && v <= 255` is true under
   JavaScript comparison rules:
   - numbers outside 0..255, `NaN` and non-numeric strings are dropped;
   - `null` is **kept**, because it compares as 0;
   - numeric strings such as `"50"` are kept and break later steps, with errors
     such as `Invalid range "255...100"` or a threshold error.
2. Remove exact duplicates.
3. Append `T`, the effective threshold, but only if **every** remaining value is
   less than `T`. This applies to **both** polarities.
   - The README says T is added if every value is "lower (or larger if
     **blackOnWhite** parameter set to `false`)" than the threshold.
   - The observed behaviour contradicts the README for bow false. With
     `[40, 80, 160]` and T = 20, T is not added. With T = 200 it is.
4. Sort descending for bow true and ascending for bow false.

Observed (T is the effective threshold):

| steps | bow | T | stops |
|-------|-----|---|-------|
| `[180, 60, 120, 60]` | true | auto (170) | `[180, 120, 60]` |
| `[180, 60, 120, 60]` | true | 200 | `[200, 180, 120, 60]` |
| `[40, 80, 160]` | false | 20 | `[40, 80, 160]` |
| `[40, 80, 160]` | false | 200 | `[40, 80, 160, 200]` |
| `[]` | true | auto (170) | `[170]` |
| `[]` | false | 150 | `[150]` |
| `[-5, 300, 100]` | true | 150 | `[150, 100]` |
| `[0, 100]` | false | 30 | `[0, 100]` |
| `[12.5, 12.5, 100]` | true | 150 | `[150, 100, 12.5]` |

## Example: one small image, several settings

The 12x4 image (`tmpimg/pzex.png` in the spec author's harness) has white
(255) everywhere except three 2x2 squares at x = 1, 5 and 9, of luminance 40,
120 and 200.

| Options | Effective T | Stops |
|---------|-------------|-------|
| `{}` | 120 | `[200, 120, 40, 1]` |
| `{steps:3, threshold:220, rangeDistribution:'equal'}` | 220 | `[220, 146.67, 73.33]` |
| `{steps:[100,180], threshold:250}` | 250 | `[250, 180, 100]` |

`05-posterize-b.md` gives the full SVG text for these.

## The extra colour stop (README, steps > 10)

The README says: "When number of steps is greater than 10 — an extra layer
could be added to ensure presence of darkest/brightest colors if needed". The
prototype has a method `_addExtraColorStop`. The spec author tried to trigger
it with equal ranges of 11, 12, 15 and 20 steps, on ramps and on images with
rare extreme levels in both polarities. It never happened: the number of stops
always equalled `steps`. Automatic ranges with more than 10 steps cannot be
computed in reasonable time. **This behaviour is not pinned down.**
