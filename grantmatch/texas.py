"""Texas state grants from two public lists: the Health and Human Services Request for Applications table, and the
grant notices in the Texas Register's "In Addition" section.

1. resources.hhs.texas.gov/rfa has a table of open grant opportunities (procurement number, agency, program name,
   release date, submission deadline) above a table of awarded ones. Each open row links to a page with an executive
   summary. Only the first table is read. Terms (read 2026-11-30, docs/policy-scan.md): the HHSC policy page grants
   permission to copy and distribute its information "for noncommercial and nonprofit use" on conditions (unaltered,
   not implying endorsement, with a statement that neither it nor the user is endorsed by the State of Texas, and
   naming HHSC as the source with its web address and the date copied) and says HHSC may not charge a fee. The
   source is flagged noncommercial_only, so its listings ship only as facts-only stubs with those words (noncommercial.py).
2. The Texas Register is published weekly by the Secretary of State; its "In Addition" section holds notices from state
   agencies and local bodies. Each issue's In Addition page is read (the newest few, from the archive page) and a notice
   is kept only when it is a grant: a notice of funding availability, a request for applications, or a request for
   proposals that says it funds grants, with a deadline still ahead. The Secretary of State's disclaimer, privacy, link,
   open records and accessibility policies were read (2026-11-30) and bar nothing; robots.txt is empty.

A notice that doesn't say who may apply is kept and says to read the notice; one that names only others (a board, a
city) is dropped. No contact lines or email addresses are kept.

Records use the same fields as Ohio's (grantmatch/ohio.py), so the same scorer reads them.

Run:  python -m grantmatch.texas --out data/texas.json.gz [--skipped build/skipped-texas.json.gz]
"""
from __future__ import annotations

import argparse
import hashlib
import re
from datetime import date
from pathlib import Path
from urllib.parse import quote, urljoin

from . import webpages
from .cycles import page_text

LIST = "https://resources.hhs.texas.gov/rfa"
REGISTER = "https://www.sos.texas.gov/texreg/archive/index.shtml"
ISSUES = 8  # the newest issues read: about two months, since a notice's window is usually a month or so
SOURCE = ("Texas Health and Human Services Request for Applications table and the Texas Register's In Addition grant "
          "notices only (two lists, not a statewide list)")
CHANGED = "keeping the previous data file"
AGENCIES = {"HHSC": "Texas Health and Human Services Commission", "DFPS": "Texas Department of Family and Protective Services",
            "DSHS": "Texas Department of State Health Services", "TDI": "Texas Department of Insurance"}
HHS_NOTE = ("From the Texas Health and Human Services Commission's Request for Applications page ({page}), copied {read}. "
            "Neither this listing nor Grant Matcher is endorsed by the State of Texas or any state agency. HHSC asserts its "
            "copyright on this content and allows copying for noncommercial and nonprofit use. Facts only. See the source for full details.")
WHO = "Not stated in the summary; read the request for applications"
REGISTER_WHO = "Not stated in the notice; read the notice"
GRANT_TITLE = re.compile(r"funding availability|funds availability|\bNOFA\b|\bNOFO\b|request for applications|funding opportunit|"
                         r"\bgrants?\b|\bRFA\b|notice of availability of (?:funds|grant)", re.I)
PROPOSALS = re.compile(r"request for proposals|\bRFP\b|call for (?:proposals|applications|projects)", re.I)
NOT_A_GRANT = re.compile(r"contract award|award of contract|notice of (?:intent to )?award|public hearing|public comment|"
                         r"application (?:for|to) (?:a |an )?(?:permit|merger|amend|relinquish|assum)|designation as|"
                         r"eligible telecommunications", re.I)
DUE_WORDS = re.compile(r"\b(?:submit\w*|deadline|due|no later than|not later than|received by|accepted until|must be received)\b", re.I)
DATE_WORDS = re.compile(r"\b[A-Z][a-z]+\.? \d{1,2}, \d{4}\b")
ASKING = re.compile(r"\b(?:questions?|inquir\w+|webinar|conference)\b", re.I)
TRD = re.compile(r"TRD-\d{9,}")
OTHERS = re.compile(r"\b(?:networks?|accountable care|cooperatives?|CINs?|ACOs?|boards?|councils? of|cit(?:y|ies)|counties|county|school districts?|districts?|local governments?|municipalit\w+|universit\w+|colleges?|state agenc\w+)\b", re.I)
URL = re.compile(r"https?://[^\s<>\"')]+[^\s<>\"').,;]")
HHS_ROW = re.compile(r"(?is)<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>"
                     r"\s*<td[^>]*>(.*?)</td>\s*</tr>")
ISSUE_LINK = re.compile(r'href="(/texreg/archive/([A-Za-z]+\d{1,2}\d{4})/index\.html)"')


# ------------------------------------------------------------------ HHS Request for Applications table

def parse_hhs(page: str) -> list[dict]:
    """The rows of the open table: number, agency, program, link, release and deadline text."""
    heading = re.search(r"(?is)<h[1-4][^>]*>\s*Open Grant Opportun\w*\s*\(RFA\)\s*</h[1-4]>", page)
    table = re.search(r"(?is)<table\b.*?</table>", page[heading.end():]) if heading else None
    if not table:
        raise RuntimeError(f"No open-grants table on the HHS Request for Applications page; {CHANGED}")
    if not re.search(r"Procurement Number.*Agency.*Program.*Release Date.*Submission Deadline", page_text(table.group(0)), re.I):
        raise RuntimeError(f"The HHS Request for Applications table's columns changed; {CHANGED}")
    out = []
    for number, agency, program, released, due in HHS_ROW.findall(table.group(0)):
        link = re.search(r'(?is)<a\b[^>]*href="([^"]+)"', number)
        if not link:
            continue
        name = re.sub(r"(?is)<br\s*/?>", " | ", program)
        parts = [webpages.clean(page_text(p)) for p in name.split(" | ")]
        out.append({"number": page_text(number), "agency": page_text(agency), "title": parts[-1] if len(parts) > 1 else parts[0],
                    "program": parts[0], "url": urljoin(LIST, link.group(1)), "released": page_text(released),
                    "due": page_text(due)})
    return out


def hhs_summary(page: str) -> str:
    text = page_text(page[page.find("<main"):] if "<main" in page else page)
    m = re.search(r"Executive Summary\s*\.?\s*(.*?)\s*(?:\.\s*)?(?:Documents|Compact with Texans)\b", text)
    return webpages.clean(m.group(1)).strip(" .") if m else ""


def open_to_nonprofits(who: str) -> bool:
    """False only when the sentence on who applies names others and no organization: a board, a city, a district.
    A sentence that names nobody (\"interested applicants\") or says nothing leaves a nonprofit in."""
    if not who or webpages.NONPROFIT.search(who):
        return True
    if OTHERS.search(who):
        return False  # "organizations" alone doesn't count when the sentence names networks, boards or cooperatives
    return True


def who_in(summary: str) -> str:
    """The summary's sentence on who applies, if it has one."""
    for sentence in re.split(r"(?<=[.!?])\s+", summary):
        if re.search(r"\b(?:applications? from|applicants?|eligible|open to)\b", sentence, re.I):
            return sentence.strip()
    return ""


def hhs_records(rows: list[dict], pages: dict[str, str], read: str, today: str,
                skips: list[dict] | None = None) -> list[dict]:
    items = []
    for row in rows:
        summary = hhs_summary(pages.get(row["url"], ""))
        who = who_in(summary)
        title = row["title"] or row["program"]
        rec = webpages.record(
            "TX", f"hhs-{row['number'].lower()}", f"{title} ({row['number']})", AGENCIES.get(row["agency"], row["agency"]),
            row["url"], row["url"], who or WHO, open_to_nonprofits(who), closes=webpages.day(row["due"]),
            deadline_words=row["due"], objectives=summary,
            application="Open the page and read its Request for Applications for the requirements and how to submit.",
            today=today)
        if rec["nonprofit_eligible"] and not webpages.NONPROFIT.search(who):
            rec["eligibility_unknown"] = True
            rec["applicant_types"] = webpages.unstated(rec["applicant_types"])  # the summary names no kind of applicant: shown, not counted as open to nonprofits
        rec["opens"] = _us_date(row["released"])
        rec["number"] = row["number"]
        rec["noncommercial_only"] = True
        rec["source_note"] = HHS_NOTE.format(page=LIST, read=read)
        items.append({"record": rec})
    return webpages.keep_open("texas", items, today, skips)


def build_records(rows: list[dict], pages: dict[str, str], today: str | None = None,
                  skips: list[dict] | None = None) -> list[dict]:
    """The open Request for Applications rows as records (the Texas Register's notices come from register_records)."""
    today = today or date.today().isoformat()
    return hhs_records(rows, pages, today, today, skips)


def _us_date(text: str) -> str | None:
    m = re.fullmatch(r"\s*(\d{1,2})/(\d{1,2})/(\d{4})\s*", text or "")
    return f"{m.group(3)}-{int(m.group(1)):02d}-{int(m.group(2)):02d}" if m else None


# ------------------------------------------------------------------ Texas Register, In Addition

def issues(archive: str, limit: int = ISSUES) -> list[str]:
    """The newest issues' names, as the archive page lists them (e.g. "November202026"), newest first."""
    seen = list(dict.fromkeys(m.group(2) for m in ISSUE_LINK.finditer(archive)))
    if not seen:
        raise RuntimeError(f"No issues on the Texas Register archive page; {CHANGED}")
    return seen[:limit]


def issue_url(name: str) -> str:
    return f"https://www.sos.texas.gov/texreg/archive/{name}/{quote('In Addition')}/{quote('In Addition')}.html"


def notices(page: str) -> list[dict]:
    """Each notice of an In Addition page: agency, title, anchor, text, and the web addresses it names."""
    out, agency = [], ""
    parts = re.split(r'(?is)(?=<h[23]>)', page)
    for part in parts:
        head = re.match(r'(?is)<h([23])>\s*<a name="(\d+)">(.*?)</a>\s*</h\1>', part)
        if not head:
            continue
        text = webpages.clean(page_text(part[head.end():]))
        if head.group(1) == "2":
            agency = webpages.clean(page_text(head.group(3)))
            continue
        out.append({"agency": agency, "title": webpages.clean(page_text(head.group(3))), "anchor": head.group(2),
                    "text": text, "links": URL.findall(re.sub(r"(?is)<[^>]+>", " ", part[head.end():]))})
    return out


def is_grant(n: dict) -> bool:
    if NOT_A_GRANT.search(n["title"]):
        return False
    if GRANT_TITLE.search(n["title"]):
        return True
    return bool(PROPOSALS.search(n["title"]) and re.search(r"\bgrants?\b", n["text"][:1200], re.I))


def deadline_of(text: str) -> str | None:
    """The date applications are due: the latest date in the sentences about submitting, apart from those about questions."""
    found = []
    for sentence in re.split(r"(?<=[.!?])\s+(?=[A-Z])", text):
        if DUE_WORDS.search(sentence) and not ASKING.search(sentence):
            found += [d for d in (webpages.day(m.group(0)) for m in DATE_WORDS.finditer(sentence)) if d]
    return max(found) if found else None


def register_records(items: list[tuple[str, dict]], read: str, today: str, skips: list[dict] | None = None) -> list[dict]:
    """(issue name, notice) pairs to records; non-grant notices are not skips, they are just other notices."""
    rows = []
    for name, n in items:
        if not is_grant(n):
            continue
        found_trd = TRD.search(n["text"])
        number = found_trd.group(0) if found_trd else ""
        key = (number or hashlib.sha1(f"{name}{n['anchor']}".encode()).hexdigest()[:10]).lower()
        closes = deadline_of(n["text"])
        who = ""
        for sentence in re.split(r"(?<=[.!?])\s+", n["text"]):
            if re.search(r"\b(?:eligible|applicants? (?:must|may|are)|open to|nonprofit|non-profit)\b", sentence, re.I):
                who = sentence.strip()
                break
        link = next((u for u in n["links"] if "sos.texas.gov" not in u and "state.tx.us" not in u), "")
        page = issue_url(name) + f"#{n['anchor']}"
        rec = webpages.record(
            "TX", f"reg-{key}", n["title"], n["agency"], page, link or page, who or REGISTER_WHO,
            open_to_nonprofits(who), closes=closes, deadline_words="" if closes else "Not stated in the notice",
            objectives=n["text"][:1200],
            application="Read the notice in the Texas Register; apply as it says" + (f" (it names {link})." if link else "."),
            today=today)
        if rec["nonprofit_eligible"] and not webpages.NONPROFIT.search(who):
            rec["eligibility_unknown"] = True
            rec["applicant_types"] = webpages.unstated(rec["applicant_types"])
        rec["number"] = number
        rec["source_note"] = (f"From the Texas Register's In Addition section, issue {name}, published by the Texas "
                              f"Secretary of State; read {read}. The state's notice is the official text.")
        rows.append({"record": rec})
    return webpages.keep_open("texas", rows, today, skips)


# ------------------------------------------------------------------ the run

def build(out: Path, skipped_out: Path | None = None, saved: Path | None = None) -> int:
    today = date.today().isoformat()
    skips: list[dict] = []
    page = saved.read_text(encoding="utf-8", errors="replace") if saved else webpages.get(LIST)
    rows = parse_hhs(page)
    pages = {r["url"]: webpages.get_next(r["url"]) for r in rows} if not saved else {}
    records = hhs_records(rows, pages, today, today, skips)
    if not saved:
        names = issues(webpages.get_next(REGISTER))
        found = []
        for name in names:
            found += [(name, n) for n in notices(webpages.get_next(issue_url(name)))]
        records += register_records(found, today, today, skips)
    ids = {}
    for rec in records:
        ids.setdefault(rec["id"], rec)  # one notice can be reprinted in a later issue
    return webpages.write("TX", SOURCE, sorted(ids.values(), key=lambda r: r["id"]), skips, out, skipped_out, "Texas")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", default="data/texas.json.gz", type=Path)
    ap.add_argument("--skipped", type=Path)
    ap.add_argument("--file", type=Path, help="a saved copy of the HHS page, instead of fetching it (the Register is skipped)")
    args = ap.parse_args()
    build(args.out, args.skipped, args.file)


if __name__ == "__main__":
    main()
