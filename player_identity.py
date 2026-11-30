"""Conservative links between published player appearances."""

from collections import defaultdict
from itertools import groupby
from datetime import datetime
from functools import lru_cache
import re
import unicodedata


def normalized(value):
    text = unicodedata.normalize('NFKD', str(value or '')).casefold()
    return ' '.join(''.join(c for c in text if not unicodedata.combining(c)
                            and c not in "'’").split())


def club_key(team):
    words = normalized(team).split()
    suffixes = {'red', 'blue', 'white', 'green', 'gold', 'yellow', 'silver',
                'orange', 'purple', 'black', 'navy', 'pink'}
    protected = 2 if words[:2] == ['black', 'rock'] else 1
    while len(words) > protected and (words[-1].isdigit() or words[-1] in suffixes):
        words.pop()
    return ' '.join(words)


@lru_cache(maxsize=8192)
def played_date(value):
    for pattern in ('%Y-%m-%d', '%d %b %y', '%d %b %Y', '%d %B %Y'):
        try:
            return datetime.strptime(str(value), pattern).date()
        except ValueError:
            continue
    return None


def appearance_evidence(payload):
    played = defaultdict(set)
    peers = defaultdict(set)
    for group in payload.get('results', []):
        for fixture in group.get('fixtures', []):
            day = played_date(fixture.get('date') or group.get('date'))
            if not day:
                continue
            for rubber in fixture.get('rubbers', []):
                score = str(rubber.get('score', ''))
                status = rubber.get('status')
                if status not in ('Completed', 'Retired', 'Unfinished', None, ''):
                    continue
                if not status and (not rubber.get('winner') or re.search(r'\b(?:forfeit|walkover|w/o)\b', score, re.I)):
                    continue
                if not re.search(r'\d+\s*[-–:]\s*\d+', score):
                    continue
                for side in ('home', 'away'):
                    names = str(rubber.get(side) or '').split(' / ')
                    other = 'away' if side == 'home' else 'home'
                    opponents = str(rubber.get(other) or '').split(' / ')
                    contacts = {normalized(name) for name in [*names, *opponents]
                                if name and not name.startswith('[') and len(name.split()) >= 2
                                and not re.fullmatch(r'No Player\s*\d*', name, re.I)}
                    for name in names:
                        key = (name.strip(), fixture.get(side))
                        played[key].add(day)
                        peers[key].update(contacts - {normalized(name)})
    return played, peers


def appearances(payload):
    return appearance_evidence(payload)[0]


def link(occurrences, aliases=None):
    """Merge compatible histories, leaving equally plausible conflicts unresolved.

    Optional reviewed aliases map (normalized name, club key) to a common
    identity key for known spelling changes and club transfers.
    """
    aliases = aliases or {}
    by_name = defaultdict(list)
    for index, (name, team, days) in enumerate(occurrences):
        name, club = normalized(name), club_key(team)
        if len(name.split()) >= 2 and club and days:
            key = (name, club)
            by_name[aliases.get(key, key)].append(index)
    groups = []
    for indexes in by_name.values():
        dates = {i: set(occurrences[i][2]) for i in indexes}
        members = {i: [i] for i in indexes}
        edges = []
        for offset, i in enumerate(indexes):
            for j in indexes[offset + 1:]:
                if dates[i] & dates[j]:
                    continue
                gap = max((min(dates[i]) - max(dates[j])).days,
                          (min(dates[j]) - max(dates[i])).days, 0)
                if gap <= 550:
                    edges.append((gap, i, j))
        owner = {i: i for i in indexes}
        for _, batch in groupby(sorted(edges), key=lambda edge: edge[0]):
            candidates = defaultdict(set)
            for _, i, j in batch:
                a, b = owner[i], owner[j]
                if a != b and not dates[a] & dates[b]:
                    candidates[a].add(b)
                    candidates[b].add(a)
            # same gap and two possible people? leave that link alone.
            # other links in the group can still work.
            blocked = set()
            for a, neighbors in candidates.items():
                ordered = sorted(neighbors)
                if any(dates[b] & dates[c] for pos, b in enumerate(ordered)
                       for c in ordered[pos + 1:]):
                    blocked.add(a)
            for i, neighbors in candidates.items():
                for j in sorted(neighbors):
                    if i in blocked or j in blocked:
                        continue
                    a, b = owner[i], owner[j]
                    if a == b or dates[a] & dates[b]:
                        continue
                    dates[a].update(dates.pop(b))
                    for entry in members[b]:
                        owner[entry] = a
                    members[a].extend(members.pop(b))
        groups.extend(sorted(group) for group in members.values() if len(group) > 1)
    return sorted(groups)
# BRTA Power Ratings 9.9g


def transfer_links(occurrences, sections, peers, identities, club_aliases=None):
    """Link exact-name club transfers when dated scorecards corroborate them.

    A transfer needs separate playing windows, a comparable division in the
    same competition, and at least two names in common on actual scorecards.
    Same-day conflicts and competing plausible matches block automatic links.
    """
    club_aliases = club_aliases or {}
    buckets = defaultdict(list)
    for i, (name, team, days) in enumerate(occurrences):
        key = normalized(name)
        if days and team and len(key.split()) >= 2:
            buckets[key].append(i)

    def evidence(a, b):
        ad, bd = occurrences[a][2], occurrences[b][2]
        if min(ad) > min(bd):
            ad, bd = bd, ad
        gap = (min(bd) - max(ad)).days
        if not 1 <= gap <= 300 or min(len(ad), len(bd)) < 3:
            return None
        left, right = sections[a], sections[b]
        if left['competitionCode'] != right['competitionCode'] or left['seasonKey'] == right['seasonKey']:
            return None
        labels = [row['sectionLabel'].casefold() for row in (left,right)]
        for variant in ('green', 'girl', 'women', 'mixed', 'rubber'):
            if (variant in labels[0]) != (variant in labels[1]):
                return None
        grades = [re.search(r'\b\d{1,2}\b', label) for label in labels]
        if not all(grades):
            return None
        distance = abs(int(grades[0][0]) - int(grades[1][0]))
        shared = len(peers[a] & peers[b])
        if distance > 4 or shared < 2:
            return None
        return min(5,shared)*4 + min(8,len(ad),len(bd))*.5 - distance - gap/100

    linked = []
    for indexes in buckets.values():
        clusters = defaultdict(list)
        for i in indexes:
            clusters[identities[i] or ('appearance',i)].append(i)
        records = list(clusters.values())
        days = [set().union(*(occurrences[i][2] for i in row)) for row in records]
        edges = defaultdict(list)
        for i, cluster in enumerate(records):
            for j in range(i):
                if days[i] & days[j]:
                    continue
                scores = []
                for a in cluster:
                    for b in records[j]:
                        left, right = [club_key(occurrences[k][1]) for k in (a,b)]
                        if club_aliases.get(left,left) == club_aliases.get(right,right):
                            continue
                        if (score := evidence(a,b)) is not None:
                            scores.append(score)
                if scores:
                    strength = max(scores)
                    edges[i].append((strength,j))
                    edges[j].append((strength,i))
        best = {}
        for i, options in edges.items():
            options.sort(reverse=True)
            if len(options) == 1 or options[0][0] - options[1][0] >= 3:
                best[i] = options[0][1]
        for i,j in best.items():
            if i < j and best.get(j) == i:
                linked.append(sorted(records[i]+records[j]))
    return sorted(linked)
