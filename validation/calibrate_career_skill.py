"""Fit Orchestra Music on BRTA archive scorecards and audit later-season forecasts.

Run from the repository root: python -m validation.calibrate_career_skill
"""
import argparse
import csv
import itertools
import json
import re
from collections import defaultdict
from pathlib import Path

import numpy as np

from player_identity import played_date

ROOT = Path(__file__).resolve().parents[1]
TRAIN_END = 2024 * 4
HOLDOUT = 2026 * 4 + 2
BASELINE = (80, 2, .2, 12)
RELEASED = {'singles': (64, 6, 0, 12), 'doubles': (24, 2, 0, 12)}
POOL_LABELS = {
    'AA/open': 'Saturday AM · Junior open', 'UA/open': 'Sunday AM · Junior open',
    'AA/green': 'Saturday AM · Green Ball', 'UA/green': 'Sunday AM · Green Ball',
    'AA/girls': 'Saturday AM · Girls', 'AP/men': 'Saturday PM · Men’s singles and doubles',
    'AP/women': 'Saturday PM · Women’s singles and doubles', 'AP/women-rubbers': 'Saturday PM · Women’s Rubbers',
    'AP/mixed': 'Saturday PM · Mixed Rubbers', 'TN/open': 'Tuesday Night',
    'TA/open': 'Tuesday AM', 'WA/open': 'Wednesday AM', 'HA/open': 'Thursday AM',
}


def league_round(label):
    match = re.search(r'(autumn|winter|spring|summer)\s+(\d{4}|\d{2})(?!\d)', label, re.I)
    if not match:
        return 0
    year = int(match[2])
    if year < 100:
        year += 2000 if year < 70 else 1900
    return year * 4 + ('autumn', 'winter', 'spring', 'summer').index(match[1].lower())


def division(row):
    label = row['sectionLabel'].lower().strip()
    comp = row['competitionCode']
    number = re.search(r'\d{1,2}(?!\d)', label)
    if not number or comp not in ('AA', 'UA', 'AP', 'TA', 'WA', 'HA', 'TN'):
        return None
    family = 'open'
    level = 1 - int(number[0])
    if 'green' in label:
        family = 'green'
        level -= {'AA': 10, 'UA': 22}.get(comp, 10)
    elif 'girl' in label:
        family = 'girls'
    elif re.match(r'^(women|ladies)', label):
        family = 'women-rubbers' if 'rub' in label else 'women'
    elif re.match(r'^men', label):
        family = 'men'
    elif re.match(r'^(mx|mixed)', label):
        family = 'mixed'
    elif label.startswith('rub'):
        level += {'AA': 2, 'UA': 3}.get(comp, 0)
    return comp + '/' + family, level


def snapshots():
    index = json.loads((ROOT / 'data/archive/player-search.json').read_bytes())
    reviewed = json.loads((ROOT / 'web/models/player-identity-aliases.json').read_bytes())
    links_file = ROOT / 'data/archive/player-links.json'
    transfers = json.loads(links_file.read_bytes()) if links_file.is_file() else {}
    aliases = {tuple(anchor): key for key, anchors in transfers.get('singletons',{}).items() for anchor in anchors}
    aliases.update({tuple(anchor): key for key, group in reviewed.items() for anchor in group['appearances']})
    remap = transfers.get('ids',{})
    identities = defaultdict(lambda: defaultdict(set))
    for player, section, team, *ids in index['entries']:
        name = index['players'][player]
        row = index['sections'][section]
        code = row['sectionCode']
        identity = (aliases.get((name, team, row['seasonLabel'], code)) or
                    aliases.get((name, team, row['seasonLabel'], code.rsplit('-', 1)[-1])) or
                    (remap.get(ids[0],ids[0]) if ids else None))
        if identity:
            identities[section][(name, team)].add(identity)

    seasons = defaultdict(list)
    samples = defaultdict(lambda: defaultdict(lambda: np.zeros(4)))
    last_days = {}
    ratings = {}
    section_levels = {}
    section_end = {}
    for i, row in enumerate(index['sections']):
        order = league_round(row['seasonLabel'])
        tier = division(row)
        if order < 2018 * 4 or not tier:
            continue
        pool, level = tier
        section_levels[i] = level
        payload = ROOT / row['dataPath']
        if payload.is_file():
            published = json.loads(payload.read_bytes())
            for kind, table in [('singles', 'singles'), ('doubles', 'doublesIndividuals')]:
                for record in published.get(table, []):
                    keys = identities[i].get((record['player'], record.get('team')), ())
                    if len(keys) == 1 and isinstance(record.get('rating'), (int, float)):
                        ratings[kind, i, next(iter(keys))] = (record['rating'], record['matches'])
        zone = 'current' if row['isCurrent'] else 'archive'
        base = ROOT / 'data' / zone / 'sections' / row['sectionCode']
        for discipline, column in [('singles', 'player'), ('doubles', 'pair')]:
            path = base / (discipline + '.csv')
            if not path.exists():
                continue
            with path.open(encoding='utf-8-sig', newline='') as stream:
                for match in csv.DictReader(stream):
                    if match.get('valid_for_rating', '').lower() != 'true':
                        continue
                    home, away = (match.get(f'{side}_{column}', '') for side in ('home', 'away'))
                    winner = match.get(f'winning_{column}')
                    if winner not in (home, away) or not winner or home == away:
                        continue
                    try:
                        gf, ga = int(match['home_games']), int(match['away_games'])
                    except (ValueError, KeyError):
                        continue
                    day = played_date(match.get('date'))
                    if gf + ga <= 0 or not day:
                        continue
                    section_end[discipline, i] = max(section_end.get((discipline, i), day), day)
                    slots = []
                    for side, team, won, games in [('home', home, home == winner, gf),
                                                     ('away', away, away == winner, ga)]:
                        ids = []
                        emergency = match.get(f'{side}_emergenc{"y" if column=="player" else "ies"}', '')
                        flags = emergency.strip('[]').lower().split(',')
                        for j, name in enumerate(team.split(' / ')):
                            keys = identities[i].get((name, match[f'{side}_team']), set())
                            if len(keys) != 1:
                                continue
                            key = next(iter(keys))
                            ids.append(key)
                            if j >= len(flags) or flags[j].strip() != 'true':
                                sample = (discipline, order, pool, key)
                                samples[sample][i] += (1, int(won), games, gf + ga)
                                last_days[sample] = max(last_days.get(sample, day), day)
                        slots.append(ids)
                    combined = slots[0] + slots[1]
                    if len(set(combined)) == len(combined) == (2 if column == 'player' else 4):
                        seasons[discipline, order].append((pool, home == winner, day, *slots))
    def evidence(key, section, n):
        # A published fit is only comparable when it represents the same set of rubbers.
        rating, count = ratings.get((key[0], section, key[3]), (1500, 0))
        if count != n:
            return None
        return ((rating - 1500) / 450, section_end[key[0], section])

    compact = {key: tuple((section_levels[i], int(n), w/n - .5, games/total - .5, evidence(key, i, n))
                           for i, (n, w, games, total) in sorted(rows.items()))
               for key, rows in samples.items() if sum(row[0] for row in rows.values()) >= 3}
    return seasons, compact, last_days


def score(profile, settings):
    form, shrink, wins, cap = settings
    return sum(n * (level + cap * np.tanh(form * (wins * w + (1 - wins) * g) * n / (n + shrink) / cap))
               for level, n, w, g, _ in profile) / sum(row[1] for row in profile)


def overlaps(samples, settings, discipline):
    histories = defaultdict(lambda: defaultdict(dict))
    for (kind, season, pool, player), profile in samples.items():
        if kind == discipline and 2019 * 4 <= season < HOLDOUT:
            histories[player][pool][season] = score(profile, settings)
    edges = defaultdict(lambda: defaultdict(list))
    for player, pools in histories.items():
        for a, b in itertools.combinations(sorted(pools), 2):
            if 'green' in (a.split('/')[1], b.split('/')[1]) or 'AP/open' in (a,b):
                continue
            # Prefer the closest season. A player contributes at most one shift per period.
            for ta, va in pools[a].items():
                tb = min(pools[b], key=lambda t: (abs(t-ta), t))
                if abs(ta-tb) <= 2:
                    edges[a, b][player].append((max(ta, tb), va - pools[b][tb]))
    output = []
    graph = defaultdict(list)
    for (a, b), players in sorted(edges.items()):
        fit, validation = [], []
        for pairs in players.values():
            before = [x for t, x in pairs if t < TRAIN_END]
            after = [x for t, x in pairs if t >= TRAIN_END]
            if before:
                fit.append(float(np.median(before)))
            if after:
                validation.append(float(np.median(after)))
        if len(fit) < 15 or len(validation) < 15:
            continue
        full_shift = float(np.median(fit))
        # Shrink noisy offsets against the later overlap sample.
        shift = min((fraction*full_shift for fraction in (0,.25,.5,.75,1)),
                    key=lambda offset: (np.median(np.abs(np.asarray(validation)-offset)),
                                        np.mean(np.abs(np.asarray(validation)-offset))))
        error = float(np.median(np.abs(np.asarray(validation)-shift)))
        raw = float(np.median(np.abs(validation)))
        if error > min(6.5, raw+.50):
            continue
        info = {'pools': [a,b], 'shared': len(players), 'fit': len(fit), 'validation': len(validation),
                'error': round(error*45), 'unadjustedError': round(raw*45)}
        output.append(info)
        graph[a].append((b, -shift, len(fit)))
        graph[b].append((a, shift, len(fit)))
    groups, offsets = [], {}
    for root in sorted(graph, key=lambda x: (x!='UA/open', x)):
        if root in offsets:
            continue
        nodes = [root]
        offsets[root] = 0
        for node in nodes:
            for other, _, _ in graph[node]:
                if other not in offsets:
                    offsets[other] = 0
                    nodes.append(other)
        for _ in range(100):
            for node in nodes[1:]:
                offsets[node] = sum((offsets[other]+shift)*weight for other,shift,weight in graph[node])/sum(w for _,_,w in graph[node])
        groups.append({'id': root, 'pools': sorted(nodes)})
    return {'groups': groups, 'offsets': {key: round(value*45, 2) for key,value in offsets.items()}, 'edges': output}


def examples(seasons, samples, last_days, discipline, bridge):
    previous = defaultdict(lambda: defaultdict(list))
    updates = defaultdict(list)
    for (kind, season, pool, player), profile in samples.items():
        if kind == discipline:
            updates[season].append((pool, player, profile))
    connected = {pool: group['pools'] for group in bridge['groups'] for pool in group['pools']}
    rows = []

    def available(row, day, season):
        if not row or season - row[0] > 8:
            return None
        order, pool, profile, end = row
        # A section fit can see other players' matches after this player's last match.
        evidence = tuple((level, n, w, g, strength[0] if strength and strength[1] < day else None)
                         for level, n, w, g, strength in profile)
        return order, pool, evidence, end

    for season in sorted(updates.keys() | {order for kind, order in seasons if kind == discipline}):
        for pool, winner, day, home, away in seasons.get((discipline, season), []):
            if season < TRAIN_END:
                continue
            allowed = connected.get(pool, [pool])
            sides = []
            for key in home + away:
                choices = previous[key]
                def latest(code):
                    return next((row for row in reversed(choices.get(code, ())) if row[3] < day), None)
                own = latest(pool)
                other = max((row for p in allowed if p!=pool and (row := latest(p))),
                            key=lambda row: row[0], default=None)
                best = own if own and (not other or own[0] >= other[0]) else other
                sides.append((available(own, day, season), available(best, day, season)))
            if all(best for _,best in sides):
                rows.append((season, winner, pool, sides))
        for pool, player, profile in updates[season]:
            previous[player][pool].append((season, pool, profile, last_days[discipline,season,pool,player]))
    return rows


def benchmark(rows, grid, offsets, released):
    profiles = list(dict.fromkeys(entry[2] for _,_,_, sides in rows for pair in sides for entry in pair if entry))
    ids = {profile: i for i, profile in enumerate(profiles)}
    results = np.asarray([r[1] for r in rows], dtype=float)
    pools = np.asarray([r[2] for r in rows])
    order = np.asarray([r[0] for r in rows])
    best = np.asarray([[ids[b[2]] for _,b in sides] for *_,sides in rows])
    old = np.asarray([[ids[a[2]] if a else -1 for a,_ in sides] for *_,sides in rows])
    same = np.all(old >= 0, axis=1)
    transfer = np.asarray([any(b[1]!=pool for _,b in sides) for _,_,pool,sides in rows])
    shifts = np.asarray([[offsets.get(b[1],0)/45 for _,b in sides] for *_,sides in rows])
    def diff(s):
        half = s.shape[1]//2
        return s[:,:half].mean(axis=1)-s[:,half:].mean(axis=1)
    train = order < HOLDOUT
    def stats(margin, population):
        def measure(use):
            logits, y = margin[use], results[use]
            if len(y)==0:
                return None
            p = 1/(1+np.exp(-logits))
            bins = np.minimum(9, np.floor(p * 10).astype(int))
            ece = sum(abs((p-y)[bins==i].sum()) for i in range(10)) / len(y)
            return {'n': len(y), 'logLoss': round(float(np.mean(np.logaddexp(0,logits)-y*logits)),5),
                    'brier': round(float(np.mean((p-y)**2)),5),
                    'calibrationError': round(float(ece),5)}
        return {'validation': measure(population & train), 'holdout': measure(population & ~train)}
    def choose(values, mask):
        st = values[mask & train]
        y = results[mask & train]
        if not len(y):
            return 6
        return min((2,3,4,5,6,8,10,12,16,24,32),key=lambda t: np.mean(np.logaddexp(0,st/t)-y*st/t))
    profile_index = np.repeat(np.arange(len(profiles)), [len(p) for p in profiles])
    flat = np.array([row for p in profiles for row in p], dtype=float)
    level, count, wins, games, strength = flat.T
    weights = count / np.bincount(profile_index, count)[profile_index]

    def score_all(settings):
        form, shrink, win_weight, cap, *extra = settings
        blend, curve, strength_weight = extra or (0, 0, 10)
        game_signal = games + curve * games ** 3
        raw = form * (win_weight * wins + (1 - win_weight) * game_signal) * count / (count + shrink)
        rating = np.where(np.isfinite(strength), (1-blend)*raw + blend*strength_weight*strength, raw)
        return np.bincount(profile_index, weights * (level + cap * np.tanh(rating / cap)))

    periods = [(order >= t * 4) & (order < (t + 1) * 4) for t in (2024, 2025, 2026)]
    best_metric, winner = float('inf'), None
    for settings in grid:
        scores = score_all(settings)
        gap = diff(scores[old])
        temp = choose(gap,same)
        losses = np.logaddexp(0,gap/temp)-results*gap/temp
        metric = np.mean([losses[window & same & train].mean() for window in periods
                          if np.any(window & same & train)])
        if metric < best_metric:
            best_metric, winner = metric, (settings,temp)
    settings, temperature = winner
    original = score_all(BASELINE)
    baseline = diff(original[old])
    baseline /= choose(baseline,same)
    released_scores = score_all(released)
    released_within = diff(released_scores[old])
    released_cross = diff(released_scores[best]+shifts)
    scores = score_all(settings)
    estimates = diff(scores[old])/temperature
    calibrated = diff(scores[best]+shifts)
    unadjusted = diff(scores[best])
    transfer_temp = choose(calibrated,transfer)
    raw_temp = choose(unadjusted,transfer)
    coverage = np.asarray([any(rating is not None for *_, rating in profile) for profile in profiles])
    return {'form': list(settings), 'temperature': temperature,
            'evidenceCoverage': {
                'validation': round(float(coverage[best[train]].mean()), 4),
                'latest': round(float(coverage[best[~train]].mean()), 4),
            },
            'byTrainingPeriod': {str(year): {
                'v10and2': stats(released_within/choose(released_within,same), same & window)['validation'],
                'music': stats(estimates, same & window)['validation'],
            } for year, window in zip((2024,2025,2026), periods)},
            'withinPool': {'baseline': stats(baseline,same), 'v10and2': stats(released_within/choose(released_within,same),same),
                           'music': stats(estimates,same)},
            'crossPool': {'v10and2': stats(released_cross/choose(released_cross,transfer),transfer), 'unaligned': stats(unadjusted/raw_temp,transfer),
                          'music': stats(calibrated/transfer_temp,transfer),
                          'byDestination': {pool: stats(calibrated/transfer_temp,transfer & (pools==pool))
                                            for pool in sorted(set(pools[transfer]))}}}


def main():
    seasons, samples, last_days = snapshots()
    output = {'schema': 2, 'validation': '2024 through Autumn 2026', 'holdout': 'Spring 2026 onward (repeated date check)', 'poolLabels': POOL_LABELS, 'disciplines': {}}
    for discipline in ('singles', 'doubles'):
        bridge = overlaps(samples, RELEASED[discipline], discipline)
        rows = examples(seasons, samples, last_days, discipline, bridge)
        raw_grid = itertools.product((16,24,40,64,80,100), (2,6,12), (0,.25), (8,12,20), (0,1.5))
        strength_settings = [(0, 10), (.5, 10), (.75, 10)] + [(1, w) for w in (6, 8, 10, 12, 15, 18, 24)]
        grid = ((form,shrink,wins,cap,blend,curve,weight)
                for form,shrink,wins,cap,curve in raw_grid
                for blend,weight in strength_settings)
        result = benchmark(rows, itertools.chain([RELEASED[discipline]], grid), bridge['offsets'], RELEASED[discipline])
        output['disciplines'][discipline] = {**bridge, **result}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Refresh the versioned web configuration')
    if parser.parse_args().write:
        target = ROOT / 'web/models/music-calibration.js'
        target.write_text('/* Generated by python -m validation.calibrate_career_skill --write. */\n'
                          '(function (root) {\n'
                          '  const calibration = ' + json.dumps(output, ensure_ascii=False, separators=(',', ':')) + ';\n'
                          '  root.VTDMusicCalibration = calibration;\n'
                          "  if (typeof module !== 'undefined') module.exports = calibration;\n"
                          '})(globalThis);\n', encoding='utf-8')
    print(json.dumps(output, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
