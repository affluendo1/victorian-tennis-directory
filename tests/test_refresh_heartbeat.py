import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


class RefreshHeartbeatTests(unittest.TestCase):
    def test_reports_section_ids_for_tracked_changes_and_new_sections(self):
        script = Path(__file__).resolve().parents[1] / "scripts/refresh-brta-heartbeat.py"
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            current = root / "data/brta/current"
            tracked = current / "sections/UA009/fixtures.csv"
            tracked.parent.mkdir(parents=True)
            tracked.write_text("previous fixtures\n")
            subprocess.run(["git", "init", "-q", temp], check=True)
            subprocess.run(["git", "add", "."], cwd=root, check=True)
            tracked.write_text("updated fixtures\n")
            new_grade = current / "sections/UA010/metadata.json"
            new_grade.parent.mkdir()
            new_grade.write_text("{}")
            summary = dict(sections=2, fixtures=5, completed_fixtures=3,
                           singles_rubbers=10, doubles_rubbers=8, validation="passed")
            (current / "sync_status.json").write_text(json.dumps(summary))
            heartbeat = current / "last_check.json"
            heartbeat.write_text(json.dumps({"completed_fixtures": 2}))

            subprocess.run([sys.executable, script], cwd=root, check=True)
            report = json.loads(heartbeat.read_text())
            self.assertEqual(report["changed_sections"], ["UA009", "UA010"])
            self.assertTrue(report["new_results"])
            self.assertEqual(report["last_positive"]["changed_sections"], report["changed_sections"])
            self.assertEqual(report["last_positive"]["previous_completed_fixtures"], 2)

            subprocess.run(["git", "add", "."], cwd=root, check=True)
            subprocess.run([sys.executable, script], cwd=root, check=True)
            unchanged = json.loads(heartbeat.read_text())
            self.assertEqual(unchanged["changed_sections"], [])
            self.assertFalse(unchanged["new_results"])
            self.assertEqual(unchanged["last_positive"], report["last_positive"])
