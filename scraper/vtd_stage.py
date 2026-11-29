"""Build a VTD staging catalogue from one association's TROLS capture.

Usage: python -m scraper.vtd_stage --association wdta --capture debug/trols-associations --out debug/vtd-staging
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from .trols_collect import asset_key, write_json
from .trols_sources import ASSOCIATIONS, REGISTRY

ROOT = Path(__file__).resolve().parents[1]


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding='utf-8'))


def entity_file(root: Path, relative: str, association: str, scope: dict | None = None) -> dict:
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or path.suffix != '.json':
        raise ValueError('Invalid path in the capture manifest')
    row = read_json(path)
    if row.get('association') != association or not row.get('id', '').startswith(association + ':'):
        raise ValueError('A capture cannot contain another association’s data')
    if scope and any(row.get(key) != value for key, value in scope.items()):
        raise ValueError('The scorecard belongs to another competition or season')
    return row


def stage(association: str, capture: Path, output: Path) -> dict:
    profile = ASSOCIATIONS[association]
    registry = read_json(REGISTRY)
    directory = {item['id']: item for item in registry['associations']}
    config = directory.get(association, {})
    section_term = config.get('section_term', 'Section')
    root = (capture / association).resolve()
    manifest = read_json(root / 'manifest.json')
    if manifest.get('schema_version') != 1 or manifest.get('association') != association or not manifest.get('finished'):
        raise ValueError('A finished, matching TROLS capture is required')
    target = (output / association).resolve()
    production = (ROOT / 'data').resolve()
    if target.is_relative_to(production) or target.is_relative_to(root) or root.is_relative_to(target):
        raise ValueError('Staging output must be outside production data and the source capture')
    sections = []
    published = set()
    for entry in manifest.get('sections', []):
        section = entity_file(root, entry['path'], association)
        identity = section['id']
        if identity != entry['id'] or identity in published:
            raise ValueError('Duplicate or mismatched section identity')
        published.add(identity)
        competition = section['competition_code']
        season = section['native_season_id']
        scope = {'competition_code': competition, 'native_season_id': season}
        if identity != profile.identity('section', section['native_id'], season_id=f'{competition}/{season}'):
            raise ValueError('Invalid section namespace')
        matches = []
        seen = set()
        for item in section.get('matches', []):
            match = entity_file(root, item['path'], association, scope)
            key = profile.identity('match', item['native_id'], season_id=f'{competition}/{season}')
            if match['id'] != key or match['native_id'] != item['native_id'] or key in seen:
                raise ValueError('Duplicate or mismatched scorecard identity')
            seen.add(key)
            matches.append(match)
        row = {
            'id': identity, 'association': association, 'competition_code': competition,
            'competition_label': section['competition_label'], 'season_id': season,
            'season_label': section['season_label'], 'section_code': section['native_id'],
            'section_label': section['section_label'], 'section_term': section_term,
            'fixtures_collected': len(matches), 'fixtures_available': entry['matches_available'],
            'data_path': f'sections/{asset_key(identity)}.json',
        }
        write_json(target / row['data_path'], {
            'schema_version': 1, 'meta': row, 'results': section['results'],
            'scorecards': matches, 'ladder': section['ladder'], 'fixture_page': section['fixture_page'],
            'team_draws': section['team_draws'], 'result_fixtures': section['result_fixtures'],
            'rating_status': 'requires_explicit_format_rules',
        })
        sections.append(row)
    catalog = {
        'schema_version': 1, 'association': association, 'name': config.get('name', profile.label),
        'section_term': section_term, 'status': 'staging',
        'capture_complete': bool(manifest.get('complete')), 'errors': manifest.get('errors', []),
        'sections': sections,
    }
    write_json(target / 'catalog.json', catalog)
    return catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--association', required=True, choices=ASSOCIATIONS)
    parser.add_argument('--capture', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    catalog = stage(args.association, args.capture, args.out)
    print(json.dumps({'association': args.association, 'sections': len(catalog['sections']), 'status': 'staging'}))


if __name__ == '__main__':
    main()
