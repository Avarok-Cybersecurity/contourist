#!/usr/bin/env bash
# CI guards: every tracked source file is at most 250 lines, both crate roots forbid unsafe
# code, "unsafe" appears nowhere else in the crate sources, and no committed text carries a
# local machine path.
set -euo pipefail
limit=250
offenders=0
fail() { echo "::error$1::$2"; offenders=$((offenders + 1)); }
while IFS= read -r file; do
  lines=$(wc -l < "$file" | tr -d '[:space:]')
  if [ "$lines" -gt "$limit" ]; then
    fail " file=${file}" "${file} has ${lines} lines (limit ${limit})"
  fi
done < <(git ls-files '*.rs' '*.js' '*.mjs' '*.ts' '*.sh' '*.yml' '*.md' ':!:CHANGELOG.md' ':!:docs/spec/**')
roots=(crates/contourist-core/src/lib.rs crates/contourist-decode/src/lib.rs crates/contourist-wasm/src/lib.rs)
for root in "${roots[@]}"; do
  grep -q '^#!\[forbid(unsafe_code)\]$' "$root" || fail " file=${root}" "${root} lacks #![forbid(unsafe_code)]"
done
if git grep -n unsafe -- 'crates/*.rs' | grep -v -E '^crates/contourist-(core|decode|wasm)/src/lib\.rs:[0-9]+:#!\[forbid\(unsafe_code\)\]$'; then
  fail "" "unsafe (code or lint attribute) appears in crate sources outside the forbid lines"
fi
local_paths='/private/t[m]p|/U[s]ers/|/home/[a-z]'
if git grep -n -I -E "$local_paths"; then
  fail "" "a committed file contains a local machine path"
fi
bash scripts/check-pins.sh || offenders=$((offenders + 1))
[ "$offenders" -eq 0 ] || { echo "${offenders} guard failure(s)"; exit 1; }
echo "guards: all clear"
