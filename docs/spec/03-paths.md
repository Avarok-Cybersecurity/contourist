# 03: Paths, curves and the tracing options

This file covers the options that shape the outline: `turdSize`, `turnPolicy`,
`alphaMax`, `optCurve` and `optTolerance`. Exact path data is quoted from the
golden corpus. These are the `d` attributes only; `04-svg.md` gives the
surrounding text.

## Relation to the published algorithm

Selinger's paper "Potrace: a polygon-based tracing algorithm" (2003) has five
stages. The observed outputs agree with each of them. A replacement can be
built from the paper's descriptions. Its results must then be checked against
the golden corpus, which is the authority wherever the paper leaves a choice
open.

1. **Path decomposition.** Closed boundary paths run along pixel edges between
   foreground and background, with a turn policy at ambiguous corners. The
   observed coordinates of uncurved output are integers on pixel corners, as
   `L 1 5 3 5` shows.
2. **Despeckling.** Paths whose enclosed area is at most `turdSize` are dropped.
3. **Optimal polygon.** The polygon has the fewest segments within the
   paper's straightness tolerance. The observed vertex counts match the paper's
   examples: a square becomes a 4-gon, a diagonal staircase becomes a long
   straight edge.
4. **Vertex adjustment, then smoothing with corner detection** controlled by
   `alphaMax`.
5. **Optional curve optimisation** (`optCurve`), merging consecutive Bezier
   segments within `optTolerance`.

## Decomposition order and orientation

- The image is scanned for path starts row by row, top to bottom, left to right
  within a row. Paths appear in the SVG in the order they are found. A hole
  (white region inside a shape) is found after its outer boundary: the
  published algorithm inverts the interior of each extracted path, and a later
  scan then finds the hole as foreground. So a ring prints its outer path
  first, then its hole.
- Every subpath, outer or hole, is printed with the **same rotation**. On
  screen (y down) the start runs left-middle, then bottom, then right, then
  top. Holes are filled correctly only because of `fill-rule="evenodd"`.
- The first point (`M x y`) of a subpath is the end point of its last segment.

Ring, 5x5 outline with a 3x3 hole (`ring5`, defaults):

```
M 1 3.500 C 1 5.500, 1.500 6, 3.500 6 C 5.500 6, 6 5.500, 6 3.500 C 6 1.500, 5.500 1, 3.500 1 C 1.500 1, 1 1.500, 1 3.500 M 2 3.500 C 2 4.325, 2.675 5, 3.500 5 C 4.325 5, 5 4.325, 5 3.500 C 5 2.675, 4.325 2, 3.500 2 C 2.675 2, 2 2.675, 2 3.500
```

## turdSize (default 2)

A path is **removed when its area is less than or equal to turdSize**. The area
of an outer path is the number of pixels it encloses. The area of a hole path
is the number of hole pixels. The option is not validated: any number works,
and a negative value keeps everything.

`blob_sizes` holds separate squares of area 1, 4, 9, 16 and 25. Subpaths kept:

| turdSize | 0 | 1 | 1.5 | 3 | 4 | 9 | 10 | 16 | 25 | 100 | -1 |
|----------|---|---|-----|---|---|---|----|----|----|-----|----|
| subpaths | 5 | 4 | 4 | 4 | 3 | 2 | 2 | 1 | 0 | 0 | 5 |

- A dropped **hole** leaves its pixels filled. `ring_hole1` is a 3x3 square
  with a 1-pixel hole. With the default turdSize it prints only the outer path.
- With turdSize 0 it prints both:
  `M 1 2.500 C … 1 2.500 M 2 2.500 C 2 2.775, 2.225 3, 2.500 3 C 2.775 3, 3 2.775, 3 2.500 C 3 2.225, 2.775 2, 2.500 2 C 2.225 2, 2 2.225, 2 2.500`.
- A single pixel (area 1) needs turdSize 0. With the default it vanishes, and
  `dot_in3` gives `d=""`.

## turnPolicy (default 'minority')

The decomposition reaches an ambiguous corner where two diagonal pixels touch,
as in a 2x2 block with pixels `#.` over `.#`. The policy then decides whether
the boundary joins them (one path) or separates them (two paths):

| Policy | At an isolated diagonal contact |
|--------|---------------------------------|
| `black` | Joins (treats the contact as foreground) |
| `white` | Separates |
| `left` | Separates (on every probe made) |
| `right` | Joins (on every probe made) |
| `minority` | Decides by the neighbourhood: joins in sparse foreground |
| `majority` | Decides by the neighbourhood: separates in sparse foreground |

- In the paper, `left` and `right` turn according to the direction of travel.
  The spec author's probes all traced in the same direction, so they always
  agreed with `white` and `black` respectively. The corpus has every policy on
  eleven images and records whatever a different direction would do.
- `minority` and `majority` look at the local majority colour, as described in
  the paper. On `binary_noise32` they give 27 and 92 subpaths, against 38 for
  `black` and 76 for `white`, so they differ from the fixed policies. The spec
  author tried to isolate the neighbourhood size with concentric-ring
  experiments, but could not: the outcome did not change for wall distances
  2 to 7. The 118 turnPolicy cases in the corpus are the specification.

Diagonal pixels (`diag_pixels`, 4x4, pixels (1,1) and (2,2), turdSize 0):

- black, right, minority:
  `M 1.500 2 C 1.840 2.550, 2.343 3, 2.618 3 C 2.893 3, 2.840 2.550, 2.500 2 C 2.160 1.450, 1.657 1, 1.382 1 C 1.107 1, 1.160 1.450, 1.500 2`
- white, left, majority:
  `M 1 1.500 C 1 1.775, 1.225 2, 1.500 2 C 1.775 2, 2 1.775, 2 1.500 C 2 1.225, 1.775 1, 1.500 1 C 1.225 1, 1 1.225, 1 1.500 M 2 2.500 C 2 2.775, 2.225 3, 2.500 3 C 2.775 3, 3 2.775, 3 2.500 C 3 2.225, 2.775 2, 2.500 2 C 2.225 2, 2 2.225, 2 2.500`

Subpath counts with turdSize 0 for other images: `checker2` gives 2 (joining
policies) or 8 (separating). `stairs_thin` gives 1 or 6. `checker_blocks` gives
1 or 5.

## alphaMax (default 1)

alphaMax sets corner detection. In the paper, each polygon vertex gets a
smoothness value α computed from its neighbours. If α exceeds alphaMax the
vertex becomes a corner. Otherwise it becomes a Bezier segment whose control
points lie a fraction α' of the way from the edge midpoints to the vertex, with
α' clamped to [0.55, 1]. Observed outputs agree:

- `sq2_in4` (2x2 square) has control points 0.55 of the way to the vertex
  (`C 1 2.550, …`), the lower clamp.
- `sq4_in6` (4x4 square) has them at 2/3 (`C 1 4.333, …`).
- A corner is printed as `L vx vy ex ey`: the vertex, then the next edge
  midpoint.

| alphaMax | `sq4_in6` |
|----------|-----------|
| 0 or 0.5 | `M 1 3 L 1 5 3 5 L 5 5 5 3 L 5 1 3 1 L 1 1 1 3` |
| 0.75 and up | `M 1 3 C 1 4.333, 1.667 5, 3 5 C 4.333 5, 5 4.333, 5 3 C 5 1.667, 4.333 1, 3 1 C 1.667 1, 1 1.667, 1 3` |

Curve and corner counts as alphaMax rises:

| Image | 0 | 0.25 | 0.5 | 0.75 | 1 | 1.2 | 1.3334 | 2 |
|-------|---|------|-----|------|---|-----|--------|---|
| `L_thick` C/L | 0/6 | 1/5 | 4/2 | 5/1 | 6/0 | 6/0 | 6/0 | 6/0 |
| `triangle` C/L | 0/4 | 2/2 | 2/2 | 2/2 | 2/2 | 2/2 | 4/0 | 4/0 |
| `glyph_A` C/L | 0/16 | 0/16 | 0/16 | 2/14 | 10/6 | 16/0 | 16/0 | 16/0 |
| `word_contour` C/L | 0/118 | 0/118 | 45/73 | 71/47 | 103/15 | 118/0 | 118/0 | 118/0 |

At alphaMax ≥ 4/3, which the paper gives as the value where no corners remain,
every vertex is smooth.

## optCurve (default true) and optTolerance (default 0.2)

With `optCurve: true`, runs of consecutive curve segments are merged into
single Bezier segments where the result stays within `optTolerance`. The paper
describes this as minimising segment count subject to an error bound and
convexity conditions. Corners are never merged.

- **Starting segment.** With `optCurve: false` the subpath starts one segment
  earlier than with `optCurve: true`, even when nothing merges. For `sq4_in6`:
  - false: `M 3 1 C 1.667 1, 1 1.667, 1 3 C 1 4.333, 1.667 5, 3 5 C 4.333 5, 5 4.333, 5 3 C 5 1.667, 4.333 1, 3 1`
  - true: starts `M 1 3 C 1 4.333, …` (above)

  The same segments appear in both, but the list is rotated by one. With
  `optCurve: false, alphaMax: 0` it gives
  `M 3 1 L 1 1 1 3 L 1 5 3 5 L 5 5 5 3 L 5 1 3 1`.
- **Segment counts** (curves per image):

| Image | optCurve false | tol 0 | 0.05 | 0.2 (default) | 0.5 | 1 | 3 |
|-------|----------------|-------|------|---------------|-----|---|---|
| `disc_r12` | 9 | 9 | 9 | 6 | 3 | 3 | 3 |
| `annulus` | 17 | 17 | 15 | 11 | 7 | 7 | 7 |
| `smooth96` | 87 | 87 | 79 | 64 | 57 | 50 | 49 |
| `glyph_G` | 17 | 17 | 17 | 17 | 17 | 17 | 17 |

`optTolerance` 0 merges nothing, but it still applies the rotation of the
starting segment.

## Other exact outputs

- 1x1 image, one black pixel, turdSize 0:
  `M 0 0.500 C 0 0.775, 0.225 1, 0.500 1 C 0.775 1, 1 0.775, 1 0.500 C 1 0.225, 0.775 0, 0.500 0 C 0.225 0, 0 0.225, 0 0.500`
- 2x2 square at (1,1) in 4x4:
  `M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2`
- Horizontal pair (`pair_h`, turdSize 0):
  `M 1.333 1.667 C 1.700 2.033, 2.300 2.033, 2.667 1.667 C 3.033 1.300, 2.733 1, 2 1 C 1.267 1, 0.967 1.300, 1.333 1.667`
- L shape (`L_shape`, 6x6, vertical bar of 4 and a foot of 4):
  `M 1.116 2.750 C 1.027 4.482, 1.518 4.973, 3.250 4.884 C 4.844 4.802, 5.008 4.638, 3.811 4.323 C 2.883 4.077, 1.923 3.117, 1.677 2.189 C 1.362 0.992, 1.198 1.156, 1.116 2.750`
  - With alphaMax 0:
    `M 1.116 2.750 L 1 5 3.250 4.884 L 5.500 4.768 3.811 4.323 L 2.123 3.877 1.677 2.189 L 1.232 0.500 1.116 2.750`.
    Vertex adjustment moves vertices off the pixel grid, for example to
    `5.500 4.768`.
- Diagonal stairs (`stairs`, a filled right triangle of steps):
  `M 1 4.500 C 1 7.869, 1.139 8, 4.696 8 L 8.392 8 5 4.500 C 3.134 2.575, 1.471 1, 1.304 1 C 1.137 1, 1 2.575, 1 4.500`
- Circle (`disc_r3`, radius 3 in 10x10):
  `M 2.389 3.430 C 1.393 6.025, 2.788 8.169, 5.246 7.820 C 8.450 7.365, 8.450 2.635, 5.246 2.180 C 3.893 1.988, 2.750 2.488, 2.389 3.430`
- Circle (`disc_r5`):
  `M 3.571 3.571 C 1.564 5.578, 1.564 8.422, 3.571 10.429 C 6.604 13.461, 12 11.266, 12 7 C 12 5.979, 11.293 4.436, 10.429 3.571 C 9.564 2.707, 8.021 2, 7 2 C 5.979 2, 4.436 2.707, 3.571 3.571`
- Checkerboard (`checker2`, minority, turdSize 0):
  `M 1.437 2.771 C 1.563 3.630, 2.370 4.437, 3.229 4.563 C 4.151 4.698, 4.698 4.151, 4.563 3.229 C 4.437 2.370, 3.630 1.563, 2.771 1.437 C 1.849 1.302, 1.302 1.849, 1.437 2.771 M 2.405 3.155 C 1.962 3.870, 2.130 4.038, 2.845 3.595 C 3.480 3.203, 4 2.684, 4 2.441 C 4 1.607, 3.117 2.002, 2.405 3.155`

These are byte-exact. Precision matters: three decimals are printed, so the
internal arithmetic must be IEEE double and must follow the published formulas
closely enough to round the same way. The 767 distinct outputs in the corpus
test this.
