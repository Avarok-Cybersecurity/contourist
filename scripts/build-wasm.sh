#!/bin/sh
# Builds contourist-wasm for wasm32-unknown-unknown and optimises it for speed with wasm-opt.
# Output: js/wasm/contourist_wasm_bg.wasm, gitignored, shipped. It is linked twice: the first
# link exports everything and shows what Rust called the crate's entry points, and the second
# exports only those.
set -eu
cd "$(dirname "$0")/.."
OUT=js/wasm
TARGET=wasm32-unknown-unknown
BUILT="target/$TARGET/release/contourist_wasm.wasm"
link() {
  CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-4} cargo rustc --release --lib --target "$TARGET" -p contourist-wasm -- \
    -Csymbol-mangling-version=v0 "$@"
}
link -Clink-arg=--export-all
set --
for name in $(grep -o '^pub extern "C" fn [a-z_]*' crates/contourist-wasm/src/lib.rs | sed 's/.* //'); do
  symbol=$(node scripts/wasm-symbol.mjs "$BUILT" "$name")
  set -- "$@" "-Clink-arg=--export=$symbol"
done
link "$@"
rm -rf "$OUT"
mkdir -p "$OUT"
cp "$BUILT" "$OUT/contourist_wasm_bg.wasm"
if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -O3 --strip-debug --strip-producers --enable-bulk-memory --enable-nontrapping-float-to-int \
    --enable-sign-ext --enable-mutable-globals --enable-reference-types --enable-multivalue \
    "$OUT/contourist_wasm_bg.wasm" -o "$OUT/contourist_wasm_bg.wasm"
else
  echo "build-wasm: wasm-opt not on PATH; the build is correct but unoptimised" >&2
fi
ls -l "$OUT/contourist_wasm_bg.wasm"
