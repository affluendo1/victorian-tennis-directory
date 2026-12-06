"""Review current ERTA selector coverage against its published playing formats.

Run after a current-season TROLS capture. The report is for staging review.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re

HANDBOOK = 'https://ertinc.au/s/ERT-Summer-2026-27-handbook.pdf'
REVIEWED_SEASONS = {'AA': 'AA66', 'AP': 'AP71', 'UA': 'UA67', 'UP': 'UP71'}
# Each grade produced both 7–5 and 7–6 sets in the Summer 2026/27 TROLS sample.
REVIEWED_JUNIOR_TIEBREAKS = {
    'AA': {'AA045', 'AA046'},
    'UA': {'UA032', 'UA033', 'UA034', 'UA035', 'UA036', 'UA037'},
}


def sets(target=6, *, tiebreak=True, fixed=False):
    return {
        'mode': 'fixedSets' if fixed else 'bestOf',
        'sets': 1,
        'regular': {
            'target': target,
            'winBy': 2 if tiebreak else 1,
            'tiebreakAt': target if tiebreak else None,
            **({'fixedGames': True} if fixed else {}),
        },
    }


def rubbers():
    return {**sets(), 'sets': 3, 'decider': {'kind': 'matchTiebreak', 'target': 10}}


def competition_rules(competition, label, *, section_code=None):
    """Resolve unambiguous current labels using Appendix C of the handbook."""
    family = re.sub(r'\s+\d+$', '', ' '.join(label.casefold().split()))
    if competition in {'AA', 'UA'}:
        if family == 'josd' or (family in {'boys', 'girls'}
                                and section_code in REVIEWED_JUNIOR_TIEBREAKS.get(competition, ())):
            slots = (3, 3, 3)
            singles, doubles = sets(), sets()
        elif family == 'jod':
            slots = (0, 3, 3)
            singles, doubles = sets(), sets(8, tiebreak=False)
        elif family == 'rubbers':
            slots = (2, 1, 2)
            singles, doubles = rubbers(), sets()
        elif re.fullmatch(r'jdc \d+ (green|orange)', family):
            slots = (0, 3, 3)
            singles, doubles = sets(), sets(8 if family.endswith('green') else 6, tiebreak=False, fixed=True)
        elif re.fullmatch(r'jdc s/d \d+ green', family):
            slots = (3, 3, 3)
            singles, doubles = sets(tiebreak=False), sets(tiebreak=False)
        else:
            # Lower boys' and girls' sections can be first-to-six rather than tiebreak sets.
            return None
    elif competition == 'AP' and family == 'open sets':
        slots = (0, 6, 4)
        singles, doubles = sets(), sets(8)
    elif competition == 'AP' and family == 's/d':
        slots = (4, 2, 4)
        singles, doubles = rubbers(), sets()
    elif competition == 'UP' and family == 'sunday osd':
        slots = (2, 1, 2)
        singles, doubles = rubbers(), rubbers()
    else:
        return None

    match_order = ['sets', 'games']
    if singles['sets'] == 3 or doubles['sets'] == 3:
        match_order.insert(0, 'rubbers')
    return {
        'source': HANDBOOK,
        'singlesSlots': slots[0], 'doublesSlots': slots[1], 'playersPerTeam': slots[2],
        'singlesFormat': singles, 'doublesFormat': doubles,
        'fixtureOrder': match_order,
    }


def review(manifest):
    if manifest.get('association') != 'erta' or not manifest.get('finished') or manifest.get('errors'):
        raise ValueError('A finished ERTA capture without collection errors is required')
    rows = []
    for season in manifest['seasons']:
        if season['label'].casefold() not in {'current', 'current season'}:
            continue
        competition = season['competition_code']
        reviewed = REVIEWED_SEASONS.get(competition) == season['value']
        sections = [
            {'code': section['value'], 'label': section['label'],
             'rules': competition_rules(competition, section['label'], section_code=section['value']) if reviewed else None}
            for section in season['sections']
        ]
        rows.append({'competition': competition, 'season': season['value'], 'sections': sections})
    expected = {competition['value'] for competition in manifest['competition_options']}
    if not expected or len(rows) != len(expected) or {row['competition'] for row in rows} != expected:
        raise ValueError('Current ERTA capture must cover every advertised competition')
    return {'association': 'erta', 'competitions': rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manifest', type=Path)
    args = parser.parse_args()
    print(json.dumps(review(json.loads(args.manifest.read_text(encoding='utf-8'))), indent=2))


if __name__ == '__main__':
    main()
