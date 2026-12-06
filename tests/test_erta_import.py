import unittest
from pathlib import Path

from scraper.erta_import import normalize_score, parse_ladder
from scraper.erta_rules import competition_rules
from scraper.trols_collect import parse_scorecard


class ErtaImportTests(unittest.TestCase):
    def test_decider_encodings_preserve_the_outcome_without_fake_games(self):
        rules = competition_rules('AP', 'S/D 1')['singlesFormat']
        for ending, side in [('1-0', 'home'), ('0-1', 'away'), ('7-6', 'home'), ('6-7', 'away')]:
            with self.subTest(ending=ending):
                raw = f'6-2 3-6 {ending}'
                score = normalize_score(raw, rules)
                self.assertEqual(score['sourceScore'], raw)
                self.assertEqual(score['ordinaryGames'], {'home': 9, 'away': 8})
                self.assertEqual((score['status'], score['winnerSide']), ('Completed', side))
                self.assertTrue(score['scoreComponents'][-1]['unknown'])
        points = normalize_score('6-2 3-6 14-12', rules)
        self.assertEqual(points['score'], '6-2 3-6 [14-12]')
        self.assertFalse(points['scoreComponents'][-1]['unknown'])
        self.assertEqual(normalize_score('6-2 3-2 1-0', rules)['status'], 'Unfinished')

    def test_development_draw_and_incomplete_match_remain_distinct(self):
        rules = competition_rules('AA', 'JDC 3 Green')['doublesFormat']
        self.assertEqual(normalize_score('4-4', rules)['status'], 'Drawn')
        self.assertIsNone(normalize_score('4-4', rules)['winnerSide'])
        self.assertEqual(normalize_score('4-3', rules)['status'], 'Unfinished')
        self.assertEqual(normalize_score('6-2 retired', rules)['status'], 'Retired')
        self.assertEqual(normalize_score('Forfeit', rules)['status'], 'Forfeit')
        self.assertEqual(normalize_score('', rules)['status'], 'Pending')

    def test_recorded_green_ball_card_keeps_all_scores(self):
        fixture = Path(__file__).parent / 'fixtures/trols-associations/erta-green.html'
        rules = competition_rules('AA', 'JDC S/D 1 Green')
        matches = parse_scorecard(fixture.read_text(encoding='utf-8'))['matches']
        normalized = [normalize_score(match['score'], rules[f"{match['discipline']}Format"]) for match in matches]
        self.assertEqual(len(normalized), 6)
        self.assertTrue(all(row['status'] == 'Completed' for row in normalized))

    def test_ladder_keeps_published_order_points_and_blank_percentage(self):
        ladder = parse_ladder('''<table><tr><td>JOSD 1</td><td>Won</td><td>Pts</td><td>%</td><td></td></tr>
        <tr><td>Second Club</td><td>4</td><td>22.5</td><td>104.30</td><td>P</td></tr>
        <tr><td>First Club</td><td>4</td><td>22.5</td><td>-</td><td></td></tr></table>''')
        self.assertEqual([row['team'] for row in ladder], ['Second Club', 'First Club'])
        self.assertEqual([row['points'] for row in ladder], [22.5, 22.5])
        self.assertEqual(ladder[0]['marker'], 'P')
        self.assertIsNone(ladder[1]['percentage'])
