"""Standard WDTA allocations when a current result has a status and no points."""

WEEKEND = 'https://www.waverleytennis.asn.au/weekend-by-laws.html'
NIGHT = 'https://www.waverleytennis.asn.au/night-tennis-rules.html'


def allocation(meta, status, stage):
    rules = meta.get('competition_rules') or {}
    source = rules.get('source')
    if (meta.get('association') != 'wdta' or meta.get('is_archive')
            or stage != 'regular' or source not in (WEEKEND, NIGHT)):
        return None
    if status not in ('Wash Out', 'Forfeited To', 'Forfeited By'):
        return None
    slots = []
    for discipline in ('singles', 'doubles'):
        count = rules.get(discipline + 'Slots')
        best_of = rules.get(discipline + 'BestOf')
        if not isinstance(count, int) or count < 0 or best_of not in (1, 3):
            return None
        slots.append(count * ((best_of + 1) // 2))
    sets = sum(slots)
    if not sets:
        return None
    if status == 'Wash Out':
        return 1 + sets / 2, 1 + sets / 2
    # A night forfeit can be capped on a washout night. The fixture status alone
    # does not establish the declared conditions.
    if source == NIGHT:
        return None
    return (0, 2 + sets) if status == 'Forfeited To' else (2 + sets, 0)


def apply_to_snapshot(data):
    meta = data['meta']
    changed = False
    for key in ('results', 'upcomingFixtures'):
        for group in data.get(key, []):
            for fixture in group.get('fixtures', []):
                if fixture.get('homePoints') is not None or fixture.get('awayPoints') is not None:
                    continue
                if fixture.get('rubbers'):
                    continue
                points = allocation(meta, fixture.get('status'), fixture.get('stage') or group.get('stage'))
                if points:
                    fixture.update(homePoints=points[0], awayPoints=points[1], pointsSource='by-laws')
                    changed = True
    return changed
