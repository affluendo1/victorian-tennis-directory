import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scraper.erta_refresh import refresh


class ErtaRefreshTest(unittest.TestCase):
    def test_replay_uses_one_snapshot_and_incomplete_refresh_keeps_pointer(self):
        report = {'sections': [{'scorecards': 21, 'pointsReconciliation': {'teams': []}}],
                  'missingSections': []}
        winter = [{'season': 'UA66', 'section': 'UA024'}]
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            source = base / 'capture'
            (source / 'erta').mkdir(parents=True)
            (source / 'erta/manifest.json').write_text('{"updated_at_utc":"2026-12-06T07:00:00Z"}')
            out = base / 'publication'

            def build(_verified, _archive, output, publication, _checked):
                output.mkdir()
                rows = [{'section_code': 'UA024', 'data_path': str(publication / 'sections/UA024.json')}]
                (output / 'catalog.json').write_text(json.dumps({'catalog': rows}))
                return rows

            with (patch('scraper.erta_refresh.verify_current', return_value=report) as verify,
                  patch('scraper.erta_refresh.historical', return_value=winter),
                  patch('scraper.erta_refresh.build_bundle', side_effect=build) as builder):
                first = refresh([source], base / 'winter', out)
                self.assertEqual(refresh([source], base / 'winter', out), first)
                self.assertEqual(builder.call_count, 1)
                pointer = (out / 'current.json').read_bytes()
                verify.side_effect = ValueError('TROLS omitted a section')
                with self.assertRaisesRegex(ValueError, 'omitted'):
                    refresh([source], base / 'winter', out)
                self.assertEqual((out / 'current.json').read_bytes(), pointer)
                self.assertTrue((out / first['catalog']).is_file())


class ErtaWinterCardTest(unittest.TestCase):
    def test_outcome_only_deciders_count_once_in_the_team_ledger(self):
        from scraper.erta_import import normalize_score
        from scraper.erta_preview import check_card
        from scraper.erta_rules import competition_rules

        rules = competition_rules('UA', 'Rubbers 24')
        def rubber(kind, score):
            return {'type': kind, **normalize_score(score, rules[kind + 'Format'])}

        fixture = {
            'fixture_id': 'final', 'home_games': 28, 'away_games': 18,
            'home_sets': 3, 'away_sets': 4,
            'sourceScorecardTotals': [['1 3', '28-18', '4 2']],
            'rubbers': [rubber('doubles', '6-0'), rubber('singles', '6-1 5-7 0-1'),
                        rubber('singles', '6-1 5-7 0-1')],
        }
        check_card(fixture)
        self.assertEqual(fixture['rubbers'][1]['ordinaryGames']['away'], 8)
        fixture['away_games'] = 16
        with self.assertRaisesRegex(ValueError, 'inconsistent'):
            check_card(fixture)
        fixture['rubbers'].pop()
        with self.assertRaisesRegex(ValueError, 'incomplete'):
            check_card(fixture)
