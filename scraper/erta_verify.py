"""Reconcile ERTA staging imports with their source results and ladders."""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import re

from .erta_import import build, capture_html, parse_ladder, result_page
from .erta_rules import REVIEWED_SEASONS
from .sync_trols import clean_team, parse_results_page
from .trols_collect import parse_results, write_json
from .vtd_stage import ROOT, entity_file, read_json


def source_totals(cells):
    """Retain the distinction between TROLS' R/S/G and S/G result tables."""
    middle = len(cells) // 2
    if len(cells) not in {9, 11} or cells[middle]:
        raise ValueError(f'Expected a TROLS numeric result row: {cells}')
    columns = ['points', 'sets', 'games'] if middle == 4 else ['points', 'rubbers', 'sets', 'games']
    return {f'{side}_{name}': float(cell)
            for side, values in [('home', cells[1:middle]), ('away', cells[middle + 1:-1])]
            for name, cell in zip(columns, values, strict=True)}


def source_ladder(section):
    for table in section['ladder']['data']['tables']:
        rows = [[cell['text'] for cell in row] for row in table['rows']]
        for index, row in enumerate(rows):
            headings = [cell.casefold().rstrip('.') for cell in row]
            if not {'won', 'pts', '%'} <= set(headings):
                continue
            won, pts, pct = map(headings.index, ('won', 'pts', '%'))
            return [(clean_team(cells[0]), int(cells[won]), float(cells[pts]),
                     float(cells[pct].rstrip('%')) if cells[pct] not in {'', '-'} else None,
                     cells[pct + 1] if len(cells) > pct + 1 else '')
                    for cells in rows[index + 1:] if len(cells) > max(won, pts, pct)
                    and cells[0] and cells[0].casefold() != 'bye']
    raise ValueError('Missing published ladder in capture')


def verify_source(source_rows, section, fixtures, standings):
    expected_ladder = source_ladder(section)
    actual_ladder = [tuple(row[key] for key in ('team', 'wins', 'points', 'percentage', 'marker'))
                     for row in standings]
    if actual_ladder != expected_ladder or any(
        row['position'] != index for index, row in enumerate(standings, 1)
    ):
        raise ValueError('Normalized ladder differs from published rows or order')

    results = {fixture['fixture_id']: fixture for fixture in fixtures}
    finals = []
    verified = 0
    for row in source_rows:
        code = row['native_match_id']
        cells = row['source_cells']
        if not code or len(cells) < 9:
            continue
        fixture = results[code]
        if (clean_team(row['home']), clean_team(row['away'])) != (fixture['home_team'], fixture['away_team']):
            raise ValueError(f'{code}: result teams differ from source')
        expected = source_totals(cells)
        for key, value in expected.items():
            if fixture[key] != value:
                raise ValueError(f'{code}: {key} differs from source')
        verified += 1
        heading = row['round_heading'].casefold()
        for pattern, stage in [(r'prelim(?:inary)?[ -]+final', 'preliminary_final'),
                               (r'semi[ -]+final', 'semi_final'), (r'grand[ -]+final', 'grand_final')]:
            if not re.search(pattern, heading):
                continue
            if fixture['stage'] != stage:
                raise ValueError(f'{code}: finals stage differs from source')
            finals.append({key: fixture[key] for key in ('fixture_id', 'stage', 'home_team', 'away_team',
                          'home_points', 'away_points', 'home_sets', 'away_sets', 'home_games', 'away_games')})
            break
    if verified != sum(fixture['status'] == 'Completed' for fixture in fixtures):
        raise ValueError('Completed fixture count differs from source')
    return {'numericResultsVerified': verified, 'ladderRowsVerified': len(standings), 'finals': finals}


def reconcile_points(fixtures, standings, rules):
    """Test the handbook's full-washout and forfeit allocations against the ladder."""
    max_points = 2 + sum(rules[f'{kind}Slots'] * (rules[f'{kind}Format']['sets'] // 2 + 1)
                         for kind in ('singles', 'doubles'))
    reported, candidate = Counter(), Counter()
    without_points = Counter()
    by_status = Counter()
    for fixture in fixtures:
        if fixture['stage'] != 'regular' or fixture['status'] == 'Bye':
            continue
        status = fixture['status']
        teams = fixture['home_team'], fixture['away_team']
        explicit = fixture['home_points'], fixture['away_points']
        if all(value != '' for value in explicit):
            reported.update(dict(zip(teams, explicit)))
            continue
        by_status[status] += 1
        allocations = {'Wash Out': (max_points / 2, max_points / 2),
                       'Forfeited By': (max_points, 0), 'Forfeited To': (0, max_points)}
        if all(value == '' for value in explicit) and not fixture.get('rubbers') and status in allocations:
            candidate.update(dict(zip(teams, allocations[status])))
        else:
            without_points.update(teams)

    rows = []
    for row in standings:
        team = row['team']
        expected = reported[team] + candidate[team]
        if row['points'] == expected:
            status = 'matched'
        else:
            status = 'unresolved_results' if without_points[team] else 'review'
        rows.append({'team': team, 'sourcePoints': row['points'], 'fixturePoints': reported[team],
                     'candidateAllocations': candidate[team], 'difference': row['points'] - expected,
                     'withoutPoints': without_points[team], 'status': status})
    return {'maxPoints': max_points, 'fixturesWithoutPublishedPoints': dict(by_status), 'teams': rows}


def verify_current(captures, out, *, require_full=False):
    expected = set()
    advertised = set()
    observed = set()
    sections = []
    for number, capture in enumerate(captures):
        target = out / f'capture-{number + 1}'
        root = (capture / 'erta').resolve()
        manifest = read_json(root / 'manifest.json')
        if require_full and manifest['scope']['history'] != 'current':
            raise ValueError('An explicitly current ERTA capture is required')
        advertised.update(option['value'] for option in manifest['competition_options'])
        for season in manifest['seasons']:
            if REVIEWED_SEASONS.get(season['competition_code']) != season['value']:
                raise ValueError(f"Unreviewed ERTA season {season['value']}")
            expected.update((season['value'], row['value']) for row in season['sections'])
        catalog = build(capture, target)
        paths = {entry['id']: entry['path'] for entry in manifest['sections']}
        for row in catalog['sections']:
            section = entity_file(root, paths[row['id']], 'erta')
            payload = read_json(target / row['data_path'])
            scope = row['season_id'], row['section_code']
            if scope in observed:
                raise ValueError(f'Duplicate audited section {scope}')
            if require_full and row['scorecards'] != row['scorecardsAvailable']:
                raise ValueError(f'Incomplete scorecard coverage for {scope}')
            observed.add(scope)
            html, _ = result_page(capture_html(root, section['results']['raw_path']))
            review = verify_source(parse_results(html), section, payload['fixtures'], payload['standings'])
            ledger = reconcile_points(payload['fixtures'], payload['standings'], payload['competitionRules'])
            sections.append({**row, **review, 'pointsReconciliation': ledger})
    missing = sorted(expected - observed)
    if require_full:
        unreviewed = advertised - REVIEWED_SEASONS.keys()
        missing_competitions = REVIEWED_SEASONS.keys() - advertised
        observed_seasons = {season for season, _ in observed}
        advertised_seasons = {REVIEWED_SEASONS[code] for code in advertised if code in REVIEWED_SEASONS}
        if (unreviewed or missing_competitions or missing or expected != observed
                or observed_seasons != advertised_seasons):
            raise ValueError(f'Incomplete current ERTA competition coverage. '
                             f'Missing competitions: {sorted(missing_competitions)}. '
                             f'Unreviewed competitions: {sorted(unreviewed)}. Missing sections: {missing}')
    return {'sections': sections, 'missingSections': missing}


def verify_historical_finals(capture):
    root = (capture / 'erta').resolve()
    manifest = read_json(root / 'manifest.json')
    if manifest.get('association') != 'erta' or not manifest.get('finished') or manifest.get('errors'):
        raise ValueError('A finished historical ERTA capture is required')
    sections = []
    for entry in manifest['sections']:
        section = entity_file(root, entry['path'], 'erta')
        code = section['native_id']
        html, _ = result_page(capture_html(root, section['results']['raw_path']))
        fixtures, _ = parse_results_page(html, code, preliminary=True)
        for fixture in fixtures:
            if fixture['status'] == 'Completed' and fixture['home_sets'] == '':
                for side in ('home', 'away'):
                    fixture[f'{side}_sets'] = fixture.pop(f'{side}_rubbers')
        standings = parse_ladder(capture_html(root, section['ladder']['raw_path']))
        review = verify_source(parse_results(html), section, fixtures, standings)
        markers = {row['marker']: row['team'] for row in standings if row['marker'] in {'P', 'R'}}
        # Preserve the source marks separately from the result so a final
        # played on an edited draw never silently replaces the official premier.
        completed = [row for row in review['finals'] if row['stage'] == 'grand_final']
        if len(completed) == 1 and set(markers) == {'P', 'R'}:
            final = completed[0]
            points = final['home_points'], final['away_points']
            if points[0] != points[1]:
                side = 'home' if points[0] > points[1] else 'away'
                if markers['P'] != final[f'{side}_team']:
                    raise ValueError(f"{code}: grand final points disagree with the published premier")
        sections.append({'season': section['native_season_id'], 'section': code,
                         'ladderMarkers': markers, **review})
    return sections


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', type=Path, action='append', required=True)
    parser.add_argument('--historical-finals', type=Path)
    parser.add_argument('--require-all-current', action='store_true')
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    target = args.out.resolve()
    if target.is_relative_to(ROOT / 'data'):
        parser.error('Use a staging destination outside production data')
    report = verify_current(args.capture, target, require_full=args.require_all_current)
    if args.historical_finals:
        report['historicalFinals'] = verify_historical_finals(args.historical_finals)
    write_json(target / 'reconciliation.json', report)
    rows = report['sections']
    verification = Counter(team['status'] for row in rows for team in row['pointsReconciliation']['teams'])
    print(json.dumps({'sections': len(rows), 'scorecards': sum(row['scorecards'] for row in rows),
                      'fixturePointsVerified': sum(row['numericResultsVerified'] for row in rows),
                      'ladderRowsVerified': sum(row['ladderRowsVerified'] for row in rows),
                      'teams': dict(verification), 'historicalFinals': len(report.get('historicalFinals', []))}))


if __name__ == '__main__':
    main()
