#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/data
cp index.html 404.html manifest.webmanifest sw.js data.js BRTA-Power-Ratings-Reference.md dist/
cp -R assets web extras dist/
cp data/associations.json dist/data/
cp -R data/brta dist/data/
if [[ -d data/wdta ]]; then cp -R data/wdta dist/data/; fi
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
# Fit WDTA scorecards and generated indexes within the private Site's asset limit.
python - <<'PY'
import gzip
import json
from pathlib import Path
from scraper.wdta_adjudication import apply_to_snapshot

root = Path('dist')
registry = json.loads((root / 'data/associations.json').read_text())
brta = next(source for source in registry['associations'] if source['id'] == 'brta')
wdta = next(source for source in registry['associations'] if source['id'] == 'wdta')
archive_base = wdta.get('archive_base')

# The Preview asset limit leaves the much larger BRTA archive on GitHub Pages.
if not (root / 'data/archive/catalog.json').is_file():
    brta['archive_base'] = 'https://affluendo1.github.io/victorian-tennis-directory/data/archive/'

if (root / 'data/brta/player-search.json.gz').is_file():
    brta['career_index_base'] = 'data/brta/'

def pack(source):
    target = source.with_suffix('.json.gz')
    if not source.is_file() and target.is_file():
        return
    target.write_bytes(gzip.compress(source.read_bytes(), compresslevel=6, mtime=0))
    source.unlink()

if archive_base:
    catalogue = json.loads((root / archive_base / 'catalog.json').read_text())
    for season in catalogue['seasons']:
        for grade in season['sections']:
            path = root / grade['data_path']
            if season.get('is_current'):
                packed = path.with_suffix('.json.gz')
                data = json.loads(path.read_bytes() if path.is_file() else gzip.decompress(packed.read_bytes()))
                if apply_to_snapshot(data):
                    path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
            pack(path)
if wdta.get('catalog'):
    snapshot = (root / wdta['catalog']).parent
    packed = []
    for scope in ('archive', 'current'):
        for source in sorted((snapshot / scope).glob('*.json')):
            if source.name == 'catalog.json' or source.stat().st_size < 125_000:
                continue
            pack(source)
            packed.append(source.relative_to(snapshot).as_posix())
    wdta['packed_json'] = packed
(root / 'data/associations.json').write_text(json.dumps(registry, ensure_ascii=False, indent=2) + '\n')
PY
