"""Collect reviewable WDTA archive batches in newest-season order."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import time

from .trols_collect import Collector, write_json
from .vtd_stage import read_json
from .wdta_archive_inventory import SOURCE_EMPTY_GRADES, season_year


def priority(season):
    native_order = int(re.search(r'\d+$', season['id'])[0])
    return season_year(season['label']), native_order


def plan(inventory, target, since):
    seasons = [(competition['code'], season) for competition in inventory['competitions']
               for season in competition['seasons']]
    imported = sum(season['importedGrades'] for _, season in seasons)
    selected = []
    for code, season in sorted(seasons, key=lambda entry: priority(entry[1]), reverse=True):
        missing = sorted(set(season['missingGrades']) - SOURCE_EMPTY_GRADES.get(season['id'], set()))
        if not missing:
            continue
        if target is not None and imported >= target and priority(season)[0] < since:
            break
        selected.append({'competition': code, **season, 'missingGrades': missing})
        imported += len(missing)
    return selected


def collect(season, output, card_workers):
    identifier = season['id']
    directory = output / identifier
    saved = directory / 'wdta/manifest.json'
    if saved.is_file():
        report = read_json(saved)
        expected = set(season['missingGrades'])
        collected = {row['id'].rsplit(':', 1)[1] for row in report['sections']}
        if report['finished'] and not report['errors'] and expected <= collected:
            return {'season': identifier, 'grades': len(report['sections']), 'errors': []}

    def capture(workers):
        return Collector('wdta', directory, history='past', limit_clubs=0, card_workers=workers,
                         competition_codes=[season['competition']], season_ids=[identifier]).run()

    report = capture(card_workers)
    if report['errors'] and all('429' in error['error'] for error in report['errors']):
        time.sleep(90)
        report = capture(1)
    return {'season': identifier, 'grades': len(report['sections']), 'errors': report['errors']}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', type=Path, default=Path('data/wdta/archive-inventory.json'))
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--target', type=int, default=1500)
    parser.add_argument('--all-history', action='store_true',
                        help='Plan all remaining TROLS seasons regardless of the launch target')
    parser.add_argument('--since', type=int, default=2022)
    parser.add_argument('--workers', type=int, choices=range(1, 6), default=3)
    parser.add_argument('--card-workers', type=int, choices=range(1, 5), default=2)
    parser.add_argument('--max-seasons', type=int)
    parser.add_argument('--plan-only', action='store_true')
    args = parser.parse_args()
    pending = plan(read_json(args.inventory), None if args.all_history else args.target, args.since)
    selected = pending[:args.max_seasons]
    write_json(args.out / 'release-plan.json', pending)
    if args.plan_only:
        return
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        reports = []
        write_json(args.out / 'batch-status.json', reports)
        for result in pool.map(lambda season: collect(season, args.out, args.card_workers), selected):
            reports.append(result)
            write_json(args.out / 'batch-status.json', reports)
            print(result['season'], result['grades'], 'grades', len(result['errors']), 'errors', flush=True)
    if any(result['errors'] for result in reports):
        raise SystemExit('Some archive captures require a retry or review')


if __name__ == '__main__':
    main()
