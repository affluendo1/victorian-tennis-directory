import unittest

from scraper.erta_import import result_page
from scraper.erta_rules import competition_rules
from scraper.erta_verify import reconcile_points, source_totals
from scraper.sync_trols import parse_results_page
from scraper.trols_collect import parse_results


class ErtaVerificationTests(unittest.TestCase):
    def test_late_entry_keeps_its_marker_without_renaming_the_team(self):
        html = """<table><tr><td>Section 1 10 Oct 26 Rd.1</td></tr><tr>
        <td><a onclick="open_match(event,'AP71','AP010011');">
        Home Club <span class="xsb">Late</span></a></td>
        <td>6.0</td><td>8</td><td>58</td><td></td>
        <td>6.0</td><td>3</td><td>28</td><td>Away Club</td></tr></table>"""
        page, markers = result_page(html)
        [fixture], _ = parse_results_page(page)
        self.assertEqual(fixture['home_team'], 'Home Club')
        self.assertEqual(markers, {'AP010011': ['Late']})
        self.assertEqual(source_totals(parse_results(page)[0]['source_cells'])['home_sets'], 8)

    def test_rubber_totals_are_only_read_when_published(self):
        values = source_totals(['A', '3.0', '3', '28', '', '6.0', '4', '18', 'B'])
        self.assertNotIn('home_rubbers', values)
        self.assertEqual((values['away_points'], values['away_sets'], values['away_games']), (6, 4, 18))
        with_rubbers = source_totals(['A', '3', '1', '3', '28', '', '6', '2', '4', '18', 'B'])
        self.assertEqual(with_rubbers['away_rubbers'], 2)

    def test_washout_and_forfeit_reconcile_without_inventing_missing_points(self):
        played = dict(stage='regular', home_team='A', away_team='B', status='Completed',
                      home_points=6, away_points=2)
        blank = {**played, 'home_points': '', 'away_points': ''}
        fixtures = [played, {**blank, 'status': 'Wash Out'}, {**blank, 'status': 'Forfeited By'},
                    {**blank, 'status': 'Missing Result'}, {**played, 'stage': 'grand_final'}]
        standings = [{'team': 'A', 'points': 16.5}, {'team': 'B', 'points': 6.5}]
        rules = competition_rules('UA', 'Rubbers 24')
        report = reconcile_points(fixtures, standings, rules)
        self.assertEqual(report['maxPoints'], 7)
        first, second = report['teams']
        self.assertEqual((first['candidateAllocations'], first['withoutPoints']), (10.5, 1))
        self.assertEqual(first['status'], 'matched')
        self.assertEqual((second['difference'], second['status']), (1, 'unresolved_results'))
        self.assertEqual(fixtures[1]['home_points'], '')
