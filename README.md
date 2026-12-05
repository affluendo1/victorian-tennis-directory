# Victorian Tennis Directory

An independent directory for Victorian club tennis results, standings, fixtures and player ratings. Browse BRTA sections and WDTA grades, alongside your own Custom Competitions. [Open VTD](https://affluendo1.github.io/victorian-tennis-directory/).

- Pick a competition and draw to see scorecards, the ladder and upcoming fixtures.
- Use **Players** to browse draw ratings or look up a player’s career.
- Use **Clubs** for venues, team stats and participation, or create your own
  section in **Custom Competitions**.
- See **Settings → Changelog** for release notes.

Melody powers the default ratings and Orchestra handles match predictions. The
[full site reference](VTD-Technical-Reference.md) covers the models, data,
exports and development. It’s also downloadable from **Settings → Methodology**.

## Run locally

```sh
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The site uses the checked-in data
and requires no frontend build. See the [reference](VTD-Technical-Reference.md#run-locally)
for tests and data regeneration.

Results are sourced from TROLS as entered. VTD is independent of the associations it covers, Tennis Australia and UTR.
## Association configuration

The association registry in
`data/associations.json` controls Home cards, available routes, names, logos,
division terminology, data locations and archive searches. Staged associations can display an overview on Home while their statistics are prepared.

### Capture and inspect an association

```sh
python -m scraper.trols_collect --associations wdta --history current --out debug/trols-associations
python -m scraper.vtd_stage --association wdta --capture debug/trols-associations --out debug/vtd-staging
```

The shared collector discovers native competition, season and division identifiers
from public TROLS controls. It stores original HTML, scorecard components, draws,
ladder tables and collection errors under the association namespace. Staging
preserves that evidence for scoring and importer review.

### Connect a reviewed statistics bundle

1. Verify the association's scoring contracts, official team points, draws,
   pending or abandoned results and finals stages before classifying scorecards as
   rating evidence. Use the explicit match contracts in
   `web/models/competition-formats.js` and the validation in
   `web/models/association-import.js`.
2. Build a reviewed bundle outside the production data directory. Include
   `catalog.json` with the association ID, current sections and a default section,
   plus `archive/catalog.json`, `archive/player-search.json`, `archive/clubs.json`
   and `current/club-foundation.json`. Supply the archive search and analytics
   indexes supported by the association. Section file paths in the catalogues
   and search indexes are relative to the bundle root.
3. Validate the bundle with
   `python -m scraper.vtd_publish --association wdta --bundle debug/reviewed-wdta --check`.
   Run the same command without `--check` to install the snapshot and update its
   registry entry. Review and commit the snapshot and registry together.
4. Test the new association's results, archive and search on a preview before
   deploying. Each section declares its association, competition rules and
   schedule, including finals stages where applicable.

**Refresh VTD associations** reads the association registry and runs each
published association's production adapter. The daily run refreshes all current
competitions. The weekly history run checks BRTA's historical inventory and
advances the WDTA archive up to two seasons at a time. The manual `all` mode
runs both phases. Each phase uses the association's own checks and published
data format. An association joins this workflow once its production adapter
supports current results and history and its registry entry is published.

Only runs on `main` can publish. A failed collector prevents the shared run
from replacing the last verified snapshot. The proof branch runs the same
collectors and validation without publishing.

The BRTA overview includes the official Saturday junior club award snapshot.
Refresh it with `python -m scraper.brta_awards` before rebuilding. The importer
preserves source order, ties and points precision from TROLS.


### WDTA current-season collection

```sh
bash scripts/check-wdta-current.sh debug/wdta-trial
```

The full trial verifies all advertised grades and fixture cards before model
calibration, then validates the resulting catalogue for publication. Reuse the
output directory to resume an interrupted capture. Pass `--refresh` for a fresh
source check. The WDTA workflow validates all current competition selectors,
grades, linked scorecards and clubs. It runs on a daily schedule and can be
dispatched by the Worker. The `wdta-10a-proof` branch runs validation only.
Production publication requires an active published WDTA bundle on `main`,
`WDTA_PUBLISH_ENABLED=1`, at least 1,500 archived grades, and complete coverage
of published historical grades from 2023 onward. The workflow verifies the live
Pages catalogues, timestamp and every current grade before reporting success.

The model check tunes confidence on earlier rounds, picks Baton routing on the
penultimate eligible round per grade, and reports log loss on the last eligible
round. It checks completed scorecards against editable section backups. From the
private preview checkout, install the reviewed data with
`python -m scraper.vtd_publish --association wdta --bundle /path/to/wdta-trial/bundle`.

For a bounded current-season collection, request native grade codes with
`--section-codes`. The WDTA normalizer validates each cohort against its
declared WDTA score contract and preserves published ladder and fixture totals.

```sh
python -m scraper.trols_collect --associations wdta --history current \
  --section-codes UA006 UA025 UA037 AA001 AP003 AP034 UP002 MN001 TN003 \
  --limit-clubs 4 --out debug/wdta-capture
python -m scraper.wdta_rehearsal --capture debug/wdta-capture --out debug/reviewed-wdta
python -m scraper.vtd_publish --association wdta --bundle debug/reviewed-wdta --check
```

The supported grade families are based on the
[WDTA weekend by-laws](https://www.waverleytennis.asn.au/weekend-by-laws.html),
[night rules](https://www.waverleytennis.asn.au/night-tennis-rules.html), and
[Wednesday](https://www.waverleytennis.asn.au/mid-week-mens.html) and
[Thursday](https://www.waverleytennis.asn.au/mid-week-ladies.html) formats.

### WDTA archive

Run `python -m scraper.wdta_archive_inventory` to compare the TROLS season
selectors with the published WDTA catalogue. Its JSON report includes missing
grade codes by season. The collection plan gives priority to recent seasons
across every competition. The inventory identifies the Summer 22/23 Saturday PM
grade AP033 as source-empty because TROLS lists it but provides no results,
ladder or draw.

```sh
python -m scraper.wdta_archive_backfill --out debug/wdta-archive-captures --target 1500 --since 2022
```

Reuse the output path after an interruption or source rate limit. The weekly
archive workflow collects two past seasons per batch across the remaining history. It uses `--all-history` to continue through every season still
listed on TROLS after the 1,500-grade launch target. Each run uploads its
inventory, remaining-season plan and batch results. It preserves all
previously published grades and checks new scorecards and model output before
updating the site.

Collect past seasons separately from the current refresh. Use `--season-ids`
to resume or review a specific batch. Pass the finished past and current captures
together to the normalizer so the player career and club indexes include both.

```sh
python -m scraper.trols_collect --associations wdta --history past \
  --competition-codes UA --season-ids UA36 --limit-clubs 0 --card-workers 4 \
  --out debug/wdta-history-ua36
python -m scraper.wdta_rehearsal --capture debug/wdta-history-ua36 debug/wdta-trial/capture \
  --out debug/reviewed-wdta-history
node validation/check_wdta_rehearsal.js debug/reviewed-wdta-history --write
python -m scraper.vtd_publish --association wdta --bundle debug/reviewed-wdta-history \
  --check --require-history
```

For subsequent backfill batches, reuse the published snapshot so a new import
preserves existing grades, current check dates and venue data. Keep each capture
in the same output directory when retrying an interrupted scrape. Omit
`--refresh` to reuse verified TROLS responses.

```sh
python -m scraper.wdta_rehearsal --capture debug/wdta-history-ua36 \
  --extend-published --out debug/wdta-extended-history
node validation/check_wdta_rehearsal.js debug/wdta-extended-history --archive-only
python -m scraper.vtd_publish --association wdta --bundle debug/wdta-extended-history \
  --check --require-history
```

Historical grades preserve the original scorecard IDs and use a season-qualified
grade key. If TROLS returns a different or unverified draw, the archive uses the
recorded fixtures from Results. Missing venues and dates stay blank. The history
gate requires archived fixtures and preserves every already published past grade.
History shows the number imported when a season capture covers only some grades.
The scheduled current-only trial checks data without publishing it.

To audit a release with existing captures, run the trial with `--replay-capture`
for the reviewed current capture and one `--archive-capture` per past capture.
This exercises the watcher against captured results and validates the combined
bundle. For deployment of the optional watcher, see the
[TROLS watcher setup](cloudflare/trols-watch/README.md).
