"""The one place personal data is taken out. Nothing that leaves this repository's jobs names a person or gives a way
to reach one: the release files every refresh uploads (write_release), the site's data (export_web.py) and the reports
posted as issues. tests/test_release_scrub.py fails when an upload path goes around it.
"""
from __future__ import annotations

import copy
import gzip
import json
import re
from functools import lru_cache
from pathlib import Path

from . import peerorgs
from .display import present, website_problem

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
STATE_ZIP_TEXT = re.compile(STATE_ZIP.pattern)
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
OFFICE_HELD = re.compile(r"([A-Za-z.'-]+)\s+([A-Za-z.'-]+),\s*(?:executive\s+)?(?:co-?)?(?:trustee|president|director|treasurer|secretary|chair\w*)\b", re.I)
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


@lru_cache(maxsize=200_000)
def looks_like_person(contact: str) -> bool:
    c = " ".join(re.split(r"\s+[-–—]\s+|,", str(contact or ""))[0].split())
    if re.match(r"(?:mr|mrs|ms|miss|dr|rev|hon)\.?\s+[A-Za-z]", c, re.I):
        return True
    if not c or re.search(r"\d", c) or ORG_WORD.search(c) or BUSINESS.search(c):
        return False
    words = c.split(" ")
    return 1 <= len(words) <= 5 and all(re.fullmatch(r"[A-Za-z][A-Za-z.'-]*", w) for w in words)


# Who to send to, when no stronger cue says it. Both words after the cue must be able to be a name.
SEND_CUE = re.compile(r"\b(?:request(?:s)?|writing|written|sent|submit(?:ted)?|apply|application(?:s)?|proposal(?:s)?|inquir(?:y|ies)|letter(?:s)?)"
                      r"\s+(?:sent\s+)?to\s*:?\s+(?:(?:mr|mrs|ms|dr)\.?\s+)?([a-z][a-z'-]+)\s+(?:[a-z]\.?\s+)?([a-z][a-z'-]+)", re.I)
NOT_SENT_TO = set("his her their its be been being only make made all any support fund funds receive provide assist help meet "
                  "serve each every other another both such following above below".split())


def _sent_to_someone(text: str) -> bool:
    def could_be_a_name(w: str) -> bool:
        w = w.lower()
        return not (w in NOT_NAME or w in NOT_SENT_TO or ORG_WORD.search(w) or BUSINESS.search(w))
    return any(could_be_a_name(m.group(1)) and could_be_a_name(m.group(2)) for m in SEND_CUE.finditer(text))


def names_a_person(text: str, contact: str = "") -> bool:
    """contact.ts namesAPerson: a street, a state and ZIP, a name after a cue, or the return's own contact name."""
    t = str(text or "")
    if not t:
        return False
    if STREET.search(t) or STATE_ZIP.search(t) or SPELLED_EMAIL.search(t) or _sent_to_someone(t):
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


ROLE_WORDS = re.compile(r"\b(?:co-?)?(?:trustee|president|director|treasurer|secretary|chair\w*|officer|manager|"
                        r"administrator|executive|vice)s?\b", re.I)


def _holds_contact(text: str, contact: str) -> bool:
    """The person's two name words from the return's contact field appear in the text. When the field also holds a role,
    a firm or a bank, those words come off and the two left must stand side by side."""
    mixed = bool(ORG_WORD.search(contact) or BUSINESS.search(contact) or ROLE_WORDS.search(contact))
    bare = ROLE_WORDS.sub(" ", BUSINESS.sub(" ", ORG_WORD.sub(" ", contact))) if mixed else contact
    words = [w for w in dict.fromkeys(re.findall(r"[a-z']{3,}", bare.lower())) if w not in NOT_NAME and w not in ("and", "mrs", "rev", "hon")]
    if len(words) < 2:
        return False
    low = text.lower()
    if not mixed:
        return sum(bool(re.search(rf"\b{re.escape(w)}\b", low)) for w in words) >= 2
    a, b = (re.escape(w) for w in words[:2])
    return bool(re.search(rf"\b(?:{a}\W+(?:\w\W+)?{b}|{b}\W+{a})\b", low))


@lru_cache(maxsize=200_000)
def return_text(value, contact: str = "") -> str:
    """A short free-text field from a return: contacts taken out, "" when what is left names a person or a mailing address."""
    clean = without_contacts(str(value or ""), PHONE_IN_RETURN)
    return "" if (MAILING.search(clean) or HONORIFIC.search(clean) or LAST_FIRST.search(clean) or _holds_contact(clean, contact)
                  or names_a_person(clean, contact)) else clean


def _reaches_a_person(text: str) -> bool:
    return bool(MAILING.search(text) or STREET.search(text) or STATE_ZIP_TEXT.search(text) or HONORIFIC.search(text) or REACH.search(text)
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
    # an address with an abbreviation inside ("1 Mt. Hope Avenue") was read as two sentences: take what is left of it out
    kept = STATE_ZIP_TEXT.sub("", STREET.sub("", kept)).strip()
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


@lru_cache(maxsize=200_000)
def _name_key(name: str) -> str:
    """The key a recipient name is looked up by, or "" when the name itself can't be shipped."""
    return "" if MAILING.search(name) or names_a_person(name) else peerorgs.org_key(name)


def org_name(name: str, orgs: set[str]) -> str:
    """The recipient name when an organization with an EIN in the IRS master file bears it, else ""."""
    name = str(name or "")
    key = _name_key(name)
    return name if key and key in orgs else ""


# A city field that holds part of a street line: "suite ...", "blvd ...", "... road", "... st". "st" and "ste" count only
# at the end or before a unit word, so "St Petersburg", "East St Louis" and "Ste Genevieve" stay; so does Ave Maria.
STREET_FRAGMENT = re.compile(r"\b(?:suite|blvd|avenue)\b|\bave\b(?! mari[ae]\b)"
                             r"|(?<=\w )(?:rd|road|drive|lane|street)\b(?![-\w])|\b(?:rd|road|drive|lane|street)\b(?= \w)"
                             r"|(?<=\w )(?:st|ste)\b\.?(?=$|,|\s+(?:unit|apt|bldg|ste|th|n|s|e|w|ne|nw|se|sw)\b)"
                             r"|(?<=\w )(?:dr|ct)\.?$|^ste\.? (?!gen|marie|anne|agathe|rose)\w", re.I)


@lru_cache(maxsize=100_000)
def _place(value):
    text = str(value or "").strip()
    return "" if MAILING.search(text) or STREET_FRAGMENT.search(text) or re.search(r"\bbox\b|\d", text, re.I) else value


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


def address_shaped(value, website: bool = False) -> bool:
    """A number and a street word, or a state and ZIP. In a website field any case counts, and so does a PO box."""
    text = str(value or "")
    if website:
        return bool(STREET.search(text) or STATE_ZIP.search(text) or MAILING.search(text))
    return bool(STREET.search(text) or STATE_ZIP_TEXT.search(text))


def clean_website(value, email: str = ""):
    """A return's website field holds whatever was typed: an address, a phone, an email. Kept only when a web address
    can be read from it (display.website_problem, the export's own rule) and nothing else in it gives a person away."""
    site = str(value or "")
    if site and (address_shaped(site, website=True) or EMAIL_IN_TEXT.search(site) or PHONE_IN_RETURN.search(site)
                 or website_problem(site, email)):
        return ""
    return value


def scrub_foundation(rec: dict, orgs: set[str]) -> None:
    # read before the how-to-apply section loses it: a website field can be that email with its "@" dropped
    email = str((rec.get("apply") or {}).get("email") or "") if isinstance(rec.get("apply"), dict) else ""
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
    if rec.get("website") and clean_website(rec["website"], email) == "":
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


# ---------------- the files each refresh uploads to the data-latest release ----------------

def scrub_row(row: dict) -> dict:
    """One line of a skipped list: what a refresh read and left out, for the weekly review."""
    for k, v in row.items():
        if not (isinstance(v, str) and v) or k in ("id", "url", "source", "reason", "state", "tax_year", "decision"):
            continue
        if k == "name":
            row[k] = without_care_of(without_contacts(v))
        elif k == "title":
            row[k] = without_contacts(v)
        elif k == "city":
            row[k] = _place(v)
        elif k == "website":
            row[k] = clean_website(v)
        else:
            row[k] = long_text(v)
    return row


def irs_names(wanted: set[str], folder: Path | None = None) -> set[str]:
    """Which of these recipient names (peerorgs.org_key) an organization with an EIN bears, per the IRS master file."""
    from .coverage import bmf_rows

    return {k for row in bmf_rows(folder) if (k := peerorgs.org_key(row.get("NAME"))) in wanted} if wanted else set()


def foundation_names(records) -> set[str]:
    wanted = set()
    for r in records:
        wanted |= {peerorgs.org_key(g.get("to")) for g in r.get("sample_grants") or [] if isinstance(g, dict)}
        wanted |= {peerorgs.org_key(n) for n in r.get("top_recipients") or []}
    return wanted


def clean(payload: dict, orgs: set[str] | None = None) -> dict:
    """A scrubbed copy of one release file's contents, whichever kind it is. An unknown kind is refused, so a new
    file can't be written without saying how it is cleaned."""
    out = copy.deepcopy(payload)  # state files share a foundation's lists, and callers keep their records
    if "foundations" in out:
        if orgs is None:
            orgs = irs_names(foundation_names(out["foundations"]))
        for r in out["foundations"]:
            scrub(r, orgs)
            r.pop("_site", None)
    elif "programs" in out or "opportunities" in out:
        for r in out.get("programs", []) + out.get("opportunities", []):
            scrub(r, set())
    elif "rows" in out:
        out["rows"] = [scrub_row(r) for r in out["rows"]]
        if out.get("error"):
            out["error"] = without_contacts(str(out["error"]))
    elif "sites" in out:  # what each funder's website said (cycles.py)
        for site in out["sites"].values():
            if site.get("q"):
                site["q"] = return_text(site["q"])
    elif all(k == "_freshness" or (isinstance(v, dict) and ("fp" in v or "last_error" in v)) for k, v in out.items()):
        for k, entry in out.items():  # the page watch's last readings (watch.py)
            if k != "_freshness" and entry.get("text"):
                entry["text"] = long_text(entry["text"])
    else:
        raise ValueError(f"privacy.clean doesn't know this kind of file: {sorted(out)[:6]}")
    return out


def write_release(path: Path, payload: dict, orgs: set[str] | None = None) -> None:
    """The only way a refresh writes a gzipped file that is uploaded: scrubbed first. mtime=0 keeps the bytes the same
    when the data hasn't changed."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(clean(payload, orgs), separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    path.write_bytes(gzip.compress(text, compresslevel=9, mtime=0))


def write_release_lines(path: Path, rows) -> int:
    """A gzipped file of one JSON row per line (the foundations a build left out), each row scrubbed. Returns how many."""
    n = 0
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(scrub_row(dict(row)), separators=(",", ":")) + "\n")
            n += 1
    return n


def republish(path: Path, raw: bytes) -> None:
    """A published file written out again (a paused list): byte for byte when the scrub would change nothing in it,
    scrubbed otherwise."""
    payload = json.loads(gzip.decompress(raw))
    if clean(payload) == payload:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    else:
        write_release(path, payload)


# ---------------- python -m grantmatch.privacy <folder>: address-shaped values in data files ----------------

def address_scan(folder: Path) -> dict[str, int]:
    """"file group: field" -> how many address-shaped values it holds, over every free-text and website field of the
    .json and .json.gz files in a folder. Ids and links are not read. It counts; it never prints a value."""
    found: dict[str, int] = {}

    def walk(v, group: str, field: str) -> None:
        if isinstance(v, dict):
            for k, x in v.items():
                if k not in ("url", "u", "id", "ein", "vec_ids", "web"):
                    walk(x, group, k if len(k) <= 24 and " " not in k and not k.isdigit() else field)
        elif isinstance(v, list):
            for x in v:
                walk(x, group, field)
        elif isinstance(v, str) and address_shaped(v, website=field in ("website", "_site")):
            key = f"{group}: {field}"
            found[key] = found.get(key, 0) + 1

    for path in sorted(Path(folder).rglob("*.json*")):
        raw = path.read_bytes()
        if path.name.endswith(".gz"):
            raw = gzip.decompress(raw)
        rows = [json.loads(line) for line in raw.splitlines()] if ".jsonl" in path.name else json.loads(raw)
        walk(rows, re.sub(r"-[A-Z]{2}(?=\.)", "-XX", path.name), "(value)")
    return found


if __name__ == "__main__":
    import sys

    hits = address_scan(Path(sys.argv[1]))
    for key, n in sorted(hits.items()):
        print(f"{n}  {key}")
    print("address-shaped values:", sum(hits.values()))
