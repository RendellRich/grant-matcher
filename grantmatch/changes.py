"""Deadline and status changes between data refreshes, published as changes.json for Exceed the Odds.

ETO's CRM reads this file to spot when a grant it is already pursuing moves its deadline, closes, or reopens
(Phase 3, deadline watch). It holds public data only: what Grants.gov and the weekly funder website check
said, and when that changed. It knows nothing about ETO or anyone's profile.

Each run reads the data export_web just wrote, compares it with the changes.json the live site published last
time, and writes a new one:

  {"updated_at": "2026-11-17", "baseline": false,
   "records": {"fed:355824": {"d": "2027-03-01", "s": "posted"}, "fdn:591234567": {"d": null, "s": "open"}},
   "events": [{"k": "fed:355824", "kind": "moved", "from": "2027-02-15", "to": "2027-03-01", "at": "2026-11-17"}]}

Events kept for 60 days: moved, set and cleared (a deadline), posted (a federal forecast now takes
applications), closed and reopened (a funder's or county program's website), gone (a federal notice left
Grants.gov), and the dated diff's other kinds: added (a record that was not there), removed (a state or county program
that left the data; a federal one is "gone"), link_failed (its link is dead, or its funder's website answered 404 or 410, or was down at two checks on different days), invitation_only
(it now says it takes invited applicants only) and merged (the export dedup folded it into another record: "to" is that
record's key, grantmatch/dedup.py). County and city programs ("fl:local-...") carry the closing date entered by hand; state
programs ("st:<id>") carry theirs. A record that drops out of the data for a day and comes back makes no event.

Each run also writes "diffs", one line of counts per day for the last 60 days (added, removed, moved, link_failed,
invitation_only, and what the dedup removed that day), "dedup" (the last export's removals by rule, with their keys) and
"sources" (the HTTP statuses the refresh jobs already got). Counts, dates and record keys only: no names, no text.

Run after export_web:
  python -m grantmatch.changes web/public/data --previous https://grantmatcher.solutionsbyrich.com/data/changes.json --previous https://rendellrich.github.io/grant-matcher/data/changes.json
--previous can be given more than once (each address that publishes the site): the freshest copy that reads is used.
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
from datetime import date, timedelta
from pathlib import Path

import requests

from .dedup import ein_of

KEEP_DAYS = 60  # events older than this are dropped
GONE_DAYS = 2  # a federal notice missing this many days counts as gone; refreshes run twice a day
FORGET_DAYS = 10  # a funder website missing longer than this (the check is weekly) is dropped quietly
PARTIAL = 0.5  # a source with under half its previous records is treated as a failed fetch and carried over
WEBSITE = ("open", "deadline", "closed")
DIFF_KINDS = {"added": "added", "removed": "removed", "gone": "removed", "moved": "moved", "link_failed": "link_failed",
              "invitation_only": "invitation_only"}
DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def day(value) -> str | None:
    s = str(value or "")[:10]
    return s if DAY.match(s) else None


def read_gz(path: Path) -> dict:
    return json.loads(gzip.decompress(path.read_bytes()))


def invited(r: dict) -> bool:
    """A record that takes invited applicants only: a hand-kept program marked so, or a funder whose return or website
    says it gives to preselected groups only or takes no unsolicited requests."""
    from .rank_more import NO_UNSOLICITED
    return bool(r.get("by_invitation") is True or r.get("preselected_only")
                or NO_UNSOLICITED.search(str((r.get("_apply") or {}).get("restrictions") or "")))


def flags(value: dict, r: dict, checked: str = "") -> dict:
    """The change flags of a record, only when set: "l" its link (or its funder's website) isn't opening, "i" invitation only.
    A website that answered 404 or 410 is gone at once. One that gave no answer or a server error is only down once ("u", the
    date of that check): it is "l" when a later check, on another day, finds it down again, as the freshness check counts."""
    h = r.get("_site_http")
    if r.get("_link") == "dead" or h in (404, 410):
        value["l"] = 1
    elif h is not None:
        value["u"] = checked
    if invited(r):
        value["i"] = 1
    return value


def current(out: Path) -> dict[str, dict | None]:
    """What the exported data says now, by source: {"fed": {key: {"d", "s"}}, "fdn": {...}}.
    A source with no file this run is None, so its records are carried over instead of counted as missing."""
    checked = str((read_meta(out).get("http") or {}).get("websites", {}).get("checked_at") or date.today().isoformat())
    fed_file = out / "federal.json.gz"
    fed = None
    if fed_file.exists():
        fed = {f"fed:{r['id']}": {"d": day(r.get("close_date")), "s": str(r.get("status") or "")}
               for r in read_gz(fed_file).get("records", []) if r.get("id") is not None}
    fdn_files = sorted(out.glob("foundations-*.json.gz"))
    fdn = None
    if fdn_files:
        fdn = {}
        for f in fdn_files:
            for r in read_gz(f).get("records", []):
                c = r.get("_cycle")
                ok = isinstance(c, dict) and c.get("s") in WEBSITE
                if ein_of(r) and (ok or r.get("_site_http") is not None):
                    fdn[f"fdn:{ein_of(r)}"] = flags({"d": day(c.get("d")) if ok else None, "s": c["s"] if ok else ""}, r, checked)
    # County and city programs (grantmatch/local.py): the window's closing date entered by hand, else what
    # their page said at the weekly check. Florida's catalog has no dates, so it is left out.
    fl_file = out / "florida.json.gz"
    fl = None
    if fl_file.exists():
        fl = {}
        for r in read_gz(fl_file).get("records", []):
            if not str(r.get("id", "")).startswith("local-"):
                continue
            c = r.get("_cycle") if isinstance(r.get("_cycle"), dict) else {}
            s = c.get("s") if c.get("s") in WEBSITE else ""
            fl[f"fl:{r['id']}"] = flags({"d": day(r.get("closes")) or day(c.get("d")), "s": s}, r)
    # Every other state's programs (grantmatch/states.py): the call's closing date, and whether its link opens.
    st_files = [f for f in sorted(out.glob("programs-*.json.gz")) if not f.name.endswith(".slim.json.gz")]
    st = None
    if st_files:
        st = {f"st:{r['id']}": flags({"d": day(r.get("closes")), "s": ""}, r)
              for f in st_files for r in read_gz(f).get("records", []) if r.get("id") is not None}
    return {"fed": fed, "fdn": fdn, "fl": fl, "st": st}


def merged_into(out: Path) -> dict[str, str]:
    """The records the export's dedup folded into another (grantmatch/dedup.py): the removed record's key -> the kept
    record's key. Funders are left out: they share one key, so nothing goes missing."""
    found: dict[str, str] = {}
    files = [("federal", "fed"), ("florida", "fl")] + [
        (f.name[:-8], "st") for f in sorted(out.glob("programs-*.json.gz")) if not f.name.endswith(".slim.json.gz")]
    for name, prefix in files:
        path = out / f"{name}.json.gz"
        if path.exists():
            for r in read_gz(path).get("records", []):
                for a in r.get("_also") or []:
                    found[a["k"]] = f"{prefix}:{r['id']}"
    return found


def events_for(key: str, before: dict, now: dict, today: str, flagged: bool = True) -> list[dict]:
    out = []
    a, b = before.get("d"), now.get("d")
    if a and b and a != b:
        out.append({"k": key, "kind": "moved", "from": a, "to": b, "at": today})
    elif b and not a:
        out.append({"k": key, "kind": "set", "from": None, "to": b, "at": today})
    elif a and not b:
        out.append({"k": key, "kind": "cleared", "from": a, "to": None, "at": today})
    sa, sb = before.get("s"), now.get("s")
    if key.startswith("fed:") and sa == "forecasted" and sb == "posted":
        out.append({"k": key, "kind": "posted", "from": sa, "to": sb, "at": today})
    if flagged and now.get("l") and not before.get("l"):
        out.append({"k": key, "kind": "link_failed", "from": None, "to": None, "at": today})
    if flagged and now.get("i") and not before.get("i"):
        out.append({"k": key, "kind": "invitation_only", "from": None, "to": None, "at": today})
    if key.startswith(("fdn:", "fl:")):
        if sb == "closed" and sa in ("open", "deadline"):
            out.append({"k": key, "kind": "closed", "from": sa, "to": sb, "at": today})
        elif sa == "closed" and sb in ("open", "deadline"):
            out.append({"k": key, "kind": "reopened", "from": sa, "to": sb, "at": today})
    return out


def update(previous: dict | None, now: dict[str, dict | None], today: date, merged: dict[str, str] | None = None,
           dedup: dict | None = None, sources: dict | None = None) -> dict:
    """The next changes.json from the last one and the data now. With no usable last one, this run is the
    baseline: it records the data and reports no events. `merged` is merged_into(); `dedup` and `sources` are the
    export's own account of what it removed and what the refresh jobs' requests answered (meta.json)."""
    t = today.isoformat()
    merged = merged or {}
    # The first file written after the link and invitation flags existed has none to compare with: it sets them, no events.
    flagged = bool(previous and previous.get("flags"))
    if not previous or not isinstance(previous.get("records"), dict):
        records = {k: v for src in now.values() if src for k, v in src.items()}
        return {"updated_at": t, "baseline": True, "records": dict(sorted(records.items())), "events": [], "flags": True,
                **tail([], None, t, dedup, sources)}

    old = previous["records"]
    records: dict[str, dict] = {}
    events: list[dict] = []
    for prefix, src in now.items():
        before = {k: v for k, v in old.items() if k.startswith(f"{prefix}:")}
        present = sum(1 for v in before.values() if not v.get("m"))
        if src is None or (present and len(src) < present * PARTIAL):
            records.update(before)  # this source failed or came back short: keep what was there, report nothing
            continue
        for key, rec in src.items():
            prev = before.get(key)
            if rec.get("u") and prev and (prev.get("l") or (prev.get("u") and prev["u"] < rec["u"])):
                rec["l"] = 1  # down at an earlier check and again at this one, or already failed and still down
            if prev:
                events += events_for(key, prev, rec, t, flagged)
            elif before and prefix in ("fed", "st", "fl"):  # a source with nothing before is a baseline, not all new
                events.append({"k": key, "kind": "added", "from": None, "to": rec.get("d"), "at": t})
            records[key] = rec
        for key, prev in before.items():
            if key in src:
                continue
            if key in merged:  # folded into another record by the export: a merge, not a removal
                events.append({"k": key, "kind": "merged", "from": None, "to": merged[key], "at": t})
                continue
            missing = day(prev.get("m")) or t
            days = (today - date.fromisoformat(missing)).days
            if prefix in ("fed", "st", "fl") and days >= GONE_DAYS:
                events.append({"k": key, "kind": "gone" if prefix == "fed" else "removed", "from": prev.get("d"), "to": None, "at": t})
            elif prefix == "fdn" and days > FORGET_DAYS:
                pass
            else:
                records[key] = {**{k: v for k, v in prev.items() if k != "m"}, "m": missing}

    cutoff = (today - timedelta(days=KEEP_DAYS)).isoformat()
    kept = [e for e in previous.get("events") or [] if isinstance(e, dict) and str(e.get("at", "")) >= cutoff]
    events = sorted(kept + events, key=lambda e: (e["at"], e["k"], e["kind"]))
    return {"updated_at": t, "baseline": False, "records": dict(sorted(records.items())), "events": events, "flags": True,
            **tail(events, previous.get("diffs"), t, dedup, sources)}


def tail(events: list[dict], earlier: list | None, t: str, dedup: dict | None, sources: dict | None) -> dict:
    """The dated diff beside the events: counts per day from the events, each earlier day's dedup count carried over from
    the last file, today's from this export, and the last export's removed record keys and the refresh jobs' HTTP statuses."""
    days: dict[str, dict] = {d["at"]: {"dedup": d["dedup"]} for d in earlier or [] if isinstance(d, dict) and d.get("dedup")}
    for e in events:
        kind = DIFF_KINDS.get(e["kind"])
        if kind:
            row = days.setdefault(e["at"], {})
            row[kind] = row.get(kind, 0) + 1
    if dedup:
        days.setdefault(t, {})["dedup"] = {"removed": dedup.get("removed", 0), "by_rule": dedup.get("by_rule", {})}
    cutoff = (date.fromisoformat(t) - timedelta(days=KEEP_DAYS)).isoformat()
    out: dict = {"diffs": [{"at": at, **{k: row.get(k, 0) for k in sorted(set(DIFF_KINDS.values()))}, "dedup": row.get("dedup")}
                           for at, row in sorted(days.items(), reverse=True) if at >= cutoff]}
    if dedup:
        out["dedup"] = {"at": t, **dedup}
    if sources:
        out["sources"] = sources
    return out


def load_previous(where: str | None) -> dict | None:
    """The last published changes.json, from a URL or a file. None when it can't be read."""
    if not where:
        return None
    try:
        if where.startswith("https://"):
            r = requests.get(where, timeout=30)
            if not r.ok:
                return None
            data = r.json()
        else:
            data = json.loads(Path(where).read_text(encoding="utf-8"))
    except (requests.RequestException, OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def load_freshest(wheres: list[str]) -> dict | None:
    """The newest usable copy among several published changes.json (by updated_at; on a tie, the first given), so one
    address that is down, answers a page instead of the file, or kept an older copy can't reset the history. None when
    none can be read."""
    best, best_at = None, ""
    for where in wheres:
        data = load_previous(where)
        if not data or not isinstance(data.get("records"), dict):
            continue
        at = data.get("updated_at") if isinstance(data.get("updated_at"), str) else ""
        if best is None or at > best_at:
            best, best_at = data, at
    return best


def read_meta(out: Path) -> dict:
    try:
        meta = json.loads((out / "meta.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return meta if isinstance(meta, dict) else {}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out", type=Path, help="the folder export_web wrote")
    ap.add_argument("--previous", action="append", default=[],
                    help="URL or file of the last published changes.json; give it once per address, the freshest is used")
    args = ap.parse_args()
    meta = read_meta(args.out)
    result = update(load_freshest(args.previous), current(args.out), date.today(), merged_into(args.out),
                    meta.get("dedup"), meta.get("http"))
    (args.out / "changes.json").write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
    print(f"changes: {len(result['records'])} records, {len(result['events'])} events"
          f"{' (baseline: no earlier file)' if result['baseline'] else ''}")


if __name__ == "__main__":
    main()
