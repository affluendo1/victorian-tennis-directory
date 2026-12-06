# ERTA staging import

Eastern Region Tennis uses the shared public TROLS collector under `erta`.
The 6 December 2026 source inventory lists the following current sections.

| Competition | Native season | Listed sections | Current format mapped |
| --- | --- | ---: | ---: |
| Saturday AM | AA66 | 54 | 54 |
| Saturday PM | AP71 | 17 | 17 |
| Sunday AM | UA67 | 43 | 43 |
| Sunday PM | UP71 | 3 | 3 |

The Past Seasons selectors also list 2,748 historical section entries across
111 competition seasons. These counts describe source listings. Each historical
section still needs a check for available draws, ladders, results and scorecards.

## Reproduce the staging checks

```sh
python -m scraper.trols_collect --associations erta --history current \
  --limit-sections 2 --limit-matches 4 --limit-clubs 2 --out debug/erta-sample
python -m scraper.erta_rules debug/erta-sample/erta/manifest.json
python -m scraper.erta_import --capture debug/erta-sample \
  --out debug/erta-stage
python -m scraper.trols_collect --associations erta --history all \
  --limit-sections 0 --limit-clubs 0 --out debug/erta-inventory
```

The sample staged eight sections and 32 scorecards. The section IDs keep their
association, competition and source season. The rules report uses Appendix C of
the Summer 2026/27 handbook for the four reviewed current season IDs. Sections
requiring further review have an empty rules entry.

A targeted check of the eight Boys’ and Girls’ sections examined eight
scorecards per section. Every section recorded both 7–5 and 7–6 sets, so the
staging map uses tiebreak sets for those exact season and section identifiers.

The ERTA normalizer builds a staging catalogue with published fixtures,
scorecards, draws and ladders. It keeps official points, games percentages and
ladder order from TROLS. A fixture with a missing result, washout or forfeit
keeps that source status and has empty point fields when TROLS supplies no
allocation. Fixed-game green and orange draws remain drawn sets. A recorded
deciding tiebreak such as 1–0 or 7–6 after split sets keeps its original text
and a separate winner marker without adding synthetic game or point totals.

Across a general sample and a targeted format sample, the normalizer checked
14 current sections and 112 scorecards. These samples cover every current
format family in the rules report. The catalogue records available and
collected scorecards separately so partial coverage is visible. Full current
collection, points and finals reconciliation, historical rules, and ratings
integration are still needed before publication.

[TROLS Eastern Region Tennis](https://www.trols.org.au/erta/index.php) ·
[Eastern Region Tennis handbook](https://ertinc.au/s/ERT-Summer-2026-27-handbook.pdf)
