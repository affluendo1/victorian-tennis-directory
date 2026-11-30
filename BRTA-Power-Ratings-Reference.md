# Victorian Tennis Directory

Explore results, ladders and player ratings for Victorian club tennis. [Open VTD](https://affluendo1.github.io/victorian-tennis-directory/) and pick an association, competition and section.

melody is the default for the ratings table and orchestra does the predictions.
you can swap the models in settings. the in-site changelog has the current version.

### latest updates

- **9.1.4:** quick nav, the tutorials, a default section picker and a phone menu.
- **9.1:** finals race, editable round simulations, fixture details and links that open the right section or scorecard.

- **9.0.1.4:** Theme Calendar rotates through 366 presets. Every preset can be saved as the default in Theme Studio.
- **9.0.1.3:** Added standalone reference pages and repository development notes.
- **9.0.1.2:** Added a hidden site interaction and an optional appearance.
- **9.0.1.1:** Added optional interactions and an expanded model conversation.
- **9.0.1:** Section changes and other longer operations show progress as data loads and ratings finish calculating. Clubs restores your place when you return from a Participation entry and improves venue details and historical matching.
- **9.0 — Clubs:** Club logistics, venue maps, all-time performance, team ratings and participation in one tab.
- **Also in 9.0:** A past-season label in the section picker and support for semifinals and grand finals in the Section Creator.

- **8.5.4.4 (tiny):** Faster custom fixtures, optional attendance exceptions and cleaner mobile navigation.

- **8.5.4.3 (tiny):** Refined match scorecards and centred the totals below the matches.
  Small model adjustments and other additions.

- **8.5.4.2 (tiny):** Refined creator layouts and touch controls on mobile, kept special-status
  editing in place, strengthened result colours and borders, and aligned mobile Player Lab
  panels. Restored the Custom Competitions shortcut and improved exports and results checks.

- **8.5.4.1:** Match scorecards now use real, flat three-column tables with win/loss
  shading (strengthened in 8.5.4.2), bigger scores and plain, theme-coloured player names. Fixed missing-player
  selections, widened the round list, humanised results checks and unnamed-player labels,
  and repaired the return-to-editor navigation. Updated regression checks.
- **8.5.4:** Custom Competitions moved into the main header. Improved result editing,
  short-handed matches, no contests, custom Orchestra ratings, exports and results-check
  reporting.
- **8.5.3:** Added section export options and more flexible custom competition tools.

[Open the live site](https://affluendo1.github.io/victorian-tennis-directory/)

### Historical model notes (8.4.x)

The following fixed display scales document the earlier 8.4.1.1 model policy;
they are **not** the current default-model list:

| Models | Centre | Display points per fitted strength | Game-probability scale |
|---|---:|---:|---:|
| RM4a | 2000 | 1125 | 1125 |
| RM4b, RM4.1 Ensemble | 2000 | 765 | 765 |
| RM3 / Automatic tables | 1500 | 580 | 435 |
| RM3b | 1500 | 366⅔ | 275 |
| RM2 | 1000 | 366⅔ | 275 |
| RM1 | 1000 | 375 | 375 |

8.4.1.1 uses fixed model-specific spreads: approximately 500–1500 around 1000,
1000–2000 around 1500, and just below 1000 to just above 3000 around 2000.
These are reference ranges for established players, not enforced limits or a
per-section min/max remapping. Fitted strengths and rankings are unchanged.
History, deltas, uncertainty and probability divisors scale together, preserving
forecasts. RM3ultra remains independent. RM4.1 still uses RM4b leaderboard
strengths with a separate frozen prediction blend.

8.4.1 restores individual square projection cards, a shared percentage/score switch
and expected rubbers. Fixture predictions start from the most frequently used
complete ordered singles lineup and doubles pairs before the fixture round.
Previous lineups are grouped by configuration and frequency, with round links and
an apply button. Registered order is the fallback when no complete lineup exists.
Round simulation uses the normal scorecard with controls outside it. Past standings
reconstruct earlier rounds with the shared standings renderer. Historical penalties,
missing published points and ambiguous ties can limit reconstructed comparisons.

**Automatic (historical 8.4.1 policy)** used RM3 for ratings, history and Power
summaries; RM4.1 Ensemble powered forecasts, score estimates and simulations.
It does not select a model per player or in response to an outcome. In 8.4.1,
RM4.1 Ensemble was the default. Neither rating spread nor a larger version number proves
forecast superiority. See the methodology for the 8.4.1 chronological experiment.

Simulations use only remaining scheduled fixtures in the selected round and never
write to official results, ratings or standings. Finals do not change the
regular-season ladder. The hypothetical ladder starts
from the current official ladder; a later-round simulation does not invent results
for intervening unplayed rounds. Adult competitions with published-only team-point
rules can show simulated scores and game totals, but projected points/positions are
unavailable rather than borrowed from junior rules. Most-used complete lineups guide initial
selections; user edits in Prediction Centre are independent from whole-round simulations.

Dialog locks now have a shared owner, so a refresh or out-of-order close releases
the page correctly. Classic extends to secondary screens and dialogs. Mobile full-screen views respect device safe areas; compact dialogs avoid the extra
header gap. Rating tables have no frozen name/rank columns.

8.3.2 rebuilds Classic with a table masthead, native-looking controls, dense
bordered tables and plain reading pages. RM1 joins the optional legacy models.
RM1 restores the supplied Section 6 Rating 1.0 specification: singles game
strength with C=0.5, no recency weights and no uncertainty. RM2 retains the
later website-launch formula. Their original fits remain available with the fixed 8.4 display policy.
See [RM1 methodology](RM1_METHODOLOGY.md) for provenance and reproduction.

8.3.1 redesigns Methodology and BRTA Rules, makes forecasts readable on phones,
and introduces eight robust distribution-based bands shared by ranked and provisional
entries. Extras → More Settings can unlock the original RM2 likelihood, restored
from commit `6388eeb`; it then appears in Methodology and the model selector.

Prediction Centre adds upcoming-fixture entry points, a lineup-dependent outlook and clickable likely scores.
The fixture overview lists singles first with visible lineup editing. Simulations sample the same calibrated score distribution used
by the projected probabilities. Outcomes are conditional on selected players;
team probabilities assume independent rubbers.

Share cards are now **results only**. **Save as default** remembers the card’s
ratio, font, colour, background, order and detail choices on this device.

See [RM4 methodology and release evidence](RM4_METHODOLOGY.md) for the exact
models, frozen weights, external evaluation, transfer limits and reproduction
checks. Better probability scores are the demonstrated benefit; winner accuracy
did not improve on the reserved WDTA sample.


Match tiebreaks use bracketed point scores when available. Legacy TROLS outcome-only
deciders use `[TB W]` / `[TB L]` from the home side’s perspective, with no invented
point scores. Ordinary games, official fixture totals and rating evidence stay separate.
The correction covers current and historical 2026 junior Rubbers sections.
Adult third sets are retained unless the source or verified rules identify a match tiebreak.

Player Lab includes close-set/tiebreak records and, for multi-set matches, first-set
recoveries, straight sets and deciding matches. Doubles-only sections omit Singles
and Overall views. Team Explorer expands to show the full fixture list.

Returning visitors see the changelog once after a newer release. The Ratings
star opens Following management, including the followed-player filter.

[Open the live site](https://affluendo1.github.io/victorian-tennis-directory/)

### Version and changelog

Open **Settings → Changelog** to see the latest website update or expand entries
in **Full history**. The Settings version and both views use `web/features/changelog-data.js`.
Entries contain concise user-facing changes; routine results checks are excluded,
and Easter-egg notes remain deliberately vague. Only substantial updates have titles.
Dates use Melbourne time and round to an hour for major/large updates, 30 minutes
for medium/small updates, and 10 minutes for tiny updates. Release numbers use dotted levels: `7.0` is a major release, `7.1` is a feature
update, `7.1.1` is a smaller follow-up, and `7.1.1.1` is a further revision.
Each level counts independently, so `6.10` follows `6.9`. Older compact numbers
are now dotted too: `6.101` becomes `6.1.1` and `7.01` becomes `7.0.1`.
The original `7.1`, `7.1.1` and `7.1.1.1` entries are restored separately from `8.0`.
Older grouped development is split into retrospective entries at source-commit timestamps.
Those entries include a `sourceCommit` for provenance; the version labels describe the
reconstructed release cadence, rather than claiming corresponding Git tags existed.
The restored history was published as documentation maintenance during 8.5.4.2.

To publish a website release, prepend an entry with its version, commit timestamp,
size and changes; add a short title only for a substantial update. Bump the data asset version
in `index.html` and `sw.js`, plus the service-worker cache version. Result-sync
commits do not change the website version.

### Custom Competitions

Open **Custom Competitions** in the main header (also available from Settings) to make your own section. No Extras switch or password is
required. Competitions are stored locally in your browser; saving them does not
publish them to the official site. Editable JSON backups can be imported or exported.

Create a section and choose its season, match counts, scoring format, and separate
singles/doubles set lengths. Add teams and named players in their registered order.
Players can also be unassigned emergency substitutes. Bulk entry accepts one
`Name | Team | Order | E` record per line.

**Teams & players → Edit current roster as text** loads the current active list
as `Name | Team | Order | E`. Edit or replace it, preview the changes, then apply
and save. Bulk roster matching uses names (ignoring case and extra spaces). Duplicate names
are rejected in this text workflow; use individual player controls for identity review.
Moving a line or changing registered order preserves a recognised player's ID, matches
and scores.
**Use pasted row order as registered order** numbers each team's players from
their order in the text, ignoring the old numbers. Otherwise the Order column
is used; blank orders are numbered automatically. The individual editor also
shows players by team and registered order, and reorders after an Order change.

Omitted players with saved match, squad or pair references move to **History-only
players**, retaining their old matches. Omitted unused players are removed.
Adding a historical name back reactivates the same ID. A changed name is a new
identity in bulk text: use the existing player's individual Name field first for
renames. Team transfers retain the registration attached to earlier appearances
without retroactively marking those appearances as emergencies. Roster previews
are atomic and report duplicates or invalid rows before changing the draft.

The custom **Clubs → Team Stats** view shows the active registered squad in its saved order, actual
round-by-round selections, doubles partnerships, emergencies and suggested lineups. Prediction Centre uses the section's
configured match counts, set lengths and best-of settings, with custom team
scoring.

For each round, choose the date and fixtures. New fixtures automatically reuse the
team’s previous active squad and doubles pairs, or the first registered players on
their first appearance. Matches are generated immediately. Change squad checkboxes only
when selections differ;
registered order is used automatically, and the up/down buttons adjust it.
**First N** and **Last round** shortcuts fill the squads quickly. Matchups are
created automatically once both sides are ready. Existing scores are preserved
unless you explicitly rebuild the matches. You can then edit every singles matchup, doubles pairing,
emergency marker, match position, playing order, score, and status. Set scores
are entered from the home team's perspective. Deciding match tiebreak points
do not count as games. Forfeits, No Contest rubbers and unfinished/retired matches do not enter the
rating model. Use **No Player** for a missing participant; when both sides are
absent, record **No Contest** with no games or player-rating evidence. A missing-player
forfeit awards the configured walkover games and sets to the other team, without
giving the named opponent a played win or rating evidence. Manual forfeits without
entered scores also receive the configured walkover score. **Unidentified player**
records preserve source results without inventing an identity or rating evidence. Quick-score buttons fill common one-set results from either side.
Typing scores automatically completes finished matches and fixtures unless you
turn off the automatic-status checkbox. Tab or Enter moves between score boxes.
Optional home/away competition-point overrides handle manual
adjustments without changing the scorecard or player ratings.

**Section setup → Rating calculation model** defaults to RM4.2. RM3 and RM3b are
also available; supported standard Sets and Junior Rubbers configurations additionally
offer RM4a, RM4b, RM4.1 Ensemble, 4.2 Melody and 4.2 Foundation. Compatibility is
checked by both the editor and document validation. Custom Melody and Foundation
use local match evidence without official historical priors.

The following V3/V3B formulas describe those legacy custom-model choices, not the
default Melody model used for official sections.
V3B retains V3's logistic scale (0.75), 365-day half-life,
L2 penalty (5), and displayed power scale (1500 + 600θ). Its composite likelihood
adds evidence in game-equivalent units: each normal game has weight 1, each set
win 2, and each match win 4. A deciding match tiebreak contributes 2 units total,
split by the share of points won when recorded, or assigned by the known outcome
when points are unavailable. RM3 instead uses 1 fixed outcome unit per deciding
match tiebreak. Neither model adds tiebreak points to ordinary games; extended
tiebreaks retain the same bounded weight. Parameters live in `model.py`,
`scraper/score_formats.py` and `web/models/custom-section-model.js`. The deciding
tiebreak also counts as a set won. These are explicit initial model weights,
not tuned against a historical validation set. The components are correlated;
the Hessian uncertainty is an approximation for this composite objective.

RM3 and RM3b use only completed played matches. Singles, doubles pairs,
individual doubles, team power and all round snapshots are refitted with the
selected model after saving. Match counts, actual game totals, game percentages,
results and competition points stay unchanged. Match-tiebreak points contribute
to V3B ratings without becoming games. Backups retain the model selection.

**Section setup → Use surnames in doubles pairings** switches compact scorecard
labels from Novak / Andrey to Djokovic / Rublev. It is off by default, saved per
section, and keeps the full names for Player Lab links.

**Doubles pairs** sits beneath each matchday squad. Tick two selected squad
players for D1, D2, and so on; singles order stays independent. Existing pairings
appear automatically, and **Last round** copies the previous pairs too. Changing
a scored pair asks before clearing only that doubles match’s score.

**Save changes** stores the section in this browser. **View section** opens it in
the normal Results, Standings, Ratings, Teams, and Fixtures views under
**My sections**. The blue **Back to editor** button beside Settings returns to
the same editor tab, round, fixture, expanded panels and scroll position during
your visit. Singles, pair, and individual doubles ratings and as-of-round
history are calculated locally. Nothing is added to the official TROLS data.

**Rounds & fixtures → Import fixtures** accepts one round or multiple rounds
from plain text, a pasted spreadsheet table, CSV/TSV, or JSON. Use a header such
as `Round 1 | 2026-10-18`, then one `Home team v Away team` fixture per line.
Optional `S1 | Player A | Player B | 6-4` and
`D1 | Player A / Player C | Player B / Player D | 6-3` lines add matchups or scores.
Teams and players must already exist; they are matched by name without creating
extra teams. Preview the import, tick the desired rounds, and add them to the draft.
Existing rounds are preserved unless **Replace selected existing rounds** is
explicitly checked and confirmed. Save changes after applying an import.

Use **Export backup** or **Back up all** to download JSON copies. **Import backup**
restores or transfers them to another browser; matching section IDs are replaced
only after confirmation. Backups contain your custom competition data.
Clearing site data removes local sections, so keep backups.

Victorian Tennis Directory is an independent site for Victorian club tennis. BRTA is the first published association, with Saturday AM/PM, Sunday AM, Tuesday AM/Night, Wednesday AM and Thursday AM competitions. VTD is independent of the associations it covers, Tennis Australia and UTR Sports. Match records come from TROLS and are treated as official-as-entered records; the site does not claim that a nominated player was necessarily the player who physically took the court.

## What the site does

The site lets you select a competition, season and section, then view that section's results, standings, ratings, team summaries and fixtures. Each section is fitted as its own opponent network. Ratings from different sections are not a combined ranking and should not be compared as if the players had all played one another.

The main views are:

- **Results** — round-by-round fixture results and scorecards, including singles and doubles order where TROLS provides it. **Latest Round** in Results summarises the most recent completed round, with highlights and links to scorecards. A bye occupies its own card in seven-team rounds.
- **Standings** — current-season ladder calculations, or the published final TROLS ladder for an archived season when one is available. The standings view also shows recorded or projected semifinals and grand finals.
- **Ratings** — singles, recurring doubles pairs, individual doubles and Overall tables. Player rows open Player Lab.
- **Players** — a player directory, player profiles and career timelines across published seasons.
- **Clubs** — section teams, club venues and logistics, all-time performance, season participation, and Team Stats with lineups and team-only ratings.
- **Fixtures** — the official TROLS draw, including completed and future fixtures. A recorded fixture opens its result; a scheduled fixture opens the Prediction Centre. Upcoming rounds have a button to simulate their scheduled ties.

Other views are opened from the header or player profiles:

- **Player Lab** includes the player's matchup outlook, actual-versus-expected results, schedule difficulty, form, rating history and doubles evidence. Historical Player Lab views use the selected round's ratings and results.
- **Fixture Outlook** shows the venue, starting time and calendar download for a published upcoming fixture.

With Extras enabled, open **Diagnostics** from Quick Navigation and enter
`clubs-backend UA Kings Park` to calculate archived club totals. Omit the
competition code to use the published competition you have open.
- **Settings** contains display preferences, Theme Studio, methodology and association laws. The section picker also links directly to past seasons. **Export section** beneath the competition/section picker opens the export chooser.

### Clubs

Choose a team from the section to open its club. Colour variants have separate Team
Stats and share the parent club’s logistics and history. **Overview** shows the club
directory details, venue directions and comparative ladder performance. The map can
show the section, the current competition or recorded BRTA history. TROLS venue pins
can be approximate, so the directions link uses the published street address.

**Participation** links current and past team entries to their sections. **Back to
Participation** restores the club, filters, expanded seasons and reading position.
Both the participation and performance filters start with your default competition
when one is set in Settings, or the section's competition otherwise. The historical
performance average weights each eligible team entry equally, so seasons with more
teams count more. **Find a club** can search beyond the current section, sort the
directory, and include provisional listings with limited records.

In the Section Creator, set a round’s **Stage** to Semifinals or Grand final when
building a draw. The matches remain in results and ratings, and their points stay
outside the regular-season ladder. Editable JSON backups preserve the round stage.

## Competition and historical coverage

The live scraper discovers the active seasons across all seven published BRTA competitions from TROLS and follows the season IDs TROLS marks as current. Routine checks update those active seasons only; they do not repeatedly fetch finished seasons. The 8.2 live snapshot contains 79 sections: 44 junior morning sections and 35 afternoon/weekday sections. Future section counts depend on what TROLS publishes.

The History selector is backed by a separate archive catalogue and set of section files under `data/archive/`. The archive importer reads the past seasons and sections exposed by TROLS, including published scorecards, official fixture order, final ladders and playoffs. Only seasons successfully imported into that catalogue can be selected. TROLS' archive has gaps, so the feature does not imply a complete year-by-year record for every competition. Missing results and dates are not fabricated.

Published archive payloads contain refitted RM3 baseline ratings; the browser can recalculate supported sections with the selected model. They are retrospective estimates, not historical BRTA or TROLS ratings. Where TROLS publishes a final ladder, its recorded order and points are retained. Where the source has no date or an internal score discrepancy, the importer preserves the source record and records the limitation rather than silently correcting it.

Semifinals and grand finals are shown from TROLS when published. Before a semifinal draw is published, the site projects the 1-v-4 and 2-v-3 matchups only once all 14 regular rounds are present and resolved. Rescheduled or repeated grand-final entries remain separate records; unpublished dates stay blank.

## Ratings

### Legacy RM3 reference

The equations below describe the RM3 baseline retained in generated data and the
optional RM3 view. Current official-section tables default to 4.2 Melody, with
Orchestra handling its predictions; these equations are not a specification of Melody.
Open the site’s Methodology guide for the current Orchestra model family;
[RM4 methodology](RM4_METHODOLOGY.md) documents the predecessor models and evidence.

For each completed, valid singles rubber, the model treats games as scoreline evidence. If player `i` wins `g_i` games and player `j` wins `g_j` games:

```text
p_ij = logistic((theta_i - theta_j) / 0.75)

weight_m = 2^(-age_days / 365)

maximize  sum_m weight_m * [g_i * log(p_ij) + g_j * log(1 - p_ij)]
          - (5 / 2) * sum_i theta_i^2

Power_i = 1500 + 600 * theta_i
```

`age_days` is measured relative to the newest dated match in that fit, not to the date the site is opened. An undated source record is not assigned an invented postponement interval. The scoreline likelihood already includes whether the player won or lost, so the model does not add a separate win/loss likelihood.

A 100-point Power gap corresponds to a game probability of approximately 55.5% under the fitted model; in general, `p_ij = logistic((Power_i - Power_j) / 450)`. L2 regularization shrinks estimates toward the section centre when evidence is limited. Every valid player result contributes to the opponent network, but the public singles ranking requires four completed singles rubbers.

Displayed uncertainty uses a centred inverse-Hessian (Laplace) approximation. It is an estimate of rating uncertainty under this model, not a guaranteed range of future performance.

### Doubles and Overall

- **Doubles pairs** treat a recurring pair as one rated entity; a pair needs two recorded appearances to qualify for its table.
- **Individual doubles** assumes pair strength is the mean of its players' latent strengths: `theta_pair = (theta_A + theta_B) / 2`. It is experimental because partner patterns can leave some player strengths unidentifiable. In formats with enough partner diversity, publication requires four appearances, at least two partners and an identifiable position in the results network. Two-player Rubbers sections can only provide partner-dependent evidence, which is labelled as such.
- **Overall** is the arithmetic mean of Singles Power and Individual Doubles Power. A ranked Overall entry needs at least four singles rubbers and a publishable doubles contribution; below-threshold entries can be shown as provisional.
- **Team Power** uses every modelled singles rating for that team's average, including ratings below the individual publication threshold. The best-four figure is the mean of its four strongest modelled ratings.

Adaptive rating bands are calculated from qualified entries in the selected section and rating view. They are display groupings; they do not affect fitted Power or ranking order.

### Match predictions and round history

The Prediction Centre converts Power differences to game probabilities, then uses the competition format to estimate rubber and team outcomes. It distinguishes standard Sets, Green Ball and Rubbers singles scoring. Default lineups use the most-used complete ordered selections available before the fixture round, with registered/observed-order fallbacks when evidence is incomplete. Emergency markers and format limits are retained; lineups are not simply sorted by rating. Users may replace the singles order and choose both doubles pairs from the drafted players. For Sets playoffs, each side may draft up to six players, use four in singles and independently choose four for doubles.

Run Simulation samples each rubber from those same game probabilities and displays one possible scorecard, game totals, set totals and estimated team points. The simulated score is illustrative and can change on every run; the projected win percentages are long-run averages, not a promise about any particular set of 100 runs. The round simulator accepts edited lineups and locked results, then samples the remaining fixtures. These results do not alter the official TROLS data.

Round-by-round snapshots refit the ratings using results available through each round in the official draw. A round without new valid singles evidence carries the previous state forward. Results-versus-expectation calculations use pre-round ratings; players without an earlier snapshot use the selected model’s neutral starting point.

### Finals Race and shareable views

Open **Finals Race** in late-season Fixtures or below the Standings table. The initial view uses conservative points bounds to flag teams that have clinched or been eliminated. **Run the Numbers** samples future scorecards using the chosen rating model and lineup depth. Exact ties at the cutoff share qualification credit. Each browser keeps its own forecast snapshots for comparison with later results.

The address bar follows the season, competition, section, tab, ratings discipline and published fixture. For example, `/victorian-tennis-directory/history/spring-2026/sunday-am/sets-6/fixtures/r14/lauriston-v-kings-park/` opens a specific fixture. Links under `/current/` resolve against the live season, and the short `/current/s6/ratings/` form prefers Sunday AM if more than one competition matches. The Clubs tab also supports links to a particular team and panel. A fixture without a round must identify a unique tie. GitHub Pages' custom 404 bootstraps nested routes on a fresh visit.

## Orchestra 4.2 Music career skill rating

4.2 Music estimates the level of a season of play. A division is worth 45 points
before the performance adjustment. For BRTA, the adjustment uses the published
section fit when its match count agrees with the player's eligible record. The fit
accounts for opponents in singles and for opponents and partners in doubles.
Where a matching fit is unavailable, Music shrinks the observed share of games won
toward 50% using match count. Both adjustments taper at extreme values. Overall
weights singles and doubles points by eligible matches.

Linked weekend draws use Sunday AM junior open as the common reference point.
Other connected draws use their own reference points. Independent draws appear
in separate charts. Green Ball can sit below the main series in the same chart and uses its own vertical scale. BRTA Overview lists the links and their player overlap.
In Players, **Compare in** picks the competitions to chart and **Find players in**
narrows the player search. Selecting a section for search still shows each
selected player's eligible season history in the selected competition.

The calibration compares game-share formulas, blends with published section
ratings, and several scales for section rating differences. It splits singles and
doubles and gives equal weight to 2024, 2025 and Autumn 2026 when choosing a
formula. Backtests forecast returning players using previous-season records that
end before the target match's actual date. A published section fit is eligible
only once the section's last recorded match for that discipline has passed.
Crossover groups and offsets use the
10&2 fitting method with the updated career links so the comparison measures the change in performance adjustment.
Spring 2026 onward is a repeated date check. Published fits covered about 57% of
prior singles profiles and 61% of prior doubles profiles used in the latest
comparison. The generated configuration records log loss, Brier scores,
ten-bin calibration error and crossover sample sizes.

Career indexing keeps each association's player IDs separate. Automatic club
transfer candidates require an exact normalised name, at least three dated
scorecard days per side, an adjacent playing window in the same competition,
nearby grades and at least two names in common. Same-day clashes and close
alternatives block links. The generated player-links file retains prior career
IDs as redirects when a transfer is linked.

Reproduce the comparison with `python -m validation.calibrate_career_skill`.
Add `--write` to refresh the checked-in calibration. The test probabilities
evaluate the career scale and are separate from the Prediction Centre forecasts.

WDTA routes Orchestra selections through RM4.2 pending its own calibration.
WDTA career ratings use the provisional local scale without BRTA crossover
adjustments.

## Results, standings and BRTA scoring

TROLS is the source for entered fixture results, scorecards, fixture order and current published points. For the current season, the site reconstructs standings from the fixture data, retains published points where available, and applies the 2026 BRTA Weekend Junior By-Laws when a washout or full-team forfeit has no numeric points in the source. Under those rules, Sets and Green Ball use a 4-point team-win / 2-point team-draw base; Rubbers use 2 / 1. Set points are added separately. Current reconstructed ties are ordered by points, then game percentage (games won divided by games lost, multiplied by 100).

For archived seasons, a published TROLS final ladder takes precedence over a reconstructed table. If no final ladder is published, the site reconstructs the table from the available results and labels that limitation. Open **Settings → Association Laws** for the rule summary and official by-law link.

## Settings and exports

Settings contains display preferences, default competition and section choices,
Theme Studio and links to Methodology and association laws. Official-section tables default
to **4.2 Melody**, with **4.2 Orchestra** predictions. Change the saved rating model
from the Home rating-model control or Settings. Existing valid preferences are retained.

**Export section** beneath the competition/section picker opens one chooser for the
currently selected section:

- **CSV** — fixture and rubber rows without internal IDs.
- **Complete Section** — an HTML report with ratings, standings, history, fixtures and scorecards.
- **Technical CSV** — CSV with source match and fixture IDs.
- **Editable JSON** — a Section Creator backup that can be imported and edited locally.
- **Markdown** — a portable fixture and match report.
- **Rating model comparison** — an HTML comparison, available when Extras is enabled.

CSV and Markdown include results and scheduled fixtures, merging overlapping fixture
records. CSV preserves rubber-specific statuses. Editable transfers retain source
identities where possible and distinguish same-name players by team; incomplete source
identities still require review. Exported reports use the selected section/model where
applicable. Use the provisional checkbox to include provisional rating entries.

Result cards use stronger win/loss tints and coloured borders, bold winners and italic
losers. Rubbers, games and points colour each side’s totals; points receive extra emphasis.
Display preferences include match order, animation, graph shape and system fonts.
Extras reveals additional optional controls saved on this device.

## Data flow and automation

```text
TROLS current results and fixture pages
            ↓
scraper/sync_trols.py
            ↓
data/current/
            ↓
generate_site_data.py  →  data/site/ and data.js
            ↓
static site on GitHub Pages
```

`scraper/sync_trols.py` discovers the active competitions and sections, downloads the results and scorecards, reads each team's official draw, validates the records, and writes the current-season source data. `generate_site_data.py` fits the section models and creates the data consumed by the website. The default section is embedded in `data.js`; other section payloads are loaded when selected.

The fast GitHub Actions check is scheduled every five minutes. From 8 am to 11 pm Melbourne time it checks sections playing that day and sections with outstanding results up to four calendar days after play. Overnight those outstanding sections are checked on a staggered 30-minute cycle. Quieter sections are spread across the hour. Each check reads section result indexes and only fetches scorecards whose published fixture rows changed. Changed sections are rebuilt and published as one commit. GitHub scheduling and Pages deployment can add delay.

The daily full sync remains scheduled for approximately 3:07 pm Melbourne time. It refreshes draws, archives and club indexes, and catches scorecard-only corrections that leave fixture summaries unchanged. The Last checked control shows the latest published check and the last detected results change. Fast checks that find no change appear in Actions without triggering a Pages deployment.

Historical importing is separate from routine sync: `scraper/backfill_history.py` fetches the past seasons listed by TROLS, and `generate_archive_site_data.py` builds their rating payloads and History catalogue. The archive workflow is manually dispatchable and code-triggered; normal scheduled checks do not rescan the past.

The site is a static client-side app. Its manifest and service worker support installation on desktop and iOS and cache the app shell. Section data is loaded on demand, so offline access to every section or archived season is not guaranteed.

## Frontend architecture

The site is a static app with no build step. `index.html` declares dependency order;
`sw.js` caches that same release’s shell. Data files remain at their established
URLs so current and archived section payloads continue to load normally.

| Directory | Responsibility |
| --- | --- |
| `web/core/` | Application state, navigation, settings and progressive installation |
| `web/models/` | Pure rating, history, prediction, roster and lab computations |
| `web/features/` | Player/pair labs, Clubs, custom editor, search, history and changelog |
| `web/workers/` | Background rating-model recalculation |
| `web/styles/` | Shared design, responsive layouts and feature presentation |
| `web/optional/` | Isolated optional presentation modules |
| `assets/` | Images, fonts and audio |
| `scraper/`, `generate_*.py`, `model.py` | Source ingestion and generated section data |
| `data/current/`, `data/site/`, `data/archive/` | Source records and published payloads |
| `tests/`, `validation/` | Regression and bundled-asset checks |

Models expose small browser APIs and CommonJS exports for direct Node tests.
Feature scripts consume those APIs; the lab model scopes records and ratings to
the selected round before rendering. The background worker imports its model
scripts relative to `web/workers/`. Browser data and asset URLs stay relative to
the site root document. Optional modules are deliberately separate from normal
competition navigation.

## Run locally

Install the pinned Python dependencies, run the tests, then serve the static files over HTTP so the browser can load section JSON:

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
node tests/test_prediction.js
python -m http.server 8000
```

Open `http://localhost:8000`. To fetch current data and rebuild its site payloads:

```bash
python scraper/sync_trols.py
python generate_site_data.py
```

To run the full historical backfill locally, use `python -m scraper.backfill_history` followed by `python generate_archive_site_data.py`. This is network-intensive and can take substantially longer than a current-season sync.

## Disclaimer

This project is an independent statistical analysis of publicly entered competition data. BRTA, Tennis Australia and UTR do not endorse or operate it.

### Search every season

Ratings → Options offers **This section**, **All sections** in the selected season,
and **All history** across all published Saturday and Sunday AM seasons, including
the current season. History results keep each season and section separate; matching
names are not treated as proof of the same person. Select a result to open Player
Lab, then use **Switch to this section** at the top to show that section in the
correct season. The same action is available from existing all-section search.

`generate_player_search.py` builds the compact `data/archive/player-search.json`
index from published section payloads, including named doubles-only and unrated
scorecard participants. `generate_archive_site_data.py` rebuilds it during routine
catalogue refreshes and archive imports. Unpublished archive gaps are reported
rather than silently presented as searched. No new historical results are inferred.

### Team Lab

Choose a team tab to view its squad directly on the Teams page. Ladder position and points
lead the view; the roster shows appearances, usual singles position, frequent
doubles partner and singles Power. The selection grid marks each named player’s
singles/doubles roles for every recorded round, with emergency flags shown
separately. A player named in both disciplines counts once for that day’s
appearance total. Doubles partnership records use the individual doubles match
winner, not the result of the team tie.

Custom sections use active registered player order and retain former squad
members separately in historical selections. Official sections show an observed
squad and usual singles order inferred from scorecards, rather than claiming an
official registration list. Emergency participants are listed with their recorded
rounds and available Power, and are excluded from default main-squad suggestions.
Missing names, incomplete lineups and ambiguous pair-level emergency flags are
not resolved by guessing.

**Best Power lineup** selects the strongest singles players and then finds distinct
doubles pairings for that day. **Finals-style squad** permits one extra player, so
a doubles specialist can play without replacing a member of the singles lineup.
A fifth unused player is labelled Reserve. Pair estimates use mean individual
doubles Power plus the fitted partnership effect, weighted by `n / (n + 3)` where
`n` is that partnership’s recorded appearances; singles Power is an explicit
fallback when doubles Power is unavailable. Standard Sets and Rubbers pairings
are searched exhaustively; unusually large custom formats use a bounded search.
These suggestions follow the section’s match counts and indicate limited or
untested evidence. They do not establish player availability or finals eligibility.

### Player and pair labs

Player Lab combines singles, individual doubles and overall Power with section
ranks, round histories and match explorers. Each chart switches between Power and
ranking. Lineup cards open the team’s order without losing your place. The match
explorer includes doubles, compact opponent names and the player’s partner. If
Pair Power is unavailable, it uses the mean of the two individual doubles ratings
and marks that fallback. Clicking a partnership or the slash between pair members
opens Doubles Pair Lab.

Higher/lower-rated records compare opponents immediately before each match. Equal
pre-match ratings use the selected context’s later rating, then alphabetical
order if still tied. Historical labs never use rounds after their chosen cutoff.
Strength-of-schedule rankings exclude provisional players by default, with an
optional checkbox to include them. Close matches mean a two-game margin in Sets
or a deciding set/tiebreak in Rubbers.

Opening a scorecard layers it above the current view: it does not change tabs.
Team selection remains inline with sticky team tabs, compact registered/observed
lineups, emergencies, doubles configurations and round-selection tables.

Display settings includes a saved match display order for scorecards, labs, predictions and exports. Player Lab lists the selected player first in partnerships; team contexts use lineup order.
Player Lab charts have independent Rating/Ranking tabs. Display also offers rounded graph lines; changing one chart's tab redraws only that chart. Match Explorer uses bold opponent names, italic partner names, and green/red performance comparisons against the relevant context's rating.

### Theme Studio and search commands

Settings → Theme Studio creates themes and single-colour schemes with three live
section previews on desktop. Mobile editing is supported with a preview notice.
Saved designs stay in this browser; use the tinted custom lists to reorder, edit,
delete, or double-click a name to rename it. Custom themes accept the built-in and
custom colour schemes. Black + retains its own palette in More Settings.

Ratings → Options lists the rating, record and game-percentage search commands.
Plural rating commands return up to ten rows; singular extremes include ties.
Records compare win percentage, then most wins (best) or most losses (worst).
Game percentage is games won / games played. The history command index preserves
season and section context, qualification and all ties without loading every
section into the browser. Historical command ratings use published RM3 snapshots. Custom sections are excluded
from cross-section command leaderboards; locally edited results do not compete with
official records.

### Rounds, Following and Share Cards (8.2)

**Rounds** replaces Latest Round. The overview works with official and custom
sections. Choose a team beside it to see home/away fixtures, published starting
times, no-play weeks and conditional finals dates. Open predictions or results
without leaving Rounds; venue links open the Club Zone maintenance screen.
Download a single fixture or all remaining scheduled fixtures as `.ics` to add
them to a phone or desktop calendar. Times resolve Australia/Melbourne DST per
date. Unknown starting times become all-day events. Calendar files are snapshots,
not subscriptions: re-export after a draw change.

Use **Follow** in Player Lab or Team Lab, then **★ Following** in Ratings. Pins,
preferences and result baselines are stored in this browser. On return, an in-site
overlay reports new or corrected scorecards for those entries. There are no push
notifications or accounts. A pin belongs to one source season and section;
historical snapshots do not silently switch into the next season.

Every result card offers **Share**, including the opened scorecard. Player Lab
and Team Lab offer player and lineup cards too. The editor provides a live preview,
aspect ratios, built-in/custom accent schemes, light/dark backgrounds, and match
display order. Result cards can show full or compact names and optional totals.
Download the exact preview as PNG, or use native file sharing where supported.

Current results now include all seven competitions exposed by TROLS: AA, AP, UA,
TA, TN, WA and HA (79 sections at this release). The Colin and Lin Price Award is
excluded. Additional competitions use observed scorecard match counts and set
lengths, including doubles-only days, eight-game singles, ten-game doubles and
multi-set doubles. Their published ladders and points remain authoritative;
junior washout/forfeit allocations are not applied. Adult predictions describe
observed formats and do not project competition points. Historical coverage
remains the seasons already imported; this release does not claim a new full
backfill of adult competitions.

`web/models/matchday.js` owns calendar dates, ICS generation, scoped following
identities and result-change comparisons. Separate feature modules own Rounds,
Following and canvas share cards.

### 8.2.1 presentation and archive expansion

Rounds opens from the header as an overlay. Its month calendar expands individual
fixtures, breaks and conditional finals dates; the round overview remains beside it.
Share images use a balanced scoreboard layout, and every aspect ratio fits fully
inside the preview. Share is available from the small arrow in an opened scorecard.
Following uses gold star controls, beside the player name and in Ratings.

The historical importer supports all seven competition codes and observed adult
formats. The history workflow resumes missing sections and publishes each completed
competition separately. It retains the existing archive and excludes the award
competition. Only successfully imported and fitted sections appear in History.

### Multi-association TROLS collector

The repository can collect public competition data from all twelve TROLS
association directories, including legacy MDJTA. The website's existing BRTA
ratings and scheduled sync remain separate from this source collection.

```sh
# All associations, all published seasons, every section, scorecard and team draw.
python -m scraper.trols_collect --associations all --history all

# Current data for selected associations.
python -m scraper.trols_collect --associations wdta bdta --history current

# Explicit small validation run: partial, never marked complete.
python -m scraper.trols_collect --associations all --history current --limit-sections 1 --limit-matches 1 --limit-clubs 1
```

The output is `data/trols/<association>/`: namespaced JSON records for sections,
scorecards and clubs, plus the original source HTML and request metadata.
Results retain published points/statuses, ladders retain their exact columns,
and team draws retain dates, starting times, venues, no-play weeks and finals.
Historical draws require explicit season confirmation; otherwise only the
fixtures published in that season’s Results are retained, with a recorded gap.
Public club details and special award ladders are included. Credentials and
protected Club Zone pages are outside this public-data collector.

The default covers current and historical seasons. `--history past` collects
only archives. Native season labels and IDs are preserved without assuming
Spring/Autumn or four-digit years. Each association has its own request session.

Interrupted runs resume from verified cached pages; re-run the same command.
Use `--refresh` when you want updated source snapshots. `--workers` controls
association concurrency (default 2, maximum 4). Each manifest records scope,
limits, fetched/cached pages, errors and completion. Failed collections exit
nonzero while keeping completed work. Unknown scorecard layouts retain raw HTML
and table data, with an explicit normalisation warning instead of silent loss.
Generated datasets are ignored by git and do not change the live site's menus.

`python -m scraper.probe_associations --association wdta` remains available for
quick selector-only inspection.

### 8.2.2 — partnerships and cards

Doubles pairs support section, all-section and historical searches. Search either
partner, then open the partnership in its original section and season. Optional
ratings views keep their selected model when filtering by team.

Share-card previews and PNG downloads support five system fonts and four aspect
ratios. Landscape uses a two-column match layout; square, portrait and story cards
use their own spacing. Player and team cards follow the same chosen presentation.

Team Explorer sits alongside the selected team's lineup and opens its fixtures
without leaving Teams. Prediction Centre uses the compact squad/pair checkbox
style from Custom Section Creator; projected players and partnerships open labs.

Unlocked Black + has an accent control in normal Display settings. Kâvąc mode
has a floating translator for loaded site text and names. Optional-view additions
remain deliberately vague in the public changelog.

Additional regression suite:

```sh
npm install --prefix /tmp/brta-ui-tests jsdom
NODE_PATH=/tmp/brta-ui-tests/node_modules node tests/browser/refinement.cjs
```

### Stored score corrections

To repeat the historical score correction, run
`python -m scraper.migrate_match_tiebreaks --build`, then regenerate current data
and the archive search indexes. The migration is idempotent and preserves source
scores. Add `--report /path/to/report.json` to save a local correction report.



### 8.5.4.3 model coefficient note

Orchestra blend coefficients received manual changes at hundredths-of-a-percentage-point
resolution. These are not newly fitted or validated improvements. The bundle records
the adjustment; stored evaluation metrics describe the original coefficients. Excluded
experts, format eligibility and single-expert fallbacks are retained.

Attendance exceptions are optional and collapsed by default. Normal fixtures need no
per-player attendance confirmation. Mobile rounds use a native jump selector instead
of a sticky scrolling list. Score presets update in place without rebuilding the editor.