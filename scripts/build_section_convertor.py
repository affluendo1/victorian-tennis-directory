"""Build the diagnostics section converter from published scorecards.

Run from the repository root with the pinned requirements installed.
Ordinary-game models are fitted separately by grade-season and discipline.
Near-in-time player appearances align the grade-season models.
"""

import argparse
import datetime as dt
import functools
import gzip
import itertools as it
import json
import math
import pathlib
import re
import sys
import unicodedata
from collections import Counter, defaultdict
import numpy as np
from scipy.sparse import coo_matrix
from scipy.optimize import minimize
from scipy.special import expit
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import lsqr

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from player_identity import played_date
from scraper.score_formats import junior_decider_code, parse_score


def read(root, path):
    file = root / path
    if file.is_file():
        return json.loads(file.read_bytes())
    packed = file.with_suffix(file.suffix + ".gz")
    return json.loads(gzip.decompress(packed.read_bytes()))


def norm(x):
    x = unicodedata.normalize("NFKD", x.casefold()).replace("’", "'").replace("'", "")
    return " ".join(
        re.findall(
            r"[^\W_]+",
            "".join(c for c in x if not unicodedata.combining(c)),
            re.UNICODE,
        )
    )


def person(x):
    x = re.sub(r"\s*\((?:emg|emergency|fill.in|e)\)\s*$", "", x, flags=re.I)
    y = norm(x)
    if (
        len(y.split()) < 2
        or min(map(len, y.split())) < 2
        or re.search(
            r"\b(?:unknown|walkover|forfeit|no player|not played|team player)\b", y
        )
        or any(c.isdigit() for c in y)
    ):
        return None
    return y


def mid(d):
    return sorted(d)[len(d) // 2]


ALIASES = {
    "beaumaris community centre": "beaumaris cc",
    "caulfield rec": "caulfield recreation",
    "kings park tennis club": "kings park",
}


def clubs(root, prefix):
    data = read(root, prefix / "current/club-foundation.json")
    names = {
        c["id"]: ALIASES.get(norm(c["name"]), norm(c["name"])) for c in data["clubs"]
    }
    legacy = {
        norm(c["legacy_id"]): names[c["id"]]
        for c in data["clubs"]
        if c.get("legacy_id")
    }
    exact = {
        (x["season_id"], x["section_code"], norm(x["name"])): names.get(x["club_id"])
        for x in data["teams"]
    }
    m = {x: x for x in names.values()}
    m.update(ALIASES)
    m.update(legacy)
    for k, v in data["aliases"].items():
        if v.get("club_id") in names:
            m[norm(k)] = names[v["club_id"]]
        if norm(v.get("club_id", "")) in legacy:
            m[norm(k)] = legacy[norm(v["club_id"])]
    sets = defaultdict(set)
    for row in read(root, prefix / "archive/clubs.json")["competitions"].values():
        for c in row["clubs"]:
            k = norm(c["name"])
            for t in c.get("teams", []):
                sets[norm(t)].add(m.get(k, k))
    for k, v in sets.items():
        if len(v) == 1 and k not in m:
            m[k] = next(iter(v))
    prefixes = sorted(set(names.values()), key=len, reverse=True)

    def get(season, section, team):
        k = norm(team)
        direct = exact.get((season, section, k)) or m.get(k)
        if direct:
            return direct
        for base in prefixes:
            if k.startswith(base + " "):
                return base
        return None

    return get


def grade(assoc, code, s):
    # Scope each grade to its competition. Parallel flights retain distinct labels.
    s = s.lower().replace("section", "sect")
    if assoc == "wdta":
        if "president" in s:
            return "President's Cup"
        if "challenge" in s:
            return "Challenge Cup"
        s = s.replace("singles/doubles", "s/d")
        nums = re.search(r"(\d+[ab]?)\s*$", s)
        flight = " " + nums[1].upper() if nums else ""
        if "green" in s:
            return "Green Ball" + flight
        if code in ("AA", "UA", "AP", "TN", "MN"):
            category = "Boys " if "boys" in s else "Girls " if "girls" in s else ""
            level = re.search(r"\b([abcd])\b( reserve| special)?(?=\s*\d*\s*$)", s)
            if level:
                family = (
                    "Triples"
                    if "triple" in s
                    else (
                        "Doubles"
                        if "open doubles" in s
                        else (
                            "Rubbers" if code == "AP" and "open rubbers" in s else "S/D"
                        )
                    )
                )
                return (
                    category
                    + family
                    + " "
                    + level[1].upper()
                    + (level[2].title() if level[2] else "")
                    + flight
                )
            if category:
                return category + ("Triples" if "triple" in s else "S/D") + flight
        if code in ("WA", "HA") and nums:
            return "Section" + flight
    else:
        if code in ("UA", "AA"):
            n = re.search(r"(?<!\d)(\d+)(?!\d)", s)
            if n:
                i = int(n[1])
                if "green" in s:
                    return "Green Ball " + str(i)
                if "rubber" in s:
                    return "Rubbers " + str(i)
                if "girls" in s:
                    return "Girls " + str(i)
                if "sets" in s:
                    return "Sets " + str(i)
                # Older BRTA used a single numbering ladder. Keep its original names.
                return "Section " + str(i)
        if code in ("WA", "HA", "TA", "TN"):
            n = re.search(r"(\d+)\s*$", s)
            if n:
                return "Section " + n[1]
        if code == "AP":
            return re.sub(r"\s+(?:nw|se)$", "", s).title()
    return s.title()


@functools.cache
def ordinary_games(score, outcome_code):
    sets = [
        item for item in parse_score(score, outcome_code=outcome_code) if not item["mt"]
    ]
    return sum(item["h"] for item in sets), sum(item["a"] for item in sets)


def fit(matches, doubles):
    players = sorted({p for h, a, g1, g2, _ in matches for p in h + a})
    if len(players) < 7:
        return {}
    ind = {p: i for i, p in enumerate(players)}
    ij = []
    ik = []
    val = []
    g = []
    n = []
    for i, (h, a, g1, g2, _) in enumerate(matches):
        for side, v in [(h, 1 / len(h)), (a, -1 / len(a))]:
            for p in side:
                ij.append(i)
                ik.append(ind[p])
                val.append(v)
        w = min(1, 12 / (g1 + g2))
        g.append(g1 * w)
        n.append((g1 + g2) * w)
    X = coo_matrix((val, (ij, ik)), shape=(len(matches), len(players))).tocsr()
    g = np.array(g)
    n = np.array(n)
    lam = 4.0 if doubles else 3.0

    def obj(b):
        x = X @ b
        return (
            (n * np.logaddexp(0, x) - g * x).sum() + lam * (b * b).sum() / 2,
            X.T @ (n * expit(x) - g) + lam * b,
        )

    beta = minimize(
        obj,
        np.zeros(len(players)),
        jac=True,
        method="L-BFGS-B",
        options={"maxiter": 60},
    ).x
    count = Counter(p for h, a, *_ in matches for p in h + a)
    valid = [beta[i] for p, i in ind.items() if count[p] >= 3]
    center = np.median(valid) if valid else np.median(beta)
    return {p: float(beta[i] - center) for p, i in ind.items()}


def classify_label_games(label, meta):
    return bool(meta.get("green_ball")) or "green" in label.lower()


def collect(root, as_of):
    records = {k: defaultdict(list) for k in ("S", "D")}
    current = {}
    counts = Counter()
    min_date = dt.date(as_of.year - 1, 1, 1)
    registry = read(root, "data/associations.json")["associations"]
    for source in registry:
        if source["status"] != "published":
            continue
        assoc = source["id"]
        prefix = (
            pathlib.Path("data")
            if source.get("bundled")
            else pathlib.Path(source["catalog"]).parent
        )
        club = clubs(root, prefix)
        catalog = read(root, prefix / "archive/catalog.json")["seasons"]
        for z in catalog:
            sl = z["season_label"]
            if not (
                z.get("is_current")
                or re.search(
                    r"\b(?:"
                    + "|".join(
                        [str(y) for y in range(as_of.year - 2, as_of.year + 1)]
                        + [str(as_of.year - n)[-2:] + "/" for n in (0, 1, 2)]
                    )
                    + ")",
                    sl,
                )
            ):
                continue
            for row in z["sections"]:
                path = pathlib.Path(row["data_path"])
                payload = read(root, path)
                code = z["competition_code"]
                lab = row["section_label"]
                m = payload["meta"]
                sc = (
                    m.get("source_section_code")
                    or m.get("section_code")
                    or row["section_code"]
                )
                si = m.get("season_id") or z["season_id"]
                label = grade(assoc, code, lab)
                group = (assoc, code, label)
                g_id = (assoc, code, si, sc)
                green = classify_label_games(lab, m)
                if z.get("is_current"):
                    # Use the current catalogue identity rather than the archive's display label.
                    current[(assoc, code, row["section_code"])] = (
                        g_id,
                        row["section_label"],
                        green,
                    )
                decider = junior_decider_code(m) if assoc == "brta" else False
                rs = {"S": [], "D": []}
                by = {"S": defaultdict(list), "D": defaultdict(list)}
                seen = set()
                for rd in payload.get("results", []):
                    for match in rd.get("fixtures", []):
                        if match.get("status") in (
                            "Forfeit",
                            "Double Forfeit",
                            "No Contest",
                            "Bye",
                        ):
                            continue
                        date = played_date(match.get("date") or rd.get("date"))
                        if not date or not min_date <= date <= as_of:
                            continue
                        hc = club(si, sc, match.get("home", ""))
                        ac = club(si, sc, match.get("away", ""))
                        for rubber in match.get("rubbers", []):
                            typ = rubber.get("type", "")
                            if (
                                typ not in ("Singles", "Doubles")
                                or rubber.get("valid_for_rating") is False
                                or rubber.get("status", "Completed")
                                not in ("Completed", "Played", "")
                            ):
                                continue
                            if rubber.get("homeEmergency") or rubber.get(
                                "awayEmergency"
                            ):
                                # Keep emergency matches in local opponent fit, but flag them separately.
                                emergency = True
                            else:
                                emergency = False
                            h = tuple(
                                person(x)
                                for x in re.split(r"\s*/\s*", rubber.get("home", ""))
                            )
                            a = tuple(
                                person(x)
                                for x in re.split(r"\s*/\s*", rubber.get("away", ""))
                            )
                            if (
                                None in h + a
                                or len(set(h + a)) != len(h + a)
                                or len(h) != len(a)
                                or len(h) != (1 if typ == "Singles" else 2)
                            ):
                                continue
                            score = ordinary_games(
                                rubber.get("score", ""), decider and typ == "Singles"
                            )
                            if not sum(score):
                                continue
                            rub = (typ, date, h, a, score)
                            if rub in seen:
                                continue
                            seen.add(rub)
                            j = typ[0]
                            rs[j].append((h, a, *score, date))
                            for side, name in ((h, hc), (a, ac)):
                                if name and not emergency:
                                    for player in side:
                                        by[j][player].append((date, name))
                for j in ("S", "D"):
                    if len(rs[j]) < 12:
                        continue
                    b = fit(rs[j], j == "D")
                    if not b:
                        continue
                    counts[assoc, j] += len(rs[j])
                    for player, history in by[j].items():
                        team_counts = Counter(name for _, name in history)
                        club_name, matches = team_counts.most_common(1)[0]
                        if matches * 2 <= len(history):
                            continue
                        dates = frozenset(
                            date for date, name in history if name == club_name
                        )
                        records[j][player].append(
                            dict(
                                group=group + (green,),
                                section=g_id,
                                club=club_name,
                                matches=matches,
                                form=b[player],
                                median_date=mid(dates),
                                dates=dates,
                            )
                        )
    print(
        "Played rubbers used by association and discipline:", dict(counts), flush=True
    )
    return records, current


def overlapping_slot(left, right):
    return left["group"][1] == right["group"][1] and bool(
        left["dates"] & right["dates"]
    )


def links(records, as_of, *, minimum=3, exact_club=False, recent=False):
    """Give current, repeated, same-club results the strongest weight."""
    rows = []
    for name, records_for_name in records.items():
        usable = [
            row
            for row in records_for_name
            if row["matches"] >= minimum
            and (not recent or row["median_date"].year == as_of.year)
        ]
        ambiguous = any(
            a["club"] != b["club"]
            and a["group"][0] == b["group"][0]
            and overlapping_slot(a, b)
            for a, b in it.combinations(usable, 2)
        )
        by_grades = {}
        for left, right in it.combinations(
            sorted(usable, key=lambda row: row["section"]), 2
        ):
            if (
                left["section"] == right["section"]
                or left["group"][-1] != right["group"][-1]
            ):
                continue
            gap = abs((left["median_date"] - right["median_date"]).days)
            if gap > (110 if recent else 140):
                continue
            same_club = left["club"] == right["club"]
            if overlapping_slot(left, right) or (
                not same_club and (exact_club or ambiguous)
            ):
                continue
            weight = (1 if same_club else 0.55) * min(
                1, min(left["matches"], right["matches"]) / 6
            )
            weight *= math.exp(-gap / 145)
            if min(left["median_date"].year, right["median_date"].year) < as_of.year:
                weight *= 0.72
            pair = left["section"], right["section"]
            if pair not in by_grades or weight > by_grades[pair][0]:
                by_grades[pair] = weight, left, right
        repeated = max(1, math.sqrt(len(by_grades) / 3))
        rows.extend(
            (name, weight / repeated, left, right)
            for weight, left, right in by_grades.values()
        )
    return rows


def fit_levels(edges, current_groups):
    """Align opponent-adjusted performance, partially pooling repeated grade labels."""
    sections = {}
    for _, _, a, b in edges:
        for row in (a, b):
            sections[row["section"]] = row["group"]
    if not sections:
        return {}
    keys = sorted(sections)
    families = sorted(set(sections.values()))
    identifiers = {key: i for i, key in enumerate(keys + families)}
    a = [identifiers[left["section"]] for _, _, left, _ in edges]
    b = [identifiers[right["section"]] for _, _, _, right in edges]
    # Pool a specific grade-season toward other seasons with the same published grade name.
    a.extend(identifiers[key] for key in keys)
    b.extend(identifiers[sections[key]] for key in keys)
    total = len(identifiers)
    graph = coo_matrix((np.ones(len(a)), (a, b)), shape=(total, total)).tocsr()
    _, components = connected_components(graph, directed=False)
    n = len(a)
    matrix = coo_matrix(
        (np.r_[-np.ones(n), np.ones(n)], (np.tile(np.arange(n), 2), np.r_[a, b])),
        shape=(n, total),
    ).tocsr()
    response = np.r_[
        [x["form"] - y["form"] for _, _, x, y in edges], np.zeros(len(keys))
    ]
    weights = np.r_[[w for _, w, _, _ in edges], np.full(len(keys), 2.5)]
    for _ in range(6):
        root_weights = np.sqrt(weights)
        scores = lsqr(
            matrix.multiply(root_weights[:, None]),
            response * root_weights,
            atol=1e-7,
            btol=1e-7,
        )[0]
        residual = np.abs(matrix @ scores - response)
        weights[: len(edges)] = [
            w * min(1, 0.42 / max(error, 1e-5))
            for error, (_, w, _, _) in zip(residual, edges)
        ]
    values = {}
    for section, family in current_groups.items():
        index = identifiers.get(section, identifiers.get(family))
        if index is not None:
            values[section] = float(scores[index]), int(components[index])
    return values


def competition_links(edges):
    """Require multiple players on a path between competitions."""
    players = defaultdict(set)
    clubs_seen = defaultdict(set)
    for name, _, a, b in edges:
        pair = tuple(sorted((":".join(a["group"][:2]), ":".join(b["group"][:2]))))
        if pair[0] == pair[1]:
            continue
        players[pair].add(name)
        clubs_seen[pair].update((a["club"], b["club"]))
    adjacency = defaultdict(set)
    for (a, b), names in players.items():
        if len(names) >= 3 and (len(clubs_seen[a, b]) >= 2 or len(names) >= 5):
            adjacency[a].add(b)
            adjacency[b].add(a)
    output = {}
    for origin, neighbors in adjacency.items():
        # Limit indirect estimates to one intervening competition.
        nearby = neighbors | {
            target for node in neighbors for target in adjacency[node]
        }
        for target in nearby - {origin}:
            ordered = tuple(sorted((origin, target)))
            output["|".join(ordered)] = (
                len(players[ordered]) if target in neighbors else 0
            )
    return dict(sorted(output.items()))


def build(root, as_of):
    records, current = collect(root, as_of)
    profile = {"version": 1, "asOf": as_of.isoformat(), "sections": {}, "links": {}}
    current_groups = {}
    for key, (section, label, green) in current.items():
        profile["sections"][":".join(key)] = {"season": section[2], "label": label}
        current_groups[section] = key[:2] + (grade(*key[:2], label), green)
    for kind, discipline in (("S", "singles"), ("D", "doubles")):
        edges = links(records[kind], as_of)
        levels = fit_levels(edges, current_groups)
        checks = [
            fit_levels(links(records[kind], as_of, **kwargs), current_groups)
            for kwargs in ({"exact_club": True}, {"minimum": 4}, {"recent": True})
        ]
        counts = defaultdict(set)
        for name, _, a, b in edges:
            for row in (a, b):
                counts[row["section"]].add(name)
        profile["links"][discipline] = competition_links(edges)
        for key, (section, _, _) in current.items():
            if section not in levels:
                continue
            level, component = levels[section]
            level_comparisons = []
            for variant in checks:
                if section not in variant:
                    continue
                variant_level, variant_component = variant[section]
                # Align each sensitivity run to its common current grades in this component.
                shifts = [
                    score - variant[other][0]
                    for other, (score, c) in levels.items()
                    if c == component
                    and other in variant
                    and variant[other][1] == variant_component
                ]
                if shifts:
                    level_comparisons.append(
                        abs(level - variant_level - float(np.median(shifts)))
                    )
            support = len(counts[section])
            floor = 0.17 if support >= 8 else (0.25 if support >= 3 else 0.34)
            margin = max(
                floor,
                float(np.median(level_comparisons)) if level_comparisons else 0.40,
            )
            profile["sections"][":".join(key)][discipline] = {
                "level": round(level, 3),
                "margin": round(margin, 3),
                "component": component,
            }
        print(
            discipline,
            len(levels),
            "calibrated current grades,",
            len(profile["links"][discipline]),
            "supported competition comparisons",
            flush=True,
        )
    return profile


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=pathlib.Path, default=pathlib.Path("."))
    parser.add_argument("--as-of", type=dt.date.fromisoformat, required=True)
    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("data/calibration/section-convertor.json"),
    )
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(
            build(args.root, args.as_of), ensure_ascii=False, separators=(",", ":")
        )
        + "\n",
        encoding="utf-8",
    )
