# Third-party notices

The WebAssembly module in the npm package statically links the Rust crates below. All are
permissively licensed. contourist uses each under the first licence named, and no copyleft code
is linked. The list is the normal (non-dev, non-build) dependency graph of `contourist-wasm`
for `wasm32-unknown-unknown`, as reported by `cargo tree` for this release.

| Crate | Version | Licence | Source |
|-------|---------|---------|--------|
| png | 0.18.1 | MIT OR Apache-2.0 | https://github.com/image-rs/image-png |
| crc32fast | 1.5.6 | MIT OR Apache-2.0 | https://github.com/srijs/rust-crc32fast |
| fdeflate | 0.3.7 | MIT OR Apache-2.0 | https://github.com/image-rs/fdeflate |
| flate2 | 1.1.11 | MIT OR Apache-2.0 | https://github.com/rust-lang/flate2-rs |
| miniz_oxide | 0.8.9, 0.9.1 | MIT OR Zlib OR Apache-2.0 | https://github.com/Frommi/miniz_oxide |
| adler2 | 2.0.1 | 0BSD OR MIT OR Apache-2.0 | https://github.com/oyvindln/adler2 |
| simd-adler32 | 0.3.10 | MIT | https://github.com/mcountryman/simd-adler32 |
| bitflags | 2.13.2 | MIT OR Apache-2.0 | https://github.com/bitflags/bitflags |
| cfg-if | 1.0.5 | MIT OR Apache-2.0 | https://github.com/rust-lang/cfg-if |
| once_cell | 1.21.4 | MIT OR Apache-2.0 | https://github.com/matklad/once_cell |
| wasm-bindgen, wasm-bindgen-shared | 0.2.129 | MIT OR Apache-2.0 | https://github.com/wasm-bindgen/wasm-bindgen |

simd-adler32 is MIT only. Its licence, as the crate ships it:

```text
MIT License

Copyright (c) [2021] [Marvin Countryman]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

The MIT and Apache-2.0 texts that cover the other crates are in `LICENSE-MIT` and
`LICENSE-APACHE`; each crate's copyright belongs to its authors.

At run time the package also calls jimp 0.14 (MIT) and, through jimp's own dependency tree,
jpeg-js (BSD-3-Clause, with Apache-2.0 parts) and exif-parser (MIT). They are installed as
npm dependencies, not bundled, and no code was derived from them.
