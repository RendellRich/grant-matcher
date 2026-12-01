"""Write the data the static site reads: records as JSON and embeddings as raw float16 rows.

The site in web/ scores in the browser, so it needs the same records and vectors the Streamlit app
loads. Sources are the data-latest release assets, falling back to the snapshot in data/.

Run:
  python -m grantmatch.export_web web/public/data
"""
from __future__ import annotations

import gzip
import io
import json
import argparse
import re
import zlib
from datetime import date
from pathlib import Path

import numpy as np
import requests

from . import embed
from . import corporate
from . import funders, noncommercial, peerorgs
from .coverage import bmf_rows
from . import local as local_programs
from .states import STATE_PROGRAMS, STATES, catalogs, held
from .skipped import load_decisions
from .display import (assistance_label, bracket_caps, format_address, present, shouting, tidy_name, tidy_text,
                      record_website_problem)

RELEASE = "https://github.com/RendellRich/grant-matcher/releases/download/data-latest/"
AGENT = "grant-matcher (github.com/RendellRich/grant-matcher)"
LOCAL = Path(__file__).resolve().parent.parent / "data"

# The examples on the page are scored before any model download, from vectors made here with the same
# model and text the browser would use (mission, a space, then the key words).
EXAMPLES = {
    "literacy": {
        "label": "Youth reading program", "org_type": "education",
        "mission": "We run a free after-school reading program that pairs elementary students who are behind in "
                   "reading with trained volunteer tutors, and we send home books and activities families can use together.",
        "keywords": "literacy, reading, tutoring, elementary, children, students, after school, volunteers, families, low-income",
        "categories": ["ED", "HU", "ISS"], "state": "FL", "cities": "",
    },
    "food": {
        "label": "Community food pantry", "org_type": "human_services",
        "mission": "We run a volunteer food pantry and weekend meal program for families facing food insecurity in our county.",
        "keywords": "food insecurity, food bank, pantry, nutrition, hunger, meals, families, low-income, community",
        "categories": ["FN", "ISS", "CD"], "state": "FL", "cities": "",
    },
    "arts": {
        "label": "Youth arts program", "org_type": "arts",
        "mission": "We offer free after-school music and visual arts classes for middle and high school students in under-served neighborhoods.",
        "keywords": "arts, music, art education, youth, students, after school, creative, under-served",
        "categories": ["AR", "ED", "HU"], "state": "FL", "cities": "",
    },
}


LOCAL_ONLY = False
STUBS: dict[str, list[dict]] = {}  # non-commercial sources' facts-only listings, by state


def fetch(name: str, local: str | None = None) -> bytes | None:
    if LOCAL_ONLY:
        path = LOCAL / (local or name)
        return path.read_bytes() if path.exists() else None
    try:
        r = requests.get(RELEASE + name, timeout=60, headers={"User-Agent": AGENT})
        if r.ok:
            return r.content
    except requests.RequestException:
        pass
    path = LOCAL / (local or name)
    return path.read_bytes() if path.exists() else None


def foundation_states() -> list[str]:
    """The states with foundation files: the release's list when there is one, else the snapshot in data/."""
    local = {p.name.split(".")[0] for d in ("foundations", "community") for p in (LOCAL / d).glob("*.json.gz")}
    raw = None if LOCAL_ONLY else fetch("states.json")
    try:
        listed = set(json.loads(raw)) if raw else set()
    except ValueError:
        listed = set()
    return sorted(listed | local)


def website_cycles() -> dict[str, dict]:
    """What each foundation's website said at the last weekly check (grantmatch.cycles), by EIN, with the
    check's date as "at". Display only: scores never read it. Sites that said nothing or couldn't be
    reached are left out."""
    raw = None if LOCAL_ONLY else fetch("cycles.json.gz")
    if not raw:
        return {}
    try:
        payload = json.loads(gzip.decompress(raw))
    except (OSError, ValueError):
        return {}
    at = str(payload.get("checked_at", ""))[:10]
    return {ein: {**r, "at": at} for ein, r in (payload.get("sites") or {}).items()
            if isinstance(r, dict) and r.get("s") in ("open", "deadline", "closed", "apply")}


def link_checks() -> dict[str, dict]:
    """The weekly freshness check's results for the links it checked (grantmatch/freshness.py), from the page
    watch's published state file. Empty until a check has been published."""
    raw = fetch("watch-state.json.gz")
    if not raw:
        return {}
    try:
        links = (json.loads(gzip.decompress(raw)).get("_freshness") or {}).get("links")
    except (OSError, ValueError, EOFError, AttributeError, zlib.error):
        return {}
    return links if isinstance(links, dict) else {}


def stamp(records: list[dict], read_at: str, links: dict[str, dict] | None = None) -> list[dict]:
    """Display only, scores never read it: "_checked" is when the record's source was read (a hand-kept entry's
    own checked date, else the data file's fetched_at), and "_link"/"_link_at" are its link's last check, when
    the freshness check could tell whether it opens."""
    for r in records:
        at = r.get("checked") or read_at
        if at:
            r["_checked"] = at
        got = (links or {}).get(r.get("url") or "")
        if isinstance(got, dict) and got.get("s") in ("ok", "dead"):
            r["_link"], r["_link_at"] = got["s"], got.get("d", "")
    return records


def stamp_company_links(records: list[dict], links: dict[str, dict]) -> None:
    """Marks a company program whose page didn't open at the last check (data/corporate.json)."""
    for r in records:
        program = (r.get("_corp") or {}).get("program")
        if program and (links.get(program.get("url") or "") or {}).get("s") == "dead":
            program["link"] = "dead"


def national_programs(corp: dict[str, dict], cycles: dict[str, dict]) -> dict[str, tuple[dict, np.ndarray]]:
    """The record and vector of each company foundation with a national program (grantmatch/corporate.py),
    read from its home state's files, so it can be shown in every state the program serves."""
    out: dict[str, tuple[dict, np.ndarray]] = {}
    for home in sorted({e["home"] for e in corp.values() if e.get("serves")}):
        for prefix in ("foundations", "community"):
            raw = fetch(f"{prefix}-{home}.json.gz", f"{prefix}/{home}.json.gz")
            if not raw:
                continue
            wanted = {ein for ein, e in corp.items() if e.get("serves") and e["home"] == home}
            payload = json.loads(gzip.decompress(raw))
            found = [r for r in payload["foundations"] if str(r.get("ein")) in wanted]
            if not found:
                continue
            stamp(found, payload.get("fetched_at", ""))
            ids, vecs = vectors(fetch(f"{prefix}-{home}.npz", f"{prefix}/{home}.npz"))
            row = {e: i for i, e in enumerate(ids)}
            for rec in found:
                ein = str(rec["ein"])
                if ein not in row:
                    continue
                rec.setdefault("kind", "Private foundation" if prefix == "foundations" else rec.get("kind"))
                tidy_foundation(rec)
                if cycles.get(ein):
                    rec["_cycle"] = cycles[ein]
                rec["_corp"] = corporate.overlay(corp[ein])
                out[ein] = (rec, vecs[row[ein]])
    return out


def vectors(raw: bytes | None) -> tuple[list[str], np.ndarray]:
    if not raw:
        return [], np.zeros((0, 384), dtype=np.float16)
    data = np.load(io.BytesIO(raw), allow_pickle=False)
    return [str(i) for i in data["ids"].tolist()], data["vecs"].astype(np.float16)


def tidy_foundation(rec: dict) -> dict:
    """Display copies of the raw IRS text, made by grantmatch.display so the site and the app agree.
    Fields starting with _ are for display only; scoring reads the raw fields."""
    apply = rec.get("apply") if isinstance(rec.get("apply"), dict) else {}
    rec["_name"] = tidy_name(rec.get("name"))
    rec["_city"] = tidy_name(rec.get("city"), "city")
    rec["_city_title"] = str(rec.get("city")).title()  # the scorer's own wording ("Based in Tampa")
    rec["_mission"] = tidy_text(rec.get("mission"))
    rec["_apply"] = {
        "contact": tidy_name(apply.get("contact")), "phone": present(apply.get("phone") or rec.get("phone")),
        "email": present(apply.get("email")).lower(), "address": format_address(apply.get("address"), rec.get("city", "")),
        "materials": tidy_text(apply.get("materials")), "deadlines": tidy_text(apply.get("deadlines")),
        "restrictions": tidy_text(apply.get("restrictions")),
        **{k: apply[k] for k in ("listed", "dropped") if apply.get(k)},  # set already when the source file was scrubbed
    }
    for g in rec.get("sample_grants") or []:
        if isinstance(g, dict):
            g["_to"], g["_city"] = tidy_name(g.get("to")), tidy_name(g.get("city"), "city")
            g["_city_title"] = str(g.get("city", "")).title()
            g["_purpose"] = tidy_text(g.get("purpose"))
    if record_website_problem(rec):  # not published at all: it may be a person's email address
        rec["website"] = ""
    site = present(rec.get("website"))
    rec["_site"] = (site.lower() if shouting(site) else site) if site and " " not in site.strip() and "." in site else ""
    return rec


BROKEN_APOSTROPHE = re.compile(r"(?<=\w)[\ufffd\u00bf](?=s\b)")


def fix_title(text: str) -> str:
    """Display only: some source titles carry U+FFFD or an inverted question mark where an apostrophe was."""
    return BROKEN_APOSTROPHE.sub("\u2019", text or "")


def tidy_program(rec: dict) -> dict:
    rec["_title"] = fix_title(bracket_caps(rec.get("title")))
    rec["_assist"] = assistance_label(rec.get("assistance"))
    return rec


def apply_reviews(records: list[dict], source: str, decisions: dict) -> int:
    """Review decisions in data/skip-review.csv for state programs. `show` puts back a program the filter hid
    as not open to nonprofits, with the reviewer's note at the front of who can apply; `hide` takes off one
    the state lists as open to nonprofits that they can't really use; `confirmed` replaces a guess on a shown
    program ("read the notice") with what a reviewer found in the notice. Returns how many changed."""
    changed = 0
    for r in records:
        d = decisions.get((source, r.get("id", "")))
        decision = (d or {}).get("decision", "").strip().lower()
        if decision == "show" and r.get("nonprofit_eligible") is False:
            r["nonprofit_eligible"] = True
            note = (d.get("note") or "").strip()
            r["applicant_types"] = f"Shown after review: {note} " + (r.get("applicant_types") or "")
            changed += 1
        elif decision == "hide" and r.get("nonprofit_eligible") is not False:
            r["nonprofit_eligible"] = False
            changed += 1
        elif decision == "confirmed" and r.get("nonprofit_eligible") is not False and (d.get("note") or "").strip():
            r["applicant_types"] = f"Checked against the notice: {d['note'].strip()}"
            changed += 1
    return changed


def program_vectors(records: list[dict], raw: bytes | None) -> tuple[list[str], np.ndarray]:
    """Vectors for every record, in record order. The published vectors are used where they exist; a record
    without one (the vectors file is missing, or older than the records) is embedded here."""
    from .rank_more import florida_doc
    have: dict[str, np.ndarray] = {}
    if raw:
        ids, vecs = vectors(raw)
        have = dict(zip(ids, vecs))
    missing = [r for r in records if r["id"] not in have]
    if missing:
        new = embed.embed_texts([florida_doc(r)[:2000] for r in missing]).astype(np.float16)
        have.update(zip((r["id"] for r in missing), new))
    ids = [r["id"] for r in records]
    stacked = np.stack([have[i] for i in ids]).astype(np.float16) if ids else np.zeros((0, 384), dtype=np.float16)
    return ids, stacked


# ---------------- personal data: nothing shipped names a person or gives a way to reach one ----------------
# web/src/contact.ts's rules (looksLikePerson, namesAPerson, withoutContacts, withoutCareOf) applied here, so the files
# themselves are clean and not only the cards. No contact name, email, phone or mailing address is shipped at all, which is
# stricter than contact.ts's businessEmail and phone rule. tests/test_pii.py checks the output.
# shortcut: rules find names by cues and shapes, not a name list; a bare name in running text with no cue gets through.
EMAIL_IN_TEXT = re.compile(r"(?:mailto:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)*|\b[\w.+-]+\s?@\s?[\w-]+\s?\.\s?(?:com|org|net|edu|gov|us)\b", re.I)
PHONE_IN_TEXT = re.compile(r"(?<![\w$,.])(?:\+?1[-. ]?)?(?:\(\d{3}\)\s*|\d{3}[-. ])\d{3}[-. ]?\d{4}(?!\d)|\b\d{3}-\d{4}\b")
# The how-to-apply text of a return also holds numbers run together or spaced ("8135551234", "555 1234").
PHONE_IN_RETURN = re.compile(PHONE_IN_TEXT.pattern + r"|\(?\b\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b|\b\d{3}[-. ]\d{4}\b")
MAILING = re.compile(r"\bp\.?\s?o\.?\s*(?:box|drawer)\b|\bpost office (?:box|drawer)\b|\bc/o\b|\battn\b|\battention(?: of|\s*:)", re.I)
STREET = re.compile(r"(?<![\d,$.:])\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Za-z0-9.'-]+\s+){0,3}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|"
                    r"boulevard|ct|court|way|pl|place|pkwy|parkway|hwy|highway|cir|circle|trl|trail|ter|terrace)\b", re.I)
STATE_ZIP = re.compile(r"\b(?:A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|"
                       r"V[AT]|W[AIVY])\s+\d{5}(?:-\d{4})?\b", re.I)
SPELLED_EMAIL = re.compile(r"\b\w+\s+at\s+\w+\s+dot\s+(?:org|com|net|edu|us)\b", re.I)
BUSINESS = re.compile(r"\b(?:p\.?\s?o\.?\s*(?:box|drawer)|post office (?:box|drawer)|box\s+\d+|suite\s+#?\w+|ste\.?\s*#?\d+\w*|"
                      r"\d+(?:st|nd|rd|th)\s+floor|floor\s+\d+|llp|llc|cpa|law (?:office|firm)|attorneys?)\b|\bn\.a\.|& co\b|"
                      r"\b(?:bank|trust (?:co|company|dept|department|services)|associates|advis\w*|wealth|partners)\b", re.I)
ORG_WORD = re.compile(r"\b(?:family|found\w*|fund|trust|bank|inc|llc|llp|corp|company|co|church|association|assn|society|committee|"
                      r"office|dept|department|council|management|services|board|community|united|way|institute|center|centre|"
                      r"national|group|partners|advis\w*|wealth|cpa|ministries|league|club|charit\w*|program|programs|grants|n\.?a)\b", re.I)
CUE = re.compile(r"\b(?:contact|attn\.?|attention|request(?:s)? from|submitted to|addressed to|letter to|c/o|care of|mr\.?|mrs\.?|"
                 r"ms\.?|miss|dr\.?|call|write to|send to|see)\s*:?\s+((?:[A-Za-z][A-Za-z.'-]*)(?:\s+[A-Za-z][A-Za-z.'-]*){0,2})", re.I)
STRONG_CUE = re.compile(r"\b(?:attention of|contacting|contract|trustee|obtained from|available from|forwarded to|directed to|mailed to|"
                        r"mail to|contact|call|write to|letter to|send to|ask for|attn\.?|attention|requests? from|submitted to|"
                        r"addressed to|c/o|care of|mr\.?|mrs\.?|ms\.?|miss|dr\.?)(?=\s*:?\s+([a-z][a-z.'-]*))", re.I)
NOT_NAME = set(("us the our a an any this that them their trustees trustee board office foundation grant grants grantmaker website web "
    "site directly in at to by for with of on and or if as we you your it its all each one none no not form application "
    "applications proposal proposals letter letters request requests organization organizations please above below attached "
    "information info details email mail phone telephone address president director executive administrator committee officer "
    "officers secretary treasurer manager staff bank company trust department dept person name names instructions schedule "
    "listed line lines box number e-mail before after annually when who what how nothing anyone everyone him her questions "
    "dates date deadlines representative contribution contributions donor donors fund funds foundation's regarding about "
    "concerning prior is are be should must may can will would upon regular paper written writing online internet program "
    "programs charities charity nonprofits non-profit nonprofit qualified eligible interested public local tax-exempt exempt "
    "individuals groups agencies churches schools panel member members applicant applicants guidelines page pages section").split())
OFFICE_HELD = re.compile(r"([A-Za-z.'-]+)\s+([A-Za-z.'-]+),\s*(?:co-?)?(?:trustee|president|director|treasurer|secretary|chair\w*)\b", re.I)
TITLE_WORD = re.compile(r"(?:mr|mrs|ms|miss|dr)\.?$", re.I)
# For long texts, where contact.ts's cues would drop too much: a title before a capitalised name, or "contact First Last".
HONORIFIC = re.compile(r"\b(?:Mr|Mrs|Ms|Miss|Dr|Rev)\.?\s+(?!Martin Luther King)[A-Z][a-z]+")  # the holiday is not a contact
NAMED_CONTACT = re.compile(r"\b(?i:contact|call|e-?mail|attention|attn\.?)\s*:?\s+([A-Z][a-z]+)\s+(?:[A-Z]\.\s+)?[A-Z][A-Za-z'-]{2,}")


NAME = r"(?:(?:Dr|Mr|Mrs|Ms)\.?\s+)?[A-Z][a-z][A-Za-z'-]*\s+(?:[A-Z]\.\s*)?[A-Z][a-z'][A-Za-z'-]*"
ROLE = r"(?:Specialist|Officer|Coordinator|Manager|Administrator|Analyst)"
# "questions may be directed to First Last", "First Last, Grants Specialist", "Grants Officer: First Last", and a name left
# before the empty brackets its email or phone came out of.
REACH = re.compile(rf"(?i:\b(?:questions?|inquiries|directed|addressed|submitted|sent|reach)\b)[^.;]{{0,60}}?\b(?i:to|contact)\s*:?\s+{NAME}"
                   rf"|\b{NAME},\s*[^.,;]{{0,40}}\b{ROLE}\b|\b{ROLE}\s*[:,]\s*{NAME}|\b{NAME}\s*(?:,\s*)?(?:at\s*)?\(\s*\)"
                   rf"|\b{NAME},?\s+(?:at|by (?:e-?mail|phone))\s*(?:[.;]|$| or\b)"
                   # a contact block ("Point of Contact ... Email:"), whatever order its names and titles come in
                   r"|\b(?i:points? of contact)\b|\bPOC\b|\b(?i:e-?mail|phone)\s*:|\b(?i:contact),?\s+" + NAME)
# "Last, First (some university)": how a scholarship paid to one person is often written
LAST_FIRST = re.compile(r"^\s*[A-Za-z'-]+,\s*[A-Za-z'-]+(?:\s+[A-Za-z]\.?)?\s*\([^)]*(?:\b(?:univ\w*|college|school|institute|academy)|\bu\.? ?of\b)", re.I)


def without_contacts(text: str, phones: re.Pattern = PHONE_IN_TEXT) -> str:
    out = phones.sub("", EMAIL_IN_TEXT.sub("", text))
    if out == text:
        return text
    return re.sub(r"\s+([.,;])", r"\1", re.sub(r"[ \t]{2,}", " ", out)).strip()


def looks_like_person(contact: str) -> bool:
    c = " ".join(re.split(r"\s+[-–—]\s+|,", str(contact or ""))[0].split())
    if re.match(r"(?:mr|mrs|ms|miss|dr|rev|hon)\.?\s+[A-Za-z]", c, re.I):
        return True
    if not c or re.search(r"\d", c) or ORG_WORD.search(c) or BUSINESS.search(c):
        return False
    words = c.split(" ")
    return 1 <= len(words) <= 5 and all(re.fullmatch(r"[A-Za-z][A-Za-z.'-]*", w) for w in words)


def names_a_person(text: str, contact: str = "") -> bool:
    """contact.ts namesAPerson: a street, a state and ZIP, a name after a cue, or the return's own contact name."""
    t = str(text or "")
    if not t:
        return False
    if STREET.search(t) or STATE_ZIP.search(t) or SPELLED_EMAIL.search(t):
        return True
    if any(m.group(1).lower().rstrip(".") not in NOT_NAME for m in STRONG_CUE.finditer(t)):
        return True
    for m in CUE.finditer(t):
        cue = m.group(0)[:len(m.group(0)) - len(m.group(1))].lower().strip()
        words = m.group(1).split()
        first = words[0]
        if re.match(r"(?:mr|mrs|ms|miss|dr)\b", cue) and first.lower() not in NOT_NAME:
            return True
        if re.match(r"[A-Z]", first) and first.lower().rstrip(".") not in NOT_NAME and not TITLE_WORD.match(first):
            return True
        if TITLE_WORD.match(first) and len(words) > 1 and re.match(r"[A-Z]", words[1]):
            return True
    if any(m.group(1).lower() not in NOT_NAME and m.group(2).lower() not in NOT_NAME for m in OFFICE_HELD.finditer(t)):
        return True
    if looks_like_person(contact):
        lower = t.lower()
        parts = [w for w in re.split(r"[^a-z'-]+", str(contact).split(",")[0].lower()) if len(w) >= 3 and w not in ("and", "the")]
        if parts and sum(w in lower for w in parts) >= min(2, len(parts)):
            return True
        surname = parts[-1] if parts else ""
        if surname and surname not in NOT_NAME and re.search(rf"\b{re.escape(surname)}\b", lower):
            return True
    return False


def _holds_contact(text: str, contact: str) -> bool:
    """Both a person's name words from the return's contact field appear in the text."""
    if ORG_WORD.search(contact) or BUSINESS.search(contact):
        return False
    words = {w for w in re.findall(r"[a-z']{3,}", contact.lower()) if w not in NOT_NAME and w not in ("and", "mrs", "rev", "hon")}
    return len(words) >= 2 and sum(bool(re.search(rf"\b{re.escape(w)}\b", text.lower())) for w in words) >= 2


def return_text(value, contact: str = "") -> str:
    """A short free-text field from a return: contacts taken out, "" when what is left names a person or a mailing address."""
    clean = without_contacts(str(value or ""), PHONE_IN_RETURN)
    return "" if (MAILING.search(clean) or HONORIFIC.search(clean) or LAST_FIRST.search(clean) or _holds_contact(clean, contact)
                  or names_a_person(clean, contact)) else clean


def _reaches_a_person(text: str) -> bool:
    return bool(MAILING.search(text) or STREET.search(text) or HONORIFIC.search(text) or REACH.search(text)
                or any(m.group(1).lower() not in NOT_NAME for m in NAMED_CONTACT.finditer(text)))


def _no_empty_brackets(text: str, original: str) -> str:
    return text if text == original else re.sub(r"[ \t]*\(\s*\)", "", text)


def long_text(value: str) -> str:
    """A long text from a catalog, notice or website: contacts taken out, and each sentence or line that gives a mailing
    address or names a person to reach is dropped. The rest is kept."""
    clean = without_contacts(value)
    if not _reaches_a_person(clean):
        return _no_empty_brackets(clean, value)
    parts = re.split(r"((?<=[.!?;])(?<!Mr\.)(?<!Mrs\.)(?<!Ms\.)(?<!Dr\.)(?<!\b[A-Z]\.)\s+|\n+)", clean)
    # parts alternate text and the space or line break after it; a dropped sentence takes its break with it
    kept = "".join(parts[i] + "".join(parts[i + 1:i + 2]) for i in range(0, len(parts), 2) if not _reaches_a_person(parts[i])).strip()
    return _no_empty_brackets(kept, value)


def without_care_of(name: str) -> str:
    """A return's foundation name can end in "c/o <a person>", "attn ..." or a trustee's role (web/src/accepting.ts)."""
    t = str(name or "")
    role = re.search(r"\s+(?:trustees?|ttees?|mgr|agent|executor|inv agy)\s*$", t, re.I)
    if role:
        head = t[:role.start()]
        last = list(re.finditer(r"\b(?:foundation|fund|fdn|trust|charitable|inc|corp)\b", head, re.I))
        if last:
            t = head[:last[-1].end()]
    t = re.sub(r"\s*(?:[-,;]\s*)?\b(?:c/o|attn\.?|attention|care of)\b.*$", "", t, flags=re.I)
    # after the foundation's own last word, whatever follows "CO" is who the mail is for
    t = re.sub(r"\b(foundation|fund|fdn|trust|inc)[\s,;-]+c ?o\b(?!\s+(?:inc|ltd|char\w*|tr|trust|agy|foundation|fund)\b).*$", r"\1", t, flags=re.I)
    tail = re.search(r"[\s,;-]+(?:CO|c o)\s+(.+)$", t)
    if (tail and len(t[:tail.start()].split()) > 1 and not re.match(r"(?:fdn|scholarship)\b", tail.group(1), re.I)
            and (looks_like_person(tail.group(1)) or BUSINESS.search(tail.group(1)))):
        t = t[:tail.start()]
    return t.strip() or "Foundation"


# Words the two scorers and the accepting rules read in a return (rank_more.py, web/src/accepting.ts). A field left out
# for naming someone keeps only these, so a scholarship fund or a "no unsolicited requests" funder is still read as one.
SIGNALS = re.compile(
    r"scholarships?|students?|individuals?|tuition|financial aid|501\s*\(?c\)?\s*\(?3\)?|determination letter|"
    r"(?:no|not|does not|do not) (?:\w+ ){0,2}?unsolicited(?: (?:requests|applications|proposals))?|unsolicited|"
    r"pre-?selected|by invitation(?: only)?|invitation only|(?:not|no longer) accept\w*(?: \w+)? (?:requests|applications)|"
    r"tax[- ]exempt|public charit(?:y|ies)|509\(a", re.I)


def scrub_apply(apply: dict) -> dict:
    """A return's how-to-apply section without its contact, phone, email and address."""
    contact = str(apply.get("contact") or "")
    out, dropped = {}, bool(apply.get("dropped"))
    for k in ("materials", "deadlines", "restrictions"):
        raw = str(apply.get(k) or "")
        out[k] = return_text(raw, contact)
        if raw.strip() and not out[k]:
            dropped = True
            out[k] = "; ".join(dict.fromkeys(m.group(0).lower() for m in SIGNALS.finditer(raw)))
    # "listed": the return gave a way to apply (how-to text or a contact), which both scorers count
    if apply.get("listed") or apply.get("materials") or apply.get("contact"):
        out["listed"] = "1"
    if dropped:
        out["dropped"] = "1"
    return out


def org_name(name: str, orgs: set[str]) -> str:
    """The recipient name when an organization with an EIN in the IRS master file bears it, else ""."""
    name = str(name or "")
    return name if peerorgs.org_key(name) in orgs and not (MAILING.search(name) or names_a_person(name)) else ""


def _place(value):
    return "" if MAILING.search(str(value or "")) or re.search(r"\bbox\b|\d", str(value or ""), re.I) else value


def _words(text) -> list[str]:
    return [w for w in re.findall(r"[a-z]{2,}", re.sub(r"['\u2019]s\b", "", str(text or "").lower()))
            if w not in ("jr", "sr", "ii", "iii")]


def scrub_grant(g: dict, orgs: set[str]) -> None:
    raw = str(g.get("to") or g.get("_to") or "")
    for k in ("to", "_to"):
        if k in g:
            g[k] = org_name(g[k], orgs)
    if raw and not g.get("to") and not g.get("_to"):
        g.pop("o", None)
        # the card still has to know most of a funder's money goes to people (web/src/prospectproof.ts personRow)
        if looks_like_person(raw) and 2 <= len(raw.split()) <= 4:
            g["p"] = 1
    gone = not (g.get("to") or g.get("_to"))
    words = _words(raw)
    for k in ("purpose", "_purpose"):
        if g.get(k):
            said = set(_words(g[k]))
            repeats = gone and len(words) >= 2 and len(raw.split()) <= 5 and words[0] in said and words[-1] in said
            g[k] = "" if repeats else return_text(g[k])
    for k in ("city", "_city", "_city_title"):
        if k in g:
            g[k] = _place(g[k])


def scrub_foundation(rec: dict, orgs: set[str]) -> None:
    for k in ("apply", "_apply"):
        if isinstance(rec.get(k), dict) and rec[k]:
            rec[k] = scrub_apply(rec[k])
        elif k in rec:
            rec[k] = {}
    rec.pop("phone", None)
    for k in ("name", "_name"):
        if rec.get(k):
            rec[k] = without_care_of(rec[k])
    for k in ("city", "_city", "_city_title"):
        if k in rec:
            rec[k] = _place(rec[k])
    for k in ("mission", "_mission"):
        if rec.get(k):
            rec[k] = long_text(str(rec[k]))
    if rec.get("top_recipients"):
        rec["top_recipients"] = [n for n in rec["top_recipients"] if org_name(n, orgs)]
    # top_purposes repeats the grants' purposes in lowercase: what a grant lost, it loses too
    lost_text, lost_names = set(), []
    for g in rec.get("sample_grants") or []:
        if isinstance(g, dict):
            said, to = str(g.get("purpose") or ""), _words(g.get("to") or g.get("_to"))
            scrub_grant(g, orgs)
            if said and not g.get("purpose"):
                lost_text.add(said.lower())
            if not (g.get("to") or g.get("_to")) and len(to) >= 2 and len(to) <= 5:
                lost_names.append((to[0], to[-1]))
    if rec.get("top_purposes"):
        kept = []
        for p in rec["top_purposes"]:
            said = set(_words(p))
            if str(p).lower() not in lost_text and not any(a in said and b in said for a, b in lost_names) and return_text(p):
                kept.append(return_text(p))
        rec["top_purposes"] = kept
    hist = rec.get("hist")
    if isinstance(hist, dict) and hist.get("pl"):  # the places it has funded are keys: a return's city field as typed
        rec["hist"] = {**hist, "pl": {city: year for city, year in hist["pl"].items() if _place(city)}}
    site = str(rec.get("website") or "")
    if EMAIL_IN_TEXT.search(site) or PHONE_IN_RETURN.search(site):  # a return's website field can hold either
        rec["website"] = rec["_site"] = ""


def scrub(rec: dict, orgs: set[str]) -> dict:
    """One record as it may be shipped. Changes it in place."""
    cycle = rec.get("_cycle")
    if isinstance(cycle, dict) and cycle.get("q"):  # the words quoted from the funder's website
        rec["_cycle"] = {**cycle, "q": return_text(cycle["q"])}
    if "ein" in rec:  # a foundation, from its tax return
        scrub_foundation(rec, orgs)
        return rec
    # A program or federal record. An adapter's contact is a person's; a hand-kept one is an office and its page.
    hand = str(rec.get("id", "")).startswith("local-")
    for k, v in rec.items():
        if not (isinstance(v, str) and v) or k in ("id", "url"):
            continue
        if k == "contact" and not hand:
            rec[k] = ""
        elif k == "web" and v.lower().startswith("mailto:"):
            rec[k] = rec.get("url", "")
        elif k in ("title", "_title", "agency"):  # a program's own name stays, minus any address or number
            rec[k] = without_contacts(v)
        else:
            rec[k] = long_text(v)
    return rec


def suppressed(path: Path | None = None) -> tuple[set[str], set[str]]:
    """data/suppressed.json: EINs whose peer names and how-to-apply text aren't shipped, and record ids not shipped at
    all. It holds no names."""
    path = path or LOCAL / "suppressed.json"
    got = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {str(e) for e in got.get("eins", [])}, {str(k) for k in got.get("rows", [])}


def suppress_funder(rec: dict) -> None:
    rec["apply"], rec["_apply"], rec["top_recipients"] = {}, {}, []
    for g in rec.get("sample_grants") or []:
        if isinstance(g, dict):
            g.pop("o", None)
            for k in ("to", "_to"):
                if k in g:
                    g[k] = ""


# Filled by main() from the IRS master file; empty means no recipient name is shipped.
BMF_NAMES: set[str] = set()
FILE_VERSION = 2  # 2: personal data is taken out before the files are written


def write(out: Path, name: str, payload: dict, ids: list[str], vecs: np.ndarray) -> None:
    # Every record file goes through here, so none is shipped without the scrub or the non-commercial split.
    eins, rows = suppressed()
    records = [r for r in payload.get("records", []) if str(r.get("id", "")) not in rows]
    for r in records:
        if str(r.get("ein", "")) in eins:
            suppress_funder(r)
        scrub(r, BMF_NAMES)
    state = payload.get("state") or ("FL" if name == "florida" else "")
    records, stubs = noncommercial.split(records, state)
    if stubs:
        STUBS.setdefault(state, []).extend(stubs)
    gone = {str(s["id"]) for s in stubs} | rows
    if gone and len(ids):
        keep = [i for i, v in enumerate(ids) if v not in gone]
        ids, vecs = [ids[i] for i in keep], vecs[keep]
    payload = {**payload, "records": records, "v": FILE_VERSION, "vec_ids": ids, "dim": int(vecs.shape[1]) if len(ids) else 384}
    # Stored gzipped: with every state's foundations the plain JSON would pass GitHub Pages' 1 GB limit.
    # The browser unpacks it (data.ts); mtime=0 keeps the bytes the same when the data hasn't changed.
    text = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    (out / f"{name}.json.gz").write_bytes(gzip.compress(text, compresslevel=9, mtime=0))
    (out / f"{name}.f16").write_bytes(np.ascontiguousarray(vecs, dtype="<f2").tobytes())
    print(f"{name}: {len(payload.get('records', []))} records, {len(ids)} vectors")


def still_open(records: list[dict], today: date) -> tuple[list[dict], int]:
    """An adapter's open calls without those whose closing date is before today, and how many were left out.
    Only for the open-call states: Florida's catalog lists programs, not calls, and the hand-kept lists
    (grantmatch/local.py) keep a past window on purpose, scored as "Between rounds" until the next one opens."""
    day = today.isoformat()
    kept = [r for r in records if not (isinstance(r.get("closes"), str) and r["closes"] and r["closes"] < day)]
    return kept, len(records) - len(kept)


def hand_kept(state: str) -> list[dict]:
    """A state's programs entered by hand (data/local-<ST>.json), ready for the site."""
    extra = local_programs.load(state=state)
    if extra:
        sites = website_cycles()
        for r in extra:
            tidy_program(r)
            if sites.get(r["id"]):
                r["_cycle"] = sites[r["id"]]
    return extra


def has_local(records: list[dict]) -> bool:
    """Whether any of the programs is a county, city or other local one, not a state call kept by hand."""
    return any(r.get("level") not in (None, "State") for r in records)


def is_mixed(records: list[dict]) -> bool:
    """Whether a hand-kept list holds more than county and city programs (statewide calls, community foundations,
    regional funders), so the site mustn't call it a county and city list."""
    return has_local(records) and any(r.get("level") not in ("County", "City", "Children's services council")
                                      for r in records)


def local_only_states() -> list[str]:
    """States with a hand-kept list and no state catalog of their own: no adapter, and not Florida."""
    return [s for s in local_programs.states() if s != "FL" and s not in STATE_PROGRAMS]


def write_local_only(out: Path, meta: dict, links: dict[str, dict] | None = None) -> None:
    """A programs file for each state with hand-kept programs but no state catalog, marked local_only so the
    site says that is all it holds; "local" tells county and city programs from state ones."""
    for state in local_only_states():
        records = hand_kept(state)
        if not records:
            continue
        newest = f"{max(r['checked'] for r in records)}T12:00+00:00"  # noon, so no US time zone shows the day before
        stamp(records, "", links)
        ids, vecs = program_vectors(records, None)
        write(out, f"programs-{state}", {"fetched_at": newest, "state": state, "records": records}, ids, vecs)
        meta.setdefault("programs", {})[state] = {"file": f"programs-{state}", "updated": newest, "local_only": True,
                                                  "local": has_local(records), "mixed": is_mixed(records),
                                                  "source": ("programs" if is_mixed(records) else
                                                             f"{'county and city' if has_local(records) else 'state'} programs")
                                                            + " entered by hand"}


FUNDER_FIELDS = ("id", "name", "level", "kind", "counties", "area", "programs", "home_consortium", "website")


def write_funders(out: Path, meta: dict, path: Path | None = None) -> None:
    """The local funder directory (grantmatch/funders.py), one small public file per state, only the fields the page
    shows. It is not grant data: no vectors, no scores, and no scorer or ranking reads it."""
    data = funders.load(path or LOCAL / "funders.json.gz")
    if not data:
        return
    states: dict[str, list[dict]] = {}
    for f in data["funders"]:
        states.setdefault(f["state"], []).append({k: f[k] for k in FUNDER_FIELDS if k in f})
    for state, rows in states.items():
        (out / f"funders-{state}.json").write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False),
                                                   encoding="utf-8")
    hud, census = data["sources"]
    meta["funders"] = {"states": sorted(states), "fiscal_year": data["fiscal_year"], "census_year": data["census_year"],
                       "hud_page": hud["page"], "hud_as_of": hud["as_of"],
                       "census_page": census["page"], "census_as_of": census["as_of"]}
    size = sum((out / f"funders-{s}.json").stat().st_size for s in states)
    print(f"funders: {len(data['funders'])} in {len(states)} states, {size / 1e3:.0f} kB")


def florida_records(payload: dict) -> tuple[list[dict], list[dict]]:
    """Florida's records for the site: the catalog's programs with review decisions applied, then the county and
    city programs entered by hand (grantmatch/local.py). Returns (all records, the hand-kept ones), so the caller
    can embed the hand-kept ones; the catalog's vectors come with the release."""
    records = [tidy_program(r) for r in payload["programs"]]
    apply_reviews(records, "florida", load_decisions(None))
    if held("FL") and records:
        raise SystemExit("Florida's catalog is held (grantmatch/states.py): its records must not reach the export")
    extra = local_programs.load(fiscal_year=payload.get("fiscal_year", ""))
    if extra:
        sites = website_cycles()
        for r in extra:
            tidy_program(r)
            if sites.get(r["id"]):
                r["_cycle"] = sites[r["id"]]
        records += extra
    return records, extra


def main() -> None:
    global LOCAL_ONLY
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("out", type=Path)
    ap.add_argument("--local", action="store_true", help="read only the snapshot in data/, not the release")
    ap.add_argument("--golden", type=Path, help="also write Python's scores for the parity test to this file")
    ap.add_argument("--bmf", type=Path, help="a folder holding the IRS eo1.csv to eo4.csv (default: download them)")
    args = ap.parse_args()
    LOCAL_ONLY = args.local
    STUBS.clear()
    noncommercial.check_register(noncommercial.load())
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    # Every state's catalog status (grantmatch/states.py), so the site can say when a state has none.
    meta: dict = {"states": [], "catalogs": catalogs()}
    links = link_checks()

    raw = fetch("opportunities.json.gz")
    if raw:
        payload = json.loads(gzip.decompress(raw))
        ids, vecs = vectors(fetch("embeddings.npz"))
        records = [{**r, "_title": fix_title(r.get("title"))} for r in payload["opportunities"]]
        stamp(records, payload.get("fetched_at", ""))
        write(out, "federal", {"fetched_at": payload.get("fetched_at", ""), "records": records}, ids, vecs)
        meta["federal"] = payload.get("fetched_at", "")

    # While Florida's catalog is held (grantmatch/states.py; off since 2026-12-01) it is not even downloaded, nothing from it is written, and the
    # file keeps its name but holds only the hand-entered programs (data/local-FL.json), so the page, the search
    # function and the weekly scorer need no other change. No florida.npz is read.
    hold = held("FL")
    raw = None if hold else fetch("florida.json.gz")
    if not hold and not raw:
        raise SystemExit("florida.json.gz is on neither the data-latest release nor in data/; nothing was written. Restore it, or hold the catalog (grantmatch/states.py).")
    if hold or raw:
        payload = {"fetched_at": "", "fiscal_year": "", "programs": []} if hold else json.loads(gzip.decompress(raw))
        ids, vecs = ([], np.zeros((0, 384), dtype=np.float16)) if hold else vectors(fetch("florida.npz"))
        records, extra = florida_records(payload)
        if extra:
            from .rank_more import florida_doc
            ids = ids + [r["id"] for r in extra]
            vecs = np.concatenate([vecs, embed.embed_texts([florida_doc(r) for r in extra]).astype(np.float16)])
        fetched = payload.get("fetched_at", "")
        if hold and records:
            fetched = f"{max(r['checked'] for r in records)}T12:00+00:00"  # noon, so no US time zone shows the day before
        stamp(records, fetched, links)
        write(out, "florida", {"fetched_at": fetched, "fiscal_year": payload.get("fiscal_year", ""),
                               "records": records}, ids, vecs)
        meta["florida"] = payload.get("fiscal_year", "") or "held"
        if hold:
            meta["florida_held"] = {"why": hold["why"], "since": hold["since"]}
        elif STATES["FL"].get("paused"):
            meta["florida_paused"] = STATES["FL"]["paused"]["why"]

    # Other states' programs (STATE_PROGRAMS in grantmatch/states.py), one file each; the site's state tab follows
    # the profile's state. A state not yet refreshed into the release ships from its snapshot in data/.
    for state, spec in STATE_PROGRAMS.items():
        raw = fetch(f"{spec['file']}.json.gz")
        if not raw:
            continue
        payload = json.loads(gzip.decompress(raw))
        # A call whose deadline passed since the adapter ran is history. This matters most for a state that ships
        # from a snapshot in data/ until its refresh job first runs, where calls would otherwise linger after they close.
        records, closed = still_open(payload["programs"], date.today())
        if closed:
            print(f"programs-{state}: left out {closed} calls whose deadline has passed since {payload.get('fetched_at', '')[:10]}")
        records = [tidy_program(r) for r in records]
        apply_reviews(records, spec["file"], load_decisions(None))
        for r in records:
            r["_catalog"] = f"{spec['catalog']} {r.get('number', '')}".strip()
            r["_assist"] = (r.get("assistance") or "").replace("; ", " or ")
        # State calls the adapter can't see, and county and city programs, entered by hand (data/local-<ST>.json,
        # grantmatch/local.py)
        extra = hand_kept(state)
        records += extra
        stamp(records, payload.get("fetched_at", ""), links)
        ids, vecs = program_vectors(records, fetch(f"{spec['file']}.npz"))
        write(out, f"programs-{state}", {"fetched_at": payload.get("fetched_at", ""), "state": state, "records": records}, ids, vecs)
        meta.setdefault("programs", {})[state] = {"file": f"programs-{state}", "source": spec["source"],
                                                  "updated": payload.get("fetched_at", ""),
                                                  # a list that never says who may apply (grantmatch/states.py)
                                                  **({"who_listed": False} if spec.get("who_listed") is False else {}),
                                                  # reads paused (grantmatch/states.py): the tab says so, with the date
                                                  **({"paused": STATES[state]["paused"]["why"]} if STATES[state].get("paused") else {}),
                                                  **({"local": True} if has_local(extra) else {})}

    write_local_only(out, meta, links)

    # Foundations: private (990-PF) and community/public (Schedule I), one file per state.
    states = foundation_states()
    cycles = website_cycles()
    corp = corporate.load()
    extra = national_programs(corp, cycles)
    # Which recipients may be shown as peer organizations needs every state's grant lists (grantmatch/peerorgs.py), so read them all first.
    raws: dict[tuple[str, str], bytes] = {}
    peer_orgs = peerorgs.PeerOrgs()
    for state in states:
        for prefix in ("foundations", "community"):
            raw = fetch(f"{prefix}-{state}.json.gz", f"{prefix}/{state}.json.gz")
            if raw:
                raws[(prefix, state)] = raw
                for rec in json.loads(gzip.decompress(raw))["foundations"]:
                    peer_orgs.add(rec.get("ein"), rec.get("sample_grants"))
    peer_orgs.freeze()
    BMF_NAMES.clear()
    if args.bmf or not LOCAL_ONLY:
        # A recipient is named only when an organization with an EIN bears the name. The build fails without the IRS file.
        wanted = {peerorgs.org_key(n) for n in peer_orgs.funders}
        BMF_NAMES.update(k for row in bmf_rows(args.bmf) if (k := peerorgs.org_key(row.get("NAME"))) in wanted)
        print(f"IRS master file: {len(BMF_NAMES):,} of {len(wanted):,} recipient names are organizations with an EIN")
    else:
        print("No IRS master file (--local without --bmf): no recipient names are shipped")
    for state in states:
        records, all_ids, all_vecs, fetched = [], [], [], ""
        for prefix in ("foundations", "community"):
            raw = raws.get((prefix, state))
            if not raw:
                continue
            payload = json.loads(gzip.decompress(raw))
            for rec in payload["foundations"]:
                rec.setdefault("kind", "Private foundation")
                tidy_foundation(rec)
                peer_orgs.mark(rec)
                found = cycles.get(str(rec.get("ein")))
                if found:
                    rec["_cycle"] = found
                if str(rec.get("ein")) in corp:
                    rec["_corp"] = corporate.overlay(corp[str(rec.get("ein"))], state)
            records += stamp(payload["foundations"], payload.get("fetched_at", ""))
            fetched = fetched or payload.get("fetched_at", "")
            ids, vecs = vectors(fetch(f"{prefix}-{state}.npz", f"{prefix}/{state}.npz"))
            all_ids += ids
            all_vecs.append(vecs)
        if records and extra:
            corporate.add_national(state, records, all_ids, all_vecs, extra, corp)
        stamp_company_links(records, links)
        if records:
            # Later files win for a repeated EIN, as dict.update does in the Streamlit app.
            index = {e: i for i, e in enumerate(all_ids)}
            stacked = np.concatenate(all_vecs) if all_vecs else np.zeros((0, 384), dtype=np.float16)
            keep = sorted(index.values())
            write(out, f"foundations-{state}", {"fetched_at": fetched, "state": state, "records": records},
                  [all_ids[i] for i in keep], stacked[keep])
            meta["states"].append(state)

    # How much of each state's registered foundations the files hold (grantmatch/coverage.py).
    raw = fetch("coverage.json")
    if raw:
        (out / "coverage.json").write_bytes(raw)
        meta["coverage"] = True

    examples = {}
    for key, ex in EXAMPLES.items():
        vec = embed.embed_query(ex["mission"] + " " + ex["keywords"])
        examples[key] = {**ex, "vector": [round(float(x), 6) for x in vec]}
    (out / "examples.json").write_text(json.dumps(examples, separators=(",", ":")), encoding="utf-8")
    # Each state's counties and their places, so "Manatee" also finds Bradenton (grantmatch/counties.py).
    counties_file = LOCAL / "counties.json.gz"
    if counties_file.exists():
        for state, counties in json.loads(gzip.decompress(counties_file.read_bytes())).items():
            (out / f"counties-{state}.json").write_text(json.dumps(counties, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    # Each state's county outlines for the map on the Foundations tab (grantmatch/countymap.py).
    maps_file = LOCAL / "county-maps.json.gz"
    if maps_file.exists():
        for state, shape in json.loads(gzip.decompress(maps_file.read_bytes())).items():
            (out / f"countymap-{state}.json").write_text(json.dumps(shape, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    write_funders(out, meta)
    for state, stubs in STUBS.items():
        (out / f"nc-{state}.json").write_text(json.dumps(stubs, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    if STUBS:
        meta["nc"] = {state: len(stubs) for state, stubs in sorted(STUBS.items())}
    (out / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    total = sum(p.stat().st_size for p in out.iterdir() if p.is_file())
    print(f"data folder: {total / 1e6:.0f} MB")
    print("meta:", meta)
    if args.golden:
        golden(out, examples, args.golden)


# Profiles the parity test runs through both scorers: each example as it is, then the same missions
# with the other eligibility answers and filters, so every branch of the rules is reached.
VARIANTS = [
    {},
    {"has_501c3": "No", "budget_band": "Under $10k"},
    {"has_501c3": "Pending", "can_cost_share": True, "budget_band": "Over $1M", "include_forecasted": False,
     "min_days_left": 30, "show_preselected": True, "show_earmarks": True, "categories": []},
    {"budget_band": "Under $50k"},  # a band name from before the split, read as $10k to $50k
    # The expanded profile: checkbox groups turned into key words, a fiscal sponsor, online nationwide, a new group.
    {"has_501c3": "Pending", "fiscal_sponsor": True, "delivery": "online_national", "year_founded": 2026,
     "budget_band": "Under $10k", "focus_areas": ["literacy", "dyslexia", "speech", "tutoring", "adhd_autism", "social_emotional", "special_ed"],
     "ages": ["k5", "g6_8", "g9_12", "families"], "populations": ["low_income", "disabilities"]},
    {"has_501c3": "No", "fiscal_sponsor": True, "delivery": "online_state", "year_founded": 2024, "categories": []},
]
GOLDEN_DAY = date(2026, 11, 14)


def golden(out: Path, examples: dict, path: Path) -> None:
    import pandas as pd

    from .match import Profile, load_frame, score
    from .rank_more import score_florida, score_foundations
    from .terms import expand_keywords, minor_keywords

    def load(name):
        payload = json.loads(gzip.decompress((out / f"{name}.json.gz").read_bytes()))
        vecs = np.frombuffer((out / f"{name}.f16").read_bytes(), dtype="<f2").reshape(-1, payload["dim"]).astype(np.float32)
        return payload["records"], payload["vec_ids"], vecs

    def sims(ids, vecs, q):
        return dict(zip(ids, (vecs @ q).tolist()))

    def rows(df, key):
        if df is None or len(df) == 0:
            return []
        return [{"id": str(r[key]), "score": int(r["score"]), "tier": r["tier"], "reasons": list(r["reasons"]),
                 "cautions": list(r["cautions"])} for _, r in df.iterrows()]

    fed, fed_ids, fed_v = load("federal")
    fl, fl_ids, fl_v = load("florida")
    fdn, fdn_ids, fdn_v = load("foundations-FL")
    frame = load_frame(fed)
    ca = load("programs-CA") if (out / "programs-CA.json.gz").exists() else None
    # Every other state with a programs file, through the same scorer, so a new adapter's records are checked too.
    others = {st: load(f"programs-{st}") for st in sorted(set(STATE_PROGRAMS) | set(local_only_states()))
              if st != "CA" and (out / f"programs-{st}.json.gz").exists()}
    cases = []
    for key, ex in examples.items():
        q = np.array(ex["vector"], dtype=np.float32)
        for n, v in enumerate(VARIANTS):
            spec = {"has_501c3": "Yes", "budget_band": "$50k to $250k", "can_cost_share": False,
                    "include_forecasted": True, "min_days_left": 14, "show_preselected": False, "show_earmarks": False,
                    "categories": ex["categories"], "keywords": ex["keywords"], "mission": ex["mission"],
                    "cities": ex["cities"], "state": ex["state"], "fiscal_sponsor": False, "delivery": "in_person",
                    "year_founded": None, "focus_areas": [], "ages": [], "populations": [], **v}
            typed = [k.strip() for k in spec["keywords"].split(",") if k.strip()]
            spec["expanded_keywords"] = expand_keywords(typed, spec["focus_areas"], spec["ages"], spec["populations"])
            spec["minor_keywords"] = minor_keywords(typed, spec["focus_areas"], spec["ages"], spec["populations"])
            p = Profile(mission=spec["mission"], keywords=spec["expanded_keywords"],
                        has_501c3=spec["has_501c3"], budget_band=spec["budget_band"], can_cost_share=spec["can_cost_share"],
                        categories=spec["categories"], include_forecasted=spec["include_forecasted"],
                        min_days_left=spec["min_days_left"], today=GOLDEN_DAY, fiscal_sponsor=spec["fiscal_sponsor"],
                        delivery=spec["delivery"], year_founded=spec["year_founded"], minor_keywords=spec["minor_keywords"],
                        state=spec["state"])
            cities = [c for c in spec["cities"].split(",") if c.strip()]
            cases.append({
                "name": f"{key}-{n}", "example": key, "spec": spec,
                "federal": rows(score(frame, p, semantic=sims(fed_ids, fed_v, q)), "id"),
                "foundations": rows(score_foundations(fdn, p, "FL", cities, sims(fdn_ids, fdn_v, q),
                                                      spec["show_preselected"]), "ein"),
                "florida": rows(score_florida(fl, p, sims(fl_ids, fl_v, q), spec["show_earmarks"], cities), "id"),
                # Another state's open calls through the same scorer: matching funds, loans and reimbursement.
                "california": rows(score_florida(ca[0], p, sims(ca[1], ca[2], q), False, cities), "id") if ca else [],
                "states": {st: rows(score_florida(o[0], p, sims(o[1], o[2], q), False, cities), "id") for st, o in others.items()},
            })
    path.write_text(json.dumps({"today": GOLDEN_DAY.isoformat(), "cases": cases}), encoding="utf-8")
    print(f"golden: {len(cases)} cases to {path}")


if __name__ == "__main__":
    main()
