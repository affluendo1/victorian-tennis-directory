# Victorian Tennis Directory

An independent directory for Victorian club tennis results, standings, fixtures and player ratings. BRTA is the first published association. [Open VTD](https://affluendo1.github.io/victorian-tennis-directory/).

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

The scheduled BRTA jobs still refresh the established BRTA feed. The independent
publisher can install or refresh reviewed bundles for other associations. WDTA
still needs its reviewed scoring rules, normalized data and live verification
before it can be scheduled for automatic refresh.

The BRTA overview includes the official Saturday junior club award snapshot.
Refresh it with `python -m scraper.brta_awards` before rebuilding. The importer
preserves source order, ties and points precision from TROLS.
