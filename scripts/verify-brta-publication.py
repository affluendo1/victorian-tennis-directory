"""Confirm Pages is serving this job's BRTA catalogue and heartbeat."""

import argparse
from pathlib import Path
from urllib.parse import urljoin

import requests


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site")
    site = parser.parse_args().site
    paths = (
        "data/brta/current/last_check.json",
        "data/brta/watch/trols.json",
        "data/brta/archive/catalog.json",
    )
    for path in paths:
        response = requests.get(urljoin(site, path), timeout=20)
        response.raise_for_status()
        if response.content != Path(path).read_bytes():
            raise SystemExit(f"Pages BRTA file differs from the validated refresh: {path}")
    print("Verified the BRTA heartbeat, current watch list and historical catalogue in Pages.")


if __name__ == "__main__":
    main()
