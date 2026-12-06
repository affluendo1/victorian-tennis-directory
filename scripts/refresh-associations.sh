#!/usr/bin/env bash
set -euo pipefail

mode="$1"
reports="$2"
if [[ "$mode" == erta-preview ]]; then
    exec bash scripts/refresh-association.sh erta preview "$reports/erta-preview"
fi
if [[ "$mode" == wdta-backfill ]]; then
    if [[ "$(python -c 'import json; print(any(row["status"] == "published" and row.get("production_collector") == "wdta" for row in json.load(open("data/associations.json"))["associations"]))')" != True ]]; then
        echo "WDTA publication is not configured." >&2
        exit 1
    fi
    WDTA_HISTORY_BATCH=4 exec bash scripts/refresh-association.sh wdta history "$reports/wdta-history"
fi
case "$mode" in
    all) phases=(current history) ;;
    current|watch|history) phases=("$mode") ;;
    *) echo "Unknown refresh mode: $mode" >&2; exit 2 ;;
esac

adapters=$(python - <<'PY'
import json

with open("data/associations.json") as handle:
    registry = json.load(handle)
for association in sorted(registry["associations"], key=lambda row: row["id"]):
    if association["status"] == "published" and association.get("production_collector"):
        print(association["id"], association["production_collector"])
PY
)
if [[ -z "$adapters" ]]; then
    echo "No published associations have a production collector." >&2
    exit 1
fi
declare -A failed=()
for phase in "${phases[@]}"; do
    while read -r association collector; do
        if [[ -n "${failed[$association]:-}" ]]; then continue; fi
        echo "::group::$association $phase"
        if ! bash scripts/refresh-association.sh "$collector" "$phase" "$reports/$association-$phase"; then
            echo "::endgroup::"
            echo "::error::$association $phase failed validation or collection."
            failed[$association]=1
            continue
        fi
        echo "::endgroup::"
        if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
            printf -- '- **%s** %s collected and validated\n' "${association^^}" "$phase" >> "$GITHUB_STEP_SUMMARY"
        fi
    done <<< "$adapters"
done

if (( ${#failed[@]} )); then exit 1; fi
