# Changelog

All notable changes to contourist are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

[Unreleased]: https://github.com/Avarok-Cybersecurity/contourist/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/Avarok-Cybersecurity/contourist/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Avarok-Cybersecurity/contourist/releases/tag/v0.1.0
