#!/usr/bin/env bash
# Runs potrace 2.1.8's own mocha suite against contourist, as a black box.
#
# The suite (GPL-2.0) is fetched at run time into a temporary directory and deleted afterwards;
# it is never committed, and nothing here prints its source. Only mocha's summary line is shown,
# plus, with --titles, each failing test's title and the first line of its assertion message.
#
#   compat/run-upstream-suite.sh [--titles] [--expect N]
set -euo pipefail

titles=0
expect=""
while [ $# -gt 0 ]; do
  case "$1" in
    --titles) titles=1 ;;
    --expect) expect="$2"; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

repo="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$repo/js/wasm/contourist_wasm_bg.wasm" ] || { echo "build the wasm first: npm run build:wasm" >&2; exit 1; }
[ -d "$repo/node_modules/jimp" ] || { echo "install dependencies first: npm ci" >&2; exit 1; }

work="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/contourist-upstream.XXXXXX")"
trap 'rm -rf "$work"' EXIT
cd "$work"

# Only test/ is extracted from the tag's archive; lib/ is never written to disk.
curl -fsSL https://codeload.github.com/tooolbox/node-potrace/tar.gz/refs/tags/v2.1.8 \
  | tar -xzf - --strip-components=1 node-potrace-2.1.8/test
[ -f test/test.js ] || { echo "the suite did not download" >&2; exit 1; }

npm init -y >/dev/null
npm install --silent --no-audit --no-fund mocha@6.2.3 should@13.2.3 should-sinon@0.0.6 sinon@7.5.0 lodash@4.17.21 >/dev/null 2>&1
# One jimp for the suite and the library: the suite's instanceof checks need the same module.
rm -rf node_modules/jimp
ln -s "$repo/node_modules/jimp" node_modules/jimp

mkdir -p lib/types
printf 'module.exports = require(%s);\n' "'$repo'" > lib/index.js
printf "module.exports = require('./index').Potrace;\n" > lib/Potrace.js
printf "module.exports = require('./index').Posterizer;\n" > lib/Posterizer.js
printf 'module.exports = require(%s);\n' "'$repo/js/histogram.js'" > lib/types/Histogram.js

cd test
summary="$(../node_modules/.bin/mocha test.js --reporter dot 2>&1 | grep -E '^\s+[0-9]+ (passing|failing|pending)' || true)"
echo "$summary"
if [ "$titles" -eq 1 ]; then
  ../node_modules/.bin/mocha test.js --reporter json 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s.slice(s.indexOf("{")));for(const f of j.failures)console.log("failing:",f.fullTitle,"--",String((f.err||{}).message||"").split("\n")[0])})'
fi
passing="$(echo "$summary" | sed -nE 's/^ *([0-9]+) passing.*/\1/p')"
failing="$(echo "$summary" | sed -nE 's/^ *([0-9]+) failing.*/\1/p')"
[ -z "$failing" ] || exit 1
[ -n "$passing" ] || exit 1
[ -z "$expect" ] || [ "$passing" -eq "$expect" ] || { echo "expected $expect passing" >&2; exit 1; }
