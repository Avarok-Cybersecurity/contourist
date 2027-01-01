# Dependencies

Every other package that reaches your machine with contourist 0.1.1: all levels, what npm installs and
what is built into the files, 64-bit Linux. Both counted in the same way on 1 January 2027:

| | packages besides itself |
|---|---:|
| contourist 0.1.1 | 90 |
| potrace 2.1.8 | 76 |

potrace's 76 are [`jimp`](https://www.npmjs.com/package/jimp) 0.14 and the 75 packages it brings. contourist has the
same 76: it uses jimp to read image files, and accepts a Jimp image as input, as potrace does. The other 14 are Rust
crates compiled into its WebAssembly, most of them for the fast path that reads PNG files. The tracing itself needs
none of the 90 except the binding between JavaScript and WebAssembly.

| Package | What it does here | Contains | Published by |
|---|---|---|---|
| `adler2` 2.0.1 | Checksum in miniz_oxide | neither | oyvindln |
| `bitflags` 2.13.2 | Part of png | `unsafe` | Ashley Mannix |
| `cfg-if` 1.0.5 | Part of crc32fast and wasm-bindgen | neither | The Rust project |
| `crc32fast` 1.5.6 | Checksums of PNG chunks | `unsafe`, build script | Sam Reis |
| `fdeflate` 0.3.7 | Fast decompression in png | neither | fintelia (image-rs) |
| `flate2` 1.1.11 | Decompression in png | `unsafe` | The Rust project |
| `miniz_oxide` 0.8.9 | Decompression under both, in two versions | neither | oyvindln, Frommi |
| `miniz_oxide` 0.9.1 | Decompression under both, in two versions | neither | oyvindln, Frommi |
| `once_cell` 1.21.4 | Part of the call path between JavaScript and WebAssembly | `unsafe` | Alex Kladov, Michal 'vorner' Vaner |
| `png` 0.18.1 | Reads the pixels of PNG files | neither | fintelia (image-rs), Aurelia Molzer |
| `simd-adler32` 0.3.10 | Checksum in fdeflate and miniz_oxide | `unsafe` | Marvin Countryman |
| `unicode-ident` 1.0.27 | Part of wasm-bindgen | `unsafe` | David Tolnay |
| `wasm-bindgen-shared` 0.2.129 | Part of wasm-bindgen | build script | Ingvar Stepanyan, daxpedda, Guy Bedford |
| `wasm-bindgen` 0.2.129 | The binding between JavaScript and WebAssembly | `unsafe`, build script | Ingvar Stepanyan, daxpedda, Guy Bedford |

The 76 from npm: `@babel/runtime@7.29.20`, `@jimp/bmp@0.14.0`, `@jimp/core@0.14.0`, `@jimp/custom@0.14.0`,
`@jimp/gif@0.14.0`, `@jimp/jpeg@0.14.0`, `@jimp/plugin-blit@0.14.0`, `@jimp/plugin-blur@0.14.0`,
`@jimp/plugin-circle@0.14.0`, `@jimp/plugin-color@0.14.0`, `@jimp/plugin-contain@0.14.0`, `@jimp/plugin-cover@0.14.0`,
`@jimp/plugin-crop@0.14.0`, `@jimp/plugin-displace@0.14.0`, `@jimp/plugin-dither@0.14.0`, `@jimp/plugin-fisheye@0.14.0`,
`@jimp/plugin-flip@0.14.0`, `@jimp/plugin-gaussian@0.14.0`, `@jimp/plugin-invert@0.14.0`, `@jimp/plugin-mask@0.14.0`,
`@jimp/plugin-normalize@0.14.0`, `@jimp/plugin-print@0.14.0`, `@jimp/plugin-resize@0.14.0`,
`@jimp/plugin-rotate@0.14.0`, `@jimp/plugin-scale@0.14.0`, `@jimp/plugin-shadow@0.14.0`,
`@jimp/plugin-threshold@0.14.0`, `@jimp/plugins@0.14.0`, `@jimp/png@0.14.0`, `@jimp/tiff@0.14.0`, `@jimp/types@0.14.0`,
`@jimp/utils@0.14.0`, `@types/node@16.9.1`, `any-base@1.1.0`, `base64-js@1.5.1`, `bmp-js@0.1.0`, `buffer-equal@0.0.1`,
`buffer@5.7.1`, `centra@2.7.0`, `dom-walk@0.1.2`, `exif-parser@0.1.12`, `file-type@9.0.0`, `follow-redirects@1.16.3`,
`gifwrap@0.9.4`, `global@4.4.0`, `ieee754@1.2.1`, `image-q@4.0.0`, `is-function@1.0.2`, `jimp@0.14.0`, `jpeg-js@0.4.4`,
`load-bmfont@1.4.2`, `mime@1.6.0`, `min-document@2.19.2`, `minimist@1.2.8`, `mkdirp@0.5.6`, `omggif@1.0.10`,
`pako@1.0.11`, `parse-bmfont-ascii@1.0.6`, `parse-bmfont-binary@1.0.6`, `parse-bmfont-xml@1.1.6`, `parse-headers@2.0.6`,
`phin@2.9.3`, `phin@3.7.1`, `pixelmatch@4.0.2`, `pngjs@3.4.0`, `process@0.11.10`, `regenerator-runtime@0.13.11`,
`sax@1.8.1`, `timm@1.7.1`, `tinycolor2@1.6.0`, `utif@2.0.1`, `xhr@2.6.0`, `xml-parse-from-string@1.0.1`, `xml2js@0.5.0`,
`xmlbuilder@11.0.1`, `xtend@4.0.2`.

An exact pin (`"@avarok/contourist": "0.1.1"`) means that no later version reaches you before you choose it. It does not
fix the packages above; your lock file does.
