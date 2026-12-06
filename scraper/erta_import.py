"""Normalize ERTA's reviewed current-season captures for staging verification."""
from __future__ import annotations

import argparse
from collections import Counter
import json
from pathlib import Path
import re

from bs4 import BeautifulSoup

from .erta_rules import REVIEWED_SEASONS, competition_rules
from .score_formats import format_score, parse_score
from .sync_trols import (
    attach_draw_ids, clean_team, clean_text, parse_draw_page, parse_results_page,
)
from .trols_collect import asset_key, match_reference, parse_results, write_json
from .trols_sources import ASSOCIATIONS
from .vtd_stage import ROOT, entity_file, read_json


def ordinary_set_complete(score, rules):
    high, low = sorted((score['h'], score['a']), reverse=True)
    target, tiebreak = rules['target'], rules['tiebreakAt']
    if rules.get('fixedGames'):
        return high + low == target
    if tiebreak is not None and (high, low) == (tiebreak + 1, tiebreak):
        return True
    return high >= target and high - low >= rules['winBy'] and (
        (high == target and (tiebreak is None or low < tiebreak))
        or (tiebreak is not None and high <= tiebreak + 1 and high - low == rules['winBy'])
    )


def normalize_score(source, rules):
    """Preserve an outcome-only ERTA decider without inventing tiebreak points."""
    regular = rules['regular']
    decider = rules.get('decider')
    scores = parse_score(source, outcome_code=bool(decider))
    if decider and len(scores) == 3:
        first, second, third = scores
        split = (first.get('winner') and second.get('winner')
                 and first['winner'] != second['winner']
                 and all(not s['mt'] and ordinary_set_complete(s, regular) for s in scores[:2]))
        if split and (third['h'], third['a']) in {(1, 0), (0, 1)}:
            third.update(h=None, a=None, mt=True, unknown=True)

    winner = None
    status = 'Pending' if not source else 'Unfinished'
    if re.search(r'forfeit|walk.?over|\bw/o\b', source, re.I):
        status = 'Forfeit'
    elif re.search(r'\bret(?:ired)?\b', source, re.I):
        status = 'Retired'
    elif len(scores) == 1 and not scores[0]['mt'] and rules['sets'] == 1:
        if ordinary_set_complete(scores[0], regular):
            winner = scores[0].get('winner')
            status = 'Completed' if winner else 'Drawn'
    elif decider and len(scores) in {2, 3}:
        first, second = scores[:2]
        if all(not s['mt'] and ordinary_set_complete(s, regular) for s in scores[:2]):
            if len(scores) == 2 and first['winner'] == second['winner']:
                winner = first['winner']
            elif len(scores) == 3 and first['winner'] != second['winner']:
                third = scores[2]
                if third['mt'] and third.get('winner'):
                    if third['unknown']:
                        winner = third['winner']
                    else:
                        high, low = sorted((third['h'], third['a']), reverse=True)
                        if high >= decider['target'] and (high - low == 2 or high == decider['target'] and low <= high - 2):
                            winner = third['winner']
            if winner:
                status = 'Completed'

    games = {side: sum(s[key] for s in scores if not s['mt'])
             for side, key in [('home', 'h'), ('away', 'a')]}
    return {'status': status, 'score': format_score(scores), 'sourceScore': source,
            'winnerSide': winner, 'scoreComponents': scores, 'ordinaryGames': games}


def parse_ladder(html):
    soup = BeautifulSoup(html, 'html.parser')
    for row in soup.find_all('tr'):
        headings = [clean_text(c.get_text(' ', strip=True)).lower().rstrip('.')
                    for c in row.find_all(['th', 'td'], recursive=False)]
        if not {'won', 'pts', '%'} <= set(headings):
            continue
        won, points, pct = map(headings.index, ('won', 'pts', '%'))
        entries = []
        for sibling in row.find_next_siblings('tr'):
            cells = [clean_text(c.get_text(' ', strip=True))
                     for c in sibling.find_all(['th', 'td'], recursive=False)]
            if len(cells) <= max(won, points, pct) or not cells[0] or cells[0].casefold() == 'bye':
                continue
            display_pct = cells[pct].rstrip('%')
            entries.append({'team': clean_team(cells[0]), 'position': len(entries) + 1,
                            'wins': int(cells[won]), 'points': float(cells[points]),
                            'percentage': float(display_pct) if display_pct not in {'', '-'} else None,
                            'marker': cells[pct + 1] if len(cells) > pct + 1 else ''})
        if entries:
            return entries
    raise ValueError('Published ERTA ladder missing')


def capture_html(root, relative):
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or path.suffix != '.html':
        raise ValueError('Invalid ERTA capture page path')
    return path.read_text(encoding='utf-8')


def result_page(html):
    """Separate TROLS' inline late-entry badge from the official team name."""
    page = BeautifulSoup(html, 'html.parser')
    markers = {}
    for badge in page.select('span.xsb'):
        if badge.get_text(' ', strip=True).casefold() != 'late':
            continue
        anchor = badge.find_parent('a')
        match_id = match_reference(anchor) if anchor else None
        if match_id:
            markers[match_id] = ['Late']
            badge.decompose()
    return str(page), markers


def normalize_section(root, section, rules):
    code = section['native_id']
    html, markers = result_page(capture_html(root, section['results']['raw_path']))
    fixtures, loaded = parse_results_page(html, code, preliminary=True)
    by_id = {row['fixture_id']: row for row in fixtures}
    for match_id, values in markers.items():
        if match_id in by_id:
            by_id[match_id]['sourceMarkers'] = values
    source_rows = parse_results(html)
    source_ids = {match_id for row in source_rows for match_id in row['match_ids']}
    source_teams = Counter((clean_team(row['home']), clean_team(row['away'])) for row in source_rows)
    fixture_teams = Counter((row['home_team'], row['away_team']) for row in fixtures)
    if len(by_id) != len(fixtures) or source_ids - by_id.keys() or source_teams - fixture_teams:
        raise ValueError(f'{code}: duplicate or missing source results')

    status_counts = Counter(row['status'] for row in fixtures)
    score_counts = Counter()
    card_ids = set()
    scope = {'competition_code': section['competition_code'], 'native_season_id': section['native_season_id']}
    profile = ASSOCIATIONS['erta']
    for item in section['matches']:
        card = entity_file(root, item['path'], 'erta', scope)
        native_id = card['native_id']
        namespace = profile.identity('match', native_id, season_id=f"{scope['competition_code']}/{scope['native_season_id']}")
        if (native_id not in source_ids or native_id in card_ids or card['id'] != namespace
                or item['native_id'] != native_id):
            raise ValueError(f'{code}: duplicate, mismatched or unlinked scorecard {native_id}')
        fixture = by_id[native_id]
        data = card['data']
        if not data.get('normalised') or any(clean_team(data[side]) != fixture[f'{side}_team'] for side in ('home', 'away')):
            raise ValueError(f'{code}: unverifiable scorecard {native_id}')
        slots = Counter(match['discipline'] for match in data['matches'])
        if any(slots[kind] > rules[f'{kind}Slots'] for kind in ('singles', 'doubles')):
            raise ValueError(f'{code}: scorecard exceeds the reviewed slot counts: {native_id}')
        rubbers = []
        for match in data['matches']:
            kind = match['discipline']
            score = normalize_score(match['score'], rules[f'{kind}Format'])
            rubbers.append({'order': match['order'], 'type': kind, **score,
                            'homePlayers': match['home_players'], 'awayPlayers': match['away_players']})
            score_counts[score['status']] += 1
        fixture['rubbers'] = rubbers
        fixture['sourceScorecardTotals'] = data['totals']
        card_ids.add(native_id)

    # These are source ledger values. A sets/games table uses the parser's
    # second column slot for sets and contains no official rubber totals.
    for fixture in fixtures:
        if fixture['status'] == 'Completed' and fixture['home_sets'] == '':
            for side in ('home', 'away'):
                fixture[f'{side}_sets'] = fixture.pop(f'{side}_rubbers')

    draws = {}
    for draw in section['team_draws']:
        for row in parse_draw_page(capture_html(root, draw['raw_path']), code):
            draws[row['draw_id']] = row
    standings = parse_ladder(capture_html(root, section['ladder']['raw_path']))
    return {'competitionRules': rules, 'fixtures': fixtures,
            'draw': attach_draw_ids(list(draws.values()), fixtures), 'standings': standings,
            'sourceResultsLoaded': loaded,
            'audit': {'fixturesByStatus': dict(status_counts), 'scoresByStatus': dict(score_counts),
                      'scorecards': len(card_ids), 'scorecardsAvailable': len(source_ids)}}


def build(capture, output):
    root = (capture / 'erta').resolve()
    target = output.resolve()
    if target.is_relative_to(ROOT / 'data') or target.is_relative_to(root) or root.is_relative_to(target):
        raise ValueError('Use a staging destination outside production data and the source capture')
    manifest = read_json(root / 'manifest.json')
    if (manifest.get('schema_version') != 1 or manifest.get('association') != 'erta'
            or not manifest.get('finished') or manifest.get('errors')):
        raise ValueError('A finished ERTA capture without collection errors is required')

    rows = []
    seen = set()
    for entry in manifest['sections']:
        section = entity_file(root, entry['path'], 'erta')
        competition = section['competition_code']
        season = section['native_season_id']
        code = section['native_id']
        identity = ASSOCIATIONS['erta'].identity('section', code, season_id=f'{competition}/{season}')
        if section['id'] != identity or entry['id'] != identity or identity in seen:
            raise ValueError('Duplicate or mismatched ERTA section')
        seen.add(identity)
        rules = competition_rules(competition, section['section_label'], section_code=code)
        if REVIEWED_SEASONS.get(competition) != season or rules is None:
            raise ValueError(f'{season}/{code}: ERTA competition rules require review')
        payload = normalize_section(root, section, rules)
        if (payload['audit']['scorecards'] != entry['matches_collected']
                or payload['audit']['scorecardsAvailable'] != entry['matches_available']):
            raise ValueError(f'{season}/{code}: manifest and source scorecard coverage differ')
        meta = {'id': identity, 'association': 'erta', 'competition_code': competition,
                'season_id': season, 'section_code': code, 'section_label': section['section_label'],
                'data_path': f'sections/{asset_key(identity)}.json'}
        write_json(target / meta['data_path'], {'schema_version': 1, 'meta': meta, **payload})
        rows.append({**meta, **payload['audit']})
    if not rows:
        raise ValueError('No captured ERTA sections to normalize')
    report = {'schema_version': 1, 'association': 'erta', 'status': 'staging',
              'capture_complete': bool(manifest.get('complete')), 'sections': rows}
    write_json(target / 'catalog.json', report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    report = build(args.capture, args.out)
    print(json.dumps({'association': 'erta', 'sections': len(report['sections']),
                      'scorecards': sum(row['scorecards'] for row in report['sections']),
                      'status': report['status']}))


if __name__ == '__main__':
    main()
