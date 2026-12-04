# VTD TROLS watcher

The Worker polls the published section result indexes for scheduled matches
and missing results from today through four calendar days after play in
Melbourne. The first observation queues one sync to establish a baseline.
Afterward, changed tables trigger a targeted GitHub sync. The Worker saves
their fingerprints after GitHub reports success. A failed run gets retried.
The daily full sync continues to cover older results, detailed scorecard
corrections that leave the index unchanged, and season rollover.

Cloudflare Free runs the trigger once a minute. The watcher checks up to 24
sections per tick in groups of three and rotates through larger batches. It
pauses while a targeted sync is in progress. Worker logs show each check even
when no new data is published. GitHub and Pages take additional time.

## Deploy

1. In a terminal in this directory, run `npx wrangler login` and then
   `npx wrangler kv namespace create brta-trols-watch`.
2. Put the returned namespace ID in the `WATCH_STATE` entry in a local copy
   of `wrangler.jsonc`.
3. Run `npx wrangler deploy`. On GitHub, create a fine-grained token restricted
   to `affluendo1/victorian-tennis-directory` with **Actions: Read and write**. Run
   `npx wrangler secret put GITHUB_DISPATCH_TOKEN` and enter the token at its
   prompt.
4. Check `npx wrangler tail` for scheduled invocations and confirm the first
   targeted run appears in GitHub Actions. If no sections are due, the watcher
   logs zero checks until a fixture reaches its Melbourne match date.

The Worker has no public HTTP route. Keep credentials in Worker secrets.

## WDTA current results

WDTA has its own result URL, manifest and KV key. The cursor advances through
up to 12 grades every 15 minutes, including grades outside the match-day window.
The manifest includes every advertised current grade. A new deployment
establishes a complete sweep before dispatching. Scanning continues while a
workflow runs and during the one-hour dispatch cooldown.

The Worker dispatches `wdta-current-trial.yml`. Its daily run also covers
season rollover and scorecard edits that leave the results table unchanged.
The `wdta-10a-proof` branch validates the data without publishing it. Set
`WDTA_WATCH_REF` to that branch for a hosted trial. It uses an isolated KV key
and the branch's watch manifest. Production uses `main` and acknowledges only
successful workflows. See the repository README for the production release
gate.

To activate WDTA, put the trial's `bundle/current/trols-watch.json` on GitHub
main at `data/site/wdta-trols-watch.json` when publishing the reviewed current
dataset. Make sure the trial workflow is present on main, then set the Worker
variable `WDTA_TRIAL_ENABLED` to `1`. The WDTA manifest should be refreshed
with each reviewed publication so its match dates follow the current season.

The local end-to-end check invokes the scheduled handler in the Cloudflare
runtime, reads a live TROLS grade, starts the scraper through a local GitHub
test double and confirms the result digest in KV. With the Python requirements
installed, run it from the repository root as follows.

```sh
npm install --prefix /tmp/vtd-worker-test --no-save miniflare
NODE_PATH=/tmp/vtd-worker-test/node_modules node validation/check_wdta_live_watcher.mjs \
  data/site/wdta-trols-watch.json UA006 debug/wdta-live-watcher

NODE_PATH=/tmp/vtd-worker-test/node_modules node validation/check_wdta_live_sweep.mjs
```

For the hosted check, wait for a due WDTA grade and match the run ID in the
Worker log to a successful workflow dispatch on GitHub. Check a subsequent
Worker invocation acknowledged the finished run and that the scraper report
shows complete scorecards. The trial workflow stores reports as job artifacts.


## Association-scoped state

The watcher reads `data/brta/watch/trols.json` and `data/wdta/watch/trols.json`.
Publications also write the older manifest paths while the existing deployment
consumes them. Deploy to the current Worker and reuse its existing KV binding
to preserve schedules and dispatch permissions. The watcher reads legacy state
when its scoped key is absent and writes updated state to
`vtd:brta:state` or `vtd:wdta:state`, with a branch suffix for WDTA proof runs.
Verify a completed dispatch and the next scheduled tick for each association
before retiring the legacy paths or renaming the deployed Worker.
