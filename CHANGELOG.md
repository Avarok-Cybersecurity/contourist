# Changelog

All notable changes to contourist are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.1] - 2027-01-01

The first version of 0.2 on npm: 0.2.0 was tagged on GitHub and never reached the registry. The package is the same
apart from its version number.

## [0.2.0] - 2027-01-01

### Changed

- **contourist has no dependencies; 0.1.1 had 90 and potrace has 76.** It reads PNG and JPEG files itself, with the
  same pixels as before. What you must do:
  - To trace BMP, GIF or TIFF files, install Jimp yourself: `npm install --save-exact jimp@0.14.0`. Without it the callback
    gets an error that says so (`err.code` is `ERR_JIMP_NOT_INSTALLED`), as it does for a damaged PNG or JPEG file.
  - If your own code calls `require('jimp')`, install it too. contourist no longer brings it.
  - Otherwise nothing.
- JPEG files are read in WebAssembly instead of JavaScript. From file to SVG, 0.2.0 is 1.23× to 1.41× as fast as 0.1.1 on one
  thread, and 2.4× to 3.1× as fast as potrace (three GitHub runners); tracing alone is unchanged.
- A decoded image may come from any copy or version of Jimp, or be any object with a `bitmap`. Before, an image from a
  copy of Jimp other than contourist's own was refused.
- The Rust crates for tracing and decoding are `no_std`.

### Added

- CI installs the package with npm 10 and 11, pnpm, Yarn 1 and Yarn 4, alone and beside Jimp, and checks that nothing else
  comes with it and that nothing is warned about.

### Documentation

- Every shown install line pins the exact version, and [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) counts the
  dependencies on all levels beside those of potrace. CI checks the pins.

## [0.1.1] - 2026-12-24

### Fixed

- The release workflow creates the pack directory before `npm pack`; 0.1.0's release run stopped
  there, so 0.1.0 was never published to npm. The library is unchanged from 0.1.0.

## [0.1.0] - 2026-12-24

### Added

- The potrace 2.1.8 interface: `trace()`, `posterize()`, the `Potrace` and `Posterizer` classes
  with every option, constant, method and callback, and the same SVG text.
- A tracer in Rust compiled to WebAssembly: thresholding, automatic thresholds, path
  decomposition, polygon and curve optimisation, posterize layers and SVG writing in one call
  per image. Images are decoded with the same pixels as potrace (Jimp 0.14).
- Proof: potrace's own test suite (42 tests) run in CI, a recorded corpus of 1,258 behaviours,
  differential tests against potrace on random images, property and fuzz tests.
- Benchmarks against potrace 2.1.8, single-threaded and with worker threads.

### Differs from potrace on purpose

- A one-pixel-wide image returns its SVG instead of running out of memory.
- An image that cannot be decoded is reported to the callback instead of being thrown as an
  uncaught exception.
- URL inputs are fetched with Node's `fetch` rather than through Jimp's URL loader, so request
  headers do not follow a redirect to another origin.

[0.2.1]: https://github.com/Avarok-Cybersecurity/contourist/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Avarok-Cybersecurity/contourist/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Avarok-Cybersecurity/contourist/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Avarok-Cybersecurity/contourist/releases/tag/v0.1.0
