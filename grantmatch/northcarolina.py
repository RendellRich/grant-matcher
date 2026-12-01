"""North Carolina state grant programs from the Grant Opportunities table on NC.gov.

www.nc.gov/your-government/all-nc-state-services/grant-opportunities lists about 85 rows (Category, Grant Program,
Agency, Description), each linking to the agency's own program page. The table gives no deadline, award size or
eligibility, so this is a catalog of standing programs like Florida's, not a list of dated calls: every record says to
open the program page for the current round, and none claims a date. Many programs appear under more than one
category; one record is kept per program page, with its categories joined.

Who may apply is read from the row's own description only. A row that names organizations, nonprofits or the like
is marked open to nonprofits; a row that names only local governments, businesses, farmers, schools or the like is
dropped (the skipped list says why); a row that says nothing (the umbrella pages) is kept and says to read the
program page.

Terms (read 2026-11-30, docs/policy-scan.md): the Disclaimer & Terms of Use at nc.gov/disclaimer-terms-use says "the
State of North Carolina grants permission to copy and distribute non-image files, documents, and information for
non-commercial use, provided they are copied and distributed without alteration and appropriately cite to the
source." That bars commercial use only, so the source is flagged noncommercial_only (Grant Matcher is free; Ren,
2026-11-30). To stay inside the clause the table's wording is copied as written, and every record names its source.
robots.txt allows everything.

Records use the same fields as Ohio's (grantmatch/ohio.py), so the same scorer reads them.

Run:  python -m grantmatch.northcarolina --out data/northcarolina.json.gz [--skipped build/skipped-northcarolina.json.gz]
      add --file <saved.html> to read a saved copy of the page instead of fetching it
"""
from __future__ import annotations

import argparse
import hashlib
import html
import re
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

from . import webpages

LIST = "https://www.nc.gov/your-government/all-nc-state-services/grant-opportunities"
TERMS = "https://www.nc.gov/disclaimer-terms-use"
SOURCE = "North Carolina NC.gov Grant Opportunities table (nc.gov), a catalog of programs and not dated calls"
MIN_ROWS = 40  # the table holds about 85 rows; far fewer means the page changed shape
CHANGED = "keeping the previous data file"
WHO_UNKNOWN = "Not stated on the NC.gov table (eligibility unknown); read the program page"
WHEN = "Not dated on the NC.gov table: open the program page for the current round and its deadline"
AGENCIES = {
    "AGR": "NC Department of Agriculture and Consumer Services", "APNEP": "Albemarle-Pamlico National Estuary Partnership",
    "CFNC": "College Foundation of North Carolina", "Commerce": "NC Department of Commerce",
    "DEQ": "NC Department of Environmental Quality", "DHHS": "NC Department of Health and Human Services",
    "DIT": "NC Department of Information Technology", "DNCR": "NC Department of Natural and Cultural Resources",
    "DOA": "NC Department of Administration", "DOJ": "NC Department of Justice", "DOL": "NC Department of Labor",
    "DOT": "NC Department of Transportation", "DPI": "NC Department of Public Instruction",
    "DPS": "NC Department of Public Safety", "LWF": "NC Land and Water Fund", "OSFM": "NC Office of State Fire Marshal",
    "VolunteerNC": "NC Commission on Volunteerism and Community Service",
}
# A description that names any of these leaves a nonprofit in. One that names only the ones below (and none of these)
# leaves it out.
NONPROFIT = re.compile(
    r"non-?\s?profit|\borgani[sz]ations?\b", re.I)
# Plainly for governments, marinas or businesses (the programs' own descriptions or titles say so). Words that only name
# an activity or a place (wastewater, diesel vehicles, counties) don't count: those programs say nothing on who applies.
PLAINLY_OTHERS = re.compile(
    r"\bpublic infrastructure\b|\bboating infrastructure\b|\bbuilding reuse\b|\bsite fund\b|\bbroadband (?:pole|deployment)\b", re.I)
GOVERNMENT_OR_BUSINESS = re.compile(
    r"\blocal governments?\b|\bunits of local government\b|\bmunicipalit\w+|\bbusinesses\b"
    r"|\bfarmers\b|\bgrowers\b|\bfilm producers\b|\bschool districts\b|\bmarinas\b|\bcouncils of government\b"
    r"|\bbroadband service providers\b|\bstudents\b|\bfinancial aid\b|\bsmall businesses\b|\bpublic and state controlled", re.I)
ROW = re.compile(r"<tr><td>(.*?)</td><td>(.*?)</td><td>(.*?)</td><td>(.*?)</td></tr>", re.S)
LINK = re.compile(r'<a\b[^>]*href="([^"]*)"[^>]*>(.*?)</a>', re.S)


def _text(s: str) -> str:
    return webpages.clean(html.unescape(re.sub(r"<[^>]+>", " ", s)))


def parse(page: str) -> list[dict]:
    """The table's rows: category, title, link, agency code, description. Raises when the page changed shape."""
    if "Grant Program" not in page or "<th" not in page:
        raise RuntimeError(f"No Grant Program table on the NC.gov page; {CHANGED}")
    head = [_text(h).lower() for h in re.findall(r"<th\b[^>]*>(.*?)</th>", page, re.S)][:4]
    head = [re.sub(r",.*$", "", h).strip() for h in head]
    if [h.split(" ")[0] for h in head] != ["category", "grant", "agency", "description"]:
        raise RuntimeError(f"The NC.gov table's columns changed; {CHANGED}")
    out = []
    for category, program, agency, description in ROW.findall(page):
        link = LINK.search(program)
        title = _text(link.group(2)) if link else _text(program)
        if not title:
            continue
        out.append({"category": _text(category), "title": title, "url": urljoin(LIST, html.unescape(link.group(1)).strip()) if link else LIST,
                    "agency": _text(agency), "description": _text(description)})
    if len(out) < MIN_ROWS:
        raise RuntimeError(f"Only {len(out)} rows in the NC.gov table; {CHANGED}")
    return out


def open_to_nonprofits(description: str) -> bool | None:
    """True when the description names who a nonprofit is among, False when it names only governments, businesses or
    the like, None when it says nothing about who may apply."""
    if NONPROFIT.search(description):
        return True
    return False if GOVERNMENT_OR_BUSINESS.search(description) or PLAINLY_OTHERS.search(description) else None


def normalize(row: dict, categories: list[str], read: str, today: str | None = None) -> dict:
    title = row["title"]
    who = open_to_nonprofits(row["description"])
    key = f"{webpages.slug(title)[:60]}-{hashlib.sha1(row['url'].encode('utf-8')).hexdigest()[:6]}"
    agency = AGENCIES.get(row["agency"], row["agency"])
    rec = webpages.record(
        "NC", key, title, agency, row["url"], row["url"],
        f"{WHO_UNKNOWN}. The table's description: {row['description']}" if who is None else f"Per the NC.gov table's description: {row['description']}",
        who is not False, deadline_words=WHEN, objectives=row["description"],
        application="Open the program page for the current round, its deadline and how to apply.", today=today)
    rec["subjects"] = "; ".join(categories)
    if who is None:
        rec["eligibility_unknown"] = True  # shown, but never counted as open to nonprofits
    rec["noncommercial_only"] = True
    rec["source_note"] = (f"Listed on NC.gov's Grant Opportunities table ({LIST}), read {read}. The table lists programs, "
                          f"not dated calls. NC.gov's terms ({TERMS}) allow copying for non-commercial use, unaltered and "
                          "with the source cited; Grant Matcher is free.")
    return rec


def build_records(rows: list[dict], read: str | None = None, today: str | None = None,
                  skips: list[dict] | None = None) -> list[dict]:
    """One record per program page. Rows that name only governments or businesses are added to skips, when given."""
    read = read or date.today().isoformat()
    by_url: dict[str, list[dict]] = {}
    for row in rows:
        by_url.setdefault(row["url"], []).append(row)
    out = []
    for url, group in by_url.items():
        categories = list(dict.fromkeys(r["category"] for r in group if r["category"]))
        rec = normalize(group[0], categories, read, today)
        if not rec["nonprofit_eligible"]:
            if skips is not None:
                skips.append({"source": "northcarolina", "id": rec["id"], "name": rec["title"], "state": "NC",
                              "funder": rec["agency"], "url": url, "reason": "state_not_nonprofit",
                              "detail": f"Who can apply: {rec['applicant_types']}"[:400]})
            continue
        out.append(rec)
    return sorted(out, key=lambda r: r["id"])


def build(out: Path, skipped_out: Path | None = None, saved: Path | None = None) -> int:
    page = saved.read_text(encoding="utf-8", errors="replace") if saved else webpages.get(LIST)
    skips: list[dict] = []
    records = build_records(parse(page), skips=skips)
    return webpages.write("NC", SOURCE, records, skips, out, skipped_out, "North Carolina")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="data/northcarolina.json.gz", type=Path)
    ap.add_argument("--skipped", type=Path)
    ap.add_argument("--file", type=Path, help="a saved copy of the page, instead of fetching it")
    args = ap.parse_args()
    build(args.out, args.skipped, args.file)


if __name__ == "__main__":
    main()
