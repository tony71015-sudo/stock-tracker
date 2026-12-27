#!/usr/bin/env bash
# Minify only the built GitHub Pages copy. Keep source files readable and unchanged.
# This is a deterministic performance optimization; no AI or paid API is used.
set -euo pipefail
SITE_DIR="${1:?Usage: minify_pages_assets.sh SITE_DIR}"
if [ ! -f "$SITE_DIR/index.html" ]; then
  echo "::error::Missing site index: $SITE_DIR/index.html"
  exit 1
fi

# Pin a maintained esbuild release. Install tools outside the repository.
TOOL_DIR="${RUNNER_TEMP:-/tmp}/trade-compass-free-build-tools"
npm install --prefix "$TOOL_DIR" --no-save --no-audit --no-fund esbuild@0.28.2
ESBUILD="$TOOL_DIR/node_modules/.bin/esbuild"

changed=0
saved=0
for asset in "$SITE_DIR"/*.js "$SITE_DIR"/*.css; do
  [ -f "$asset" ] || continue
  original_size="$(wc -c < "$asset")"
  optimized="$asset.free-optimized"
  "$ESBUILD" "$asset" --minify-whitespace --charset=utf8 --log-level=error --outfile="$optimized"
  new_size="$(wc -c < "$optimized")"
  if [ "$new_size" -lt "$original_size" ]; then
    mv "$optimized" "$asset"
    changed=$((changed + 1))
    saved=$((saved + original_size - new_size))
    echo "MINIFIED $(basename "$asset"): $original_size -> $new_size bytes"
  else
    rm "$optimized"
  fi
done

for script in "$SITE_DIR"/*.js; do
  [ -f "$script" ] || continue
  node --check "$script"
done

echo "PASS: Optimized $changed static assets, saved $saved uncompressed bytes"
