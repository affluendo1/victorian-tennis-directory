#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/data
cp index.html 404.html manifest.webmanifest sw.js data.js BRTA-Power-Ratings-Reference.md dist/
cp -R assets web extras dist/
cp data/associations.json dist/data/
cp -R data/brta dist/data/
cp -R data/current data/site dist/data/
# The career index points into archive/site for past section scorecards.
if [[ -d data/archive ]]; then
  mkdir -p dist/data/archive
  find data/archive -maxdepth 1 -type f -exec cp -t dist/data/archive -- {} +
  for tree in site club-participation; do
    if [[ -d "data/archive/$tree" ]]; then cp -R "data/archive/$tree" dist/data/archive/; fi
  done
fi
if [[ -d data/published ]]; then
  cp -R data/published dist/data/
fi
