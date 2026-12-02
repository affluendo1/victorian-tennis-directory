import json
from pathlib import Path
import tempfile
import unittest

from scraper.vtd_publish import publish, read_object, write_object


class AssociationPublicationTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        root = Path(scratch.name)
        self.bundle = root / "reviewed"
        self.registry = root / "data" / "associations.json"
        self.registry.parent.mkdir()
        write_object(self.registry, {"default_association": "brta", "associations": [
            {"id": "brta", "status": "published", "bundled": True},
            {"id": "test", "status": "staging"},
        ]})
        for name in ("current", "archive", "sections"):
            (self.bundle / name).mkdir(parents=True)
        row = {"competition_code": "UA", "season_id": "2026", "section_code": "UA006",
               "competition_label": "Weekend", "season_label": "Spring 2026",
               "section_label": "Grade 3", "data_path": "sections/current.json"}
        write_object(self.bundle / "catalog.json", {"association": "test", "catalog": [row],
                                                    "defaultSectionCode": "UA006"})
        self.payload = {
            "meta": {**row, "association": "test", "competition_rules": {"singlesSlots": 0}},
            **{key: [] for key in ("results", "upcomingFixtures", "standings", "singles",
                                  "doubles", "doublesIndividuals")},
        }
        write_object(self.bundle / row["data_path"], self.payload)
        write_object(self.bundle / "archive/catalog.json", {"seasons": []})
        write_object(self.bundle / "archive/player-search.json", {
            "version": 1, "entries": [[0, 0]], "players": ["Example Player"],
            "sections": [{"dataPath": row["data_path"]}],
        })
        write_object(self.bundle / "archive/clubs.json", {"competitions": {}})
        write_object(self.bundle / "current/club-foundation.json", {
            "association": "test", "clubs": [], "venues": [], "teams": [],
        })

    def test_check_publish_and_refresh_without_changing_the_bundled_feed(self):
        original = self.registry.read_bytes()
        self.assertEqual(publish("test", self.bundle, self.registry, check=True), "Validated")
        self.assertEqual(self.registry.read_bytes(), original)
        first = publish("test", self.bundle, self.registry)
        profile, added = read_object(self.registry)["associations"]
        self.assertEqual(profile, json.loads(original)["associations"][0])
        self.assertEqual(added["catalog"], first + "catalog.json")
        snapshot = self.registry.parent.parent / first
        current_season, = read_object(snapshot / "archive/catalog.json")["seasons"]
        self.assertEqual(current_season["id"], "UA:current")
        self.assertTrue(current_season["is_current"])
        player_index = read_object(snapshot / "archive/player-search.json")
        self.assertEqual(player_index["sections"][0]["dataPath"], first + "sections/current.json")
        self.assertEqual(publish("test", self.bundle, self.registry), first)

        self.payload["standings"].append({"team": "Example Club"})
        write_object(self.bundle / "sections/current.json", self.payload)
        second = publish("test", self.bundle, self.registry)
        self.assertNotEqual(first, second)
        self.assertTrue(snapshot.is_dir())

    def test_release_requires_past_season_results(self):
        original = self.registry.read_bytes()
        with self.assertRaisesRegex(ValueError, "past-season fixture"):
            publish("test", self.bundle, self.registry, require_history=True)
        self.assertEqual(self.registry.read_bytes(), original)
        self.assertFalse((self.registry.parent / "published").exists())

        old = dict(self.payload["meta"], season_id="2025", season_label="Spring 2025",
                   data_path="sections/old.json", is_archive=True)
        write_object(self.bundle / "archive/catalog.json", {"seasons": [{
            "id": "UA:2025", "competition_code": "UA", "season_id": "2025",
            "sections": [old],
        }]})
        archived = dict(self.payload, meta=old, results=[])
        write_object(self.bundle / old["data_path"], archived)
        with self.assertRaisesRegex(ValueError, "past-season fixture"):
            publish("test", self.bundle, self.registry, check=True, require_history=True)

        archived["results"] = [{"round": 1, "fixtures": [{"id": "fixture-1"}]}]
        write_object(self.bundle / old["data_path"], archived)
        self.assertEqual(
            publish("test", self.bundle, self.registry, check=True, require_history=True),
            "Validated",
        )
        self.assertEqual(self.registry.read_bytes(), original)

    def test_current_only_refresh_cannot_remove_published_history(self):
        row = dict(self.payload["meta"], season_id="2025", season_label="Spring 2025",
                   section_code="2025-UA006", data_path="sections/old.json", is_archive=True)
        write_object(self.bundle / row["data_path"], dict(self.payload, meta=row))
        archive = self.bundle / "archive/catalog.json"
        season = {"id": "UA:2025", "competition_code": "UA", "season_id": "2025", "sections": [row]}
        write_object(archive, {"seasons": [season]})
        publish("test", self.bundle, self.registry)
        original = self.registry.read_bytes()
        write_object(archive, {"seasons": []})
        for check in (True, False):
            with self.assertRaisesRegex(ValueError, "remove 1 archived sections"):
                publish("test", self.bundle, self.registry, check=check)
        self.assertEqual(self.registry.read_bytes(), original)
        write_object(archive, {"seasons": [season]})
        self.assertEqual(publish("test", self.bundle, self.registry, check=True), "Validated")

    def test_wrong_association_rejected_before_publication(self):
        original = self.registry.read_bytes()
        self.payload["meta"]["association"] = "brta"
        write_object(self.bundle / "sections/current.json", self.payload)
        with self.assertRaisesRegex(ValueError, "different association"):
            publish("test", self.bundle, self.registry)
        self.assertEqual(self.registry.read_bytes(), original)
        self.assertFalse((self.registry.parent / "published").exists())
