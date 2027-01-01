#!/usr/bin/env bash
# Packs the package, installs the tarball into an empty project, and traces and posterizes one
# golden image through it: the shipped files list must carry everything the package needs.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$repo/js/wasm/contourist_wasm_bg.wasm" ] || { echo "build the wasm first: npm run build:wasm" >&2; exit 1; }
work="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/contourist-pack.XXXXXX")"
trap 'rm -rf "$work"' EXIT

tarball="$(cd "$repo" && npm pack --silent --pack-destination "$work")"
tar -tzf "$work/$tarball" | sort > "$work/contents.txt"
for need in package/js/index.js package/js/index.d.ts package/js/wasm.js \
  package/js/wasm/contourist_wasm_bg.wasm package/LICENSE-MIT package/LICENSE-APACHE package/NOTICE package/THIRD-PARTY-NOTICES.md; do
  grep -qx "$need" "$work/contents.txt" || { echo "the tarball lacks $need" >&2; exit 1; }
done
if grep -E '^package/(crates|test|compat|bench|docs|target)/' "$work/contents.txt"; then
  echo "the tarball carries development files" >&2
  exit 1
fi

cd "$work"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "./$tarball"
[ "$(ls node_modules node_modules/@avarok | tr '\n' ' ')" = "node_modules: @avarok  node_modules/@avarok: contourist " ] || { echo "another package was installed" >&2; exit 1; }
cp "$repo/docs/spec/golden/disc_r8.png" "$repo/docs/spec/golden/glyph_A_q90.jpg" .
node -e '
const assert = require("node:assert");
const potrace = require("@avarok/contourist");
assert.deepStrictEqual(Object.keys(potrace), ["trace", "posterize", "Potrace", "Posterizer"]);
potrace.trace("disc_r8.png", (err, svg) => {
  assert.ifError(err);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+"/);
  assert.match(svg, /<path d="M/);
  potrace.posterize("glyph_A_q90.jpg", { steps: 2 }, (err2, svg2) => {
    assert.ifError(err2);
    assert.match(svg2, /fill-opacity/);
    console.log("pack smoke: ok");
  });
});
'
echo "$tarball: $(wc -l < contents.txt | tr -d ' ') files"
