"""Publish the small schedule index used by the external TROLS watcher."""
import json
from datetime import datetime
from pathlib import Path


def watch_section(meta, payload, *, include_completed=False):
    dates = set()
    for group in payload.get("upcomingFixtures", []):
        for fixture in group["fixtures"]:
            if fixture["status"] not in {"Scheduled", "Missing Result"} and not (
                include_completed and fixture["status"] == "Completed"
            ):
                continue
            date = fixture.get("date") or group.get("date")
            if date:
                dates.add(datetime.strptime(date, "%d %b %y").date().isoformat())
    for event in meta.get("calendar_events", []):
        if "final" in event["label"].casefold() and event.get("date"):
            dates.add(datetime.strptime(event["date"], "%d %b %y").date().isoformat())
    if dates:
        return [meta["section_code"], meta["competition_code"], meta["season_id"], sorted(dates)]
    return None


def write_manifest(catalog, section_payloads, path=Path("data/brta/watch/trols.json")):
    sections = [section for meta in catalog if
                (section := watch_section(meta, section_payloads[meta["section_code"]]))]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(sections, separators=(",", ":")) + "\n", encoding="utf-8")
