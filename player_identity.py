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
    suffixes = {'aqua', 'azure', 'beige', 'black', 'blue', 'brown', 'burgundy',
                'charcoal', 'coral', 'cream', 'crimson', 'cyan', 'gold', 'golden',
                'gray', 'grey', 'green', 'indigo', 'lime', 'magenta', 'maroon',
                'navy', 'orange', 'pink', 'purple', 'red', 'scarlet', 'silver',
                'tan', 'teal', 'turquoise', 'violet', 'white', 'yellow'}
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


def canonical_club(team, aliases):
    key = club_key(team)
    return aliases.get(key, key)


def incompatible(a, b, occurrences, sections, aliases, *, separate_saturday_slots=False):
    """Hard conflicts apply to every proposed merge, including spelling links."""
    _, home, left = occurrences[a]
    _, away, right = occurrences[b]
    if not left or not right:
        return False
    common_days = left & right
    if common_days:
        return not (separate_saturday_slots and sections
                    and {sections[a]['competitionCode'], sections[b]['competitionCode']} == {'AA', 'AP'}
                    and normalized(occurrences[a][0]) == normalized(occurrences[b][0])
                    and canonical_club(home, aliases) == canonical_club(away, aliases)
                    and all(day.weekday() == 5 for day in common_days))
    if not sections:
        return False
    x, y = sections[a], sections[b]
    same_draw = (x['competitionCode'], x['seasonKey']) == (y['competitionCode'], y['seasonKey'])
    return (same_draw and canonical_club(home, aliases) != canonical_club(away, aliases)
            and max(min(left), min(right)) <= min(max(left), max(right)))


def grade_distance(a, b, *, brta_open_formats=False):
    labels = [row['sectionLabel'].casefold() for row in (a, b)]
    categories = ('green', 'girl', 'women', 'mixed', 'rubber', 'junior')
    if brta_open_formats and a['competitionCode'] == b['competitionCode'] == 'UA':
        categories = tuple(category for category in categories if category != 'rubber')
    if any((category in labels[0]) != (category in labels[1]) for category in categories):
        return None
    grades = [re.search(r'\b\d{1,2}\b', label) for label in labels]
    return abs(int(grades[0][0]) - int(grades[1][0])) if all(grades) else None


def link(occurrences, aliases=None, *, club_aliases=None, contacts=None, sections=None,
         separate_saturday_slots=False):
    """Merge compatible histories, leaving equally plausible conflicts unresolved.

    Optional reviewed aliases map (normalized name, club key) to a common
    identity key for known spelling changes and club transfers.
    """
    aliases = aliases or {}
    club_aliases = club_aliases or {}
    by_name = defaultdict(list)
    for index, (name, team, days) in enumerate(occurrences):
        name, club = normalized(name), club_key(team)
        club = club_aliases.get(club, club)
        if len(name.split()) >= 2 and club and days:
            key = (name, club)
            by_name[aliases.get(key, key)].append(index)
    def conflict(i, j):
        return incompatible(i, j, occurrences, sections, club_aliases,
                            separate_saturday_slots=separate_saturday_slots)

    groups = []
    for indexes in by_name.values():
        dates = {i: set(occurrences[i][2]) for i in indexes}
        members = {i: [i] for i in indexes}
        edges = []
        for offset, i in enumerate(indexes):
            for j in indexes[offset + 1:]:
                if dates[i] & dates[j] and conflict(i, j):
                    continue
                gap = max((min(dates[i]) - max(dates[j])).days,
                          (min(dates[j]) - max(dates[i])).days, 0)
                distance = grade_distance(sections[i], sections[j]) if sections else None
                shared = len(contacts[i] & contacts[j]) if contacts is not None else 0
                continuity = (distance is not None and distance <= (8 if shared else 6) and
                              sections[i]['competitionCode'] == sections[j]['competitionCode']
                              and min(len(dates[i]), len(dates[j])) >= 2)
                shared_contacts = shared >= 2
                if gap <= 550 or (gap <= 730 and (continuity or shared_contacts)):
                    edges.append((gap, i, j))
        owner = {i: i for i in indexes}

        def conflicting_slots(a, b):
            return (dates[a] & dates[b]
                    and any(dates_for_match[x] & dates_for_match[y] and conflict(x, y)
                            for x in members[a] for y in members[b]))

        dates_for_match = {i: occurrences[i][2] for i in indexes}
        for _, batch in groupby(sorted(edges), key=lambda edge: edge[0]):
            candidates = defaultdict(set)
            for _, i, j in batch:
                a, b = owner[i], owner[j]
                if a != b and not conflicting_slots(a, b):
                    candidates[a].add(b)
                    candidates[b].add(a)
            # same gap and two possible people? leave that link alone.
            # other links in the group can still work.
            blocked = set()
            for a, neighbors in candidates.items():
                ordered = sorted(neighbors)
                if any(conflicting_slots(b, c) for pos, b in enumerate(ordered)
                       for c in ordered[pos + 1:]):
                    blocked.add(a)
            for i, neighbors in candidates.items():
                for j in sorted(neighbors):
                    if i in blocked or j in blocked:
                        continue
                    a, b = owner[i], owner[j]
                    if a == b or any(conflict(x, y) for x in members[a] for y in members[b]):
                        continue
                    dates[a].update(dates.pop(b))
                    for entry in members[b]:
                        owner[entry] = a
                    members[a].extend(members.pop(b))
        groups.extend(sorted(group) for group in members.values() if len(group) > 1)
    return sorted(groups)
# BRTA Power Ratings 9.9g


def spelling_links(occurrences, peers, identities, club_aliases, sections=None):
    """Find mutually unambiguous one-edit names with corroborating scorecards."""
    def one_edit(left, right):
        if left == right or abs(len(left) - len(right)) > 1:
            return False
        if len(left) == len(right):
            differences = [i for i, (a, b) in enumerate(zip(left, right)) if a != b]
            return len(differences) == 1 or (
                len(differences) == 2 and differences[1] == differences[0] + 1
                and left[differences[0]] == right[differences[1]]
                and left[differences[1]] == right[differences[0]])
        shorter, longer = sorted((left, right), key=len)
        return any(longer[:i] + longer[i + 1:] == shorter for i in range(len(longer)))

    clusters = defaultdict(list)
    candidates = defaultdict(list)
    for i, (name, team, days) in enumerate(occurrences):
        if not days:
            continue
        identity = identities[i] or i
        clusters[identity].append(i)
        words = normalized(name).split()
        club = club_key(team)
        if not club or len(words) < 2:
            continue
        club = club_aliases.get(club, club)
        for j, word in enumerate(words):
            if len(word) < 4 or not word.isalpha():
                continue
            fixed = tuple(words[:j] + words[j + 1:])
            signatures = {word, *(word[:k] + word[k + 1:] for k in range(len(word)))}
            for signature in signatures:
                candidates[club, j, fixed, signature].append((identity, i, word))

    links = defaultdict(set)
    corroboration = defaultdict(set)
    for matches in candidates.values():
        for j, (left, a, name) in enumerate(matches):
            for right, b, alternative in matches[:j]:
                if left == right or not one_edit(name, alternative):
                    continue
                ad, bd = occurrences[a][2], occurrences[b][2]
                gap = max((min(ad) - max(bd)).days, (min(bd) - max(ad)).days, 0)
                if gap > 180:
                    continue
                if min(len(ad), len(bd)) >= 2 and len(peers[a] & peers[b]) >= 2:
                    links[left].add(right)
                    links[right].add(left)
                if sections:
                    x, y = sections[a], sections[b]
                    distance = grade_distance(x, y)
                    if (gap <= 28 and x['seasonLabel'] == y['seasonLabel']
                        and x['competitionCode'] != y['competitionCode']
                        and distance is not None and distance <= 8):
                        corroboration[frozenset((left, right))].add(x['seasonLabel'])
    for pair, seasons in corroboration.items():
        if len(seasons) >= 2:
            left, right = pair
            links[left].add(right)
            links[right].add(left)
    for left, options in links.items():
        for right in tuple(options):
            if any(incompatible(a, b, occurrences, sections, club_aliases)
                   for a in clusters[left] for b in clusters[right]):
                options.remove(right)
    pairs = set()
    for left, options in links.items():
        if len(options) != 1:
            continue
        right, = options
        if links[right] == {left}:
            pairs.add(tuple(sorted(clusters[left] + clusters[right])))
    return [list(pair) for pair in sorted(pairs)]


def transfer_links(occurrences, sections, peers, identities, club_aliases=None, *, association=None):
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

    def club(index):
        key = club_key(occurrences[index][1])
        return club_aliases.get(key, key)

    def evidence(a, b):
        ad, bd = occurrences[a][2], occurrences[b][2]
        if min(ad) > min(bd):
            ad, bd = bd, ad
        gap = (min(bd) - max(ad)).days
        if not 1 <= gap <= 300 or min(len(ad), len(bd)) < 3:
            return None
        left, right = sections[a], sections[b]
        if left['seasonKey'] == right['seasonKey']:
            return None
        distance = grade_distance(left, right, brta_open_formats=association == 'brta')
        shared = len(peers[a] & peers[b])
        same_competition = left['competitionCode'] == right['competitionCode']
        if shared < (2 if same_competition else 4):
            return None
        if distance is None or distance > (4 if same_competition else 6):
            return None
        return min(5,shared)*4 + min(8,len(ad),len(bd))*.5 - distance - gap/100

    def adjacent_season_evidence(left, right):
        if association != 'brta':
            return None
        # Use the whole close portion of each career. Emergency appearances
        # and the same opponent in another nearby draw can corroborate a move.
        for code in {sections[i]['competitionCode'] for i in left} & {sections[i]['competitionCode'] for i in right}:
            a = [i for i in left if sections[i]['competitionCode'] == code]
            b = [i for i in right if sections[i]['competitionCode'] == code]
            ad = set().union(*(occurrences[i][2] for i in a))
            bd = set().union(*(occurrences[i][2] for i in b))
            if min(ad) > min(bd):
                a, b, ad, bd = b, a, bd, ad
            gap = (min(bd) - max(ad)).days
            if not 1 <= gap <= 120 or min(len(ad), len(bd)) < 3:
                continue
            a = [i for i in a if (min(bd) - max(occurrences[i][2])).days <= 365]
            b = [i for i in b if (min(occurrences[i][2]) - max(ad)).days <= 365]
            if not (set().union(*(peers[i] for i in a)) & set().union(*(peers[i] for i in b))):
                continue
            distances = [distance for i in a for j in b if club(i) != club(j)
                         and (distance := grade_distance(sections[i], sections[j], brta_open_formats=True)) is not None]
            if distances and min(distances) <= 4:
                return 6 - min(distances) / 2 - gap / 120
        return None

    def wdta_career_evidence(left, right):
        # Whole-career windows prevent a quiet section from hiding an overlapping club.
        ad, bd = (set().union(*(occurrences[i][2] for i in group)) for group in (left, right))
        if min(ad) > min(bd):
            left, right, ad, bd = right, left, bd, ad
        gap = (min(bd) - max(ad)).days
        if not 1 <= gap <= 270 or min(len(ad), len(bd)) < 8:
            return None
        previous_clubs = {club(i) for i in left}
        if previous_clubs & {club(i) for i in right}:
            return None
        previous = [i for i in left if (max(ad) - max(occurrences[i][2])).days <= 240]
        following = [i for i in right if (min(occurrences[i][2]) - min(bd)).days <= 240]
        comparable = any(sections[i]['competitionCode'] == sections[j]['competitionCode']
                         and (distance := grade_distance(sections[i], sections[j])) is not None
                         and distance <= 4 for i in previous for j in following)
        if not comparable:
            return None
        old_contacts = set().union(*(peers[i] for i in previous))
        new_contacts = set().union(*(peers[i] for i in following))
        if gap <= 120 and old_contacts & new_contacts:
            return 6 - gap / 120

        # A longer break needs an already-corroborated transfer, repeated
        # participation on multiple days, and a returning scorecard contact.
        if len(previous_clubs) < 2 or any(
            len({sections[i]['competitionCode'] for i in group}) < 2
            for group in (previous, following)
        ):
            return None
        if set().union(*(peers[i] for i in left)) & new_contacts:
            return 4 - gap / 270
        return None

    linked = []
    for indexes in buckets.values():
        clusters = defaultdict(list)
        for i in indexes:
            clusters[identities[i] or ('appearance',i)].append(i)
        records = list(clusters.values())
        edges = defaultdict(list)
        for i, cluster in enumerate(records):
            for j in range(i):
                # A proposed transfer must not join histories that overlap in
                # the same competition season at two genuinely different clubs.
                if any(incompatible(a, b, occurrences, sections, club_aliases)
                       for a in cluster for b in records[j]):
                    continue
                scores = []
                for a in cluster:
                    for b in records[j]:
                        if club(a) == club(b):
                            continue
                        if (score := evidence(a,b)) is not None:
                            scores.append(score)
                if not scores and (score := adjacent_season_evidence(cluster, records[j])) is not None:
                    scores.append(score)
                if not scores and association == 'wdta':
                    score = wdta_career_evidence(cluster, records[j])
                    if score is not None:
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
