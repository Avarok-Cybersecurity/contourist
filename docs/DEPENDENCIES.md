# Dependencies

contourist brings no other package. This counts all levels, what npm installs and what is built into the files, 64-bit
Linux, in the same way for each on 31 December 2026:

| | packages besides itself |
|---|---:|
| contourist 0.2.0 | 0 |
| contourist 0.1.1 | 90 |
| potrace 2.1.8 | 76 |

potrace's 76 are [`jimp`](https://www.npmjs.com/package/jimp) 0.14 and the 75 packages it brings, which read image files.
contourist 0.1.1 had the same 76, and 14 Rust crates in its WebAssembly. Now it reads PNG and JPEG files itself
([crates/contourist-decode/](../crates/contourist-decode/src/lib.rs), without `unsafe`), with Node's own zlib for PNG data.
CI fails if a dependency comes back (`scripts/check-no-dependencies.sh`), and installs the packed package with npm 10 and
11, pnpm, Yarn 1 and Yarn 4: nothing may come with it and none of them may print a warning (`scripts/check-install.mjs`).

## Jimp, if you want it

| You need it for | Install |
|---|---|
| BMP, GIF and TIFF files; PNG and JPEG files that are damaged | `npm install --save-exact jimp@0.14.0` |

contourist loads Jimp the first time such a file comes, and never otherwise. Without it, your callback gets an error with
this command in it, and `err.code` is `ERR_JIMP_NOT_INSTALLED`. The package names Jimp as optional
(`peerDependenciesMeta`), so that pnpm and Yarn let contourist see it; no package manager installs it for that. Use 0.14.0,
because that is the version whose pixels potrace gives. On Node 20, Yarn 1 refuses Jimp 0.14, with contourist as with
potrace, because a package under it asks for Node 22; `yarn add --ignore-engines` installs it.

## The pin

An exact pin (`"@avarok/contourist": "0.2.0"`) means that no later version reaches you before you choose it.
