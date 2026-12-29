"""Adapt verified ERTA captures to the directory's standard section format."""
from collections import Counter
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from generate_site_data import build_section
from scraper.erta_import import normalize_section
from scraper.erta_rules import competition_rules
from scraper.erta_verify import verify_historical_finals
from scraper.sync_trols import (
    DOUBLES_FIELDS, DRAW_FIELDS, FIXTURE_FIELDS, SINGLES_FIELDS,
    write_csv,
)
from scraper.vtd_stage import entity_file, read_json

COMPETITIONS = {'AA': 'Saturday AM', 'AP': 'Saturday PM', 'UA': 'Sunday AM', 'UP': 'Sunday PM'}


def save(path, data, packed=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n'
    if packed:
        path.with_suffix('.json.gz').write_bytes(gzip.compress(body.encode(), mtime=0))
    else:
        path.write_text(body, encoding='utf-8')


def score_rows(fixture):
    positions = Counter()
    for rubber in fixture.get('rubbers', []):
        kind = rubber['type']
        positions[kind] += 1
        names = {side: ' / '.join(player['name'] for player in rubber[side + 'Players'])
                 for side in ('home', 'away')}
        flags = {side: [bool(player.get('emergency')) for player in rubber[side + 'Players']]
                 for side in names}
        expected = 1 if kind == 'singles' else 2
        valid = (rubber['status'] == 'Completed'
                 and all(len(flags[side]) == expected and names[side] for side in names))
        winner = names.get(rubber['winnerSide'], '')
        row = {key: fixture[key] for key in ('fixture_id', 'date', 'round', 'home_team', 'away_team')}
        row.update(position=f'No. {positions[kind]}', status=rubber['status'],
                   score=rubber['score'] or rubber['sourceScore'], source_score=rubber['sourceScore'],
                   valid_for_rating=str(valid).lower())
        for side in names:
            row[f'{side}_games'] = rubber['ordinaryGames'][side]
            row[f'{side}_sets'] = sum(part.get('winner') == side for part in rubber['scoreComponents'])
            if kind == 'singles':
                row[f'{side}_player'] = names[side]
                row[f'{side}_emergency'] = json.dumps(any(flags[side]))
            else:
                row[f'{side}_pair'] = names[side]
                row[f'{side}_emergencies'] = json.dumps(flags[side])
        row['winning_player' if kind == 'singles' else 'winning_pair'] = winner
        yield kind, row


def build(source, output, scratch, checked_at, publication):
    native = source['meta']
    archive = native.get('is_archive', False)
    code = native['section_code']
    asset = f'{native["season_id"]}-{code}' if archive else code
    competition = native['competition_code']
    season_label = 'Winter 2026' if archive else 'Summer 26/27'
    rules = source['competitionRules']
    uses_rubbers = 'rubbers' in rules['fixtureOrder']
    fixtures = []
    scores = {'singles': [], 'doubles': []}
    source_scores = {}
    for original in source['fixtures']:
        fixture = dict(original)
        if fixture['status'] == 'Completed':
            if not uses_rubbers:
                for side in ('home', 'away'):
                    fixture[f'{side}_rubbers'] = fixture[f'{side}_sets']
            elif 'home_rubbers' not in fixture:
                # The scorecard summary displays R S on the home side and S R on
                # the away side. Check both set totals against the result row.
                left, _, right = fixture['sourceScorecardTotals'][0]
                home_rubbers, home_sets = map(int, left.split())
                away_sets, away_rubbers = map(int, right.split())
                if (home_sets, away_sets) != (fixture['home_sets'], fixture['away_sets']):
                    raise ValueError(f'{fixture["fixture_id"]}: mismatched scorecard totals')
                fixture.update(home_rubbers=home_rubbers, away_rubbers=away_rubbers)
        for kind, row in score_rows(fixture):
            scores[kind].append(row)
            source_scores[(fixture['fixture_id'], kind, row['position'])] = row['source_score']
        fixtures.append(fixture)

    draw = source['draw'] or [
        {**row, 'draw_id': row['fixture_id'], 'venue': '', 'start_time': ''}
        for row in fixtures
    ]
    directory = scratch / asset
    directory.mkdir()
    for name, rows, fields in (
        ('fixtures', fixtures, FIXTURE_FIELDS), ('draw', draw, DRAW_FIELDS),
        ('singles', scores['singles'], SINGLES_FIELDS), ('doubles', scores['doubles'], DOUBLES_FIELDS),
    ):
        write_csv(directory / (name + '.csv'), [{key: row.get(key, '') for key in fields} for row in rows], fields)

    catalog_row = dict(
        association='erta', competition_code=competition,
        competition_label=f'{COMPETITIONS[competition]} - {season_label}',
        season_id=native['season_id'], season_label=season_label,
        section_code=asset, source_section_code=code, section_label=native['section_label'],
        section_term='Section', is_archive=archive,
        data_path=(publication / 'sections' / f'{asset}.json').as_posix(),
    )
    meta = {**catalog_row, 'format': 'rubbers' if uses_rubbers else 'sets',
            'green_ball': native['section_label'].lower().endswith('green'),
            'competition_rules': rules, 'official_standings': source['standings'],
            'regular_season_rounds': max(row['round'] for row in draw if row['stage'] == 'regular'),
            'latest_round': max((row['round'] for row in fixtures), default=0),
            'needsScoreRefit': False}
    payload = build_section(meta, sections_dir=scratch)
    by_id = {row['fixture_id']: row for row in fixtures}
    published = {}
    for group in payload['results']:
        for fixture in group['fixtures']:
            fixture_id = fixture['fixtureId']
            official = by_id[fixture_id]
            if fixture['status'] == 'Completed':
                margin = next((official[f'home_{key}'] - official[f'away_{key}'] for key in rules['fixtureOrder']
                               if official[f'home_{key}'] != official[f'away_{key}']), 0)
                fixture['winner'] = fixture['home'] if margin > 0 else fixture['away'] if margin < 0 else None
            for rubber in fixture['rubbers']:
                rubber['sourceScore'] = source_scores[(fixture_id, rubber['type'].lower(), rubber['position'])]
                for key in ('home', 'away', 'winner', 'score'):
                    if rubber[key] == 'nan':
                        rubber[key] = ''
            published[fixture_id] = fixture
    if {row['fixture_id'] for row in fixtures if row.get('rubbers')} != {
            row['fixtureId'] for row in published.values() if row['rubbers']}:
        raise ValueError(f'{asset}: missing fixture scorecards')
    if [(row['team'], row['points']) for row in payload['standings'] if row['officialPosition']] != [
            (row['team'], row['points']) for row in source['standings']]:
        raise ValueError(f'{asset}: published standings changed')
    for group in payload['upcomingFixtures']:
        group['fixtures'] = [{**item, **published.get(item['fixtureId'], {})} for item in group['fixtures']]
    for item in (payload.get('roundOverview') or {}).get('fixtures', []):
        item['winner'] = published.get(item['fixtureId'], {}).get('winner')
    for row in payload['standings']:
        if row.get('officialWins') is not None:
            row['wins'] = int(row['officialWins'])
    payload['note'] = ('Official TROLS standings and match totals. Historical scorecards include unfinished matches. Ratings are provisional for ERTA.'
                       if archive else 'Official TROLS standings and scorecards. Ratings are provisional for ERTA.')
    payload['sync'].update(checkedAt=checked_at, source='erta', newResultsLastCheck=None)
    save(output / 'sections' / f'{asset}.json', payload, packed=True)
    return catalog_row


WINTER_SECTIONS = ('UA023', 'UA024', 'UA025')


def check_card(fixture):
    """Reconcile ERTA's team ledger separately from ordinary games used for ratings."""
    rubbers = fixture.get('rubbers', [])
    totals = fixture.get('sourceScorecardTotals')
    if not totals or Counter(r['type'] for r in rubbers) != {'singles': 2, 'doubles': 1}:
        raise ValueError(f"{fixture['fixture_id']}: incomplete historical scorecard")
    left, games, right = totals[0]
    for side, line in (('home', left.split()), ('away', right.split()[::-1])):
        wins = sum(r['winnerSide'] == side for r in rubbers)
        sets = sum(part.get('winner') == side for r in rubbers for part in r['scoreComponents']
                   if r['status'] == 'Completed')
        # TROLS credits one game for winning a match tiebreak, even with no point score.
        played = sum(r['ordinaryGames'][side] for r in rubbers) + sum(
            part['mt'] and part.get('winner') == side for r in rubbers for part in r['scoreComponents'])
        if (list(map(int, line)) != [wins, sets] or sets != fixture[side + '_sets']
                or played != fixture[side + '_games']):
            raise ValueError(f"{fixture['fixture_id']}: inconsistent {side} scorecard totals")
    if games != f"{fixture['home_games']}-{fixture['away_games']}":
        raise ValueError(f"{fixture['fixture_id']}: inconsistent game totals")


def historical(winter):
    root = (winter / 'erta').resolve()
    manifest = read_json(root / 'manifest.json')
    reviews = verify_historical_finals(winter)
    codes = [row['section'] for row in reviews]
    if (manifest['scope']['history'] != 'past' or len(codes) != len(set(codes))
            or set(codes) != set(WINTER_SECTIONS) or any(row['season'] != 'UA66' for row in reviews)):
        raise ValueError('Expected complete Winter 2026 Sunday AM Rubbers 23–25')
    archive = []
    for entry in manifest['sections']:
        section = entity_file(root, entry['path'], 'erta')
        code = section['native_id']
        label = section['section_label']
        if section['competition_code'] != 'UA' or label != f'Rubbers {int(code[2:])}':
            raise ValueError(f'{code}: unexpected historical format')
        rules = competition_rules('UA', label, section_code=code)
        rules['source'] = 'https://www.trols.org.au/erta/p_results.php'
        source = normalize_section(root, section, rules)
        audit = source['audit']
        if not (audit['scorecards'] == audit['scorecardsAvailable'] == entry['matches_available']
                == entry['matches_collected'] and audit['scorecards']):
            raise ValueError(f'{code}: incomplete historical coverage')
        for fixture in source['fixtures']:
            if fixture['status'] == 'Completed':
                check_card(fixture)
        source['meta'] = dict(competition_code='UA', season_id='UA66', section_code=code,
                              section_label=label, is_archive=True)
        archive.append(source)
    return sorted(archive, key=lambda row: row['meta']['section_code'])


def build_archive(sources, output, scratch, checked_at, publication):
    rows = [build(source, output, scratch, checked_at, publication) for source in sources]
    first = rows[0]
    return {**{key: first[key] for key in ('competition_code', 'competition_label', 'season_id', 'season_label')},
            'id': 'UA:UA66', 'is_current': False, 'sections': rows}


def build_bundle(verified, historical_sources, output, publication, checked_at):
    audit = read_json(verified / 'reconciliation.json')
    if audit['missingSections'] or any(row['scorecards'] != row['scorecardsAvailable'] for row in audit['sections']):
        raise ValueError('Complete, verified ERTA current data is required')
    assets = [read_json(path) for path in sorted(verified.glob('capture-*/sections/*.json'))]
    if {entry['meta']['id'] for entry in assets} != {row['id'] for row in audit['sections']}:
        raise ValueError('Verified catalogue and section files disagree')
    with TemporaryDirectory() as directory:
        scratch = Path(directory)
        catalog = [build(source, output, scratch, checked_at, publication) for source in assets]
        archive = build_archive(historical_sources, output, scratch, checked_at, publication)
    catalog.sort(key=lambda row: (row['competition_code'], row['section_code']))
    default = next((row['section_code'] for row in catalog if row['section_code'] == 'UA024'),
                   catalog[0]['section_code'])
    save(output / 'catalog.json', {'association': 'erta', 'catalog': catalog, 'defaultSectionCode': default,
                                   'globalSync': {'checkedAt': checked_at}})
    seasons = []
    for comp in COMPETITIONS:
        current = [row for row in catalog if row['competition_code'] == comp]
        first = current[0]
        seasons.append({**{key: first[key] for key in ('competition_code', 'competition_label', 'season_id', 'season_label')},
                        'id': f'{comp}:current', 'is_current': True, 'sections': current})
    seasons.append(archive)
    save(output / 'archive/catalog.json', {'association': 'erta', 'seasons': seasons})
    return catalog
