#!/usr/bin/env bash
# Rebuilds package-lock.json from scratch.
#
# npm drops the platform-specific builds of Rollup and esbuild from the
# lockfile whenever it updates an existing one (npm/cli#4828). A fresh
# clone then can't run Vite or Vitest. Building the lockfile in an empty
# folder avoids the bug and leaves your node_modules alone.
#
# Run it after adding or removing a package: npm run rebuild-lockfile
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cd "$root"
git ls-files --cached --others --exclude-standard -- 'package.json' '*/package.json' |
  while read -r file; do
    mkdir -p "$work/$(dirname "$file")"
    cp "$file" "$work/$file"
  done

(cd "$work" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund >/dev/null)

entries=$(grep -c '"node_modules/@rollup/rollup-' "$work/package-lock.json" || true)
if [ "$entries" -eq 0 ]; then
  echo "Rebuilt lockfile is still missing Rollup's platform builds; not replacing it." >&2
  exit 1
fi

cp "$work/package-lock.json" "$root/package-lock.json"
echo "package-lock.json rebuilt ($entries Rollup platform builds listed)."
