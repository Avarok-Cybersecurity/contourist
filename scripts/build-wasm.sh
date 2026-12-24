#!/bin/sh
# Builds contourist-wasm for wasm32-unknown-unknown, generates the Node glue with wasm-bindgen
# (the CLI must equal the crate's pinned version) and optimises it for speed with wasm-opt.
# Output: js/wasm/ (contourist_wasm.js, contourist_wasm_bg.wasm, .d.ts), gitignored, shipped.
set -eu
cd "$(dirname "$0")/.."
OUT=js/wasm
WANT=$(sed -n 's/^wasm-bindgen = "=\(.*\)"/\1/p' crates/contourist-wasm/Cargo.toml)
HAVE=$(wasm-bindgen --version | awk '{print $2}')
if [ "$WANT" != "$HAVE" ]; then
  echo "build-wasm: wasm-bindgen CLI $HAVE does not match the crate's $WANT" >&2
  exit 1
fi
CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-4} cargo build --release --target wasm32-unknown-unknown -p contourist-wasm
rm -rf "$OUT"
wasm-bindgen --target nodejs --out-dir "$OUT" --out-name contourist_wasm \
  target/wasm32-unknown-unknown/release/contourist_wasm.wasm
if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -O3 --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
    --enable-mutable-globals --enable-reference-types --enable-multivalue \
    "$OUT/contourist_wasm_bg.wasm" -o "$OUT/contourist_wasm_bg.wasm"
else
  echo "build-wasm: wasm-opt not on PATH; the build is correct but unoptimised" >&2
fi
ls -l "$OUT/contourist_wasm_bg.wasm"
