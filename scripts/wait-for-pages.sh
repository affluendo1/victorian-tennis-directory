#!/usr/bin/env bash
set -euo pipefail

repo="$1"
revision="$2"
deadline=$((SECONDS + 1800))
retry_after=0

while (( SECONDS < deadline )); do
    if runs=$(gh api --method GET "repos/$repo/actions/runs" \
        -f head_sha="$revision" -f event=dynamic -F per_page=30); then
        if jq -e --argjson after "$retry_after" '
            any(.workflow_runs[]; .name == "pages build and deployment" and .id > $after and .conclusion == "success")
        ' <<<"$runs" >/dev/null; then
            exit 0
        fi

        if jq -e '
            [.workflow_runs[] | select(.name == "pages build and deployment")] as $pages
            | ($pages | length) > 0 and all($pages[]; .conclusion == "cancelled")
        ' <<<"$runs" >/dev/null; then
            latest=$(gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha')
            if [[ "$latest" != "$revision" ]]; then exit 0; fi
        fi

        failed=$(jq -r '
            [.workflow_runs[] | select(.name == "pages build and deployment" and .conclusion != "cancelled")]
            | max_by(.id) | select(.status == "completed" and .conclusion == "failure") | .id // empty
        ' <<<"$runs")
        if [[ -n "$failed" && "$failed" != "$retry_after" ]]; then
            if (( retry_after )); then
                echo "GitHub Pages failed again after a rebuild (run $failed)." >&2
                exit 1
            fi
            latest=$(gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha')
            if [[ "$latest" != "$revision" ]]; then
                # A newer main commit owns the deployment. The live data verifier
                # still has to confirm this refresh before declaring success.
                exit 0
            fi
            echo "Retrying the failed Pages deployment from run $failed."
            gh api --method POST "repos/$repo/pages/builds" >/dev/null
            retry_after="$failed"
        fi
    fi
    sleep 15
done

echo "GitHub Pages did not complete deployment for $revision within 30 minutes." >&2
exit 1
