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
                  patch('scraper.erta_refresh.verify_historical_finals', return_value=winter),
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
