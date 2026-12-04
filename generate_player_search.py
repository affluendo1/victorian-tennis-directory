"""Build the player search, ratings and career analytics indexes."""
from __future__ import annotations

import json
import gzip
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from hashlib import blake2s
from player_identity import appearance_evidence, canonical_club, club_key, incompatible, link, normalized, spelling_links, transfer_links

INDEX_PATH = Path('data/brta/archive/player-search.json')
ANALYTICS_TOOL = Path(__file__).with_name('tools') / 'player-analytics.py'
PROJECT_ROOT = Path(__file__).resolve().parent


def read_section(path):
    if path.is_file():
        return json.loads(path.read_bytes())
    packed = path.with_suffix('.json.gz')
    return json.loads(gzip.decompress(packed.read_bytes())) if packed.is_file() else None


def brta_data_path(path):
    """Resolve a path from an older, BRTA-owned search index."""
    path = Path(path)
    if path.parts[:2] in {('data', 'archive'), ('data', 'site'), ('data', 'current')}:
        return Path('data', 'brta', *path.parts[1:])
    return path


def reference_links(root, occurrences, context, contacts, identities, club_aliases):
    """Use BRTA scorecards to corroborate an otherwise unlinked WDTA move."""
    base = root / 'data/brta/archive'
    source = read_section(base / 'player-search.json')
    if not source:
        return []
    transfers = read_section(base / 'player-links.json') or {}
    remap = transfers.get('ids', {})
    anchors = {tuple(row): identity for identity, rows in transfers.get('singletons', {}).items() for row in rows}
    by_name = defaultdict(list)
    for i, (name, team, days) in enumerate(occurrences):
        if days and team:
            by_name[normalized(name)].append(i)
    candidates = {name for name, rows in by_name.items()
                  if len({identities[i] or i for i in rows}) > 1}
    cards = defaultdict(list)
    for player, section, team, *ids in source['entries']:
        name = source['players'][player]
        key = normalized(name)
        if key not in candidates:
            continue
        row = source['sections'][section]
        identity = remap.get(ids[0], ids[0]) if ids else anchors.get((name, team, row['seasonLabel'], row['sectionCode']))
        if identity:
            cards[row['dataPath']].append((key, name, team, identity))
    evidence = defaultdict(list)
    for path, rows in cards.items():
        payload = read_section(root / brta_data_path(path))
        if not payload:
            continue
        played, peers = appearance_evidence(payload)
        for key, name, team, identity in rows:
            days = played[name, team]
            if days:
                evidence[key].append((identity, canonical_club(team, club_aliases), days, peers[name, team]))
    groups = []
    for name, references in evidence.items():
        profiles = defaultdict(list)
        for i in by_name[name]:
            profiles[identities[i] or i].append(i)
        links = defaultdict(list)
        for rows in profiles.values():
            strong, weak = set(), set()
            for i in rows:
                _, team, days = occurrences[i]
                club = canonical_club(team, club_aliases)
                for identity, other_club, other_days, other_contacts in references:
                    gap = max((min(days) - max(other_days)).days, (min(other_days) - max(days)).days, 0)
                    shared = len(contacts[i] & other_contacts)
                    if club == other_club and gap <= 60 and shared >= 2:
                        strong.add(identity)
                    elif gap <= 180 and shared:
                        weak.add(identity)
            choices = strong or weak
            if len(choices) == 1:
                links[next(iter(choices))].append((bool(strong), rows))
        for supported in links.values():
            strong = [rows for is_strong, rows in supported if is_strong]
            if len(strong) < 2:
                continue
            # A short third spell can follow a bridge with two independently
            # corroborated club records. Preserve conflicting namesakes.
            strong_rows = [i for profile in strong for i in profile]
            def has_local_overlap(profile):
                return any(context[i]['competitionCode'] == context[j]['competitionCode']
                           and contacts[i] & contacts[j]
                           and abs((min(occurrences[i][2]) - min(occurrences[j][2])).days) <= 365
                           for i in profile for j in strong_rows)

            rows = sorted(strong_rows + [i for is_strong, profile in supported if not is_strong
                                        and has_local_overlap(profile) for i in profile])
            if not any(incompatible(a, b, occurrences, context, club_aliases)
                       for j, a in enumerate(rows) for b in rows[:j]):
                groups.append(rows)
    return groups


def section_players(payload: dict) -> dict[str, set[str]]:
    players: dict[str, set[str]] = {}

    def add(name, team=''):
        name = str(name or '').strip()
        if not name or name.startswith('[') or re.fullmatch(r'No Player\s*\d*', name, re.I):
            return
        players.setdefault(name, set())
        if team:
            players[name].add(str(team))

    for key in ('singles', 'doublesIndividuals'):
        for row in payload.get(key, []):
            add(row.get('player'), row.get('team'))
    for row in payload.get('doubles', []):
        for name in str(row.get('player', '')).split(' / '):
            add(name, row.get('team'))
    # keep these names searchable even if they have no rated match
    for group in payload.get('results', []):
        for fixture in group.get('fixtures', []):
            for rubber in fixture.get('rubbers', []):
                for side in ('home', 'away'):
                    for name in str(rubber.get(side, '')).split(' / '):
                        add(name, fixture.get(side, ''))
    return players


def build_player_search(catalog: dict, root: Path = Path('.'), *, transfers=None, reference_root=Path('.')) -> dict:
    names, name_ids, sections, entries, unavailable = [], {}, [], [], []
    occurrences, contacts = [], []
    seen = set()
    for season in catalog.get('seasons', []):
        for section in season.get('sections', []):
            path = section.get('data_path', '')
            key = (season['id'], section['section_code'])
            if key in seen:
                continue
            seen.add(key)
            payload = read_section(root / path) if path else None
            if payload is None:
                unavailable.append({'seasonKey': season['id'], 'sectionCode': section['section_code']})
                continue
            section_id = len(sections)
            sections.append({
                'seasonKey': season['id'], 'seasonId': season['season_id'],
                'seasonLabel': season['season_label'],
                'seasonOptionLabel': season.get('season_option_label', season['season_label']),
                'competitionCode': season['competition_code'],
                'competitionLabel': season['competition_label'],
                'sectionCode': section['section_code'], 'sectionLabel': section['section_label'],
                'dataPath': path, 'isCurrent': bool(season.get('is_current')),
            })
            played, peers = appearance_evidence(payload)
            for name, teams in sorted(section_players(payload).items()):
                if name not in name_ids:
                    name_ids[name] = len(names)
                    names.append(name)
                for team in sorted(teams) or ['']:
                    entries.append([name_ids[name], section_id, team])
                    occurrences.append((name, team, played.get((name, team), set())))
                    contacts.append(peers.get((name,team),set()))
    association = catalog.get('association', 'brta')
    def appearance_key(entry):
        name, team, days = occurrences[entry]
        section = sections[entries[entry][1]]
        return min(days), normalized(name), club_key(team), section['seasonKey'], section['sectionCode'], team

    club_source = root / 'scraper/club_aliases.json'
    if not club_source.is_file():
        club_source = PROJECT_ROOT / 'scraper/club_aliases.json'
    club_aliases = {}
    if association == 'brta' and club_source.is_file():
        club_aliases = {key.replace('-', ' '): value['club_id'].replace('-', ' ')
                        for key, value in json.loads(club_source.read_text(encoding='utf-8')).items()}
    if association == 'wdta':
        profile = next((row for row in json.loads((PROJECT_ROOT / 'data/associations.json').read_text())['associations']
                        if row['id'] == association), {})
        club_aliases = {club_key(short): club_key(full)
                        for short, full in profile.get('team_abbreviations', {}).items()}
        foundation_path = next((path for path in (root / 'current/club-foundation.json',
                                root / profile.get('current_base', 'current') / 'club-foundation.json',
                                root / 'data/brta/current/club-foundation.json')
                                if path.is_file()), None)
        if foundation_path:
            foundation = json.loads(foundation_path.read_text(encoding='utf-8'))
            club_aliases.update({club_key(key.replace('-', ' ')): club_key(row['club_id'].replace('-', ' '))
                                 for key, row in foundation.get('aliases', {}).items()})
    context = [sections[entry[1]] for entry in entries]
    for group in link(occurrences, club_aliases=club_aliases, contacts=contacts, sections=context):
        anchor = min(appearance_key(entry) for entry in group)
        identity = blake2s('|'.join(map(str, anchor)).encode(), digest_size=5).hexdigest()
        for entry in group:
            entries[entry].append(identity)

    # A roster label with no played scorecard can follow an unambiguous account
    # in the very same draw, without becoming evidence for a wider merge.
    neighbours = defaultdict(set)
    for (name, team, days), (_, section, _, *ids) in zip(occurrences, entries):
        if days:
            neighbours[section, normalized(name), club_key(team)].add(ids[0] if ids else None)
    for (name, team, days), entry in zip(occurrences, entries):
        if days or len(entry) != 3 or not team:
            continue
        same_section = neighbours[entry[1], normalized(name), club_key(team)]
        if len(same_section) == 1 and None not in same_section:
            entry.append(next(iter(same_section)))
    if transfers is not None:
        original = [entry[3] if len(entry)>3 else None for entry in entries]
        identities = original.copy()
        remap, singletons = {}, {}

        def join(groups):
            for group in groups:
                anchor = min(group, key=appearance_key)
                identity = identities[anchor] or blake2s(
                    '|'.join(map(str, appearance_key(anchor))).encode(), digest_size=5).hexdigest()
                merged = {identities[i] for i in group if identities[i]}
                for i in group:
                    identities[i] = identity
                for old in merged:
                    if old != identity:
                        remap[old] = identity

        if association == 'brta':
            # Preserve original career IDs and publish remaps for verified AM/PM continuity.
            members = defaultdict(set)
            for i, identity in enumerate(original):
                if identity and occurrences[i][2]:
                    members[identity].add(i)
            for group in link(occurrences, club_aliases=club_aliases, contacts=contacts, sections=context,
                              separate_saturday_slots=True):
                group_set = set(group)
                if all(not original[i] or members[original[i]] <= group_set for i in group):
                    join([group])
        while groups := transfer_links(occurrences, context, contacts, identities, club_aliases, association=association):
            join(groups)
        if association == 'wdta':
            official_aliases = json.loads((PROJECT_ROOT / 'scraper/club_aliases.json').read_text())
            reference_aliases = {key.replace('-', ' '): value['club_id'].replace('-', ' ')
                                 for key, value in official_aliases.items()}
            join(reference_links(reference_root, occurrences, context, contacts, identities, club_aliases | reference_aliases))
        join(spelling_links(occurrences, contacts, identities, club_aliases, context))
        for old in remap:
            while remap[old] in remap:
                remap[old] = remap[remap[old]]
        for i, (old, identity) in enumerate(zip(original, identities)):
            if not old and identity:
                singletons.setdefault(identity, []).append(
                    [occurrences[i][0], occurrences[i][1], context[i]['seasonLabel'], context[i]['sectionCode']])
        transfers.update(ids=remap, singletons=singletons)
    return {'version': 1, 'players': names, 'sections': sections, 'entries': entries,
            'unavailableSections': unavailable}


def build_rating_search(catalog: dict, root: Path = Path('.')) -> dict:
    result = {view: [] for view in ('singles', 'doublesPlayers', 'pairs', 'overall')}
    for season in catalog.get('seasons', []):
        for section in season.get('sections', []):
            path = root / section.get('data_path', '__missing__')
            if not path.is_file():
                continue
            data = json.loads(path.read_text())
            context = {'sectionCode': section['section_code'], 'sectionLabel': section['section_label'],
                       'seasonKey': season['id'], 'seasonLabel': season['season_label'],
                       'competitionLabel': season['competition_label'], 'competitionCode': season['competition_code'],
                       'seasonId': season['season_id'], 'isCurrent': bool(season.get('is_current')), 'dataPath': section.get('data_path')}
            sm = {r['player']: r for r in data.get('singles', [])}
            dm = {r['player']: r for r in data.get('doublesIndividuals', [])}
            groups = {'singles': data.get('singles', []), 'doublesPlayers': data.get('doublesIndividuals', []), 'pairs': data.get('doubles', [])}
            groups['overall'] = []
            for name in sm.keys() | dm.keys():
                a, b = sm.get(name, {}), dm.get(name, {})
                rating = round((a['rating'] + b['rating']) / 2) if a and b else (a or b)['rating']
                row = {'player': name, 'team': (a or b).get('team', ''), 'rating': rating,
                       'qualified': bool(a.get('matches', 0) >= 4 and b.get('qualified'))}
                for field in ('wins', 'losses', 'gf', 'ga'):
                    row[field] = (a.get(field) or 0) + (b.get(field) or 0)
                groups['overall'].append(row)
            for view, rows in groups.items():
                for r in rows:
                    qualified = r.get('qualified', False) if view in ('overall', 'doublesPlayers') else r.get('matches', 0) >= (2 if view == 'pairs' else 4)
                    result[view].append({**context, **{k: r.get(k) for k in ('player', 'team', 'rating', 'wins', 'losses', 'gf', 'ga', 'matches', 'se', 'pairEffect', 'individualAverage')}, 'qualified': qualified})
    return result


def rating_candidates(groups):
    """Only extremes are needed by commands; retain all ties for singular queries."""
    result = {}
    for cohort in ('ranked', 'all'):
        result[cohort] = {}
        for view, values in groups.items():
            rows = [r for r in values if cohort == 'all' or r['qualified']]
            selected = {}
            for metric in ('rating', 'record', 'games'):
                for direction in (-1, 1):
                    def key(r):
                        if metric == 'rating':
                            return (r['rating'],)
                        if metric == 'record':
                            total = (r.get('wins') or 0) + (r.get('losses') or 0)
                            return ((r.get('wins') or 0) / total, (r.get('wins') or 0) if direction == -1 else -(r.get('losses') or 0)) if total else None
                        total = (r.get('gf') or 0) + (r.get('ga') or 0)
                        return ((r.get('gf') or 0) / total,) if total else None
                    candidates = sorted((r for r in rows if r.get('rating') is not None and key(r) is not None), key=key, reverse=direction == -1)
                    if candidates:
                        top = key(candidates[0])
                        for i, r in enumerate(candidates):
                            if i >= 10 and key(r) != top:
                                break
                            selected[(r['seasonKey'], r['sectionCode'], r['player'], r.get('team'))] = r
            result[cohort][view] = list(selected.values())
    return result


def compact_rating_candidates(candidates):
    sections, section_ids = [], {}
    result = {'version': 1, 'sections': sections}
    for cohort, groups in candidates.items():
        result[cohort] = {}
        for view, rows in groups.items():
            output = []
            for row in rows:
                key = (row['seasonKey'], row['sectionCode'])
                if key not in section_ids:
                    section_ids[key] = len(sections)
                    sections.append({k: row.get(k) for k in ('seasonKey', 'sectionCode', 'sectionLabel', 'competitionCode', 'competitionLabel', 'seasonId', 'seasonLabel', 'isCurrent', 'dataPath')})
                output.append([section_ids[key]] + [row.get(k) for k in ('player','team','rating','wins','losses','gf','ga','qualified')])
            result[cohort][view] = output
    return result


def compact_complete_rows(rows):
    sections, ids, entries = [], {}, []
    for row in rows:
        key=(row['seasonKey'],row['sectionCode'])
        if key not in ids:
            ids[key]=len(sections)
            sections.append({k:row.get(k) for k in ('sectionCode','sectionLabel','seasonKey','seasonId','seasonLabel','competitionCode','competitionLabel','isCurrent','dataPath')})
        entries.append([ids[key]]+[row.get(k) for k in ('player','team','rating','wins','losses','gf','ga','matches','se','qualified','pairEffect','individualAverage')])
    return {'version':1,'sections':sections,'entries':entries}


def write_player_search(catalog: dict) -> dict:
    transfers = {}
    index = build_player_search(catalog, transfers=transfers)
    INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
    (INDEX_PATH.parent / 'player-links.json').write_text(json.dumps(transfers, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    groups=build_rating_search(catalog)
    for view, filename in [('pairs','pair-search.json'),('singles','singles-search.json')]:
        (INDEX_PATH.parent/filename).write_text(json.dumps(compact_complete_rows(groups[view]),ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    (INDEX_PATH.parent / 'rating-search.json').write_text(json.dumps(compact_rating_candidates(rating_candidates(groups)), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
    INDEX_PATH.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    subprocess.run(
        [sys.executable, str(ANALYTICS_TOOL), '.', str(INDEX_PATH),
         str(INDEX_PATH.with_name('player-analytics.json.gz'))],
        check=True,
    )
    print(f"Player search: {len(index['players'])} names, {len(index['sections'])} sections, "
          f"{len(index['unavailableSections'])} unavailable sections")
    return index


if __name__ == '__main__':
    write_player_search(json.loads(Path('data/brta/archive/catalog.json').read_text(encoding='utf-8')))
