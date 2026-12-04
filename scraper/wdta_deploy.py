"""Install a validated WDTA refresh and verify the public site is serving it."""
from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path
import shutil
import time
from urllib.parse import urljoin

import requests

from .trols_collect import write_json
from .trols_sources import REGISTRY
from .vtd_publish import load_reviewed_bundle, publish, read_object


def wdta_profile(registry):
    return next(row for row in registry['associations'] if row['id'] == 'wdta')


def install(bundle, registry=REGISTRY, *, minimum_history=0, pack_grades=False):
    reviewed = load_reviewed_bundle(bundle, 'wdta')
    archive = reviewed['archive/catalog.json']['seasons']
    past_grades = sum(len(season['sections']) for season in archive if not season.get('is_current'))
    if past_grades < minimum_history:
        raise ValueError(f'WDTA history contains {past_grades} grades; at least {minimum_history} are required')
    rows = reviewed['catalog.json']['catalog']
    watch = json.loads((bundle / 'current/trols-watch.json').read_text(encoding='utf-8'))
    expected = {(row['source_section_code'], row['competition_code'], row['season_id']) for row in rows}
    actual = {tuple(row[:3]) for row in watch}
    if len(rows) != len(expected) or len(watch) != len(actual) or expected != actual:
        raise ValueError(f'WDTA watcher coverage mismatch, missing {expected - actual}, extra {actual - expected}')

    root = registry.parent.parent
    previous_snapshot = (root / wdta_profile(read_object(registry))['catalog']).parent.resolve()
    base = publish('wdta', bundle, registry, require_history=True)
    write_json(registry.parent / 'wdta/watch/trols.json', watch)
    write_json(registry.parent / 'site/wdta-trols-watch.json', watch)
    active_snapshot = (root / base).resolve()
    directory = read_object(registry)
    profile = wdta_profile(directory)
    if pack_grades:
        for path in (active_snapshot / 'sections').glob('*.json'):
            payload = gzip.compress(path.read_bytes(), compresslevel=6, mtime=0)
            path.with_suffix('.json.gz').write_bytes(payload)
            path.unlink()
        profile['grade_encoding'] = 'gzip'
    else:
        profile.pop('grade_encoding', None)
    write_json(registry, directory)
    if previous_snapshot != active_snapshot and previous_snapshot.parent == active_snapshot.parent:
        shutil.rmtree(previous_snapshot)
    return base


def verify(url, registry=REGISTRY, *, wait_seconds=600, run_sleep=time.sleep):
    profile = wdta_profile(read_object(registry))
    root = registry.parent.parent
    catalogue = read_object(root / profile['catalog'])
    archive_path = profile['archive_base'] + 'catalog.json'
    archive = read_object(root / archive_path)
    heartbeat_path = profile['current_base'] + 'last_check.json'
    heartbeat = read_object(root / heartbeat_path)
    watch_path = 'data/site/wdta-trols-watch.json'
    watch = json.loads((root / watch_path).read_text(encoding='utf-8'))
    deadline = time.monotonic() + wait_seconds

    with requests.Session() as session:
        def public_json(path, *, packed=False):
            response = session.get(urljoin(url, path), params={'v': profile['catalog']}, timeout=20)
            response.raise_for_status()
            if packed and response.content.startswith(b'\x1f\x8b'):
                return json.loads(gzip.decompress(response.content))
            return response.json()

        while True:
            try:
                if wdta_profile(public_json('data/associations.json')).get('catalog') != profile['catalog']:
                    raise ValueError('Pages is serving the previous WDTA catalogue')
                if public_json(heartbeat_path) != heartbeat or public_json(profile['catalog']) != catalogue:
                    raise ValueError('Published WDTA catalogue or check timestamp differs from the validated refresh')
                if public_json(watch_path) != watch:
                    raise ValueError('Published WDTA watch list differs from the validated refresh')
                if public_json(archive_path) != archive:
                    raise ValueError('Published WDTA archive catalogue differs from the validated refresh')
                packed = profile.get('grade_encoding') == 'gzip'
                for row in catalogue['catalog']:
                    rel_path = row['data_path']
                    if public_json(rel_path + ('.gz' if packed else ''), packed=packed) != read_object(root / rel_path):
                        raise ValueError(f'Published WDTA grade differs from the validated refresh: {rel_path}')
                return len(catalogue['catalog'])
            except (ValueError, requests.RequestException) as error:
                if time.monotonic() >= deadline:
                    raise RuntimeError(f'WDTA did not become available at {url}: {error}') from error
                run_sleep(8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument('--bundle', type=Path)
    action.add_argument('--verify')
    parser.add_argument('--registry', type=Path, default=REGISTRY)
    parser.add_argument('--minimum-history', type=int, default=0)
    parser.add_argument('--pack-grades', action='store_true')
    args = parser.parse_args()
    if args.bundle:
        print(install(args.bundle.resolve(), args.registry.resolve(), minimum_history=args.minimum_history,
                      pack_grades=args.pack_grades))
    else:
        print(f'Verified WDTA publication with {verify(args.verify, args.registry.resolve())} current grades')


if __name__ == '__main__':
    main()
