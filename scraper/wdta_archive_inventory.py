"""Compare the public TROLS season selectors with the published WDTA catalogue."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import re

from .trols_collect import options, validate_selection, write_json
from .trols_sources import REGISTRY, SourceClient
from .vtd_stage import read_json


# The selected TROLS pages show no matches, draw or ladder for this grade.
SOURCE_EMPTY_GRADES = {'AP28': {'AP033'}}


def season_year(label):
    year = re.search(r'\b20(\d\d)\b', label) or re.search(r'\b\d\d/(\d\d)\b', label)
    return 2000 + int(year[1]) if year else 0


def source_inventory():
    def seasons_for(competition):
        form = {'which': '0', 'style': '', 'daytime': competition['value']}
        with closing(SourceClient('wdta')) as source:
            page = source.read('p_results.php', controls=form)
            validate_selection(page, form)
            seasons = options(page, 'season')
            if not seasons:
                raise ValueError(f"No seasons found for {competition['value']}")
            for season in seasons:
                controls = {**form, 'season': season['value']}
                page = source.read('p_results.php', controls=controls)
                validate_selection(page, controls)
                season['grades'] = options(page, 'section')
            return {'code': competition['value'], 'name': competition['label'], 'seasons': [
                {'id': season['value'], 'label': season['label'], 'grades': season['grades']}
                for season in seasons
            ]}

    with closing(SourceClient('wdta')) as source:
        competitions = options(source.read('p_results.php'), 'daytime')
    if not competitions:
        raise ValueError('No WDTA competition selector was found')
    with ThreadPoolExecutor(max_workers=4) as pool:
        return list(pool.map(seasons_for, competitions))


def compare(source, catalogue):
    published = {
        (row['competition_code'], row['season_id']): {
            grade['source_section_code'] for grade in row['sections']
        } for row in catalogue['seasons']
    }
    competitions = []
    for competition in source:
        code = competition['code']
        past = []
        for season in competition['seasons']:
            if season['label'].casefold() in {'current', 'current season'}:
                continue
            advertised = {grade['value'] for grade in season['grades']}
            imported = published.get((code, season['id']), set())
            empty = (advertised & SOURCE_EMPTY_GRADES.get(season['id'], set())) - imported
            past.append({
                'id': season['id'], 'label': season['label'], 'availableGrades': len(advertised),
                'importedGrades': len(advertised & imported), 'missingGrades': sorted(advertised - imported),
                **({'sourceEmptyGrades': sorted(empty)} if empty else {}),
            })
        competitions.append({'code': code, 'name': competition['name'], 'seasons': past})
    return {
        'association': 'wdta',
        'source': 'https://www.trols.org.au/wdta/p_results.php',
        'checkedAt': datetime.now(timezone.utc).isoformat(),
        'competitions': competitions,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-capture', type=Path, help='Replay an existing selector inventory')
    parser.add_argument('--save-source-capture', type=Path, help='Retain the selector inventory for reuse')
    parser.add_argument('--out', type=Path, default=Path('data/wdta/archive-inventory.json'))
    parser.add_argument('--check-recent', type=int, metavar='YEAR',
                        help='Check the saved inventory for unresolved gaps from this season year onward')
    parser.add_argument('--check-all', action='store_true',
                        help='Require coverage of every historical grade TROLS lists with source data')
    args = parser.parse_args()
    if args.check_all or args.check_recent is not None:
        inventory = read_json(args.out)
        since = args.check_recent if args.check_recent is not None else 0
        unresolved = [f"{season['id']}/{grade}" for competition in inventory['competitions']
                      for season in competition['seasons'] if season_year(season['label']) >= since
                      for grade in season['missingGrades'] if grade not in season.get('sourceEmptyGrades', [])]
        if unresolved:
            example = ', '.join(unresolved[:12])
            raise SystemExit(f'{len(unresolved)} missing WDTA archive grades. First gaps: {example}')
        print('Verified coverage of every available WDTA archive grade' if args.check_all
              else f'Checked all available WDTA archive grades from {since}')
        return
    profile = next(row for row in read_json(REGISTRY)['associations'] if row['id'] == 'wdta')
    catalogue = read_json(REGISTRY.parent.parent / profile['archive_base'] / 'catalog.json')
    source = read_json(args.source_capture) if args.source_capture else source_inventory()
    if args.save_source_capture:
        write_json(args.save_source_capture, source)
    write_json(args.out, compare(source, catalogue))


if __name__ == '__main__':
    main()
