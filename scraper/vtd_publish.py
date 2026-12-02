"""Validate and install a reviewed, normalized association statistics bundle."""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import tempfile

from .trols_sources import REGISTRY

COLUMNS = ("competition_code", "season_id", "section_code")
SECTION_LABELS = ("competition_label", "season_label", "section_label")
SECTION_ARRAYS = ("results", "upcomingFixtures", "standings", "singles", "doubles", "doublesIndividuals")


def read_object(path: Path) -> dict:
    packed = path.with_suffix(path.suffix + ".gz")
    source = gzip.open(packed, "rt", encoding="utf-8") if not path.is_file() and packed.is_file() else path.open(encoding="utf-8")
    with source as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise ValueError(f"{path.name} must be a JSON object")
    return value


def write_object(path: Path, value: dict) -> None:
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def section_path(row: dict, bundle: Path) -> Path:
    name = row.get("data_path")
    if not isinstance(name, str) or not name or not name.endswith(".json"):
        raise ValueError("Every section needs a JSON data_path")
    relative = Path(name)
    if relative.is_absolute() or ".." in relative.parts or any(c in name for c in "\\?#%"):
        raise ValueError(f"Invalid section path: {name}")
    target = bundle / relative
    if not target.resolve().is_relative_to(bundle):
        raise ValueError(f"Section path leaves the bundle: {name}")
    return target


def validate_section(row: dict, bundle: Path, association: str, *, archived: bool) -> None:
    if any(not isinstance(row.get(key), str) or not row[key].strip() for key in (*COLUMNS, *SECTION_LABELS)):
        raise ValueError("Incomplete section identity or labels")
    path = section_path(row, bundle)
    payload = read_object(path)
    meta = payload.get("meta", {})
    identity = {"association": association, **{key: row[key] for key in COLUMNS}}
    if not isinstance(meta, dict) or any(meta.get(key) != value for key, value in identity.items()):
        raise ValueError(f"{path.name} belongs to a different association, competition, season or section")
    rules = meta.get("competition_rules")
    if bool(meta.get("is_archive")) != archived or meta.get("is_custom") or not isinstance(rules, dict) or not rules:
        raise ValueError(f"{path.name} needs explicit competition rules and the correct archive status")
    if any(not isinstance(payload.get(key), list) for key in SECTION_ARRAYS):
        raise ValueError(f"{path.name} must contain normalized fixtures, standings and rating arrays")


def load_reviewed_bundle(bundle: Path, association: str) -> dict[str, dict]:
    catalog = read_object(bundle / "catalog.json")
    if catalog.get("association") != association:
        raise ValueError("The catalogue belongs to a different association")
    rows = catalog.get("catalog")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Provide a normalized current catalogue with at least one section")
    codes = set()
    for row in rows:
        validate_section(row, bundle, association, archived=False)
        code = row["section_code"]
        if code in codes:
            raise ValueError(f"Duplicate current section code: {code}")
        codes.add(code)
    if catalog.get("defaultSectionCode") not in codes:
        raise ValueError("The default section must be in the current catalogue")

    archive = read_object(bundle / "archive" / "catalog.json")
    if not isinstance(archive.get("seasons"), list):
        raise ValueError("The archive catalogue must contain a seasons array")
    season_ids = set()
    for season in archive["seasons"]:
        key = season.get("id")
        if not key or key in season_ids or season.get("is_current"):
            raise ValueError("Archived seasons need unique IDs and historical status")
        season_ids.add(key)
        for row in season["sections"]:
            validate_section(row, bundle, association, archived=True)
            if any(row[field] != season.get(field) for field in ("competition_code", "season_id")):
                raise ValueError(f"Archive section belongs to another season: {row['section_code']}")

    indexes = {"catalog.json": catalog, "archive/catalog.json": archive}
    search_indexes = {}
    players = read_object(bundle / "archive" / "player-search.json")
    if players.get("version") != 1 or any(not isinstance(players.get(key), list) for key in ("entries", "players", "sections")):
        raise ValueError("The player search index has an unsupported schema")
    foundation = read_object(bundle / "current" / "club-foundation.json")
    if foundation.get("association") != association or any(
        not isinstance(foundation.get(key), list) for key in ("clubs", "venues", "teams")
    ):
        raise ValueError("The club foundation has an unsupported schema or association")
    search_indexes["archive/player-search.json"] = players
    transfers = bundle / "archive" / "player-links.json"
    if transfers.is_file():
        index = read_object(transfers)
        if not all(isinstance(index.get(key), dict) for key in ("ids", "singletons")):
            raise ValueError("Invalid player-links.json schema")
        search_indexes["archive/player-links.json"] = index
    for filename in ("pair-search.json", "singles-search.json", "rating-search.json"):
        relative = "archive/" + filename
        if (bundle / relative).is_file():
            index = read_object(bundle / relative)
            if index.get("version") != 1 or not isinstance(index.get("sections"), list):
                raise ValueError(f"Invalid {filename} schema")
            search_indexes[relative] = index

    section_files = {
        (bundle / row["data_path"]).resolve()
        for row in [*rows, *(row for season in archive["seasons"] for row in season["sections"])]
    }
    for index in search_indexes.values():
        for row in index.get("sections", []):
            if section_path({"data_path": row.get("dataPath")}, bundle).resolve() not in section_files:
                raise ValueError("A search index points to a section outside the catalogues")
    clubs = read_object(bundle / "archive" / "clubs.json")
    if not isinstance(clubs.get("competitions"), dict):
        raise ValueError("The archive club index must list competitions")
    for competition in clubs["competitions"].values():
        read_object(section_path({"data_path": competition.get("path")}, bundle))
    return {**indexes, **search_indexes, "archive/clubs.json": clubs}


def archived_identities(catalogue: dict) -> set[tuple[str, str, str]]:
    return {
        tuple(row[key] for key in COLUMNS)
        for season in catalogue["seasons"] if not season.get("is_current")
        for row in season["sections"]
    }


def publish(
    association: str, bundle: Path, registry: Path = REGISTRY, *,
    check: bool = False, require_history: bool = False,
) -> str:
    bundle = bundle.resolve()
    registry = registry.resolve()
    directory = read_object(registry)
    profile = next((row for row in directory["associations"] if row["id"] == association), None)
    if not profile or profile.get("bundled") or profile.get("status") not in {"staging", "published"}:
        raise ValueError("Choose a configured association with an independent statistics bundle")
    destination = registry.parent / "published" / association
    if bundle.is_relative_to(destination) or destination.is_relative_to(bundle):
        raise ValueError("Keep the reviewed input outside the publication directory")
    files = sorted(bundle.rglob("*"))
    if any(path.is_symlink() or (not path.is_dir() and not path.is_file()) for path in files):
        raise ValueError("A reviewed bundle must contain regular files and directories")
    indexes = load_reviewed_bundle(bundle, association)
    if profile["status"] == "published":
        # A current-only capture must never replace the association's published history.
        archive_base = profile.get("archive_base")
        if not archive_base:
            raise ValueError("Published association has no archive path")
        previous = section_path({"data_path": archive_base + "catalog.json"}, registry.parent.parent)
        missing = archived_identities(read_object(previous)) - archived_identities(indexes["archive/catalog.json"])
        if missing:
            example = "/".join(min(missing))
            raise ValueError(f"Publication would remove {len(missing)} archived sections, including {example}")
    if require_history and not any(
        round_record.get("fixtures")
        for season in indexes["archive/catalog.json"]["seasons"]
        for row in season["sections"]
        for round_record in read_object(section_path(row, bundle))["results"]
    ):
        raise ValueError("Release validation requires at least one past-season fixture")
    if check:
        return "Validated"

    digest = hashlib.sha256(b"vtd-publication-schema-1\0")
    for path in files:
        if path.is_file():
            digest.update(path.relative_to(bundle).as_posix().encode() + b"\0")
            with path.open("rb") as handle:
                digest.update(hashlib.file_digest(handle, "sha256").digest())
    target = destination / digest.hexdigest()[:20]
    base = target.relative_to(registry.parent.parent).as_posix() + "/"
    current_seasons: dict[tuple[str, str], dict] = {}
    competitions = set()
    for row in indexes["catalog.json"]["catalog"]:
        row["data_path"] = base + row["data_path"]
        code, season_id = row["competition_code"], row["season_id"]
        key = (code, season_id)
        if key not in current_seasons:
            current_seasons[key] = {
                "id": f"{code}:current" if code not in competitions else f"{code}:current:{season_id}",
                "is_current": True,
                **{field: row[field] for field in ("competition_code", "competition_label", "season_id", "season_label")},
                "sections": [],
            }
            competitions.add(code)
        current_seasons[key]["sections"].append(row)
    archive = indexes["archive/catalog.json"]
    for season in archive["seasons"]:
        for row in season["sections"]:
            row["data_path"] = base + row["data_path"]
    archive["seasons"] = [*current_seasons.values(), *archive["seasons"]]
    for index in indexes.values():
        for row in index.get("sections", []):
            row["dataPath"] = base + row["dataPath"]
    for competition in indexes["archive/clubs.json"]["competitions"].values():
        competition["path"] = base + competition["path"]

    destination.mkdir(parents=True, exist_ok=True)
    # The registry points at a complete snapshot. Interrupted writes leave the old snapshot usable.
    with tempfile.TemporaryDirectory(dir=destination) as tmp:
        output = Path(tmp) / "bundle"
        shutil.copytree(bundle, output)
        for relative, index in indexes.items():
            write_object(output / relative, index)
        if not target.exists():
            output.rename(target)
    profile.update(status="published", catalog=base + "catalog.json", archive_base=base + "archive/", current_base=base + "current/")
    with tempfile.TemporaryDirectory(dir=registry.parent) as tmp:
        updated = Path(tmp) / registry.name
        write_object(updated, directory)
        updated.replace(registry)
    return base


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--association", required=True)
    parser.add_argument("--bundle", type=Path, required=True)
    parser.add_argument("--check", action="store_true", help="Validate without writing published data")
    parser.add_argument("--require-history", action="store_true", help="Reject bundles without past-season fixture results")
    args = parser.parse_args()
    try:
        print(publish(args.association, args.bundle, check=args.check, require_history=args.require_history))
    except (OSError, ValueError, TypeError, KeyError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
