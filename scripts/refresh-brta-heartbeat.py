"""Write the BRTA full-refresh heartbeat and preserve the last positive check."""

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

sync = json.loads(Path("data/brta/current/sync_status.json").read_text())
previous_path = Path("data/brta/current/last_check.json")
try:
    previous = json.loads(previous_path.read_text()) if previous_path.exists() else {}
except (OSError, ValueError):
    previous = {}
sections_path = "data/brta/current/sections"
changed = subprocess.check_output(
    ["git", "ls-files", "--modified", "--others", "--exclude-standard", "--", sections_path], text=True
).splitlines()
changed_sections = sorted({Path(item).relative_to(sections_path).parts[0] for item in changed})
discovered = bool(changed_sections)
positive = previous.get("last_positive")
if discovered:
    positive = {
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
        "changed_sections": changed_sections,
        "previous_completed_fixtures": previous.get("completed_fixtures"),
        "completed_fixtures": sync["completed_fixtures"],
    }
heartbeat = {
    "changed_sections": changed_sections if discovered else [],
    "last_positive": positive,
    "checked_at_utc": datetime.now(timezone.utc).isoformat(),
    "new_results": discovered,
    "sections": sync["sections"],
    "fixtures": sync["fixtures"],
    "completed_fixtures": sync["completed_fixtures"],
    "singles_rubbers": sync["singles_rubbers"],
    "doubles_rubbers": sync["doubles_rubbers"],
    "validation": sync["validation"],
}
Path("data/brta/current/last_check.json").write_text(json.dumps(heartbeat, indent=2) + "\n")
