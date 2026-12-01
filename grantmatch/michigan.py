"""Michigan grants from the MI Funding Hub (mifundinghub.org), read one grant page at a time from its grant sitemap.

The Hub is run by the Michigan Municipal League with the Michigan Department of Labor and Economic Opportunity. Its
search page fills from a script, and its robots.txt keeps out every address with a query (`Disallow: /*?`) except the
grant pages it names (`Allow: /funding-opportunities/?grant=*`), so the list itself is never asked for. What is asked
for is the grant sitemap (about 1,500 grant addresses, each with the day it last changed) and then single grant pages,
at least three seconds apart (robots.txt's Crawl-delay is 3; cycles.CRAWL_DELAYS and MIN_DELAY keep it), never more than
MAX_PAGES a run.

Which pages are read: those the sitemap says changed since the last run (or that have never been read), newest change
first, up to the cap. What each read page decided is kept in the data file's own "crawl" section (grant number,
sitemap day, verdict, deadline), so a later run reads only what changed, and a kept call whose deadline passes since is
dropped without a request. The first runs therefore fill in gradually: the data file says how many of the sitemap's
pages have been read so far.

Kept: a page whose Source is not Federal (the federal ones are copies of Grants.gov notices, which the federal refresh
has already), whose Status is open or forecasted, and whose deadline, when it has one, has not passed. Eligible
applicants are the Hub's own list; a nonprofit is left in when the list names one or says nothing. The Hub's contact
lines (names, email addresses, phone numbers) are not kept.

Terms (read 2026-11-30, docs/policy-scan.md): the site links one policy, a privacy policy, which bars nothing about
reading the grant pages. No terms of use page is linked.

Records use the same fields as Ohio's (grantmatch/ohio.py), so the same scorer reads them.

Run:  python -m grantmatch.michigan --out data/michigan.json.gz [--skipped build/skipped-michigan.json.gz]
      add --max N to read at most N pages (default 150), --previous <file> to start from another earlier data file
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
from datetime import date, datetime, timezone
from pathlib import Path

import requests

from . import webpages
from .cycles import page_text

LIST = "https://mifundinghub.org/grant-sitemaps.xml/"
PAGE = "https://mifundinghub.org/funding-opportunities/?grant={}"
RELEASE = "https://github.com/RendellRich/grant-matcher/releases/download/data-latest/michigan.json.gz"
SOURCE = "MI Funding Hub (mifundinghub.org), state and other non-federal opportunities, read page by page"
MAX_PAGES = 150
MIN_URLS = 200  # the sitemap holds about 1,500 grant addresses; far fewer means it changed
CHANGED = "keeping the previous data file"
OPEN = {"open", "active", "forecasted", "upcoming", "posted", "rolling", "accepting applications"}
NOTE = ("From the MI Funding Hub, run by the Michigan Municipal League and the Michigan Department of Labor and Economic "
        "Opportunity (https://mifundinghub.org). Its page is the official listing.")
FEDERAL_AGENCY = re.compile(r"\bUSDA\b|^United States\b|\bU\.?S\.? (?:Department|Dept)", re.I)  # a federal program the Hub files under Michigan
AWARDED = re.compile(r"\b(?:recipients?|awardees?|grantees?|projects?)\b[^.]{0,60}\b(?:have|has|were|was|are|is) (?:been )?(?:selected|chosen|awarded|announced)\b|\bselected (?:recipients|awardees|grantees)\b|\bno longer accepting\b", re.I)
URL = re.compile(r"<loc>\s*(https://mifundinghub\.org/funding-opportunities/\?grant=(\d+))\s*</loc>\s*<lastmod>\s*([^<\s]+)", re.I)


def sitemap(text: str) -> dict[str, str]:
    """grant number -> the day the sitemap says its page last changed."""
    found = {m.group(2): m.group(3)[:10] for m in URL.finditer(text)}
    if len(found) < MIN_URLS:
        raise RuntimeError(f"Only {len(found)} grant pages in the MI Funding Hub sitemap; {CHANGED}")
    return found


def _field(page: str, label: str) -> str | None:
    m = re.search(r"<strong>\s*" + re.escape(label) + r":?\s*</strong>\s*(.*?)\s*(?=<hr|</p>|<div|</div)", page, re.S | re.I)
    if not m:
        return None
    return webpages.clean(page_text(m.group(1))) or None


def parse(page: str) -> dict | None:
    """One grant page's facts, or None for a page that holds no grant (the Hub answers 200 to "Grant Not Found")."""
    title = re.search(r"(?is)<h1[^>]*>(.*?)</h1>", page)
    title = webpages.clean(page_text(title.group(1))) if title else ""
    if not title or title.lower() == "grant not found" or "mfh-single-grant" not in page:
        return None
    link = re.search(r'(?is)<strong>\s*Website:\s*</strong>.*?<a\b[^>]*href="([^"]+)"', page)
    who = re.search(r'(?is)class="mfh-single-grant__eligible-applicants">(.*?)</div>', page)
    overview = re.search(r'(?is)class="mfh-single-grant__overview-dates__overview">(.*?)(?:<a\b[^>]*id="show-more-overview|</div>)', page)
    return {
        "title": title, "due": _field(page, "Due Date") or "", "agency": _field(page, "Agency") or "",
        "source": _field(page, "Source") or "", "status": _field(page, "Status") or "", "kind": _field(page, "Funding Type") or "",
        "amount": _field(page, "Funding Amount") or "", "match": _field(page, "Match Required") or "",
        "posted": _field(page, "Posted Date") or "", "apply_due": _field(page, "Application Due Date") or "",
        "who": [webpages.clean(page_text(li)) for li in re.findall(r"(?is)<li>(.*?)</li>", who.group(1))] if who else [],
        "web": link.group(1).replace("&amp;", "&") if link else "",
        "overview": webpages.clean(page_text(overview.group(1))) if overview else "",
    }


def _unspecified(text: str) -> bool:
    return not text or text.strip().lower() in {"not specified", "n/a", "none", "tbd", "to be determined"}


def judge(gid: str, info: dict, today: str) -> tuple[str, dict | None]:
    """(verdict, record): "kept", "federal", "closed", "other_status", "not_nonprofit"."""
    source, status = info["source"].strip().lower(), info["status"].strip().lower()
    if source == "federal" or FEDERAL_AGENCY.search(info["agency"]) or re.search(r"grants\.gov|simpler\.grants", info["web"], re.I):
        return "federal", None
    if status in OPEN and (AWARDED.search(info["overview"]) or webpages.doubt([info["overview"]], today)):
        return "closed", None  # the page says its round is over, whatever its status field still says
    if status not in OPEN:
        return "closed" if status in {"closed", "archived", "awarded", "expired", "past"} else "other_status", None
    due = info["apply_due"] if not _unspecified(info["apply_due"]) else info["due"]
    closes = None if _unspecified(due) else webpages.day(due)
    who = "; ".join(info["who"])
    amount = "" if _unspecified(info["amount"]) else f"Funding amount: {info['amount']}."
    rec = webpages.record(
        "MI", gid, info["title"], info["agency"] or "Michigan (agency named on the Hub's page)", PAGE.format(gid),
        info["web"] or PAGE.format(gid), who or "Not stated on the Hub's page; read the notice",
        webpages.open_to_nonprofits(who), closes=closes, rolling=closes is None and status != "forecasted",
        deadline_words="" if closes else ("Not specified" if status == "forecasted" else ""),
        opens=None, objectives=info["overview"][:1500], award=amount,
        match="Required" if info["match"].strip().lower() == "yes" else "", match_none=info["match"].strip().lower() == "no",
        application="Open the Hub's page for the notice and apply as it says.", today=today)
    if status == "forecasted":
        rec["status"] = "forecasted"
    rec["source_note"] = NOTE
    if not rec["nonprofit_eligible"]:
        return "not_nonprofit", rec
    return "kept", rec


def previous(path: Path | None) -> dict:
    """The last run's "crawl" section: from the file named, else the release, else the committed snapshot."""
    if path:
        return _crawl(gzip.decompress(path.read_bytes())) if path.exists() else {"seen": {}}
    if True:
        try:
            r = requests.get(RELEASE, timeout=60, headers={"User-Agent": "grant-matcher (github.com/RendellRich/grant-matcher)"})
            if r.ok:
                return _crawl(gzip.decompress(r.content))
        except (requests.RequestException, OSError, ValueError):
            pass
        snapshot = Path(__file__).resolve().parent.parent / "data" / "michigan.json.gz"
        if snapshot.exists():
            return _crawl(gzip.decompress(snapshot.read_bytes()))
    return {"seen": {}}


def _crawl(raw: bytes) -> dict:
    try:
        crawl = json.loads(raw).get("crawl")
    except ValueError:
        return {"seen": {}}
    return crawl if isinstance(crawl, dict) and isinstance(crawl.get("seen"), dict) else {"seen": {}}


def plan(sitemap_days: dict[str, str], seen: dict, cap: int) -> list[str]:
    """The grant numbers to read now: never read, or changed since, newest change first, at most `cap`."""
    todo = [g for g, day in sitemap_days.items() if g not in seen or seen[g].get("lastmod") != day]
    todo.sort(key=lambda g: (sitemap_days[g], int(g)), reverse=True)
    return todo[:cap]


def build_crawl(sitemap_days: dict[str, str], seen: dict, fetched: dict[str, str | None], today: str) -> dict:
    """The new "seen" map: each page read this run judged; the rest carried over; pages gone from the sitemap dropped."""
    out = {g: v for g, v in seen.items() if g in sitemap_days}
    for entry in out.values():  # a kept page whose agency is federal, by a rule added after it was read
        if entry.get("record") and FEDERAL_AGENCY.search(entry["record"].get("agency", "")):
            entry["verdict"] = "federal"
            del entry["record"]
    for gid, page in fetched.items():
        if page is None:
            continue  # the read failed: it is tried again next run
        info = parse(page)
        if info is None:
            out[gid] = {"lastmod": sitemap_days[gid], "verdict": "not_found"}
            continue
        verdict, rec = judge(gid, info, today)
        entry = {"lastmod": sitemap_days[gid], "verdict": verdict}
        if rec is not None:
            entry["record"] = rec
        out[gid] = entry
    return out


def records_from(seen: dict, today: str, skips: list[dict] | None = None) -> list[dict]:
    out = []
    for gid, entry in sorted(seen.items(), key=lambda kv: int(kv[0])):
        rec = entry.get("record")
        if not rec:
            continue
        base = {"source": "michigan", "id": rec["id"], "name": rec["title"], "state": "MI", "funder": rec["agency"], "url": rec["url"]}
        if FEDERAL_AGENCY.search(rec["agency"]):
            continue  # a federal program filed under Michigan: Grants.gov has it
        if entry["verdict"] == "not_nonprofit":
            if skips is not None:
                skips.append({**base, "reason": "state_not_nonprofit", "detail": f"Who can apply: {rec['applicant_types']}"[:400]})
        elif rec["closes"] and rec["closes"] < today:
            if skips is not None:
                skips.append({**base, "reason": "deadline_passed", "detail": f"Listed, but its deadline was {rec['closes']}"})
        elif webpages.INVITATION.search(f"{rec['title']} {rec['applicant_types']}"):
            if skips is not None:
                skips.append({**base, "reason": "invitation_only", "detail": "The listing says: by invitation only"})
        else:
            out.append(rec)
    return out


def build_records(seen: dict, today: str | None = None, skips: list[dict] | None = None) -> list[dict]:
    """The open calls among the pages read so far (the "seen" map). Rows left out are added to skips, when given."""
    return records_from(seen, today or date.today().isoformat(), skips)


def counts(seen: dict, total: int) -> dict:
    verdicts: dict[str, int] = {}
    for entry in seen.values():
        verdicts[entry["verdict"]] = verdicts.get(entry["verdict"], 0) + 1
    return {"sitemap_pages": total, "read": len(seen), "verdicts": dict(sorted(verdicts.items()))}


def build(out: Path, skipped_out: Path | None = None, saved: Path | None = None, cap: int = MAX_PAGES,
          prior: Path | None = None) -> int:
    today = date.today().isoformat()
    days = sitemap(saved.read_text(encoding="utf-8", errors="replace") if saved else webpages.get(LIST))
    seen = previous(prior)["seen"]
    fetched: dict[str, str | None] = {}
    for gid in plan(days, seen, cap):
        try:
            fetched[gid] = webpages.get(PAGE.format(gid))
        except Exception as exc:  # one page that fails is tried again next run; an off-limits answer ends the loop
            print(f"skip {gid}: {exc}")
            fetched[gid] = None
            if "robots" in str(exc) or "off limits" in str(exc).lower():
                break
    seen = build_crawl(days, seen, fetched, today)
    skips: list[dict] = []
    records = records_from(seen, today, skips)
    payload = {"fetched_at": datetime.now(timezone.utc).isoformat(timespec="minutes"), "source": SOURCE, "state": "MI",
               "count": len(records), "programs": records, "crawl": {**counts(seen, len(days)), "seen": seen}}
    out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(out, "wt", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    c = payload["crawl"]
    print(f"read {len(fetched)} pages this run; {c['read']} of {c['sitemap_pages']} sitemap pages read so far; "
          f"wrote {len(records)} open Michigan calls to {out}; {sum(r['nonprofit_eligible'] for r in records)} open to nonprofits")
    if skipped_out is not None:
        from .fetch import write_skips
        write_skips(skipped_out, skips)
    return len(records)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="data/michigan.json.gz", type=Path)
    ap.add_argument("--skipped", type=Path)
    ap.add_argument("--max", type=int, default=MAX_PAGES, help="most pages to read this run")
    ap.add_argument("--previous", type=Path, help="an earlier data file to carry on from, instead of the release's")
    ap.add_argument("--file", type=Path, help="a saved copy of the sitemap, instead of fetching it")
    args = ap.parse_args()
    build(args.out, args.skipped, args.file, args.max, args.previous)


if __name__ == "__main__":
    main()
