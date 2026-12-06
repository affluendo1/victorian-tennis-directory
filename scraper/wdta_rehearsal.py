"""Convert explicitly reviewed WDTA grades into a current-season VTD bundle."""
from __future__ import annotations

import argparse
from collections import defaultdict
import gzip
import json
from pathlib import Path
import re
import shutil
import tempfile
import warnings

from bs4 import BeautifulSoup

from generate_player_search import build_player_search, build_rating_search, compact_complete_rows, compact_rating_candidates, rating_candidates
from generate_site_data import build_section
from .club_directory import parse_club
from .club_foundation import build_foundation
from .club_information import club_key, parse_club_information
from .score_formats import format_score, parse_score
from .sync_trols import (DOUBLES_FIELDS, DRAW_FIELDS, FIXTURE_FIELDS, SINGLES_FIELDS,
                         attach_draw_ids, clean_name, clean_team, parse_calendar_breaks,
                         parse_calendar_events, parse_draw_page, parse_results_page, write_csv)
from .trols_collect import options, text, write_json
from .trols_sources import REGISTRY
from scripts.build_scoreline_index import build as build_scoreline_index

from .vtd_publish import read_object, section_path
from .vtd_stage import entity_file, read_json, stage
from .watch_manifest import watch_section

FIXTURE_SOURCE = 'https://www.trols.org.au/wdta/fixture.php'
CLUB_SOURCE = 'https://www.trols.org.au/wdta/clubs.php'
WEEKEND = 'https://www.waverleytennis.asn.au/weekend-by-laws.html'
NIGHT = 'https://www.waverleytennis.asn.au/night-tennis-rules.html'
POSSUM_PLAY = 'https://assets.cdn.thewebconsole.com/S3WEB3217/images/possum-play-term-3-2025-f3c0d2.pdf'
TEAM_ABBREVIATIONS = next(profile['team_abbreviations'] for profile in read_json(REGISTRY)['associations']
                          if profile['id']=='wdta')


# These grades were checked against their complete TROLS scorecard collections.
# Section codes are reused, so the exceptions must include the native season.
ARCHIVED_PROFILES = {
    # Live historical samples: AA10 41 cards, AA9 39, AP19 82, TN22/TN5 79.
    ('AA9', 'AA023'): (4, 4, 4, 4, 'sets', FIXTURE_SOURCE),
    ('AA10', 'AA019'): (4, 4, 4, 4, 'sets', FIXTURE_SOURCE),
    ('AP19', 'AP018'): (0, 4, 4, 6, 'decider', FIXTURE_SOURCE),
    ('AP19', 'AP023'): (0, 4, 4, 6, 'decider', FIXTURE_SOURCE),
    ('TN5', 'TN016'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('TN22', 'TN008'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('AA11', 'AA018'): (4, 4, 4, 4, 'sets', FIXTURE_SOURCE),
    ('AA11', 'AA019'): (4, 4, 4, 4, 'sets', FIXTURE_SOURCE),
    ('AP28', 'AP036'): (0, 4, 4, 6, 'full', FIXTURE_SOURCE),
    ('MN28', 'MN007'): (2, 1, 2, 4, 'night-mixed', FIXTURE_SOURCE),
    ('TN23', 'TN007'): (2, 1, 2, 4, 'night-mixed-six', FIXTURE_SOURCE),
    ('TN27', 'TN004'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('TN27', 'TN005'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('TN27', 'TN006'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('TN27', 'TN007'): (3, 3, 3, 3, 'sets', FIXTURE_SOURCE),
    ('UA35', 'UA041'): (0, 3, 3, 5, 'possum', POSSUM_PLAY),
}


def profile_for(code, competition, label, *, archived_season=None):
    verified = ARCHIVED_PROFILES.get((archived_season, code))
    if verified:
        return verified
    name = label.casefold().replace('’', "'")
    if (competition == 'AP' and archived_season in {'AP20', 'AP21', 'AP22', 'AP23', 'AP24', 'AP27', 'AP28'}
            and re.match(r'^(mixed|mens) rubbers\b', name)):
        return (0, 4, 4, 6, 'decider', FIXTURE_SOURCE)
    if competition in {'AA','UA'} and 'triples' in name:
        return (3,3,3,3,'green' if 'green ball' in name else 'sets',WEEKEND)
    if competition in {'AA','UA'} and re.search(r'\brubbers\b|president.s cup|challenge cup',name):
        return (2,1,2,4,'decider',WEEKEND)
    if competition=='AP' and re.search(r'singles\s*/\s*doubles|challenge cup',name):
        return (2,1,2,4,'full',WEEKEND)
    if competition=='AP' and 'open rubbers' in name:
        return (0,4,4,6,'decider',WEEKEND)
    if competition in {'WA','HA'} and 'mid week' in name:
        page = 'mid-week-mens' if competition=='WA' else 'mid-week-ladies'
        return (0,6,4,6,'eight',f'https://www.waverleytennis.asn.au/{page}.html')
    if competition in {'MN','TN'} and re.search(r'\b(?:open|ladies|mens) doubles\b',name):
        return (0,6,4,4,'sets',NIGHT)
    if competition=='TN' and ('open triples' in name or
                              archived_season in {'TN23', 'TN24', 'TN25', 'TN26'} and 'open singles/doubles' in name):
        return (3,3,3,3,'sets',NIGHT)
    if competition=='UP' and re.search(r'\bg[ -]series\b',name):
        return (3,3,3,4,'sets','https://www.waverleytennis.asn.au/g-series.html')
    raise ValueError(f'WDTA scoring rules have not been reviewed for {archived_season or competition}/{code} {label}')


def rules(profile):
    singles, doubles, players, maximum, mode, source = profile
    mixed = mode in {'night-mixed', 'night-mixed-six'}
    best_of = 3 if mixed or mode in {'decider', 'full'} else 1
    contract = {'mode':'bestOf', 'sets':best_of,
                'regular':{'target':6, 'winBy':1 if mode=='green' else 2, 'tiebreakAt':None if mode=='green' else 6}}
    doubles_contract = {**contract,'regular':{'target':8,'winBy':2,'tiebreakAt':7}} if mode=='eight' else contract
    if mixed:
        target, tiebreak = (8, 7) if mode == 'night-mixed' else (6, 6)
        doubles_contract = {'mode':'bestOf', 'sets':1,
                            'regular':{'target':target,'winBy':2,'tiebreakAt':tiebreak}}
    if mode == 'possum':
        doubles_contract = {'mode':'fixedSets', 'sets':1,
                            'regular':{'target':8, 'winBy':1, 'tiebreakAt':None, 'fixedGames':True}}
    if mixed or mode == 'decider':
        contract['decider'] = {'kind':'matchTiebreak','target':10,'recordedLoserGames':6}
    return {'source':source, 'teamPoints':'published only',
            **({'simulationTeamBonus':2} if source in {WEEKEND,NIGHT} or source.endswith('mid-week-ladies.html') else {}), 'singlesSlots':singles, 'doublesSlots':doubles,
            'playersPerTeam':players, 'maxPlayersPerTeam':maximum, 'singlesBestOf':best_of, 'doublesBestOf':doubles_contract['sets'],
            'setTarget':6, 'doublesTarget':doubles_contract['regular']['target'], 'matchTiebreak':'decider' in contract, 'fixtureOrder':
            ['rubbers'] if best_of==3 and singles else ['rubbers','sets','games'] if best_of==3 else ['sets','games'],
            'singlesFormat':contract, 'doublesFormat':doubles_contract}


def apply_finals_race_rules(payload):
    """Configure a WDTA ladder forecast using the competition's current by-laws."""
    meta = payload['meta']
    competition = meta['competition_code']
    if meta['is_archive'] or competition not in {'AA', 'AP', 'UA', 'WA', 'HA', 'MN', 'TN'}:
        return
    contract = meta['competition_rules']
    contract.update(teamPoints='sets plus match points', simulationTeamBonus=2)
    for discipline in ('singlesFormat', 'doublesFormat'):
        if contract[discipline].get('decider', {}).get('kind') == 'matchTiebreak':
            contract[discipline]['decider']['recordedLoserGames'] = 6

    teams = {row['team'] for row in payload['standings']}
    draw = {fixture[side] for group in payload['upcomingFixtures'] if group.get('stage') == 'regular'
            for fixture in group['fixtures'] for side in ('home', 'away') if fixture[side]}
    draw_size = len(draw or teams)
    if competition in {'AA', 'AP', 'UA'}:
        places = {6: 3, 8: 4}.get(draw_size)
        phases = [event['label'].casefold() for event in payload.get('calendarEvents', [])]
        if draw_size == 4 and any('grand final' in phase for phase in phases) and not any(
                'semi' in phase or 'prelim' in phase for phase in phases):
            places = 2
    else:
        places = 4 if draw_size in {5, 6, 7, 8} else None

    # The source draw takes precedence for exceptional grades once finals appear.
    finalists = {fixture[side] for group in payload['results'] if group.get('stage') != 'regular'
                 for fixture in group['fixtures'] for side in ('home', 'away') if fixture[side] in teams}
    if len(finalists) >= 3:
        places = len(finalists)
    if places is not None and places <= len(teams):
        meta['semifinalPlaces'] = places


def team_name(value):
    name = clean_team(value)
    for short, full in TEAM_ABBREVIATIONS.items():
        if name.casefold() == short.casefold() or name.casefold().startswith(short.casefold() + ' '):
            return full + name[len(short):]
    return name


def ladder(html, *, required=True):
    soup = BeautifulSoup(html,'html.parser')
    for tr in soup.find_all('tr'):
        headings = [text(cell).lower().rstrip('.') for cell in tr.find_all(['th','td'],recursive=False)]
        if 'pts' not in headings or '%' not in headings:
            continue
        entries = []
        for row in tr.find_next_siblings('tr'):
            cells = [text(cell) for cell in row.find_all(['th','td'],recursive=False)]
            if len(cells) <= max(headings.index('pts'),headings.index('%')) or not cells[0] or cells[0].lower()=='bye':
                continue
            try:
                points = float(cells[headings.index('pts')])
                pct = float(cells[headings.index('%')].rstrip('%'))
            except ValueError:
                continue
            entries.append(dict(team=team_name(cells[0]),position=len(entries)+1,points=points,percentage=pct))
        if entries:
            return entries
    if required:
        raise ValueError('WDTA published ladder missing')
    return []


def complete_score(sets, contract):
    wins = dict(home=0,away=0)
    needed = contract['sets']//2+1
    for i, item in enumerate(sets):
        side = item.get('winner')
        if not side or max(wins.values()) >= needed:
            return False
        h,a = item['h'],item['a']
        if item['mt']:
            if i != 2 or not contract.get('decider'):
                return False
            if not item['unknown'] and not (max(h,a) >= 10 and abs(h-a) >= 2 and (max(h,a)==10 or abs(h-a)==2)):
                return False
        else:
            if i==2 and contract.get('decider'):
                return False
            high,low = max(h,a), min(h,a)
            regular = contract['regular']
            target, threshold = regular['target'], regular['tiebreakAt']
            if regular['winBy']==1:
                valid = high==target and low<target
            else:
                valid = (high==target and low<=target-2 or
                         threshold is not None and low==threshold and high==threshold+1 or
                         high>target and high-low==2 and (threshold is None or low<threshold))
            if not valid:
                return False
        wins[side] += 1
    return max(wins.values()) == needed


def card_rows(card, fixture, contract):
    if not card.get('normalised') or any(team_name(card[side]) != fixture[side+'_team'] for side in ('home','away')):
        raise ValueError('WDTA result and scorecard teams disagree for '+fixture['fixture_id'])
    positions = defaultdict(int)
    singles,doubles = [],[]
    for item in card['matches']:
        kind = item['discipline']
        positions[kind] += 1
        format_ = contract[kind+'Format']
        raw = item['score']
        sets = parse_score(raw,outcome_code=bool(format_.get('decider')))
        if not format_.get('decider') and format_['sets']==3 and len(sets)==3 and sets[-1]['mt']:
            sets[-1]['mt'] = False
        names, emergency = {}, {}
        for side in ('home','away'):
            roster = item[side+'_players']
            emergency[side] = [bool(person.get('emergency')) for person in roster]
            players = [clean_name(person.get('name') or '') for person in roster]
            size = 2 if kind=='doubles' else 1
            players.extend(['']*max(0,size-len(players)))
            emergency[side].extend([False]*max(0,size-len(emergency[side])))
            names[side] = ' / '.join(name if name and not re.fullmatch(r'No Player\s*\d*',name,re.I)
                                    else f'[Unnamed player — TROLS {fixture["fixture_id"]} {side} {kind} {positions[kind]}-{i+1}]'
                                    for i,name in enumerate(players))
        hs,away_sets = (sum(item.get('winner')==side for item in sets) for side in ('home','away'))
        decisive = complete_score(sets,format_)
        status = 'Forfeit' if re.search(r'forfeit|walk.?over|\bw/o\b',raw,re.I) else (
            'Retired' if re.search(r'\bret(?:ired)?\b',raw,re.I) else 'Completed' if decisive else 'Unfinished')
        valid = status=='Completed' and all('[Unnamed' not in name for name in names.values())
        winner = (names['home'] if hs>away_sets else names['away']) if decisive else ''
        row = {k:fixture[k] for k in ('fixture_id','date','round','home_team','away_team')}
        row.update(position='No. '+str(positions[kind]),score=format_score(sets) if sets else raw,source_score=raw,
                   home_games=sum(s['h'] for s in sets if not s['mt']),
                   away_games=sum(s['a'] for s in sets if not s['mt']),home_sets=hs,away_sets=away_sets,
                   status=status,valid_for_rating=str(valid).lower())
        label = 'player' if kind=='singles' else 'pair'
        row.update({'home_'+label:names['home'],'away_'+label:names['away'],'winning_'+label:winner})
        for side in ('home','away'):
            row[side+('_emergency' if kind=='singles' else '_emergencies')] = json.dumps(
                any(emergency[side]) if kind=='singles' else emergency[side])
        (singles if kind=='singles' else doubles).append(row)
    return singles,doubles


def copy_published_snapshot(registry, output, *, keep_current=True):
    registry = registry.resolve()
    root = registry.parent.parent
    profile = next(row for row in read_json(registry)['associations'] if row['id'] == 'wdta')
    if profile['status'] != 'published' or profile.get('bundled'):
        raise ValueError('Archive extension requires a published WDTA snapshot')
    catalog_file = section_path({'data_path': profile['catalog']}, root)
    if output.resolve().is_relative_to(catalog_file.parent):
        raise ValueError('Write the archive extension outside the published snapshot')
    archive_base = profile['archive_base']
    archive_file = section_path({'data_path': archive_base + 'catalog.json'}, root)
    previous_catalog = read_json(catalog_file)
    if previous_catalog['association'] != 'wdta':
        raise ValueError('The existing catalogue does not belong to WDTA')
    copied = {}

    def copy_grade(row):
        source = section_path(row, root)
        relative = Path('sections') / source.name
        if relative in copied and copied[relative] != source:
            raise ValueError(f'Two published grades use the filename {source.name}')
        if relative not in copied:
            if row.get('is_archive'):
                if source.is_file():
                    shutil.copyfile(source, output / relative)
                else:
                    with gzip.open(source.with_suffix('.json.gz'), 'rb') as packed, (output / relative).open('wb') as raw:
                        shutil.copyfileobj(packed, raw)
            else:
                grade = read_object(source)
                apply_finals_race_rules(grade)
                (output / relative).write_text(json.dumps(grade, ensure_ascii=False, separators=(',', ':')) + '\n')
            copied[relative] = source
        return {**row, 'data_path': relative.as_posix()}

    catalogue = [copy_grade(row) for row in previous_catalog['catalog']] if keep_current else []
    seasons = {(season['competition_code'], season['season_id']):
               {**season, 'sections': [copy_grade(row) for row in season['sections']]}
               for season in read_json(archive_file)['seasons'] if keep_current or not season['is_current']}
    clubs_file = section_path({'data_path': archive_base + 'clubs.json'}, root)
    records = defaultdict(list)
    for competition, club_index in read_json(clubs_file)['competitions'].items():
        source = section_path({'data_path': club_index['path']}, root)
        records[competition].extend(row for club in read_json(source)['clubs'] for row in club['entries']
                                    if keep_current or not row['current'])
    if keep_current:
        for filename in ('last_check.json', 'trols-watch.json'):
            source = section_path({'data_path': profile['current_base'] + filename}, root)
            shutil.copyfile(source, output / 'current' / filename)
    foundation_file = section_path({'data_path': profile['current_base'] + 'club-foundation.json'}, root)
    return catalogue, seasons, records, read_json(foundation_file), previous_catalog


def build(captures, output, *, extend_published=None, refresh_published=None):
    output.mkdir(parents=True,exist_ok=True)
    for name in ('sections','archive','archive/club-participation','current'):
        (output/name).mkdir(exist_ok=True)
    catalogue, seasons, records = [],{},defaultdict(list)
    grade_ids = set()
    club_details, club_draws, observations = {},[],{}
    aliases = {club_key(short): {'club_id': club_key(full)} for short, full in TEAM_ABBREVIATIONS.items()}
    checked, current_checked = set(), set()
    watched = []
    foundation_base, default_code = None, 'UA006'
    prior_grades = set()
    previous_catalog = None
    registry = extend_published or refresh_published
    if registry is not None:
        catalogue, seasons, records, foundation_base, previous_catalog = copy_published_snapshot(
            registry, output, keep_current=refresh_published is None)
        default_code = previous_catalog['defaultSectionCode']
        aliases.update(foundation_base['aliases'])
        prior_grades = {(row['competition_code'], row['season_id'], row['source_section_code'])
                        for season in seasons.values() for row in season['sections']}
    def club_for(team, directory):
        slug = club_key(team)
        match = next((name for name in directory if slug==name or slug.startswith(name+'-')),None)
        if match:
            if slug!=match:
                aliases[slug] = {'club_id':match}
            return match, directory[match]
        return slug, team
    with tempfile.TemporaryDirectory() as tmp:
        scratch = Path(tmp)
        for i,capture in enumerate(captures):
            stage('wdta',capture,scratch/f'stage-{i}')
        for capture in captures:
            root = (capture/'wdta').resolve()
            manifest = read_json(root/'manifest.json')
            if manifest['errors']:
                raise ValueError(f'Incomplete capture {capture}: {manifest["errors"]}')
            checked.add(manifest['updated_at_utc'])
            club_page=(root/manifest['club_directory']['raw_path']).read_text()
            directory=dict(sorted(((club_key(team_name(row['label'])), team_name(row['label']))
                                   for row in options(club_page,'club') if row['value']),
                                  key=lambda item:-len(item[0])))
            for entry in (manifest['clubs'] if foundation_base is None or refresh_published is not None else []):
                club = entity_file(root,entry['path'],'wdta')
                name = team_name(club['name'])
                try:
                    detail = parse_club((root/club['raw_path']).read_text(),name,source_url=CLUB_SOURCE)
                except RuntimeError as error:
                    raise ValueError(f'Could not parse WDTA club {name}: {error}') from error
                detail['native_club_id'] = club['native_id']
                club_details[detail['id']] = detail
            labels = {row['value']: row['current_label'].split(' - ',1)[1]
                      for row in manifest['competitions'] if row.get('current_label')}
            season_options = {(row['competition_code'],row['value']): row
                              for row in manifest['seasons']}
            for entry in manifest['sections']:
                section = entity_file(root,entry['path'],'wdta')
                code = section['native_id']
                comp,season = section['competition_code'],section['native_season_id']
                grade_key = (comp,season,code)
                if entry['matches_collected']!=entry['matches_available'] or grade_key in grade_ids:
                    raise ValueError('Unreviewed, incomplete or duplicate WDTA grade '+':'.join(grade_key))
                grade_ids.add(grade_key)
                option = season_options[comp,season]
                current = option['label'].casefold() in {'current','current season'}
                if extend_published is not None and current:
                    raise ValueError('Archive extension accepts only past-season captures')
                if refresh_published is not None and current and not manifest['complete']:
                    raise ValueError('Published updates require a complete current-season capture')
                if grade_key in prior_grades:
                    continue
                fixtures,_ = parse_results_page((root/section['results']['raw_path']).read_text(),code,preliminary=True)
                official_standings = ladder((root/section['ladder']['raw_path']).read_text(), required=current)
                if not current and not (fixtures or official_standings or section['team_draws'] or section['matches']):
                    warnings.warn(f'{season}/{code} has no published fixtures, scorecards or ladder', stacklevel=2)
                    continue
                label = labels[comp] if current else option['label']
                season_key = f'{comp}:current' if current else f'{comp}:{season}'
                competition_label = section['competition_label'].split(' - ',1)[0]
                asset = code if current else f'{season}-{code}'
                if not re.fullmatch(r'[A-Za-z0-9-]+',asset):
                    raise ValueError('Invalid WDTA grade or season code '+asset)
                profile = profile_for(code,comp,section['section_label'],archived_season=season if not current else None)
                meta = dict(association='wdta',competition_code=comp,season_id=season,section_code=asset,
                            source_section_code=code,is_archive=not current,
                            competition_label=f'{competition_label} - {label}',
                            section_label=section['section_label'],season_label=label,section_term='Grade',
                            competition_rules=rules(profile), data_path=f'sections/{asset}.json')
                meta['format'] = 'rubbers' if meta['competition_rules']['singlesBestOf']==3 else 'sets'
                meta['green_ball'] = profile[4] in {'green','possum'}
                if profile[4]=='possum' and section['matches']:
                    raise ValueError('Possum Play match cards require fixed-game drawn-set import review')
                for fixture in fixtures:
                    for side in ('home_team','away_team'):
                        fixture[side] = team_name(fixture[side])
                by_id = {row['fixture_id']:row for row in fixtures}
                singles,doubles,draws,events,breaks = [],[],[],[],[]
                observed_teams = set()
                club_provenance = dict(url=FIXTURE_SOURCE,competition_code=comp,season_id=season,section_code=asset)
                for item in section['matches']:
                    card = entity_file(root,item['path'],'wdta',dict(competition_code=comp,native_season_id=season))
                    ss,dd = card_rows(card['data'],by_id[card['native_id']],meta['competition_rules'])
                    singles.extend(ss)
                    doubles.extend(dd)
                for draw in section['team_draws']:
                    html = (root/draw['raw_path']).read_text()
                    draws.extend(parse_draw_page(html,code))
                    if not events:
                        events = parse_calendar_events(html,preliminary=True)
                    if not breaks:
                        breaks = [{**entry,'source':FIXTURE_SOURCE} for entry in parse_calendar_breaks(html)]
                    for detail in parse_club_information(html):
                        name = team_name(re.sub(r'[\s*†‡]+$', '', detail['team']))
                        club_for(name,directory)
                        observed_teams.add(name)
                        observations.setdefault((season,code,detail['team_number'],name),
                                                {**detail,'team':name,'source':club_provenance})
                for draw in section['team_draws']:
                    name = team_name(re.sub(r'[\s*†‡]+$', '', draw['team']))
                    club_for(name,directory)
                    if name not in observed_teams:
                        observations[(season,code,None,name)] = dict(team=name,team_number=club_key(name),source=club_provenance)
                event_dates = {event['label'].lower().split(' · ')[0].replace(' ','_'):event['date'] for event in events}
                for fixture in fixtures:
                    if not fixture['date'] and fixture.get('stage') in event_dates:
                        fixture['date'] = event_dates[fixture['stage']]
                draws = list({row['draw_id']:row for row in draws}.values())
                for draw in draws:
                    for side in ('home_team','away_team','venue'):
                        draw[side] = team_name(draw[side])
                regular_round = max((row['round'] for row in fixtures if row['stage']=='regular'),default=0)
                if not current and not draws:
                    # Archived result rows supply match order and dates, but never venue or start time.
                    draws = [
                        dict(draw_id=row['fixture_id'],fixture_id=row['fixture_id'],date=row['date'],
                             round=row['round'],round_label=row['round_label'],stage=row['stage'],
                             home_team=row['home_team'],away_team=row['away_team'],venue='',start_time='')
                        for row in fixtures
                    ]
                meta.update(regular_season_rounds=max(regular_round,max(
                                (row['round'] for row in draws if row['stage']=='regular'),default=0)),
                            calendar_events=events,calendar_breaks=breaks,
                            official_standings=official_standings,
                            latest_round=max((row['round'] for row in fixtures),default=0),
                            needsScoreRefit=False)
                series = scratch/asset
                series.mkdir()
                attach_draw_ids(draws,fixtures)
                club_draws.append(dict(section_code=asset,season_id=season,draw=draws))
                for filename, rows, fields in [('fixtures',fixtures,FIXTURE_FIELDS),('draw',draws,DRAW_FIELDS),
                                                ('singles',singles,SINGLES_FIELDS),('doubles',doubles,DOUBLES_FIELDS)]:
                    write_csv(series/(filename+'.csv'),rows,fields)
                payload = build_section(meta,sections_dir=scratch)
                apply_finals_race_rules(payload)
                result_check = read_json((root/section['results']['raw_path']).with_suffix('.json'))['fetched_at_utc']
                payload['sync'].update(checkedAt=result_check, source='wdta',
                                       newResultsLastCheck=None, validation='TROLS snapshot')
                original = {(row['fixture_id'],'Singles' if 'home_player' in row else 'Doubles',row['position']):row
                            for row in singles+doubles}
                published = {}
                for round_ in payload['results']:
                    for fixture in round_['fixtures']:
                        for rubric in fixture['rubbers']:
                            row = original[fixture['fixtureId'],rubric['type'],rubric['position']]
                            rubric['sourceScore'] = row['source_score']
                            if rubric['score']=='nan':
                                rubric['score'] = ''
                            if rubric['winner']=='nan':
                                rubric['winner'] = ''
                        counts = {kind:(fixture.get('home'+kind.title()),fixture.get('away'+kind.title()))
                                  for kind in meta['competition_rules']['fixtureOrder']}
                        if 'sets' in counts and None in counts['sets'] and meta['format']=='sets':
                            counts['sets'] = (fixture.get('homeRubbers'),fixture.get('awayRubbers'))
                        margin = next((h-a for h,a in counts.values() if h is not None and a is not None and h!=a),0)
                        if fixture['status']=='Completed':
                            slots = meta['competition_rules']['singlesSlots']+meta['competition_rules']['doublesSlots']
                            h,a = fixture.get('homeRubbers') or 0,fixture.get('awayRubbers') or 0
                            decision = margin if h+a>=slots else (h-a if 2*max(h,a)>slots else 0)
                            fixture['winner'] = (fixture['home'] if decision>0 else fixture['away'] if decision<0 else None)
                        published[fixture['fixtureId']]=fixture
                for group in payload['upcomingFixtures']:
                    group['fixtures'] = [{**fixture,**published[fixture['fixtureId']]}
                                         if fixture['fixtureId'] in published else fixture for fixture in group['fixtures']]
                imported_cards = set(published) | {fixture['fixtureId']
                    for group in payload['upcomingFixtures'] for fixture in group['fixtures']}
                missing_cards = {card['native_id'] for card in section['matches']} - imported_cards
                if missing_cards:
                    raise ValueError(f'{season}/{code} lost scorecards: {sorted(missing_cards)}')
                for fixture in (payload.get('roundOverview') or {}).get('fixtures',[]):
                    if fixture['fixtureId'] in published:
                        fixture['winner'] = published[fixture['fixtureId']].get('winner')
                payload['note'] = ('Past WDTA season. Ratings are retrospective estimates from recorded TROLS scorecards.'
                                   if not current else 'WDTA standings and scorecards from TROLS.')
                if not current and not payload['results'] and not payload['upcomingFixtures']:
                    payload['note'] = 'TROLS published a ladder for this grade. Archived fixtures and scorecards are unavailable.'
                if current:
                    section_watch = watch_section(meta, payload, include_completed=True)
                    watched.append(section_watch or [asset, comp, season, []])
                write_json(output/meta['data_path'],payload)
                row = {key:meta[key] for key in ('association','competition_code','competition_label','season_id',
                       'season_label','section_code','source_section_code','is_archive','section_label','section_term','data_path')}
                if current:
                    catalogue.append(row)
                    current_checked.add(manifest['updated_at_utc'])
                seasons.setdefault((comp,season),dict(id=season_key,is_current=current,
                    **{key:row[key] for key in ('competition_code','competition_label','season_id','season_label')},
                    available_sections=len(option['sections']),sections=[]))['sections'].append(row)
                # Native season IDs increase within each WDTA competition and preserve
                # the chronological ordering for summer, winter and numbered seasons.
                source_order = int(re.search(r'\d+$',season).group())
                knockout = payload.get('knockout') or {}
                final = knockout.get('grandFinal') or {}
                finalists = {final.get('home'), final.get('away')}
                semifinalists = {fixture.get(side) for fixture in knockout.get('semifinalHistory', [])
                                 for side in ('home','away')}
                for team in payload['standings']:
                    name = team['team']
                    records[comp].append(dict(team=name,club=club_for(name,directory)[1],competition=comp,current=current,
                        season_id=season,historyKey=None if current else season_key,season_label=label,
                        season_order=source_order,section_code=asset,section_label=row['section_label'],
                        position=team.get('officialPosition') or team.get('position'),points=team['points'],
                        percentage=team.get('officialPercentage'),champion=name==knockout.get('champion'),
                        finalist=name in finalists,semifinalist=name in semifinalists,
                        **{key:team.get(key) for key in ('played','wins','draws','losses')}))
    if not catalogue:
        raise ValueError('The WDTA capture contains no grades')
    if refresh_published is not None:
        active = {(row['competition_code'], row['season_id']) for row in catalogue}
        for row in previous_catalog['catalog']:
            scope = row['competition_code'], row['season_id']
            if scope in active:
                continue
            archived = seasons.get(scope, {}).get('sections', [])
            if not any(grade['source_section_code'] == row['source_section_code'] for grade in archived):
                raise ValueError(f'Archive the previous grade before rollover: {scope} {row["source_section_code"]}')
    default = next((row for row in catalogue if row['section_code']==default_code), catalogue[0])
    write_json(output/'catalog.json',dict(association='wdta',defaultSectionCode=default['section_code'],catalog=catalogue))
    if extend_published is None:
        write_json(output/'current/trols-watch.json',watched)
        write_json(output/'current/last_check.json',dict(association='wdta',checked_at_utc=max(current_checked),
                   snapshot=refresh_published is None,validation='Validated TROLS refresh'))
    archive = [season for season in seasons.values() if not season['is_current']]
    archive.sort(key=lambda season: -int(re.search(r'\d+$', season['season_id']).group()))
    for season in archive:
        same_label = [other for other in archive if other['competition_code']==season['competition_code']
                      and other['season_label'].casefold()==season['season_label'].casefold()]
        if len(same_label)>1:
            season['season_option_label'] = season['season_label']+' · TROLS '+season['season_id']
    write_json(output/'archive/catalog.json',dict(association='wdta',seasons=archive))
    for scope, grades in [('current',catalogue),('archive',[row for season in archive for row in season['sections']])]:
        build_scoreline_index((output/grade['data_path'] for grade in grades),output/scope/'scorelines.json')
    index_catalogue = dict(association='wdta',seasons=list(seasons.values()))
    rating = build_rating_search(index_catalogue,output)
    for view, filename in [('singles','singles-search'),('pairs','pair-search')]:
        write_json(output/f'archive/{filename}.json',compact_complete_rows(rating[view]))
    write_json(output/'archive/rating-search.json',compact_rating_candidates(rating_candidates(rating)))
    clubs = {}
    for comp, rows in records.items():
        names = sorted({row['club'] for row in rows})
        indexed = [{'name':name,'entries':[row for row in rows if row['club']==name]} for name in names]
        path = f'archive/clubs-{comp}.json'
        label = next(s['competition_label'].split(' - ',1)[0] for s in seasons.values() if s['competition_code']==comp)
        sections = sorted({row['section_label'] for row in rows})
        write_json(output/path,dict(code=comp,label=label,clubs=indexed,sections=sections))
        clubs[comp] = dict(path=path,label=label,clubs=[dict(name=name) for name in names],sections=sections)
        (output/f'archive/club-participation/{comp}.json.gz').write_bytes(gzip.compress(json.dumps(rows).encode(),mtime=0))
    write_json(output/'archive/clubs.json',dict(competitions=clubs))
    if refresh_published is not None:
        current_scopes = {(row['season_id'], row['section_code'])
                          for row in previous_catalog['catalog'] + catalogue}

        def keep_historical(row):
            source = row.get('source') or row
            return (source.get('season_id'), source.get('section_code')) not in current_scopes

        for key in ('teams', 'venue_assignments', 'review_queue'):
            foundation_base[key] = [row for row in foundation_base[key] if keep_historical(row)]
        for group, key in (('clubs', 'observations'), ('venues', 'sources')):
            for row in foundation_base[group]:
                row[key] = [entry for entry in row[key] if keep_historical(entry)]
    foundation = build_foundation(
        {'clubs':list(club_details.values())},
        {'fixture_url':FIXTURE_SOURCE,'clubs':[{'observations':list(observations.values())}]},
        club_draws,checked_at=max(checked),aliases=aliases,association='wdta',base=foundation_base)
    if refresh_published is not None:
        for club in foundation['clubs']:
            club['in_current_directory'] = club['legacy_id'] in club_details
    write_json(output/'current/club-foundation.json',foundation)
    links = {}
    write_json(output/'archive/player-search.json',build_player_search(index_catalogue,output,transfers=links))
    write_json(output/'archive/player-links.json',links)
    return catalogue


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capture',type=Path,nargs='+',required=True)
    parser.add_argument('--out',type=Path,required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--extend-published', type=Path, nargs='?', const=REGISTRY,
                        help='Extend the published archive using past-season captures')
    mode.add_argument('--refresh-published', type=Path, nargs='?', const=REGISTRY,
                      help='Replace the current dataset from a complete capture and preserve the published archive')
    args = parser.parse_args()
    print('Built',len(build(args.capture,args.out,extend_published=args.extend_published,
                            refresh_published=args.refresh_published)),'reviewed WDTA current grades')
