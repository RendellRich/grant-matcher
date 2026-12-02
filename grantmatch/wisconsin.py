"""Wisconsin grants from the Department of Health Services' list of current grant solicitations.

www.dhs.wisconsin.gov/business/solicitations-list.htm is a table of the Department's unawarded solicitations (Submit by,
Title, Type), in due-date order, each linking to a page with an overview, who is eligible and a timeline. Only the rows
whose type is "Request for Application" (a grant) are read; a request for bids is a purchase, not a grant. This is one
agency, not a statewide list: other Wisconsin agencies post calls on their own pages.

Terms (read 2026-11-30, docs/policy-scan.md): DHS's own "Website Policies" link goes to the wisconsin.gov policy page,
whose Copyright paragraph says "The material is for the noncommercial use of the general public. The fair use guidelines
of the U.S. copyright statutes apply to all material on the Wisconsin.gov and linked agency Webpages." and asks for
permission only for use "outside of the fair use provisions". That limits the material to noncommercial use, so the source
is flagged noncommercial_only and ships only as facts-only stubs (noncommercial.py). Each record links back to
the Department's page. robots.txt keeps out only the site's search, admin and user pages. The staff contact lines on
the pages (names, mailboxes) are not kept.

Records use the same fields as Ohio's (grantmatch/ohio.py), so the same scorer reads them.

Run:  python -m grantmatch.wisconsin --out data/wisconsin.json.gz [--skipped build/skipped-wisconsin.json.gz]
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path
from urllib.parse import urljoin

from . import webpages
from .cycles import page_text

LIST = "https://www.dhs.wisconsin.gov/business/solicitations-list.htm"
POLICY = "https://www.wisconsin.gov/Pages/Policies.aspx"
SOURCE = "Wisconsin Department of Health Services list of current grant solicitations only (one agency, not a statewide list)"
CHANGED = "keeping the previous data file"
NOTE = ("From the Wisconsin Department of Health Services' list of current grant solicitations (" + LIST + "). "
        "Wisconsin.gov's policy (" + POLICY + ") limits its material to noncommercial use. Facts only. See the source for full details.")
ROW = re.compile(r"(?is)<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*</tr>")


def parse(page: str) -> list[dict]:
    """The rows of the solicitations table: due text, title, link, type. Raises when the page changed shape."""
    head = re.search(r"(?is)<table\b.*?</thead>", page)
    if not head or not re.search(r"Submit by.*Title.*Type", page_text(head.group(0)), re.I):
        raise RuntimeError(f"The DHS solicitations table's columns changed; {CHANGED}")
    out = []
    for due, title, kind in ROW.findall(page):
        link = re.search(r'(?is)<a\b[^>]*href="([^"]+)"', title)
        out.append({"due": page_text(due), "title": page_text(title), "type": page_text(kind),
                    "url": urljoin(LIST, link.group(1)) if link else LIST})
    if not out:
        raise RuntimeError(f"No rows in the DHS solicitations table; {CHANGED}")
    return out


def detail(page: str) -> dict:
    """The overview and who may apply from a solicitation's page, as its text gives them. The pages are not alike: some
    have Overview and Eligibility headings, some say "Eligible applicants", some say neither."""
    text = page_text(page[page.find("<main"):] if "<main" in page else page)
    start = re.search(r"\bOverview\b\s*\.\s*|\bBusiness Opportunities\s*\.\s*[^.]*\.\s*", text)
    body = text[start.end():] if start else text
    overview = re.split(r"\s*\.?\s*(?:Eligibility|Eligible applicants?|Timeline|Questions|Application deadline)", body)[0]
    who = re.search(r"(?:Eligibility|Eligible applicants?)\s*\.?\s*(.*?)(?=\s*\.?\s*(?:Application deadline|Timeline|"
                    r"Estimated number|Questions|Substance use disorder treatment services providers)|$)", body)
    tidy = lambda s: re.sub(r"\.(?:\s*\.)+", ".", re.sub(r"^\s*(?:\.\s*)?Overview\s*\.\s*", "", s)).strip(" .")
    return {"overview": tidy(overview)[:1500], "who": tidy(who.group(1)) if who else "", "text": text}


def short(text: str, limit: int = 300) -> str:
    """The overview's first sentences up to about `limit` characters: a short fact, with the Department's page linked."""
    if len(text) <= limit:
        return text
    cut = text[:limit]
    end = max(cut.rfind(". "), cut.rfind("; "))
    return (cut[:end + 1] if end > 120 else cut[:cut.rfind(" ")].rstrip(" ,;") + " ...").strip()


def build_records(items: list[dict], pages: dict[str, str], today: str | None = None,
                  skips: list[dict] | None = None) -> list[dict]:
    rows = []
    for item in items:
        base = {"source": "wisconsin", "id": f"wi-{webpages.slug(item['title'])[:70]}", "name": item["title"],
                "state": "WI", "funder": "Wisconsin Department of Health Services", "url": item["url"]}
        if not re.search(r"request for app", item["type"], re.I):
            if skips is not None:
                skips.append({**base, "reason": "not_a_grant", "detail": f"Listed as: {item['type']}"})
            continue
        d = detail(pages.get(item["url"], ""))
        closes = webpages.day(item["due"])
        who = webpages.clean(d["who"])[:900]
        rec = webpages.record(
            "WI", webpages.slug(item["title"])[:70], item["title"], "Wisconsin Department of Health Services", item["url"],
            item["url"], who or "Not stated on the Department's page; read the notice",
            webpages.open_to_nonprofits(who), closes=closes, deadline_words=item["due"],
            objectives=short(d["overview"]), today=today,
            application="Open the Department's page for this request for applications and apply as it says.")
        if rec["nonprofit_eligible"] and not webpages.NONPROFIT.search(who):
            rec["eligibility_unknown"] = True
            rec["applicant_types"] = webpages.unstated(rec["applicant_types"])  # the page names no kind of applicant: shown, not counted as open to nonprofits
        rec["noncommercial_only"] = True
        rec["source_note"] = NOTE
        rows.append({"record": rec, "closed": webpages.doubt([d["text"]], today)})
    return webpages.keep_open("wisconsin", rows, today, skips)


def build(out: Path, skipped_out: Path | None = None, saved: Path | None = None) -> int:
    page = saved.read_text(encoding="utf-8", errors="replace") if saved else webpages.get(LIST)
    items = parse(page)
    pages = {}
    for item in items:
        if re.search(r"request for app", item["type"], re.I) and item["url"] != LIST and not saved:
            pages[item["url"]] = webpages.get_next(item["url"])
    skips: list[dict] = []
    records = build_records(items, pages, skips=skips)
    return webpages.write("WI", SOURCE, records, skips, out, skipped_out, "Wisconsin")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="data/wisconsin.json.gz", type=Path)
    ap.add_argument("--skipped", type=Path)
    ap.add_argument("--file", type=Path, help="a saved copy of the list page, instead of fetching it")
    args = ap.parse_args()
    build(args.out, args.skipped, args.file)


if __name__ == "__main__":
    main()
