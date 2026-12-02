"""One dedup pass at export (grantmatch/export_web.py), and the cluster key every exported record carries.

Every record gets "cluster", a short stable key for "the same grant, wherever it is listed". The meter (M4, free_opens),
change alerts and the weekly digest key on it, so it is deterministic and never depends on the order of the files.

  ein:<EIN>        a funder (foundations, community and public foundations, company programs): its EIN, as nine digits.
  rec:<digest>     a funder with no nine-digit EIN: its name, city and state. Never merged, and no junk becomes part of a key.
  fed:<digest>     a Grants.gov notice: the digest of agency code, ALN (Assistance Listing Number) list and cleaned title.
                   A posting is always "fed:<digest>.<opportunity number>" ("-<id>" added if two notices in the digest share a
                   number), so its key never changes when a sibling notice appears: postings that share a digest are
                   separate competitions (service areas, rounds). A forecast has a different Grants.gov id from its posting but
                   the same digest; when it was opened on or before the one posting, it is merged into it and takes its key.
                   A forecast opened after the posting is a later notice and stays its own record. A forecast on its own is
                   "fed:<digest>" (or "fed:<digest>.<number>" beside other forecasts of the digest).
  lnk:<digest>     everything else: the digest of the cleaned link, cleaned title and cleaned agency. The agency is a guard,
                   not a match: two funders that share a page and a title ("Community Impact Grants") stay apart.
  rec:<id>         a program with no link: its own id.

A cluster with several records keeps one (the posting, else the fullest) and names the others on it as "_also":
[{"s": "Grants.gov forecast", "k": "fed:356975"}]. "s" is a fixed label, never a name from the data; "k" is the removed
record's key in changes.json. Nothing here reads or writes free text from a record, so the scrub in privacy.py has nothing
to add; tests/test_dedup.py checks that with planted contacts.

The keys that can change are a forecast's, in two cases: a forecast on its own is "fed:<digest>", and it becomes the
posting's "fed:<digest>.<number>" when its posting arrives and it is merged, or "fed:<digest>.<number>" of its own when another
forecast of the digest appears. A posting's key never changes. The meter's two-month cap bounds what that can cost.
"""
from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from urllib.parse import parse_qsl, urlencode, urlsplit


def digest(*parts: str) -> str:
    return hashlib.blake2b("\x1f".join(parts).encode("utf-8"), digest_size=6).hexdigest()


def clean_title(text) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(text or "").lower().replace("&", " and ")).strip()


def clean_link(url) -> str:
    """Host without www, path without a trailing slash, query kept in order of name (an id in it tells records apart),
    no scheme or fragment."""
    s = urlsplit(str(url or "").strip().lower())
    query = urlencode(sorted(parse_qsl(s.query)))
    return f"{s.netloc.removeprefix('www.')}{s.path.rstrip('/')}" + (f"?{query}" if query else "")


def federal_base(rec: dict) -> str:
    return "fed:" + digest(str(rec.get("agency_code") or "").lower(), ",".join(sorted(rec.get("aln") or [])),
                           clean_title(rec.get("title")))


def ein_of(rec: dict) -> str | None:
    """The record's EIN as nine digits ("12-3456789" is "123456789"), or None. Nothing else is ever made into a key."""
    digits = re.sub(r"\D", "", str(rec.get("ein") or ""))
    return digits if len(digits) == 9 and re.fullmatch(r"[0-9\- ]+", str(rec.get("ein"))) else None


def funder_key(rec: dict) -> str:
    """"ein:<EIN>", or for a funder with no usable EIN "rec:<digest of its name, city and state>": a record of its own, never merged."""
    ein = ein_of(rec)
    return f"ein:{ein}" if ein else "rec:" + digest(str(rec.get("name") or ""), str(rec.get("city") or ""), str(rec.get("state") or ""))


def fallback(rec: dict) -> str:
    """A key for a record no pass has seen (a direct write): the same one the pass would give a record with no twin."""
    if "ein" in rec:
        return funder_key(rec)
    if "agency_code" in rec:  # a posting alone in its digest: the key the pass gives it
        return f"{federal_base(rec)}.{number_slug(rec)}" if rec.get("status") == "posted" else federal_base(rec)
    return link_key(rec)


def link_key(rec: dict) -> str:
    link = clean_link(rec.get("url"))
    if not link:
        return f"rec:{rec.get('id')}"
    return "lnk:" + digest(link, clean_title(rec.get("title")), clean_title(rec.get("agency")))


def fullness(rec: dict) -> tuple:
    """Which of several records for one thing to keep: one with a closing date, then the longest description, then the
    lowest id, so the choice never depends on the order they came in."""
    text = rec.get("objectives") or rec.get("description") or rec.get("mission") or ""
    return (0 if rec.get("closes") or rec.get("close_date") else 1, -len(str(text)), str(rec.get("id") or rec.get("ein")))


def note(kept: dict, removed: dict, label: str, key: str) -> None:
    also = kept.setdefault("_also", [])
    item = {"s": label, "k": key}
    if item not in also:
        also.append(item)
        also.sort(key=lambda a: (a["s"], a["k"]))
    for a in removed.get("_also") or []:  # what the removed record already said
        if a not in also:
            also.append(a)
            also.sort(key=lambda x: (x["s"], x["k"]))


def is_day(value) -> bool:
    return isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) is not None


def number_slug(rec: dict) -> str:
    return re.sub(r"[^a-z0-9._-]+", "-", str(rec.get("number") or rec["id"]).lower())


def federal(records: list[dict]) -> list[tuple[str, dict, dict]]:
    """Gives every Grants.gov record its cluster key, and merges a forecast into the one posting that shares its digest when
    the forecast was opened on or before the posting. A forecast opened after a posting is a later notice (a reissue, a new
    round): it stays a record of its own. Returns (rule, removed record, kept record) for each merge; the caller drops the
    removed ones.

    Keys: a posting is always "fed:<digest>.<number>" ("-<id>" added when two notices in the digest share a number), so it
    never changes when a sibling notice appears. A forecast merged into a posting takes the posting's key. A forecast that
    stands alone is "fed:<digest>", or "fed:<digest>.<number>" beside other forecasts of the same digest."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        groups[federal_base(r)].append(r)
    merged = []
    for base, group in sorted(groups.items()):
        numbers = [number_slug(r) for r in group]

        def key(r: dict) -> str:
            n = number_slug(r)
            return f"{base}.{n}" + (f"-{r['id']}" if numbers.count(n) > 1 else "")

        posted = [r for r in group if r.get("status") == "posted"]
        forecast = [r for r in group if r.get("status") == "forecasted"]
        for r in posted:
            r["cluster"] = key(r)
        folded = []
        if len(posted) == 1:
            opened = posted[0].get("open_date")  # compared only as yyyy-mm-dd; any other form is not merged
            folded = [r for r in forecast if is_day(opened) and is_day(r.get("open_date")) and r["open_date"] <= opened]
        for r in sorted(folded, key=lambda r: str(r["id"])):
            r["cluster"] = posted[0]["cluster"]
            note(posted[0], r, "Grants.gov forecast", f"fed:{r['id']}")
            merged.append(("fed", r, posted[0]))
        alone = [r for r in forecast if all(r is not f for f in folded)]
        for r in alone:
            r["cluster"] = base if len(alone) == 1 else key(r)
    return merged


def funders(records: list[dict]) -> list[tuple[str, dict, dict]]:
    """Cluster key "ein:<EIN>" for every funder; of several records for one EIN (a private and a community file, a
    national program beside a state's own) the last is kept, as the vectors already do."""
    by_ein: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        r["cluster"] = funder_key(r)
        if ein_of(r):  # a funder with no usable EIN is its own cluster and is never merged
            by_ein[r["cluster"]].append(r)
    merged = []
    for key, group in by_ein.items():
        for r in group[:-1]:
            note(group[-1], r, f"{r.get('kind') or 'Foundation'} list", f"fdn:{key.removeprefix('ein:')}")
            merged.append(("ein", r, group[-1]))
    return merged


def programs(records: list[dict], label: str, prefix: str = "st") -> list[tuple[str, dict, dict]]:
    """Cluster key for every program of one list, and the merge of records with one link, title and agency (a state's
    own adapter and a hand-kept entry for the same call). `prefix` is how changes.json keys this file's records."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        r["cluster"] = link_key(r)
        groups[r["cluster"]].append(r)
    merged = []
    for _, group in sorted(groups.items()):
        group.sort(key=fullness)
        for r in group[1:]:
            note(group[0], r, label, f"{prefix}:{r['id']}")
            merged.append(("link", r, group[0]))
    return merged
