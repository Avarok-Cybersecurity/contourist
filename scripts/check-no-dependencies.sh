#!/usr/bin/env bash
# contourist ships without dependencies: npm installs nothing with it, and its WebAssembly
# module links no crate that is not in this repository.
set -euo pipefail
cd "$(dirname "$0")/.."
node -e '
const manifest = require("./package.json");
for (const field of ["dependencies", "optionalDependencies", "peerDependencies", "bundleDependencies"]) {
  if (manifest[field] !== undefined) throw new Error(`package.json has ${field}`);
}'
tree=$(cargo tree --locked -p contourist-wasm --target wasm32-unknown-unknown --edges normal,build --prefix none --format '{p}')
if foreign=$(grep -v -E '^contourist-(wasm|core|decode) v' <<<"$tree"); then
  echo "::error::contourist-wasm links other crates:"
  echo "$foreign"
  exit 1
fi
echo "dependencies: none"
