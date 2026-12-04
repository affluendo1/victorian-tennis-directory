import gzip
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from generate_player_search import build_player_search, section_players
from player_identity import appearances, link, spelling_links, transfer_links
from datetime import date


class PlayerSearchTests(unittest.TestCase):
    def test_search_refresh_publishes_reproducible_career_analytics(self):
        project = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            archive = root / 'data/archive'
            archive.mkdir(parents=True)
            (archive / 'catalog.json').write_text('{"seasons":[]}', encoding='utf-8')
            output = archive / 'player-analytics.json.gz'
            command = [sys.executable, str(project / 'generate_player_search.py')]
            subprocess.run(command, cwd=root, check=True, capture_output=True)
            first = output.read_bytes()
            self.assertEqual(json.loads(gzip.decompress(first))['indexedSections'], 0)

            section = root / 'data/current/sections/UA001'
            section.mkdir(parents=True)
            (section / 'singles.csv').write_text(
                'fixture_id,position,date,round,home_team,away_team,home_player,away_player,'
                'home_games,away_games,winning_player,valid_for_rating\n'
                '1,1,2026-08-02,1,Home,Away,Alex Lee,Sam Lee,6,2,Alex Lee,true\n',
                encoding='utf-8',
            )
            (root / 'section.json').write_text(json.dumps({
                'singles': [{'player': 'Alex Lee', 'team': 'Home', 'rating': 1600},
                            {'player': 'Sam Lee', 'team': 'Away', 'rating': 1400}],
            }), encoding='utf-8')
            (archive / 'catalog.json').write_text(json.dumps({'seasons': [{
                'id': 'UA:current', 'competition_code': 'UA', 'competition_label': 'Sunday AM',
                'season_id': 'current', 'season_label': 'Spring 2026', 'is_current': True,
                'sections': [{'section_code': 'UA001', 'section_label': 'Sets 1', 'data_path': 'section.json'}],
            }]}), encoding='utf-8')
            subprocess.run(command, cwd=root, check=True, capture_output=True)
            refreshed = output.read_bytes()
            report = json.loads(gzip.decompress(refreshed))
            self.assertEqual((report['indexedSections'], report['scorecards']), (1, 1))
            subprocess.run(command, cwd=root, check=True, capture_output=True)
            self.assertEqual(output.read_bytes(), refreshed)

    def test_fill_ins_and_competition_changes_link_but_same_day_namesakes_do_not(self):
        sunday = {date(2026, 8, 2), date(2026, 8, 16)}
        fill_in = {date(2026, 8, 9)}
        saturday = {date(2027, 2, 6)}
        rows = [('Alex Lee', 'Club Blue', sunday), ('Alex Lee', 'Club 2', fill_in),
                ('Álex Lee', 'Club 1', saturday), ('Alex Lee', 'Other Club', saturday)]
        self.assertEqual(link(rows), [[0, 1, 2]])
        rows[1] = ('Alex Lee', 'Club 2', {date(2026, 8, 2)})
        self.assertEqual(link(rows), [[0, 2]])

    def test_same_club_can_play_both_saturday_slots(self):
        saturday = {date(2026, 10, 10), date(2026, 10, 17)}
        rows = [('Alex Lee', 'Club Blue', saturday), ('Alex Lee', 'Club', saturday)]
        sections = [dict(competitionCode=code, seasonKey=code, sectionLabel='Rubbers 1')
                    for code in ('AA', 'AP')]
        self.assertEqual(link(rows, sections=sections), [])
        self.assertEqual(link(rows, sections=sections, separate_saturday_slots=True), [[0, 1]])
        self.assertEqual(link([rows[0], ('Alex Lee', 'Other Club', saturday)],
                              sections=sections, separate_saturday_slots=True), [])
        self.assertEqual(link(rows, sections=[sections[0], sections[0]],
                              separate_saturday_slots=True), [])
        sunday = {date(2026, 10, 11)}
        self.assertEqual(link([(name, club, sunday) for name, club, _ in rows],
                              sections=sections, separate_saturday_slots=True), [])

    def test_reviewed_alias_preserves_transfer_and_spelling_change(self):
        rows = [('Alex Lee', 'Club Blue', {date(2026, 8, 2)}),
                ('Alexander Li', 'Other Club', {date(2026, 10, 4)})]
        self.assertEqual(link(rows), [])
        aliases = {('alex lee', 'club'): 'example', ('alexander li', 'other club'): 'example'}
        self.assertEqual(link(rows, aliases), [[0, 1]])

    def test_exact_name_transfer_requires_corroboration_and_has_no_close_alternative(self):
        def days(month):
            return {date(2026,month,day) for day in (1,8,15,22)}
        rows = [('Alex Lee','First Club',days(4)),
                ('Alex Lee','Second Club',days(8)),
                ('Alex Lee','Third Club',days(8))]
        contexts = [dict(competitionCode='WDTA-J',seasonKey=season,sectionLabel=label) for season,label in
                    [('autumn','Grade 10'),('spring','Grade 9'),('spring','Grade 9')]]
        peers = [{'sam li','rory doe'}, {'sam li','rory doe'}, {'different person'}]
        self.assertEqual(transfer_links(rows,contexts,peers,[None]*3), [[0,1]])
        peers[2] = peers[1]
        self.assertEqual(transfer_links(rows,contexts,peers,[None]*3), [])
        peers[2] = set()
        self.assertEqual(transfer_links(rows,contexts,[{'sam li'}, *peers[1:]],[None]*3), [])
        self.assertEqual(transfer_links([rows[0],(rows[1][0],rows[1][1],rows[0][2])],
                                        contexts[:2],peers[:2],[None]*2), [])

    def test_wdta_transfer_uses_career_continuity_with_a_returning_contact(self):
        from datetime import timedelta
        def days(month, day, year=2025):
            start = date(year, month, day)
            return {start + timedelta(days=7*i) for i in range(8)}
        rows = [
            ('Alex Lee', 'First Club', days(1, 4)),
            ('Alex Lee', 'Second Club', days(5, 10)),
            ('Alex Lee', 'Second Club', days(5, 11)),
            ('Alex Lee', 'Third Club', days(3, 7, 2026)),
            ('Alex Lee', 'Third Club', days(3, 8, 2026)),
        ]
        contexts = [dict(competitionCode=code, seasonKey=key, sectionLabel='Grade 2')
                    for code, key in [('AA','A'),('AA','B'),('UA','B'),('AP','C'),('UA','C')]]
        peers = [{'shared one', 'returning player'}, {'shared one'}, set(), {'returning player'}, set()]
        clusters = ['first','second','second','third','third']
        self.assertEqual(transfer_links(rows, contexts, peers, clusters, association='wdta'), [[0,1,2]])
        clusters[:3] = ['first']*3
        self.assertEqual(transfer_links(rows, contexts, peers, clusters, association='wdta'), [[0,1,2,3,4]])
        self.assertEqual(transfer_links(rows, contexts, [*peers[:3],set(),set()],
                                        clusters, association='wdta'), [])
        rows[-1] = (*rows[-1][:2], rows[-1][2] | rows[2][2])
        self.assertEqual(transfer_links(rows, contexts, peers, clusters, association='wdta'), [])

    def test_forfeit_does_not_create_a_same_day_conflict(self):
        fixture = {'home': 'Club', 'away': 'Other Club', 'rubbers': [
            {'status': 'Forfeit', 'score': '6-0', 'home': 'Alex Lee'},
            {'status': 'Completed', 'score': '6-4', 'home': 'Sam Lee / Kim Lee'},
            {'score': '4-6', 'home': 'Older Record', 'winner': 'Opponent'},
        ]}
        evidence = appearances({'results': [{'date': '02 Aug 26', 'fixtures': [fixture]}]})
        self.assertNotIn(('Alex Lee', 'Club'), evidence)
        self.assertEqual(evidence['Kim Lee', 'Club'], {date(2026, 8, 2)})
        self.assertEqual(evidence['Older Record', 'Club'], {date(2026, 8, 2)})

    def test_club_aliases_and_corroborated_return_after_a_break(self):
        rows = [('Sam Doe', 'Club Aces', {date(2024, 5, 19)}),
                ('Sam Doe', 'Club Maroon', {date(2026, 2, 22)})]
        aliases = {'club aces': 'club'}
        self.assertEqual(link(rows, club_aliases=aliases), [])
        self.assertEqual(link(rows, club_aliases=aliases, contacts=[{'a','b'}, {'a','b'}]), [[0,1]])
        conflicting = [rows[0], (*rows[1][:2], rows[0][2])]
        self.assertEqual(link(conflicting, club_aliases=aliases, contacts=[{'a','b'}, {'a','b'}]), [])

    def test_transfer_does_not_join_interleaved_same_competition_clubs(self):
        def dates(month, values):
            return {date(2024,month,day) for day in values}
        rows = [('Sam Doe','Club One',dates(4,[6,13,20])),
                ('Sam Doe','Club Two',dates(5,[4,11,18])),
                ('Sam Doe','Club One',dates(7,[20]) | dates(8,[3,10,17])),
                ('Sam Doe','Club Two',dates(7,[27]) | dates(8,[24]))]
        contexts = [dict(competitionCode='AA', seasonKey=key, sectionLabel='Grade 10')
                    for key in ('autumn','winter','winter','winter')]
        peers = [{'different','same'} for _ in rows]
        self.assertEqual(transfer_links(rows[:2],contexts[:2],peers[:2],['a','b']),[[0,1]])
        self.assertEqual(transfer_links(rows,contexts,peers,['a','b','a','b']),[])

    def test_one_edit_name_requires_played_dates_club_and_scorecard_contacts(self):
        first = {date(2026, 7, 4), date(2026, 7, 11)}
        second = {date(2026, 7, 5), date(2026, 7, 12)}
        contacts = [{'partner one', 'opponent two'}] * 2
        for spelling in ('Nambier', 'Nambiarz', 'Nambair'):
            left, right = ('Test Nambiar', 'Test Club Blue', first), ('Test ' + spelling, 'Test Club', second)
            self.assertEqual(spelling_links([left,right], contacts, ['a','b'], {}), [[0,1]])
            self.assertEqual(spelling_links([left,right], [contacts[0], {'partner one'}], ['a','b'], {}), [])
            self.assertEqual(spelling_links([left,(*right[:2],first)], contacts, ['a','b'], {}), [])
            self.assertEqual(spelling_links([left,(right[0],'Other Club',second)], contacts, ['a','b'], {}), [])

    def test_repeated_same_club_spelling_across_leagues(self):
        rows, sections = [], []
        for month, season in [(2, 'Autumn 2026'), (7, 'Spring 2026')]:
            for competition, name, day, grade in [('AA','June Barlow',4,3),('UA','June Barlaw',5,8)]:
                rows.append((name,'Club',{date(2026,month,day)}))
                sections.append(dict(competitionCode=competition, seasonKey=competition+season,
                                     seasonLabel=season, sectionLabel=f'Sets {grade}'))
        ids = ['one','two','one','two']
        peers = [set() for _ in rows]
        self.assertEqual(spelling_links(rows[:2],peers[:2],ids[:2],{},sections[:2]), [])
        self.assertEqual(spelling_links(rows,peers,ids,{},sections), [[0,1,2,3]])
        rows[-1] = (*rows[-1][:2], rows[-2][2])
        self.assertEqual(spelling_links(rows,peers,ids,{},sections), [])

    def test_includes_doubles_only_and_unrated_scorecard_players_without_placeholders(self):
        rows = section_players({'singles': [{'player': 'Alex', 'team': 'A'}],
            'doubles': [{'player': 'Alex / Doubles Only', 'team': 'A'}],
            'results': [{'fixtures': [{'home': 'B', 'away': 'C', 'rubbers': [
                {'type': 'Singles', 'home': 'Unrated', 'away': '[Unnamed player]'},
                {'type': 'Doubles', 'home': 'Alex / Partner', 'away': 'No Player 1 / Opponent'}]}]}]})
        self.assertEqual(set(rows), {'Alex', 'Doubles Only', 'Unrated', 'Partner', 'Opponent'})
        self.assertEqual(rows['Alex'], {'A', 'B'})

    def test_both_competitions_repeated_names_and_section_codes_keep_season_context(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / 'one.json').write_text(json.dumps({'singles': [{'player': 'Same Name', 'team': 'A'}]}))
            seasons = []
            for code, year in [('AA', 2026), ('UA', 2010), ('UA', 2011)]:
                seasons.append({'id': f'{code}:{year}', 'competition_code': code,
                    'competition_label': code, 'season_id': str(year), 'season_label': f'Spring {year}',
                    'is_current': year == 2026, 'sections': [
                        {'section_code': 'S1', 'section_label': '1', 'data_path': 'one.json'},
                        {'section_code': 'missing', 'section_label': '2', 'data_path': 'missing.json'}]})
            index = build_player_search({'seasons': seasons}, root)
            self.assertEqual(index['players'], ['Same Name'])
            self.assertEqual(len(index['entries']), 3)
            self.assertEqual({row['seasonKey'] for row in index['sections']}, {'AA:2026','UA:2010','UA:2011'})
            self.assertEqual(len(index['unavailableSections']), 3)
            self.assertEqual(index['sections'][1]['dataPath'], 'one.json')
# BRTA Power Ratings 9.9g
