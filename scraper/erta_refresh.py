"""Build an independently verified ERTA snapshot for the VTD preview."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from .erta_preview import build_bundle, save
from .erta_verify import verify_current, verify_historical_finals
from .trols_collect import Collector
from .vtd_stage import read_json


def fingerprint(directory, historical, report):
    digest = hashlib.sha256(b'vtd-erta-preview-1\0')
    paths = sorted(directory.glob('capture-*/sections/*.json'))
    for path in sorted(paths, key=lambda item: item.name):
        digest.update(path.read_bytes())
    # The archive joins are separately verified against source and preserved on refresh.
    digest.update(json.dumps(report, sort_keys=True).encode())
    digest.update(json.dumps(historical, sort_keys=True).encode())
    return digest.hexdigest()[:20]


def refresh(captures, winter, publication):
    publication.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='.erta-refresh-', dir=publication) as temporary:
        work = Path(temporary)
        report = verify_current(captures, work, require_full=True)
        historical = verify_historical_finals(winter)
        if len(historical) != 1 or (
                historical[0]['season'], historical[0]['section']) != ('UA66', 'UA024'):
            raise ValueError('Expected the verified Rubbers 24 Winter 2026 archive')
        version = fingerprint(work, historical, report)
        path = Path('data/published/erta') / version
        target = publication / path
        checked_at = max(read_json(capture / 'erta/manifest.json')['updated_at_utc'] for capture in captures)
        if target.is_dir():
            rows = read_json(target / 'catalog.json')['catalog']
        else:
            save(work / 'reconciliation.json', report)
            bundle = work / 'bundle'
            rows = build_bundle(work, winter, bundle, path, checked_at)
            target.parent.mkdir(parents=True, exist_ok=True)
            bundle.replace(target)

        points = Counter(team['status'] for row in report['sections']
                         for team in row['pointsReconciliation']['teams'])
        current = {'association': 'erta', 'catalog': str(path / 'catalog.json'),
                   'archive_base': str(path / 'archive') + '/', 'grade_encoding': 'gzip',
                   'checkedAt': checked_at, 'sections': len(rows),
                   'scorecards': sum(row['scorecards'] for row in report['sections']),
                   'verification': dict(points)}
        staged = work / 'current.json'
        save(staged, current)
        staged.replace(publication / 'current.json')
        return current


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--capture', type=Path, action='append', help='Verify an existing current capture')
    parser.add_argument('--winter', type=Path, help='Reuse an independently captured Winter 2026 Rubbers 24')
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if args.capture:
        captures = args.capture
    else:
        capture = args.work / 'current'
        Collector('erta', capture, history='current', limit_clubs=0, card_workers=2, refresh=True).run()
        captures = [capture]
    winter = args.winter or args.work / 'winter'
    if not args.winter and not (winter / 'erta/manifest.json').is_file():
        Collector('erta', winter, history='past', limit_clubs=0, card_workers=2,
                  season_ids=['UA66'], competition_codes=['UA'], section_codes=['UA024']).run()
    print(json.dumps(refresh(captures, winter, args.out)))


if __name__ == '__main__':
    main()
