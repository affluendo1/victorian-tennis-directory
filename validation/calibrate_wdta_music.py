"""Fit WDTA career skill offsets from published scorecard ratings.

Run from the repository root with python -m validation.calibrate_wdta_music.
"""
from collections import defaultdict
from datetime import date
import gzip
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.optimize import lsq_linear

from player_identity import played_date

HOLDOUT = date(2025, 10, 1)
PRIOR = np.array([150.] * 10 + [45.])


def read_json(path):
    path = Path(path)
    return json.loads(path.read_bytes() if path.is_file() else gzip.decompress(path.with_suffix('.json.gz').read_bytes()))


def division_features(division):
    band, section = division['band'], division['section']
    features = np.zeros(len(PRIOR))
    if band is None:
        features[-1] = 1 - section
    else:
        # The open A grade is the anchor. Columns encode adjacent grade gaps.
        if band >= 0:
            features[2:band+2] = -1
        else:
            features[band+2:2] = 1
        features[min(band + 2, 9)] += .85 * (1 - section) / (section + 3)
    return features


def observations(index, links):
    divisions = json.loads(subprocess.check_output(['node', '-e', """
      const Music = require('./web/models/music');
      const sections = JSON.parse(require('fs').readFileSync(0, 'utf8'));
      process.stdout.write(JSON.stringify(sections.map(entry => [Music.wdtaDivision(entry), Music.pool(entry)])));
    """], input=json.dumps([dict(row, association='wdta') for row in index['sections']]).encode()))
    identities = defaultdict(lambda: defaultdict(set))
    anchors = {tuple(anchor): key for key, rows in links['singletons'].items() for anchor in rows}
    for person, section, team, *ids in index['entries']:
        row = index['sections'][section]
        name = index['players'][person]
        identity = anchors.get((name, team, row['seasonLabel'], row['sectionCode']))
        if not identity and ids:
            identity = links['ids'].get(ids[0], ids[0])
        if identity:
            identities[section][name, team].add(identity)

    histories = defaultdict(list)
    for section, (row, (division, pool)) in enumerate(zip(index['sections'], divisions)):
        if not division or not identities[section]:
            continue
        payload = read_json(row['dataPath'])
        days = [day for result in payload['results'] if result.get('stage') == 'regular'
                and (day := played_date(result.get('date')))]
        if not days:
            continue
        # Green Ball transitions can estimate grade gaps. Its graph still uses a separate lane.
        pool = pool.replace('/green', '/open')
        features = division_features(division)
        for kind, table in (('singles', 'singles'), ('doubles', 'doublesIndividuals')):
            for record in payload.get(table, []):
                keys = identities[section].get((record['player'], record['team']), ())
                if len(keys) == 1 and record.get('matches', 0) >= 4 and isinstance(record.get('rating'), (int, float)):
                    histories[kind, row['competitionCode'], pool, next(iter(keys))].append(
                        (min(days), max(days), row['seasonId'], features, record['rating']))

    pairs = defaultdict(list)
    for (kind, competition, _, _), history in histories.items():
        history.sort(key=lambda item: item[0])
        for previous, following in zip(history, history[1:]):
            date1, _, season1, first, rating1 = previous
            date2, last, season2, second, rating2 = following
            if season1 != season2 and 0 < (date2 - date1).days <= 260 and np.any(first != second):
                # Drop seasons spanning the cutoff so no holdout results enter the fit.
                if last < HOLDOUT or date2 >= HOLDOUT:
                    pairs[kind, competition].append((date2, second - first, rating1 - rating2))
    return pairs


def fit(rows, prior, strength):
    weights = np.ones(len(rows))
    features = np.array([row[1] for row in rows]).reshape(-1, len(PRIOR))
    outcomes = np.array([row[2] for row in rows])
    penalty = np.sqrt(strength) * np.eye(len(PRIOR))
    for _ in range(3):
        solution = lsq_linear(np.vstack([features * weights[:, None], penalty]),
                              np.r_[outcomes * weights, penalty @ prior],
                              bounds=([20] * 10 + [10], [400] * 10 + [300])).x
        residual = abs(outcomes - features @ solution)
        weights = np.sqrt(1 / np.maximum(1, residual / 225))
    return solution


def metrics(rows, solution):
    return round(float(np.mean([abs(row[2] - row[1] @ solution) for row in rows])), 1) if rows else None


def main():
    registry = read_json('data/associations.json')
    base = Path(next(source['archive_base'] for source in registry['associations'] if source['id'] == 'wdta'))
    pairs = observations(read_json(base / 'player-search.json'), read_json(base / 'player-links.json'))
    output = {'holdoutStart': HOLDOUT.isoformat()}
    for kind in ('singles', 'doubles'):
        competitions = sorted({competition for discipline, competition in pairs if discipline == kind} | {'AA','AP','UA','UP','MN','TN','WA','HA'})
        training = [row for (discipline, _), rows in pairs.items() if discipline == kind for row in rows if row[0] < HOLDOUT]
        shared = fit(training, PRIOR, 35)
        output[kind] = {}
        for competition in competitions:
            rows = pairs[kind, competition]
            before = [row for row in rows if row[0] < HOLDOUT]
            after = [row for row in rows if row[0] >= HOLDOUT]
            solution = fit(before, shared, 45)
            bands = [round(float(2100 + division_features({'band':band, 'section':1}) @ solution), 2) for band in range(-2, 9)]
            output[kind][competition] = dict(bands=bands,
                numbered=round(float(solution[-1]), 2), trainMoves=len(before), holdoutMoves=len(after),
                holdoutError=metrics(after, solution), gradeOnlyError=metrics(after, PRIOR))
            print(kind, competition, output[kind][competition])
    Path('web/models/associations/wdta/music.js').write_text(
        '// Generated by validation/calibrate_wdta_music.py from WDTA scorecards.\n'
        + 'const wdtaMusicCalibration = ' + json.dumps(output, indent=2) + ';\n'
        + "(globalThis.VTDMusicCalibration ??= {}).wdta = wdtaMusicCalibration;\n"
        + "if (typeof module !== 'undefined') module.exports = wdtaMusicCalibration;\n")


if __name__ == '__main__':
    main()
