"""Import the public BRTA Colin & Lyn Price Award ladder without recalculating it."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from pathlib import Path
import re

from bs4 import BeautifulSoup

from .trols_collect import write_json
from .trols_sources import SourceClient


def parse_award(ladders_html: str, awards_html: str) -> dict:
    ladder = BeautifulSoup(ladders_html, 'html.parser')
    selected = ladder.select_one('#daytime option[value="XX"][selected]')
    if not selected or not ladder.select_one('iframe[src="awards.php"]'):
        raise ValueError('TROLS did not display the BRTA award')
    season_option = ladder.select_one('#daytime option[value="AA"]')
    season = season_option.get_text(' ', strip=True).partition(' - ')[2] if season_option else ''
    stamp = re.search(r'Ladders Loaded:\s*([^\n]+?\b(?:AM|PM))', ladder.get_text(' ', strip=True), re.I)
    award = BeautifulSoup(awards_html, 'html.parser')
    rows = []
    for table in award.find_all('table'):
        headings = [node.get_text(' ', strip=True) for node in table.find_all('th')]
        if not any('Colin & Lyn Price Award' in label for label in headings):
            continue
        if headings[-4:] != ['Place', 'Club Name', 'Teams', 'Points']:
            raise ValueError('The award columns changed')
        for tr in table.find_all('tr'):
            values = [cell.get_text(' ', strip=True) for cell in tr.find_all('td', recursive=False)]
            if not values:
                continue
            if len(values) != 4:
                raise ValueError('An award row is incomplete')
            place, club, teams, points = values
            if not club or not re.fullmatch(r'=?[1-9][0-9]*', place) or not teams.isdecimal() or not re.fullmatch(r'\d+(?:\.\d+)?', points):
                raise ValueError('The award row has an unexpected published value')
            rows.append({'place': place, 'club': club, 'teams': int(teams), 'points': points})
        break
    if not rows:
        raise ValueError('No published award standings were found')
    return {
        'season': season,
        'ladders_loaded': stamp.group(1) if stamp else '',
        'retrieved_at': datetime.now(timezone.utc).isoformat(),
        'rows': rows,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=Path('data/brta/price-award.json'))
    args = parser.parse_args()
    client = SourceClient('brta')
    try:
        ladder = client.read('ladders.php', controls={'which': '0', 'style': '', 'daytime': 'XX'})
        awards = client.read('awards.php')
        write_json(args.out, parse_award(ladder, awards))
    finally:
        client.close()


if __name__ == '__main__':
    main()
