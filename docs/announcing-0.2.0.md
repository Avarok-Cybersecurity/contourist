# Announcing contourist 0.2.0: a potrace replacement that installs no other package

contourist 0.2.0, a drop-in replacement for the npm package potrace 2.1.8, installs 0 other packages; potrace installs 76 (counted with npm on 31 December 2026), and 0.1.1 had 90 dependencies with its Rust crates.

By [Thomas Braun](https://thomaspbraun.com), founder of Avarok Cybersecurity and creator of the Citadel Protocol. Published 2027-01-01.

[potrace](https://www.npmjs.com/package/potrace) is how most Node.js projects turn a logo, scan or drawing into an SVG. Its
results are good, its interface is small, and it reads many image formats through Jimp. contourist keeps the interface, the
results byte for byte, and potrace's own tests. Until now it also kept Jimp, and so most of those packages. 0.2.0 reads PNG
and JPEG files itself, with exactly the same pixels.

## What do I have to do?

```sh
npm install --save-exact @avarok/contourist@0.2.1
```

- **If you trace PNG or JPEG files: nothing else.**
- **If you trace BMP, GIF or TIFF files:** install Jimp beside it. Without it, the callback gets an error that says so, with
  the code `ERR_JIMP_NOT_INSTALLED`.

  ```sh
  npm install --save-exact jimp@0.14.0
  ```

- **If your own code calls `require('jimp')`:** install it too. contourist no longer brings it.

If you come from potrace, change the import as well: `require('@avarok/contourist')` instead of `require('potrace')`.

## Why fewer packages?

Every package is a publisher whose next release can reach your machine, and a version to watch for security notices. Fewer of
them means less to watch. It does not mean that contourist cannot be attacked. The exact version in the commands above means
that no later version reaches you before you choose it. How the numbers were counted is in [Dependencies](DEPENDENCIES.md).

## Does it install cleanly everywhere?

Every change is packed and installed into empty projects with npm 10 and 11, pnpm, Yarn 1 and Yarn 4 (with Plug'n'Play and
with `node_modules`). In each, contourist must be the only package, without a warning; with Jimp beside it, a BMP file must
be traced; and a project that already has another version of Jimp must not be refused
([`scripts/check-install.mjs`](../scripts/check-install.mjs)).

## Is it faster?

Against 0.1.1, yes for files and no for images that are already decoded. Against potrace 2.1.8, 2.4× to 3.1× from file to
SVG on one thread. Three GitHub runners, Node.js 22.24.0, six images, median of 5 processes; above 1×, 0.2.0 is faster:

| Workload, threads | Linux x86-64: potrace / 0.1.1 | Linux arm64: potrace / 0.1.1 | macOS arm64: potrace / 0.1.1 |
|---|---:|---:|---:|
| file to SVG, 1 | 2.42× / 1.23× | 2.58× / 1.33× | 3.11× / 1.41× |
| file to SVG, 4 | 3.39× / 1.30× | 4.04× / 1.41× | 3.92× / 1.26× |
| decoded image to SVG, 1 | 2.20× / 0.99× | 2.32× / 1.00× | 2.93× / 1.06× |
| posterize with 4 steps, 1 | 6.75× / 1.07× | 8.59× / 1.10× | 11.51× / 1.15× |

The weakest result is the tracing step alone, at 2.20×. Method, times and raw data are in
[the benchmark chapter](design/05-bench.md). Both libraries' output is checked to be identical before anything is timed.

## How do we know the pixels are the same?

The new readers are compared with Jimp's pixels on thousands of random PNG and JPEG files of every kind, whole and damaged, and
potrace's 42 tests and 1,258 recorded behaviours pass. A camera or program may still write something that none of them has.
Such a file goes to Jimp when it is installed, and gives an error when it is not.

## What else changed?

- The Rust crates for tracing and decoding work without the standard library (`no_std`), and none has `unsafe` code.
- A decoded image may come from any copy or version of Jimp. Before, one from another copy than contourist's was refused.

## Who should stay with potrace?

- Who traces mostly BMP, GIF or TIFF files: Jimp has to be there in either case, so little is gained but speed.
- Who needs plain JavaScript without WebAssembly.
- Who has other code that relies on the Jimp that potrace brings, and does not want to install it separately.

Every known difference is in [the compatibility notes](COMPAT.md). Going back is the same one line.

## Who builds contourist?

[contourist](https://contourist.avarok.net) is an open-source project of [Avarok Cybersecurity](https://avarok.net), written by
Thomas Braun and licensed MIT OR Apache-2.0. It owes its interface and the tests it is checked against to potrace and its
authors. The source, issues and changelog are on [GitHub](https://github.com/Avarok-Cybersecurity/contourist).
