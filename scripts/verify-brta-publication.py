"""Confirm Pages is serving this job's BRTA catalogue and heartbeat."""

import argparse
import hashlib
import time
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
    deadline = time.monotonic() + 180
    with requests.Session() as session:
        for path in paths:
            expected = Path(path).read_bytes()
            revision = hashlib.sha256(expected).hexdigest()[:16]
            while True:
                try:
                    response = session.get(urljoin(site, path), params={"v": revision}, timeout=20)
                    response.raise_for_status()
                    if response.content != expected:
                        raise ValueError("different bytes from the validated refresh")
                    break
                except (ValueError, requests.RequestException) as error:
                    if time.monotonic() >= deadline:
                        raise SystemExit(f"Pages BRTA verification failed for {path}: {error}") from error
                    time.sleep(5)
    print("Verified the BRTA heartbeat, current watch list and historical catalogue in Pages.")


if __name__ == "__main__":
    main()
