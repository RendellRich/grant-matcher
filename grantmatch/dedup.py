"""One dedup pass at export (grantmatch/export_web.py), and the cluster key every exported record carries.

Every record gets "cluster", a short stable key for "the same grant, wherever it is listed". The meter (M4, free_opens),
change alerts and the weekly digest key on it, so it is deterministic and never depends on the order of the files.

  ein:<EIN>        a funder (foundations, community and public foundations, company programs): its EIN.
  fed:<digest>     a Grants.gov notice: the digest of agency code, ALN (Assistance Listing Number) list and cleaned title.
                   A forecast and its posting have different Grants.gov ids but the same digest, so they are one cluster.
                   Several postings with one digest are separate competitions (service areas, rounds): each gets
                   "fed:<digest>.<opportunity number>" instead, and a forecast beside them is not merged into any.
  lnk:<digest>     everything else: the digest of the cleaned link, cleaned title and cleaned agency. The agency is a guard,
                   not a match: two funders that share a page and a title ("Community Impact Grants") stay apart.
  rec:<id>         a record with no link: its own id.

A cluster with several records keeps one (the posting, else the fullest) and names the others on it as "_also":
[{"s": "Grants.gov forecast", "k": "fed:356975"}]. "s" is a fixed label, never a name from the data; "k" is the removed
record's key in changes.json. Nothing here reads or writes free text from a record, so the scrub in privacy.py has nothing
to add; tests/test_dedup.py checks that with planted contacts.

A key can change when a cluster's membership does: a lone forecast is "fed:<digest>", and stays so when its posting joins it,
but if a second posting with the same digest appears, each posting becomes "fed:<digest>.<number>". The meter's two-month
cap bounds what that can cost.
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


def fallback(rec: dict) -> str:
    """A key for a record no pass has seen (a direct write): the same one the pass would give a record with no twin."""
    if "ein" in rec:
        return f"ein:{str(rec['ein']).strip()}"
    return federal_base(rec) if "agency_code" in rec else link_key(rec)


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


def federal(records: list[dict]) -> list[tuple[str, dict, dict]]:
    """Gives every Grants.gov record its cluster key, and merges each forecast into the one posting that shares its
    digest. Returns (rule, removed record, kept record) for each merge; the caller drops the removed ones."""
    groups: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        groups[federal_base(r)].append(r)
    merged = []
    for base, group in sorted(groups.items()):
        posted = [r for r in group if r.get("status") == "posted"]
        forecast = [r for r in group if r.get("status") == "forecasted"]
        if len(posted) == 1 and forecast:
            for r in group:
                r["cluster"] = base
            for r in sorted(forecast, key=lambda r: str(r["id"])):
                note(posted[0], r, "Grants.gov forecast", f"fed:{r['id']}")
                merged.append(("fed", r, posted[0]))
        else:
            for r in group:
                r["cluster"] = base if len(group) == 1 else f"{base}.{re.sub(r'[^a-z0-9._-]+', '-', str(r.get('number') or r['id']).lower())}"
    return merged


def funders(records: list[dict]) -> list[tuple[str, dict, dict]]:
    """Cluster key "ein:<EIN>" for every funder; of several records for one EIN (a private and a community file, a
    national program beside a state's own) the last is kept, as the vectors already do."""
    by_ein: dict[str, list[dict]] = defaultdict(list)
    for r in records:
        by_ein[str(r.get("ein")).strip()].append(r)
    merged = []
    for ein, group in by_ein.items():
        for r in group:
            r["cluster"] = f"ein:{ein}"
        for r in group[:-1]:
            note(group[-1], r, f"{r.get('kind') or 'Foundation'} list", f"fdn:{ein}")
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
