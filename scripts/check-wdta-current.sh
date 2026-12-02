#!/usr/bin/env bash
set -euo pipefail
trial_dir=$(realpath -m -- "$1")
shift
cd "$(dirname "$0")/.."
mkdir -p "$trial_dir"
capture_dir="$trial_dir/capture"
archive_captures=()
publication_mode=()
while (( $# )); do
    case "$1" in
        --archive-capture) archive_captures+=("$(realpath -- "$2")"); shift 2 ;;
        --replay-capture) capture_dir=$(realpath -- "$2"); shift 2 ;;
        --refresh-published) publication_mode=(--refresh-published); shift ;;
        *) break ;;
    esac
done
if [[ "$capture_dir" == "$trial_dir/capture" ]]; then
    collector=(python -m scraper.trols_collect --associations wdta --history current --out "$capture_dir")
    if ! "${collector[@]}" --card-workers 4 "$@"; then
        if ! python - "$capture_dir/wdta/manifest.json" <<'PYTHON'
import json
import sys

with open(sys.argv[1]) as handle:
    errors = json.load(handle)['errors']
sys.exit(not errors or not all('429' in row['error'] for row in errors))
PYTHON
        then exit 1; fi
        echo 'TROLS rate limited some pages. Reusing verified captures and retrying after a cooldown.'
        sleep 90
        retry=()
        for option in "$@"; do
            if [[ "$option" != --refresh ]]; then retry+=("$option"); fi
        done
        "${collector[@]}" --card-workers 1 "${retry[@]}"
    fi
elif (( $# )); then
    echo "Collector options are only available for a fresh capture." >&2
    exit 2
fi
python - "$trial_dir" "$capture_dir" <<'PY'
import json
import sys
from pathlib import Path
from urllib.parse import quote

from scraper.club_directory import club_options

root = Path(sys.argv[1])
capture = Path(sys.argv[2]) / 'wdta'
manifest = json.loads((capture / 'manifest.json').read_text())
expected = {(s['competition_code'], s['value'], grade['value'])
            for s in manifest['seasons'] for grade in s['sections']}
collected = {tuple(s['id'].split(':')[i] for i in (1, 3)) for s in manifest['sections']}
missing = sorted(f'{comp}/{season}/{grade}' for comp, season, grade in expected
                 if (quote(f'{comp}/{season}', safe=''), grade) not in collected)
unexpected = sorted(collected - {(quote(f'{comp}/{season}', safe=''), grade)
                                for comp, season, grade in expected})
missing_competitions = sorted({row['value'] for row in manifest['competition_options']} -
                              {row['competition_code'] for row in manifest['seasons']})
mismatches = [s['id'] for s in manifest['sections'] if s['matches_available'] != s['matches_collected']]
club_expected = {value for _, value in club_options((capture / manifest['club_directory']['raw_path']).read_text())}
club_collected = {club['native_id'] for club in manifest['clubs']}
missing_clubs = sorted(club_expected - club_collected)
summary = dict(competitions=len(manifest['seasons']), grades=len(manifest['sections']),
               fixture_cards=sum(s['matches_collected'] for s in manifest['sections']),
               clubs=len(club_collected), missing_clubs=missing_clubs, finished=manifest['finished'],
               errors=manifest['errors'], missing=missing, unexpected=unexpected,
               missing_competitions=missing_competitions, mismatches=mismatches)
(root / 'coverage.json').write_text(json.dumps(summary, indent=2) + '\n')
if (not manifest['complete'] or missing or unexpected or missing_competitions or
        len(collected) != len(manifest['sections']) or mismatches or missing_clubs):
    sys.exit('WDTA current-season grade, fixture-card or club coverage validation failed')
PY
if (( ${#publication_mode[@]} && !${#archive_captures[@]} )); then
    python - "$capture_dir" > "$trial_dir/rollover-seasons.txt" <<'PY'
import sys
from pathlib import Path
from scraper.trols_sources import REGISTRY
from scraper.vtd_stage import read_json

manifest = read_json(Path(sys.argv[1]) / 'wdta/manifest.json')
source = {(row['competition_code'], row['value']) for row in manifest['seasons']}
profile = next(row for row in read_json(REGISTRY)['associations'] if row['id'] == 'wdta')
catalogue = read_json(REGISTRY.parent.parent / profile['catalog'])['catalog']
previous = {(row['competition_code'], row['season_id']) for row in catalogue}
for competition, season in sorted(previous - source):
    print(competition, season)
PY
    while read -r competition season; do
        rollover="$trial_dir/rollover-$season"
        python -m scraper.trols_collect --associations wdta --history past --competition-codes "$competition" \
            --season-ids "$season" --limit-clubs 0 --card-workers 4 --out "$rollover"
        archive_captures+=("$rollover")
    done < "$trial_dir/rollover-seasons.txt"
fi
python -m scraper.wdta_rehearsal "${publication_mode[@]}" --capture "$capture_dir" "${archive_captures[@]}" --out "$trial_dir/bundle"
python - "$trial_dir" "$capture_dir" "${archive_captures[@]}" <<'PY'
import json
import sys
from pathlib import Path

root = Path(sys.argv[1])
capture = Path(sys.argv[2]) / 'wdta'
bundle = root / 'bundle'
manifest = json.loads((capture / 'manifest.json').read_text())
catalogue = json.loads((bundle / 'catalog.json').read_text())
clubs = json.loads((bundle / 'current/club-foundation.json').read_text())
if ({club['native_club_id'] for club in clubs['clubs'] if club.get('in_current_directory', True)}
        != {club['native_id'] for club in manifest['clubs']}):
    sys.exit('WDTA club directory did not round-trip through the club builder')
paths = {row['section_code']: row['data_path'] for row in catalogue['catalog']}
archive = json.loads((bundle / 'archive/catalog.json').read_text())
paths.update((row['section_code'], row['data_path'])
             for season in archive['seasons'] for row in season['sections'])
for source in [capture, *(Path(path) / 'wdta' for path in sys.argv[3:])]:
    for row in json.loads((source / 'manifest.json').read_text())['sections']:
        grade = json.loads((source / row['path']).read_text())
        code = grade['native_id']
        if source != capture:
            code = grade['native_season_id'] + '-' + code
        payload = json.loads((bundle / paths[code]).read_text())
        imported = {fixture['fixtureId'] for key in ('upcomingFixtures', 'results')
                    for group in payload[key] for fixture in group['fixtures']}
        missing = {card['native_id'] for card in grade['matches']} - imported
        if missing:
            sys.exit(f'{code}: missing imported fixture cards: {", ".join(sorted(missing))}')
PY
node validation/check_wdta_watcher.mjs "$capture_dir" "$trial_dir/bundle"
node validation/check_wdta_rehearsal.js "$trial_dir/bundle" --write > "$trial_dir/calibration.json"
if (( ${#archive_captures[@]} || ${#publication_mode[@]} )); then
    python -m scraper.vtd_publish --association wdta --bundle "$trial_dir/bundle" --check --require-history
else
    # Scheduled runs validate the current capture without treating it as a release bundle.
    python - "$trial_dir/bundle" <<'PYTHON'
import sys
from pathlib import Path

from scraper.vtd_publish import load_reviewed_bundle

load_reviewed_bundle(Path(sys.argv[1]).resolve(), 'wdta')
print('Validated WDTA current-season bundle')
PYTHON
fi
