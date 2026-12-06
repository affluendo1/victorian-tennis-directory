#!/usr/bin/env bash
set -euo pipefail

association="$1"
phase="$2"
report="$3"
mkdir -p "$report"

case "$association:$phase" in
    brta:current)
        python scraper/sync_trols.py
        transition=data/brta/current/season_transition.json
        if [[ -f "$transition" ]]; then
            if python -c 'import json, sys; sys.exit(not json.load(open(sys.argv[1]))["previous_seasons"])' "$transition"; then
                python -m scraper.backfill_history --transition-file "$transition"
                python generate_archive_site_data.py --missing-only
            fi
            rm -f "$transition"
        fi
        python -m scraper.migrate_match_tiebreaks --build
        python scripts/refresh-brta-heartbeat.py
        python generate_site_data.py
        python generate_archive_site_data.py --catalog-only
        python scripts/build_clubs_index.py
        python scripts/build_scoreline_index.py
        cp data/brta/current/sync_status.json data/brta/current/last_check.json "$report/"
        ;;
    brta:watch)
        sections=()
        if [[ -n "${TARGET_SECTIONS:-}" ]]; then
            sections=(--sections "$TARGET_SECTIONS")
        fi
        python -m scraper.fast_sync --require-complete "${sections[@]}"
        python scripts/build_scoreline_index.py current
        cp data/brta/current/last_check.json "$report/"
        ;;
    brta:history)
        TROLS_HISTORY_MISSING_ONLY=1 python -m scraper.backfill_history
        python generate_archive_site_data.py --missing-only
        python scripts/build_scoreline_index.py archive
        python scripts/build_clubs_index.py
        ;;
    wdta:current|wdta:watch)
        bash scripts/check-wdta-current.sh "$report" --refresh-published --refresh
        python -m scraper.wdta_deploy --bundle "$report/bundle" --minimum-history 1500 --pack-grades
        python -m scraper.wdta_archive_inventory --check-recent 2023
        ;;
    wdta:history)
        python -m scraper.wdta_archive_inventory --out "$report/inventory.json" --save-source-capture "$report/source.json"
        python -m scraper.wdta_archive_backfill --inventory "$report/inventory.json" \
            --all-history --reviewed-formats "$report/source.json" \
            --max-seasons "${WDTA_HISTORY_BATCH:-2}" --workers 2 --out "$report/capture"
        shopt -s nullglob
        captures=()
        for manifest in "$report"/capture/*/wdta/manifest.json; do
            captures+=("${manifest%/wdta/manifest.json}")
        done
        if (( ${#captures[@]} )); then
            python -m scraper.wdta_rehearsal --capture "${captures[@]}" --extend-published --out "$report/bundle"
            node validation/check_wdta_rehearsal.js "$report/bundle" --archive-only > "$report/validation.json"
            python -m scraper.vtd_publish --association wdta --bundle "$report/bundle" --check --require-history
            if [[ "$(node -p 'require(process.argv[1]).revised' "$report/validation.json")" != '0' ]]; then
                python -m scraper.wdta_deploy --bundle "$report/bundle" --minimum-history 1500 --pack-grades
            fi
        fi
        python -m scraper.wdta_archive_inventory --source-capture "$report/source.json" --out "$report/inventory-after.json"
        python -m scraper.wdta_archive_inventory --out "$report/inventory-after.json" --check-recent 2023
        python - "$report/inventory-after.json" <<'PYTHON'
import json
from pathlib import Path
import shutil
import sys

latest = Path(sys.argv[1])
tracked = Path('data/wdta/archive-inventory.json')
if not tracked.is_file() or json.loads(latest.read_text())['competitions'] != json.loads(tracked.read_text())['competitions']:
    shutil.copyfile(latest, tracked)
PYTHON
        ;;
    *)
        echo "No production refresh adapter for $association ($phase)." >&2
        exit 1
        ;;
esac
