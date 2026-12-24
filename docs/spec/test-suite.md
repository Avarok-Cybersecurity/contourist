# Running potrace's own test suite against a replacement

potrace's test suite is GPL-2.0 source, so the spec author did not read it.
This document says how to run it as a black box, so that contourist can be
checked against it without anyone on the clean side opening the file.

## What exists at the 2.1.8 tag

The tag `v2.1.8` of `github.com/tooolbox/node-potrace` was listed through the
GitHub API (`git/trees/v2.1.8?recursive=1`). Only names and sizes were
recorded. The `test/` directory holds:

| Path | Bytes |
|------|-------|
| `test/test.js` | 25,115 |
| `test/example-output.svg` | 19,435 |
| `test/example-output-posterized.svg` | 76,286 |
| `test/sources/Lenna.png` | 473,831 |
| `test/sources/clouds.jpg` | 18,772 |
| `test/sources/white-on-black.png` | 37,639 |
| `test/sources/yao.jpg` | 25,181 |
| `test/reference-copies/*.svg` | 19 files, 169 to 62,533 bytes |

The 19 reference copies:

- `output.svg`, `output-posterized.svg`;
- `posterized-bw-threshold-170.svg`, `posterized-clouds-white-40.svg`;
- `posterized-yao-black-threshold-{65,128,170}.svg`;
- `potrace-bw-black-threshold-{0,255}.svg`;
- `potrace-bw-threshold-{65,128,170}.svg`;
- `potrace-bw-white-threshold-{0,255}.svg`;
- `potrace-wb-black-threshold-{0,255}.svg`;
- `potrace-wb-threshold-128.svg`;
- `potrace-wb-white-threshold-{0,255}.svg`.

The other top-level entries are `lib/` (not opened), `package.json`,
`package-lock.json`, `README.md`, `LICENSE`, `.github/workflows/nodejs.yml`,
`.travis.yml`, `.editorconfig`, `.gitignore` and `.npmignore`.

package.json names the runner:

- the test script is `cd test && mocha test.js --reporter spec`;
- the devDependencies are `mocha ^6.1.4`, `should ^13.2.3`,
  `should-sinon 0.0.6`, `sinon ^7.3.2` and `lodash ^4.17.11`.

## What the suite loads (observed, not read)

The spec author ran mocha with a `require` hook (`reqhook.js`). The hook logs
the **module specifiers** that `test/test.js` passes to `require`, and nothing
else. They are:

- `lodash`, `assert`, `should`, `sinon`, `should-sinon`, `fs`, `jimp`;
- `../lib/Potrace`;
- `../lib/Posterizer`;
- `../lib/types/Histogram`;
- `../lib/index`.

So the suite expects a package-shaped directory with these paths next to
`test/`:

```
<root>/lib/index.js            -> the module (trace, posterize, Potrace, Posterizer)
<root>/lib/Potrace.js          -> the Potrace class
<root>/lib/Posterizer.js       -> the Posterizer class
<root>/lib/types/Histogram.js  -> the histogram class (constructed by the tests)
<root>/test/...                -> the files listed above, unmodified
```

The suite requires `jimp` from its own `node_modules`. The Jimp instance must
be the **same module instance** the library uses. A second, separately
installed copy of jimp 0.14 made the suite fail with
`Error: Unsupported image source`, presumably because an `instanceof Jimp`
check fails across the two copies.

## Procedure (no one reads the test files)

1. Create an empty directory `suite/`, and `suite/test/` with the subfolders
   `sources/` and `reference-copies/`.
2. Download every blob under `test/` at tag `v2.1.8` with the GitHub contents
   API, straight to disk, without displaying it:

   ```
   for f in $(gh api "repos/tooolbox/node-potrace/git/trees/v2.1.8?recursive=1" \
       --jq '.tree[] | select(.type=="blob") | select(.path|startswith("test/")) | .path'); do
     gh api "repos/tooolbox/node-potrace/contents/$f?ref=v2.1.8" \
       -H "Accept: application/vnd.github.raw" > "suite/$f"
   done
   ```

3. In `suite/`, run `npm init -y` and
   `npm i mocha@6 should@13 should-sinon@0.0.6 sinon@7 lodash@4`. Make
   `suite/node_modules/jimp` a symlink to the same jimp the implementation
   under test loads.
4. Create the shims. Each is one line that re-exports from the implementation
   under test:
   - `lib/index.js` -> `module.exports = require('<impl>')`
   - `lib/Potrace.js` -> `module.exports = require('./index').Potrace`
   - `lib/Posterizer.js` -> `module.exports = require('./index').Posterizer`
   - `lib/types/Histogram.js` -> the implementation's histogram class. potrace
     does not export one from its entry point. For the baseline run, the spec
     author pointed this shim at the installed package's
     `lib/types/Histogram` by path, without opening it.
5. From `suite/test`, run
   `../node_modules/.bin/mocha test.js --reporter dot 2>&1 | grep -E "^\s+[0-9]+ (passing|failing|pending)"`.
   Do **not** print the full output. Failure output can include assertion
   diffs, and stack frames can quote lines of `test.js`.
6. To find out which tests fail without reading them, use
   `--reporter json` and extract only the `title` and `fullTitle` fields.
   These are test names, which are interface descriptions, not code.

## Baseline result

Run once against potrace 2.1.8 itself, through the shims above (Node
v22.23.2):

```
  42 passing (917ms)
```

There were 42 tests, 0 failing and 0 pending.

Earlier attempts failed while the shims were being set up: a missing deep
path, then the duplicate-jimp problem. From those attempts the spec author
viewed only these:

- the hook's specifier lines;
- the count of lines in the log;
- one error message line (`Error: Unsupported image source`).

The log files were deleted unread. `SOURCES.md` records this.

## Notes for contourist

- The suite imports `lib/types/Histogram` directly. Contourist has two
  choices:
  - provide a compatible histogram class: its prototype names are listed in
    `02-bitmap.md`, and its behaviour is specified only as far as
    `getStats`, the dominant colour and the multilevel search are observable;
  - accept failures in whatever tests use it. Their titles can be listed with
    the JSON reporter.
- The suite compares against the `reference-copies/*.svg`. These are SVGs
  produced by potrace, and they are data. A replacement matching the golden
  corpus byte for byte should match them, provided Jimp decodes `Lenna.png`,
  `clouds.jpg`, `yao.jpg` and `white-on-black.png` to the same RGBA.
- mocha 6 and sinon 7 install cleanly on Node 22.
