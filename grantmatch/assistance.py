"""Recurring federal programs: the SAM.gov Assistance Listings (formerly the CFDA), public domain.

SAM.gov publishes every listing as one weekly CSV on a public download (no login, no key). This keeps the
programs a nonprofit can apply to (grants and cooperative agreements that name nonprofits as eligible, with money
obligated in the last three years), shapes each like a federal opportunity so the existing federal scorer ranks it,
and, at export time, links each to the Grants.gov opportunities already in the data by Assistance Listing number.

Only program facts are kept. The listings' contact blocks (names, emails, phones) are never read; the agency's own
website is the only contact kept (see CONTACT_FIELDS and the test that checks nothing personal gets through).

Run:  python -m grantmatch.assistance --out data/assistance.json.gz [--previous data/assistance.json.gz]
"""
from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import requests

SOURCE = ("https://s3.amazonaws.com/falextracts/Assistance%20Listings/datagov/"
          "AssistanceListings_DataGov_PUBLIC_CURRENT.csv")
PAGE = "https://sam.gov/data-services/Assistance%20Listings"
AGENT = "grant-matcher (github.com/RendellRich/grant-matcher)"
OBJECTIVE_CHARS = 300  # what the card shows
DESCRIPTION_CHARS = 1500  # what the scorer reads
ELIGIBILITY_CHARS = 500
# The recent years a program must have money in. Obligations are listed as "FY 25$1,000.00; FY 26 est $2,000.00".
# Fiscal years from this one on count as recent (FY26 is the latest actual year in the December 2026 file).
FIRST_RECENT_FY = 25

# Listings a reviewer read and found closed to a general nonprofit although their text names nonprofits (formula money to
# states, utilities, designated or named awardees, current partners only, individual awards). Checked against the extract.
EXCLUDED = {
    "20.219": "formula money to states; nonprofits only as subrecipients", "10.758": "electric and telephone cooperatives only",
    "10.854": "electric and telephone cooperatives and utilities only", "93.AG4": "individual training grants",
    "10.228": "Alaska Native and Native Hawaiian serving institutions only", "45.311": "Native Hawaiian nonprofits only",
    "66.456": "designated estuary programs only", "11.436": "named fisheries commissions", "11.437": "named fisheries commissions",
    "11.439": "named fisheries commissions", "66.508": "organizations designated under Title V", "66.518": "organizations designated under Title V",
    "15.011": "organizations designated under Title V", "15.019": "organizations designated under Title V", "15.070": "organizations designated under Title V",
    "15.072": "organizations designated under Title V", "15.079": "organizations designated under Title V", "15.089": "organizations designated under Title V",
    "11.611": "state-affiliated centers only", "11.045": "states and treaty tribes", "11.429": "a donation agreement, not a grant",
    "15.964": "9/11 memorial organizations only", "14.265": "named national 501(c)(3)s only",
}

# The listing's contact columns. They hold individual names, emails and phones, so they are never read.
CONTACT_FIELDS = ("Regional or Local Office (151)", "Headquarters Office (152)")

NONPROFIT = re.compile(r"non-?\s?profit|\bNGOs?\b|non-?governmental|501\s*\(c\)|tax-exempt", re.I)
# One named organization gets the award, or "nonprofit" means a government body, so nobody else can apply.
ONE_ENTITY = re.compile(r"only (?:1|one) eligible (?:entity|applicant|organization)|noncompetitive(?:ly)? (?:basis )?to the |"
                        r"non-?profit agency with authority|only (?:states|local governments)|"
                        r"limited/situational|situational basis|non-?profit (?:village )?consortia|small business(?:es)? (?:concerns? )?only|"
                        r"national (?:AI/AN|American Indian)[^.]{0,40}constituency|"
                        r"non-?profit[^.]{0,80}definition of (?:a |an )?(?:tribal|urban Indian)|"
                        r"only eligible applicant\b|eligibility is limited to the |single[- ]source|"
                        r"(?:award|contract)(?: [\w-]+){0,5} is made to an? non-?profit organization that administers|"
                        r"awarded to the [A-Z][\w&.' ]{2,60} (?:Foundation|Corporation|Association|Council|Society|Institute)\b", re.I)
HIGHER_ED = re.compile(r"non-?profit\s+(?:\d-year\s+)?(?:and\s+\d-year\s+)?(?:accredited\s+)?(?:institutions? of higher|universit|college|\d-year)\w*", re.I)
SUBAWARD = re.compile(r"sub-?recipients?|organization means|organization is defined|sub-?grant|sub-?award|partnership with|partner(?:s|ing)? with|in collaboration with|"
                      r"(?!x)x", re.I)
DIRECT = re.compile(r"non-?\s?profit[^.]{0,60}(?:may|can|are eligible to) apply|apply[^.]{0,40}non-?\s?profit", re.I)
BARRED = re.compile(r"non-?\s?profits?(?:\s+[\w-]+){0,3}\s+(?:(?:cannot|can't|may not) (?:apply|receive|be eligible|participate)|are not eligible|are ineligible)|"
                    r"not available (?:to|for)[^.]{0,60}(?:non-?governmental|non-?profit)", re.I)
C3 = re.compile(r"501\s*\(c\)\s*\(?3\)?", re.I)
NOT_A_GRANT = re.compile(r"\([^)]*loan|training, individual|individual (?:fellowship|training)", re.I)
FORMULA_ONLY = re.compile(r"FORMULA GRANTS?", re.I)
SBIR_TITLE = re.compile(r"SBIR|STTR|small business", re.I)
GRANTS = re.compile(r"GRANT|COOPERATIVE AGREEMENT", re.I)
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+|mailto:\S+")
PHONE = re.compile(r"(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}(?!\d)")
MAX_AWARD = 5_000_000_000  # a larger figure is a misread
SMALL = {"and", "of", "the", "for", "on", "in", "to", "a", "an"}


def scrub(text: str | None) -> str:
    """Plain one-line text with dashes made hyphens and any email or phone number taken out."""
    t = (text or "").replace("—", " - ").replace("–", "-").replace("�", "-").replace("\xa0", " ")
    t = re.sub(r"<[^>]+>", " ", t)
    t = EMAIL.sub("", t)
    t = PHONE.sub("", t)
    t = re.sub(r"[\x00-\x1f\x7f]", "", t.replace("\t", " ").replace("\n", " "))
    t = re.sub(r"\s+", " ", t).strip()
    return re.sub(r"^(?:Title:\s*|[^\w($\"']+)", "", t)


_ABBREV = re.compile(r"(?:\b(?:U\.S|Pub|U\.S\.C|C\.F\.R|P\.L|Pub\. L|Sec|No|Nos|Dept|Inc|St|e\.g|i\.e|vs)|[\s;(]\d{1,2})$")


def clip(text: str, n: int) -> str:
    """At most about n characters, ending at a sentence or a word, never at an abbreviation, citation or list number."""
    if len(text) <= n:
        return text
    cut = text[:n]
    stop = max((m.start() + 1 for m in re.finditer(r"[.;](?= )", cut) if not _ABBREV.search(cut[:m.start()])), default=-1)
    if stop >= n * 0.5:
        return cut[:stop].rstrip(";")
    cut = cut[:cut.rfind(" ")].rstrip(",;: ")
    while True:  # a word cut can land right after an abbreviation too
        m = re.search(r"\s\S*$", cut)
        if m and (_ABBREV.search(cut[:m.start() + len(m.group(0))].rstrip(".")) or re.search(r"[\s;(]\d{1,2}\.?$", cut)) and len(cut) > n // 2:
            cut = cut[:m.start()].rstrip(",;: ")
        else:
            cut = re.sub(r"(?:\s+(?:and|or|to|the|for|of|a|an|in|on|with|by|that|which|as|at|from|is|are))+$", "", cut)
            return cut + "..."


KEEP_UPPER = {"ONR", "HQ", "NAVSEA", "SPAWAR", "USAGM", "NIH", "NIST", "NOAA", "FEMA"}


def _word(w: str, first: bool) -> str:
    core = w.strip("()")
    if w.startswith("(") or any(c.isdigit() for c in core) or core in KEEP_UPPER or ("." in w and w.isupper()):
        return w
    if "-" in core and all(len(x) <= 4 for x in core.split("-")):
        return w
    return w.lower() if not first and w.lower() in SMALL else w.capitalize()


def agency_name(raw: str) -> str:
    """"U.S. FISH AND WILDLIFE SERVICE, INTERIOR, DEPARTMENT OF THE" becomes
    "U.S. Fish and Wildlife Service, Department of the Interior"; a name that already ends in the whole
    department ("..., DEPT OF DEFENSE") keeps it, and repeated parts are said once."""
    parts = [re.sub(r"\bDEPT\b", "DEPARTMENT", p.strip(), flags=re.I) for p in scrub(raw.replace("--", " - ")).split(",") if p.strip()]
    half = len(parts) // 2
    if len(parts) % 2 == 0 and [p.upper() for p in parts[:half]] == [p.upper() for p in parts[half:]]:
        parts = parts[:half]  # some listings give the whole name twice
    if len(parts) >= 2 and parts[-1].upper() in ("DEPARTMENT OF", "DEPARTMENT OF THE"):
        parts = parts[:-2] + [f"{parts[-1]} {parts[-2]}"]
    seen: list[str] = []
    for p in parts:
        if p.upper() not in (q.upper() for q in seen):
            seen.append(p)
    return " ".join(_word(w, i == 0) for i, w in enumerate(", ".join(seen).split()))


def amount(token: str, suffix: str) -> float:
    return float(token.replace(",", "")) * {"k": 1_000, "m": 1_000_000, "b": 1_000_000_000}.get(suffix[:1].lower(), 1)


_AMT = r"\$\s?(\d[\d,]*(?:\.\d+)?)\s?(million|thousand|billion|[KkMmBb](?![A-Za-z]))?"
_PAIR = re.compile(_AMT + r"\s*(?:to|-|through|and)\s*" + _AMT.replace(r"\$", r"\$?"))
_UPTO = re.compile(r"(?:up to|maximum of|not (?:to )?exceed|no more than|more than|as much as)\s*" + _AMT, re.I)


def award_range(text: str) -> tuple[float | None, float | None]:
    """(floor, ceiling) from "$15,000 to $1.5M. Average $200,000" or "up to $50,000"; (None, None) otherwise."""
    t = scrub(text)
    if re.search(r"cumulative", t, re.I):
        return None, None
    m = _PAIR.search(t)
    if m:
        lo, hi = sorted((amount(m.group(1), m.group(2) or ""), amount(m.group(3), m.group(4) or "")))
        return (lo or None), (hi if 0 < hi <= MAX_AWARD else None)
    m = _UPTO.search(t)
    return (None, amount(m.group(1), m.group(2) or "") or None) if m else (None, None)


def obligations(text: str) -> dict[str, float]:
    """Dollars per fiscal year, summed over the listing's kinds of assistance: {"FY 25": 169198986.0}."""
    out: dict[str, float] = {}
    for yr, val in re.findall(r"FY\s*(\d{2,4})(?:\s*est)?\s*\$([\d,]+(?:\.\d+)?)", text or ""):
        out[f"FY {yr[-2:]}"] = out.get(f"FY {yr[-2:]}", 0.0) + float(val.replace(",", ""))
    return out


def funded_recently(text: str) -> bool | None:
    """True when any year from FY25 on (actual or the listing's own estimate) has money, False when none does,
    None when the listing gives no figures (kept, but counted apart)."""
    by_year = obligations(text)
    if not by_year:
        return None
    return any(v > 0 for y, v in by_year.items() if int(y[3:]) >= FIRST_RECENT_FY)


def only_loans(obligation_text: str) -> bool:
    """True when every kind of assistance the listing obligates money for is a loan or insurance."""
    kinds = re.findall(r"\(([^)]+)\)\s*FY", obligation_text or "")
    return bool(kinds) and all(re.search(r"loan|insurance", k, re.I) for k in kinds)


def nonprofit_eligible(text: str, objectives: str = "") -> bool:
    """Nonprofits can apply directly: named in the eligibility prose outside any sentence about subrecipients, with
    no bar, and no single named awardee."""
    direct = " ".join(x for x in re.split(r"(?<=[.;])\s+", HIGHER_ED.sub(" ", text)) if not SUBAWARD.search(x))
    return (bool(NONPROFIT.search(direct)) and not BARRED.search(text)
            and not ONE_ENTITY.search(text) and not ONE_ENTITY.search(objectives))


TLDS = {"gov", "mil", "org", "com", "edu", "net", "us", "int", "info", "biz", "co"}


def website(value: str) -> str:
    """The agency's own website, or "" when the field holds anything but a clean web address (not SAM.gov or
    Grants.gov, which are not the agency's page)."""
    v = (value or "").strip().split()[0].rstrip(".,;)") if (value or "").strip() else ""
    p = urlparse(v)
    host = p.netloc.lower()
    ok = (p.scheme in ("http", "https") and re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", host) and host.rsplit(".", 1)[1] in TLDS
          and not host.endswith(("grants.gov", "sam.gov")))
    return v if ok else ""


_MATCH = re.compile(r"match|cost[- ]shar|non-?federal (?:share|funds)|federal share|local share|share of the cost|must contribute|"
                    r"contribut\w+ to the cost|\d+ percent|1:1", re.I)
_NO_MATCH = re.compile(r"encourag|voluntar|recommend|no matching|not applicable|\bno (?:statutory )?(?:match|cost)|not (?:required|a requirement)|does not (?:require|have)|none\b", re.I)


def cost_sharing(text: str) -> tuple[bool, bool]:
    """(match required, unstated), from the sentences that talk about matching. A program whose listing says
    matching is not applicable asks for none; one that never mentions it is "unstated" and asks for none either."""
    text = re.sub(r"MOE requirements.*", "", scrub(text))  # maintenance of effort is not a match
    sentences = [s for s in re.split(r"(?<=[.;])\s*(?=[A-Z])", text) if _MATCH.search(s)]
    if any(not _NO_MATCH.search(s) for s in sentences):
        return True, False
    return False, not sentences


def normalize(row: dict) -> dict:
    types = [scrub(t).title() for t in re.split(r"[;\n]", row["Types of Assistance (060)"]) if t.strip()]
    eligibility = scrub(row["Applicant Eligibility (081)"])
    objectives = scrub(row["Objectives (050)"])
    lo, hi = award_range(row["Range and Average of Financial Assistance (123)"])
    # A formula program's range is what states get, and "ranged from $0" is the whole program's history.
    if FORMULA_ONLY.fullmatch(row["Types of Assistance (060)"].strip()) or re.search(r"ranged from", row["Range and Average of Financial Assistance (123)"], re.I):
        lo = hi = None
    # Figures under $1,000 are per-person amounts ("$75 per student"), not what a program awards.
    lo, hi = (lo if lo and lo >= 1_000 else None), (hi if hi and hi >= 1_000 else None)
    shared, unstated = cost_sharing(row["Formula and Matching Requirements (101)"])
    number = row["Program Number"].strip()
    return {
        "id": number, "number": number, "title": scrub(row["Program Title"]), "popular_name": scrub(row["Popular Name (020)"]),
        "agency_code": "", "agency": agency_name(row["Federal Agency (030)"]), "status": "posted", "close_date": None,
        "award_ceiling": hi, "award_floor": lo,
        "cost_sharing": shared, **({"cost_sharing_unstated": True} if unstated else {}),
        # SAM.gov gives eligibility as prose. A named 501(c)(3) is code 12; "nonprofits" alone is 12 and 13.
        "applicant_types": ["12"] if C3.search(eligibility) else ["12", "13"],
        "categories": [], "category_labels": [],
        "description": clip(objectives, DESCRIPTION_CHARS), "objectives": clip(objectives, OBJECTIVE_CHARS),
        "eligibility_text": clip(eligibility, ELIGIBILITY_CHARS),
        "assistance": "; ".join(dict.fromkeys(types)),
        "agency_site": website(row["Website Address (153)"]),
        "url": row["URL"].strip(),
        "published": scrub(row["Published Date"]),
    }


def build_records(rows: list[dict]) -> tuple[list[dict], dict]:
    """The nonprofit-eligible programs and a count of what each step left out."""
    counts = {"total": len(rows), "grants_or_agreements": 0, "nonprofit_eligible": 0, "no_recent_money": 0, "no_figures_kept": 0}
    out: list[dict] = []
    seen: set[str] = set()
    for row in rows:
        if row["Program Number"].strip() in EXCLUDED or SBIR_TITLE.search(row["Program Title"]) or only_loans(row["Obligations (122)"]):
            continue
        if not GRANTS.search(row["Types of Assistance (060)"]) or NOT_A_GRANT.search(row["Types of Assistance (060)"] + " " + row["Program Title"]):
            continue
        counts["grants_or_agreements"] += 1
        if not nonprofit_eligible(row["Applicant Eligibility (081)"], row["Objectives (050)"]):
            continue
        # A formula program's money goes to states unless its text says nonprofits apply themselves.
        if FORMULA_ONLY.fullmatch(row["Types of Assistance (060)"].strip()) and not DIRECT.search(row["Applicant Eligibility (081)"]):
            continue
        counts["nonprofit_eligible"] += 1
        money = funded_recently(row["Obligations (122)"])
        if money is False:
            counts["no_recent_money"] += 1
            continue
        if money is None:
            counts["no_figures_kept"] += 1
        rec = normalize(row)
        if not rec["url"].startswith("https://sam.gov/") or rec["id"] in seen or not rec["title"]:
            continue
        seen.add(rec["id"])
        out.append(rec)
    counts["kept"] = len(out)
    return out, counts


def read_csv(raw: bytes) -> list[dict]:
    csv.field_size_limit(10 ** 9)
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("cp1252", errors="replace")  # the file is Windows-1252
    return list(csv.DictReader(io.StringIO(text, newline="")))


# Administrative notices under a program's number (NIH revisions, supplements, change of recipient) are not calls to apply.
ADMIN_NOTICE = re.compile(r"single source|limited competition|existing award|supplemental|continuation (?:of|and)|renewal of|\bRFI\b|special notice|notice of intent|competing continuation|continuation of solicitation|successor-in-interest|\(type [3-9]\b|award extension|change of recipient|administrative supplement|competitive revision|\brevisions?\b|\bsupplements?\b", re.I)
GENERAL_FROM = 10  # an announcement listing this many Assistance Listing numbers covers a field, not one program
NIH_GENERAL_FROM = 4  # NIH announcements (PA-, PAR-, RFA-, NOT-) are shared by institutes sooner
# An individual's fellowship, scholarship or career award is not a call for a nonprofit.
INDIVIDUAL_CALL = re.compile(r"fellowships?|scholarships?|scholar'?s|investigator award|early career|\bKS1\b|career (?:development|transition)|\b[KF]\d\d\b|graduate (?:student|research)|"
                             r"NSTGRO|early independence|new innovator|pioneer award|predoctoral|postdoctoral", re.I)
FAR_OFF = "2040"  # a close date this far out is a placeholder


def link_open(programs: list[dict], opportunities: list[dict], today: str | None = None) -> int:
    """Adds "open_calls" to each program: the Grants.gov opportunities (open or forecast) that list its Assistance
    Listing number. Returns how many programs have one."""
    by_aln: dict[str, list[dict]] = {}
    for o in opportunities:
        for aln in o.get("aln") or []:
            by_aln.setdefault(str(aln).strip(), []).append(o)
    linked = 0
    today = today or date.today().isoformat()
    one_year_ago = f"{int(today[:4]) - 1}{today[4:]}"  # an undated call opened longer ago than this is long past
    for p in programs:
        calls = sorted(({"id": str(o["id"]), "number": o.get("number", ""), "title": scrub(o.get("title")), "status": o.get("status", ""),
                         "close_date": o.get("close_date"), "url": o.get("url", ""),
                         **({"general": True} if len(o.get("aln") or []) >= (NIH_GENERAL_FROM if re.match(r"(?:PA|PAR|RFA|NOT)-", o.get("number") or "") else GENERAL_FROM) else {})}
                        for o in by_aln.get(p["number"], [])
                        if not (o.get("close_date") and str(o["close_date"]) < today)
                        and not ADMIN_NOTICE.search(o.get("title") or "") and not INDIVIDUAL_CALL.search(o.get("title") or "")
                        and not str(o.get("close_date") or "") >= FAR_OFF
                        and not (not o.get("close_date") and str(o.get("open_date") or "9999") < one_year_ago)),
                       key=lambda c: (c.get("general", False), c["status"] != "posted", c["close_date"] or "9999", c["id"]))
        if calls:
            p["open_calls"] = calls
            linked += 1
        else:
            p.pop("open_calls", None)
    return linked


# Grants.gov's own eligibility codes: 12 nonprofits with 501(c)(3) status, 13 nonprofits without it, 99 unrestricted.
NONPROFIT_CODES = ("12", "13", "99")
HISTORY_DAYS = 730  # "recent" means a Grants.gov opportunity opened or forecast in the last 24 months
BASIS = "Recent Grants.gov calls for this program were open to nonprofits."


def verify(programs: list[dict], opportunities: list[dict], today: str | None = None) -> list[dict]:
    """The programs whose nonprofit eligibility Grants.gov's structured code field backs up: at least one opportunity
    listing the program's Assistance Listing number, opened (or forecast) in the last 24 months, whose applicant
    codes include 12, 13 or 99. Notices that are not calls (revisions, supplements) and individual awards don't count.
    The program's applicant codes become those codes, and "basis" says how many opportunities back it. The data holds
    open and forecast opportunities only (no closed history), so that is all it can use."""
    today = today or date.today().isoformat()
    cutoff = date.fromisoformat(today).fromordinal(date.fromisoformat(today).toordinal() - HISTORY_DAYS).isoformat()
    by_aln: dict[str, list[dict]] = {}
    for o in opportunities:
        if ADMIN_NOTICE.search(o.get("title") or "") or INDIVIDUAL_CALL.search(o.get("title") or ""):
            continue
        if not set(o.get("applicant_types") or []) & set(NONPROFIT_CODES):
            continue
        # Recent means opened (or forecast) in the last 24 months; a forecast with no open date counts only while its due date is ahead.
        if o.get("open_date"):
            if str(o["open_date"]) < cutoff:
                continue
        elif not (o.get("status") == "forecasted" and str(o.get("close_date") or "") >= today):
            continue
        for aln in o.get("aln") or []:
            by_aln.setdefault(str(aln).strip(), []).append(o)
    kept = []
    for p in programs:
        backing = by_aln.get(p["number"], [])
        if not backing:
            continue
        codes = sorted({c for o in backing for c in o["applicant_types"] if c in NONPROFIT_CODES})
        kept.append({**p, "applicant_types": codes, "basis": {"calls": len(backing), "latest": max(str(o.get("open_date") or "") for o in backing)}})
    return kept


def build(out: Path, previous: Path | None = None, session: requests.Session | None = None) -> bool:
    """Downloads the listings and writes the data file. Returns False, writing nothing, when SAM.gov's file has not
    changed since the previous data file was made (it updates weekly)."""
    http = session or requests.Session()
    http.headers["User-Agent"] = AGENT
    head = http.head(SOURCE, timeout=60, allow_redirects=True)
    head.raise_for_status()
    modified = head.headers.get("Last-Modified", "")
    if previous and previous.exists() and modified:
        try:
            if json.loads(gzip.decompress(previous.read_bytes())).get("source_modified") == modified:
                print("SAM.gov's listings have not changed since the last run; nothing to do")
                return False
        except (OSError, ValueError):
            pass
    res = http.get(SOURCE, timeout=300)
    res.raise_for_status()
    rows = read_csv(res.content)
    if len(rows) < 2000:  # the file has about 2,900 listings; a short one is a broken download
        raise RuntimeError(f"Only {len(rows)} listings in the file; keeping the previous data")
    records, counts = build_records(rows)
    payload = {"fetched_at": datetime.now(timezone.utc).isoformat(timespec="minutes"), "source_modified": modified,
               "source": "SAM.gov Assistance Listings (public data extract)", "page": PAGE, "counts": counts, "programs": records}
    out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(out, "wt", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    print(f"wrote {len(records)} programs to {out}: {counts}")
    return True


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default="data/assistance.json.gz", type=Path)
    ap.add_argument("--previous", type=Path, default=None, help="skip the work when SAM.gov's file is unchanged since this one")
    args = ap.parse_args()
    if not build(args.out, args.previous):
        sys.exit(0)


if __name__ == "__main__":
    main()
