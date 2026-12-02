#!/usr/bin/env bash
set -euo pipefail

bundle="$1"
message="$2"
source_capture="${3:-}"
python -m scraper.wdta_deploy --bundle "$bundle" --minimum-history 1500 --pack-grades
if [[ -n "$source_capture" ]]; then
    python -m scraper.wdta_archive_inventory --source-capture "$source_capture"
fi
python -m scraper.wdta_archive_inventory --check-recent 2023
git config user.name wdta-results-bot
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -- data/associations.json data/published/wdta data/site/wdta-trols-watch.json data/wdta
git commit -m "$message"
# A concurrent BRTA refresh must not be overwritten. Git rejects a stale base.
git push origin HEAD:main
gh api --method POST "repos/$GITHUB_REPOSITORY/pages/builds"
python -m scraper.wdta_deploy --verify 'https://affluendo1.github.io/victorian-tennis-directory/'
