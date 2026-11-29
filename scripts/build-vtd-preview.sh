#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/data
cp index.html 404.html manifest.webmanifest sw.js data.js BRTA-Power-Ratings-Reference.md dist/
cp -R assets web extras dist/
cp data/associations.json dist/data/
cp -R data/brta dist/data/
cp -R data/current data/site dist/data/
if [[ -d data/published ]]; then
  cp -R data/published dist/data/
fi
