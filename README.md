# Victorian Tennis Directory

An independent directory for Victorian club tennis results, standings, fixtures and player ratings. BRTA is the first published association. [Open VTD](https://affluendo1.github.io/brta-power-ratings/).

- Pick a competition and section to see scorecards, the ladder and upcoming fixtures.
- Use **Players** to browse section ratings or look up a player’s career.
- Use **Clubs** for venues, team stats and participation, or create your own
  section in **Custom Competitions**.
- See **Settings → Changelog** for release notes.

Melody powers the default ratings and Orchestra handles match predictions. The
[full site reference](BRTA-Power-Ratings-Reference.md) covers the models, data,
exports and development. It’s also downloadable from **Settings → Methodology**.

## Run locally

```sh
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The site uses the checked-in data
and requires no frontend build. See the [reference](BRTA-Power-Ratings-Reference.md#run-locally)
for tests and data regeneration.

Results are sourced from TROLS as entered. BRTA, Tennis Australia and UTR do
not operate or endorse this project.
## Association configuration

The association registry in
`data/associations.json` controls Home cards, available routes, names, logos,
division terminology, data locations and archive searches. Staging entries remain
unavailable on Home and in the Global Directory.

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
2. Write the normalized web payloads under `data/published/<association>/`. The
   registry's `catalog` points to a JSON object with `association`, `catalog`,
   `defaultSectionCode` and optional `globalPlayers` and `globalSync`. Section rows
   supply their own competition and section labels and `data_path`. Each section
   payload declares `meta.association`, its competition rules, and its real schedule
   and playoff stages. Set `semifinalPlaces` when simulating qualification applies.
3. Set `archive_base` and `current_base` to the association's corresponding
   directories. Player and club search use the existing player index and club
   foundation formats. Archive and career tools use that association's indexes.
   Configure `section_term`, `competition_order` and any laws or overview content
   in the registry, then switch its status to `published` once verified.

The scheduled BRTA publisher in `scraper/sync_trols.py` and
`scraper/fast_sync.py` still serves the established BRTA pipeline. These jobs feed the published BRTA catalog and history. WDTA still needs its reviewed scoring rules, normalized publication
bundle and live verification. The shared scraper and staging commands can be
tested with the checked-in WDTA captures.

The BRTA overview includes the official Saturday junior club award snapshot.
Refresh it with `python -m scraper.brta_awards` before rebuilding. The importer
preserves source order, ties and points precision from TROLS.
