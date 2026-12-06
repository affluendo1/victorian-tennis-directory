import unittest

from scraper.erta_rules import competition_rules, review


class ErtaRulesTests(unittest.TestCase):
    def test_same_label_has_different_rules_by_competition(self):
        saturday = competition_rules('AP', 'S/D 2')
        sunday = competition_rules('UP', 'Sunday OSD 2')
        self.assertEqual((saturday['singlesSlots'], saturday['doublesSlots']), (4, 2))
        self.assertEqual((sunday['singlesSlots'], sunday['doublesSlots']), (2, 1))
        self.assertEqual(saturday['doublesFormat']['sets'], 1)
        self.assertEqual(sunday['doublesFormat']['decider']['target'], 10)
        self.assertEqual(competition_rules('UA', 'Rubbers 1')['doublesFormat']['sets'], 1)

    def test_development_formats_preserve_fixed_games(self):
        green = competition_rules('AA', 'JDC 3 Green')['doublesFormat']['regular']
        orange = competition_rules('UA', 'JDC 6 Orange')['doublesFormat']['regular']
        self.assertEqual((green['target'], orange['target']), (8, 6))
        self.assertTrue(green['fixedGames'] and orange['fixedGames'])
        self.assertIsNone(green['tiebreakAt'])
        self.assertIsNone(competition_rules('UA', 'Girls 4'))
        girls = competition_rules('UA', 'Girls 2', section_code='UA037')
        self.assertEqual(girls['singlesFormat']['regular']['tiebreakAt'], 6)
        self.assertIsNone(competition_rules('AA', 'Girls 2', section_code='UA037'))

    def test_review_rejects_missing_competitions_and_queues_unreviewed_seasons(self):
        current = {'competition_code': 'AA', 'label': 'Current', 'value': 'AA66',
                   'sections': [{'value': 'AA001', 'label': 'JOSD 1'}]}
        manifest = {'association': 'erta', 'finished': True, 'errors': [],
                    'seasons': [current], 'competition_options': [{'value': 'AA'}]}
        self.assertIsNotNone(review(manifest)['competitions'][0]['sections'][0]['rules'])
        current['value'] = 'AA99'
        self.assertIsNone(review(manifest)['competitions'][0]['sections'][0]['rules'])
        manifest['competition_options'].append({'value': 'UP'})
        with self.assertRaisesRegex(ValueError, 'every advertised competition'):
            review(manifest)
