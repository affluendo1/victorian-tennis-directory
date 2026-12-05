# VTD TROLS watcher

One Worker polls TROLS and dispatches **Refresh VTD associations** on `main`
when a results table changes. The workflow checks due BRTA sections and
refreshes all current WDTA grades. A daily full workflow also covers rollover,
older results, and scorecard corrections that leave the index unchanged.
The weekly history workflow advances both archives.

The Worker checks up to 24 due BRTA sections every minute and up to 12 WDTA
grades every 15 minutes. WDTA rotates through every current grade, with a
complete initial sweep and a one-hour cooldown between WDTA-triggered runs.
One tick can share a single dispatch across both monitors. A later observation
waits for the previous run to finish before requesting another. Digests are
acknowledged only after a successful workflow.

## Deployment

1. Keep the existing `WATCH_STATE` KV binding and `GITHUB_DISPATCH_TOKEN` secret.
   GitHub requires **Actions: Read and write** for this repository. Keep the
   minute cron and leave public URLs disabled.
2. Confirm `refresh-associations.yml` is available on `main`. Deploy
   `worker.mjs` to the existing Worker and rename it to `vtd-trols-watcher`.
   Reuse the existing KV namespace to preserve cursors and pending runs.
3. Match a scheduled invocation's run ID to GitHub Actions. Verify both
   collectors completed and a later Worker invocation acknowledged the run.
4. For rollback during transition, set `VTD_LEGACY_DISPATCH=1` to use the
   previous dispatch targets while they are available. A configured WDTA
   proof ref continues to use its branch-specific state and validation job.

Published manifests live in `data/<association>/watch/trols.json`. The previous
manifest paths and `state` / `wdta-state` keys are read during migration.
State is written to `vtd:brta:state` and `vtd:wdta:state`, with an additional
key for the last shared refresh. A WDTA proof ref uses a branch suffix.
