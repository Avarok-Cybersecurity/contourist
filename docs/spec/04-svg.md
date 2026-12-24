# 04: Exact SVG text

Everything here is byte-exact and taken from harness output. `\n` is a line
feed (U+000A) and `\t` is a tab (U+0009). potrace never emits a carriage
return, an XML declaration, a trailing newline after `</svg>`, or comments.

## Potrace.getSVG() and trace()

```
<svg xmlns="http://www.w3.org/2000/svg" width="W" height="H" viewBox="0 0 W H" version="1.1">\n
\t<rect x="0" y="0" width="100%" height="100%" fill="BG" />\n      (only if background != 'transparent')
\t<path d="D" stroke="none" fill="FG" fill-rule="evenodd"/>\n
</svg>
```

- Attribute order and spacing are exactly as shown.
  - The `rect` ends with a space before `/>`. The `path` does not.
  - The root has no trailing space before `>`.
- **W, H.** Without `width`/`height` options these are the image's pixel size.
  Otherwise each is the option value converted with JavaScript `String()`:
  - `width: 7.5` prints `7.5`;
  - `width: -10` prints `-10`;
  - `width: "20"` prints `20`.

  A falsy value (`0`, `null`, `undefined`, `''`) means the image size. The
  same W and H appear in `viewBox`.
- **Scale.** The coordinates are multiplied by `sx = W / imageWidth` and
  `sy = H / imageHeight`, separately for x and y, before formatting. Giving only
  `width` stretches x alone. It does **not** keep the aspect ratio.
- **BG** is the `background` option, inserted verbatim.
  - `'transparent'` (the default) omits the `rect` line entirely.
  - Any other string, including `'none'` and `'auto'`, prints the line with
    that string. `'auto'` is not resolved.
- **FG** is the `color` option. `'auto'` resolves to `black`, or to `white`
  when `blackOnWhite` is false. Any other value is inserted verbatim.
- No attribute value is escaped. A colour containing `"` or `<` corrupts the
  document. That is a hazard to keep in mind; it is not a feature.
- **D** is the path data (below). With no paths it is empty: `d=""`. The
  `path` element is still printed.

Example (`sq2_in4`, options `{color:'#00ff00', background:'#000080'}`):

```
<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4" version="1.1">
	<rect x="0" y="0" width="100%" height="100%" fill="#000080" />
	<path d="M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2" stroke="none" fill="#00ff00" fill-rule="evenodd"/>
</svg>
```

Scaled example (`{width:30, height:45}` on the same 4x4 image, sx = 7.5,
sy = 11.25):

```
<svg xmlns="http://www.w3.org/2000/svg" width="30" height="45" viewBox="0 0 30 45" version="1.1">
	<path d="M 7.500 22.500 C 7.500 28.687, 10.875 33.750, 15 33.750 C 19.125 33.750, 22.500 28.687, 22.500 22.500 C 22.500 16.313, 19.125 11.250, 15 11.250 C 10.875 11.250, 7.500 16.313, 7.500 22.500" stroke="none" fill="black" fill-rule="evenodd"/>
</svg>
```

## Path data grammar

```
D        := "" | subpath (" " subpath)*
subpath  := "M " P (" " segment)*
segment  := "C " P ", " P ", " P        (cubic Bezier: control 1, control 2, end)
          | "L " P " " P                (corner: the vertex, then the end point)
P        := num " " num                 (x then y)
```

- Single spaces only. There is a comma plus a space between the points of a
  `C`, and no comma inside an `L`.
- Every segment repeats its command letter. There is no implicit repetition and
  no `Z`. Each subpath ends exactly at its `M` point.
- The `L` form puts two points after one `L`. SVG parses that as two line
  segments: to the vertex, then to the end point.
- Subpaths are joined by one space, in the order of `03-paths.md`.

## Number formatting

Each coordinate is formatted with this observed rule:

```
s = x.toFixed(3)            (JavaScript Number.prototype.toFixed)
if s ends with ".000": drop those four characters
```

Consequences:

| Value | Printed |
|-------|---------|
| 2 | `2` |
| 0.5 | `0.500` (other trailing zeros are kept) |
| 0.0625 | `0.063` (an exact tie rounds up in magnitude) |
| 0.3125 | `0.313` |
| -0.0625 | `-0.063` |
| -0.0001 | `-0` (toFixed gives `-0.000`, then `.000` is dropped) |
| -0 (negative zero) | `0` (toFixed does not print the sign of -0) |
| 1e21 or more | exponent form, for example `3e+21` (toFixed falls back to `String(x)`) |
| 1e20 | `100000000000000000000` |
| NaN | `NaN` |

A Rust replacement MUST emulate `toFixed(3)` exactly:

- Round the **exact binary value** of the double to 3 decimals. If it lies
  exactly halfway, choose the larger magnitude. Rust's `{:.3}` rounds exact
  ties to even (`0.0625` would give `0.062`), so it is not a drop-in
  replacement.
- Ties are rare in practice. Computed values like 28.6875 are usually a hair
  off the tie, and print as the corpus shows (`28.687` above, `16.313` above).
  So the arithmetic before formatting must also match IEEE double operations.
- `-0` appears often in real output. An example is `edge_wrap_pair` in
  `02-bitmap.md` (`4 -0`).

## getPathTag(fillColor, scale)

Returns only the path element. There is no leading tab and no newline:

```
<path d="D" stroke="none" fill="FILL" fill-rule="evenodd"/>
```

- **FILL**:
  - argument omitted or `'auto'`: the resolved colour (as FG above);
  - otherwise `String(fillColor)`, so `undefined` passed explicitly prints
    `undefined` and `''` prints an empty attribute.
- **scale**:
  - `{x, y}`: coordinates are multiplied by x and y;
  - `null` or omitted: unscaled;
  - `{x}` alone gives `NaN` y coordinates;
  - a number gives `NaN` everywhere.

  The `width`/`height` options do **not** apply to `getPathTag`.
- Example: `getPathTag('blue', {x: 0.0625, y: 0.1875})` on `sq2_in4` gives
  `<path d="M 0.063 0.375 C 0.063 0.478, 0.091 0.563, 0.125 0.563 C 0.159 0.563, 0.188 0.478, 0.188 0.375 C 0.188 0.272, 0.159 0.188, 0.125 0.188 C 0.091 0.188, 0.063 0.272, 0.063 0.375" stroke="none" fill="blue" fill-rule="evenodd"/>`.
- Before load it throws `Error('Image should be loaded first')`.

## getSymbol(id)

```
<symbol viewBox="0 0 w h" id="ID"><path d="D" stroke="none" fill="" fill-rule="evenodd"/></symbol>
```

- `w h` is always the **image** size. `width`/`height` are ignored here, and so
  is the scale.
- `fill=""` is always empty, whatever `color` is. `background` is ignored, and
  there is no `rect`.
- `ID` is `String(id)` (so `undefined` prints `id="undefined"`), unescaped.
- No newline or tab appears anywhere.

## getPathTag versus getSymbol versus getSVG

| | getSVG | getPathTag | getSymbol |
|---|---|---|---|
| Wrapper | `<svg …>` with newlines and tabs | none | `<symbol viewBox id>` |
| Size and scale | width/height options | `scale` argument | none (image size) |
| Fill | resolved `color` | argument, or resolved `color` | `""` |
| Background rect | if not `'transparent'` | never | never |
| Path element prefix | `\t` | none | none |

## Posterizer output

```
<svg xmlns="http://www.w3.org/2000/svg" width="w" height="h" viewBox="0 0 w h" version="1.1">\n
[\t<rect x="0" y="0" width="100%" height="100%" fill="BG" />\n]
\t<path fill-opacity="O1" d="D1" stroke="none" fill="FG" fill-rule="evenodd"/>\n
\t<path fill-opacity="O2" d="D2" stroke="none" fill="FG" fill-rule="evenodd"/>\n
…
</svg>
```

- `fill-opacity` comes **first** in each layer's attributes. Its value is
  printed with `toFixed(3)` and is never stripped: `1.000` and `0.400` keep
  their zeros.
- `w h` is always the image size. The Posterizer ignores `width`/`height`
  (observed: a `width: 99, height: 10` request still printed the image size and
  unscaled coordinates).
- A layer with empty path data is not printed at all. Put precisely, the
  document is assembled as:
  1. the `<svg …>` header;
  2. `\n\t<rect …/>`, if there is a background;
  3. `\n\t<path …/>` for each printed layer;
  4. `\n</svg>`.

  So when every layer is empty and there is no background, the whole document
  is `<svg …>\n</svg>`. This was observed on `alpha_white_on_clear`.
- `Posterizer.getSymbol(id)` gives
  `<symbol viewBox="0 0 w h" id="ID">` + the layers + `</symbol>`.
  - The layers are concatenated with **no separator**.
  - Each layer is `<path fill-opacity="O" d="D" stroke="none" fill="" fill-rule="evenodd"/>`.
- Layer content and opacity are specified in `05-posterize-b.md`.
