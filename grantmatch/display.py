"""Tidy raw IRS text for display. Display only: the data and the ranking never see these changes. (One exception:
the web export empties a website value that is no host name, which may hold a person's email address.)

Most 990-PF fields arrive in ALL CAPS. Plain title case gets names wrong ("Mcwethy", "O'donnell",
"C/o") and keeps words such as "OR" and "IN" in capitals because they look like state codes.
"""
import re
from urllib.parse import urlparse

# What a return's website field must hold to be a website.
HOSTNAME = re.compile(r"^(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]+)$")
# An email address typed there, with or without its "@": a mail provider's domain with a name run into it or put in
# front of it. Personal data.
# shortcut: only these providers; a real domain ending in one of them ("xcox.net") would be dropped too (none in the
# Nov 18 export), and a mailbox at an organisation's own domain with its "@" lost isn't recognised.
MAILBOX = re.compile(
    r".(?:gmail|googlemail|yahoo|ymail|aol|hotmail|outlook|icloud|protonmail)\.com$"
    r"|.(?:bellsouth|comcast|cox|sbcglobal|verizon|att|earthlink|optonline)\.net$")
# A glued value with no "http" to give it away: the return says "apps.irs.govapp eos details".
GLUED = {"apps.irs.govappeosdetails"}


def glued(website) -> bool:
    """Whether the field holds an address run into its scheme ("httpsexample.org"), which names no real host."""
    # shortcut: a real domain starting "http" and typed with no scheme would be dropped too; none of the 60 in the
    # Nov 18 export was one (each value read), so look again when the list is rebuilt from a newer export.
    value = str(website).replace(" ", "").lower()
    return value.startswith("http") and "://" not in value


def at_dropped(email) -> set[str]:
    """Each address in the field with its "@" taken out. No "@", or nothing before it (a bare domain), gives none."""
    found = re.findall(r"""[^\s;,<>()":@]+@[^\s;,<>()"'@/:]+\.[a-z]{2,}""", present(email).lower())
    return {address.replace("@", "").replace("'", "") for address in found}


def record_website_problem(rec: dict) -> str:
    """website_problem for one foundation record, read against the email address the same record gives."""
    apply = rec.get("apply") if isinstance(rec.get("apply"), dict) else {}
    return website_problem(rec.get("website"), apply.get("email"))


def website_problem(raw, email="") -> str:
    """Why no real website can be read from a return's website value, or "" when one can (or the field is empty).
    A mistyped scheme ("https//", "https/", "s://", "httpwww.", backslashes), a space typed inside the address or
    words around it don't count against it: the address is there. Any email address in the value does, and so does
    the given email typed with its "@" lost, which no rule on the value alone can tell from a host."""
    text = present(raw).lower().replace("\\", "/")
    text = re.sub(r"\bwww\.\s+", "www.", text)  # "www. name. org": spaces typed inside the address
    text = re.sub(r"\s*\.\s*(?=(?:com|org|net|edu|gov|us)(?![a-z]))", ".", text)
    words = [w for w in re.split(r"[\s;,()<>\"']+", text) if w]
    if not words:
        return ""
    whole = "".join(words)
    scheme = r"^(?:[a-z_]{0,5}(?::[/:.]*|\.?//+)|https?/|www/)"
    bare = [re.sub(scheme + r"|^https?(?=www\.)", "", w) for w in words]
    # the whole value too: spaces can split an address
    names = [b.split("/")[0] for b in [*bare, re.sub(scheme, "", whole)]]
    lost = at_dropped(email)
    if any(re.search(r".@.", n) or MAILBOX.search(n.removeprefix("www.")) or
           lost & {n.strip(".:"), n.strip(".:").removeprefix("www.")} for n in names):
        return "email address"
    if whole in GLUED:
        return "not a host name"
    run_in = False
    for word, name in zip(words, names):
        host = re.sub(r":\d*$", "", name.split("?")[0]).strip(".").removeprefix("www.")
        if word.startswith("http") and word.startswith(name):  # nothing came off: the scheme is run into the name
            run_in = run_in or "." in host
        elif HOSTNAME.match(host):
            return ""
    return "glued web address" if run_in else "no dot" if "." not in whole else "not a host name"


STATES = ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DC", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA",
          "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR",
          "PA", "PR", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY"]

STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado",
    "CT": "Connecticut", "DC": "District of Columbia", "DE": "Delaware", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky",
    "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota",
    "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire",
    "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota",
    "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "PR": "Puerto Rico", "RI": "Rhode Island",
    "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont",
    "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}

# An email address in a state's listing text, with or without a mailto: link. The state adapters
# (westvirginia.py, newjersey.py) keep none: the contact's name and phone are enough, and the page has the rest.
EMAIL = re.compile(r"(?:mailto:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+", re.I)


def without_email(text: str) -> str:
    """The text with each email address replaced by a pointer to the state's page."""
    return EMAIL.sub("the contact on the state's page", text)


EMPTY_VALUES ={"", "NONE", "N/A", "NA", "NOT APPLICABLE", "0", "-", "NULL"}
# Kept in capitals wherever they appear.
ACRONYMS = {"PO", "LLC", "LLP", "USA", "US", "YMCA", "YWCA", "II", "III", "IV", "CPA", "MD", "PA", "PC",
            "FBO", "DBA", "FKA", "AKA", "UA", "UAD", "IRA", "TTEE", "JTWROS", "PHD", "DDS", "VA", "MBA", "LGBTQ", "USF", "UCF",
            "FSU", "UF", "FIU", "FAU"}
DIRECTIONS = {"N", "S", "E", "W", "NE", "NW", "SE", "SW"}
# Single letters are left out: in a name "A" is almost always an initial.
SMALL_WORDS = {"and", "of", "the", "for", "in", "to", "an", "at", "by", "on", "or", "de", "la", "del"}
# Two-letter words with no vowel that are words, not initials.
NOT_INITIALS = {"DR", "ST", "JR", "SR", "MR", "MS", "RD", "CT", "PL", "LN", "FT", "MT", "PT", "BR", "SQ", "TR", "FR"}
# Words after which a lone "A" is the article ("Make a Wish"), not an initial ("Ruth A Gilmore").
BEFORE_ARTICLE = {"MAKE", "LEND", "GIVE", "GET", "BE", "BUILD", "ADOPT", "SPONSOR", "FEED", "SAVE", "HAVE", "FOR", "WITH",
                  "AS", "IS", "ONCE", "FIND", "PLANT", "SHARE", "TAKE", "HOLD", "OPEN", "LIGHT", "CHANGE", "START", "HELP"}
STATE_SCHOOL = {"STATE", "UNIVERSITY", "UNIV", "SOCIETY", "TECH"}
ZIP = re.compile(r"^\d{5}(-\d{4})?$")


def _s(value) -> str:
    return value if isinstance(value, str) else ""


def present(value) -> str:
    """The value as text, or '' when the return left it empty or wrote NONE or N/A."""
    text = _s(value).strip()
    return "" if text.upper() in EMPTY_VALUES else text


def shouting(text: str) -> bool:
    letters = [c for c in text if c.isalpha()]
    return len(letters) > 3 and sum(c.isupper() for c in letters) / len(letters) > 0.8


def _cap(part: str) -> str:
    """Capitalise one name part: McWethy, O'Donnell, D'Addario."""
    if not part:
        return part
    low = part.lower()
    if re.fullmatch(r"mc[a-z]{2,}", low):
        return "Mc" + low[2:].capitalize()
    if re.fullmatch(r"[od]'[a-z]{2,}", low):
        return low[0].upper() + "'" + low[2:].capitalize()
    return low.capitalize()


def _word(core: str) -> str:
    """Case one word that has no surrounding punctuation."""
    if core == "C/O":
        return "c/o"
    if any(c.isdigit() for c in core):
        letters = sum(c.isalpha() for c in core)
        if re.fullmatch(r"\d+(ST|ND|RD|TH)", core):
            return core.lower()  # 11th, 2nd
        return core if letters <= 2 else core.capitalize()  # 5C, 1501N, 3PT stay; SOAR365 becomes Soar365
    if core in ACRONYMS:
        return core
    if len(core) == 2 and core.isalpha() and not re.search(r"[AEIOUY]", core) and core not in NOT_INITIALS:
        return core  # initials such as JC or RB
    if "&" in core:  # A&M, AT&T
        return core if all(len(p) <= 2 for p in core.split("&")) else "&".join(_cap(p) for p in core.split("&"))
    return "-".join(_cap(p) for p in core.split("-"))


def tidy_name(value, kind: str = "name") -> str:
    """Title case for ALL CAPS names, cities and addresses.

    kind is "name" (people and organizations), "city", or "address". State codes stay in capitals
    only before a ZIP code or as the last word, so "OR" and "IN" inside a name read as words.
    """
    text = present(value)
    short_caps = kind == "city" and text.isupper()  # RYE, LEE: too short for shouting() to notice
    if not (shouting(text) or short_caps):
        return text
    tokens = text.split()
    out = []
    for i, w in enumerate(tokens):
        m = re.fullmatch(r"([(\"']*)(.*?)([).,;:\"']*)", w)
        lead, core, tail = m.groups()
        up = core.upper()
        nxt = tokens[i + 1].strip(".,") if i + 1 < len(tokens) else ""
        last = i == len(tokens) - 1
        if not core:
            word = core
        elif up == "CO" and nxt.upper() in ("INC", "LLC", "LTD", "LLP"):
            word = "Co"  # company: "Thriving Grant Co Inc"
        elif up == "CO" and not last and kind != "city":
            word = "c/o"  # "care of", often cut to CO on the return; at the end it is Colorado
        elif up in STATES and (ZIP.match(nxt) or (last and i) or nxt.upper() in STATE_SCHOOL or (up == "UT" and i == 0)
                                  or (i and tokens[i - 1].upper() in ("NE", "NW", "SE", "SW"))):
            word = up  # "Boston MA 02199", "Seattle WA", "GA State University", "National MS Society", "UT Dallas"
        elif up == "A" and i and (tokens[i - 1].strip(".,").upper() in BEFORE_ARTICLE
                                  or re.search(r"(ING|IN')$", tokens[i - 1].upper())):
            word = "a"  # the article after a verb ("Make a Wish", "Chasin a Dream"); otherwise an initial
        elif up in ("NE", "NW", "SE", "SW") or (kind == "address" and up in DIRECTIONS):
            word = up
        elif lead.startswith("(") and tail.startswith(")") and len(core) <= 6 and core.isalpha():
            word = up  # an acronym in brackets: (MANNA), (LISC)
        elif i and core.lower() in SMALL_WORDS:
            word = core.lower()
        else:
            word = _word(up)
        out.append(lead + word + tail)
    return " ".join(out)


NOT_ACRONYM = {"the", "a", "an", "be", "new", "for", "of", "in", "and"}


def _bracket(inner: str) -> str:
    tokens = inner.split(" ")
    first = tokens[0]
    letters = sum(c.isalpha() for c in first)
    if len(tokens) == 1:  # (cils), (s.a.f.e.), (cins/fins)
        short = all(sum(c.isalpha() for c in part) <= 6 for part in first.split("/"))
    else:  # (fco Project), (hf 1936); not (september 2023)
        short = letters <= 3
    short = short and first.lower() not in NOT_ACRONYM
    if short and first == first.lower():
        tokens[0] = first.upper()  # (cils), (fco Project), (hf 1936)
    elif first[:1].islower():
        tokens[0] = first[:1].upper() + first[1:]  # (florida Forever ...), (the Able Trust)
    return " ".join(tokens)


def bracket_caps(value) -> str:
    """Florida titles arrive title-cased with the first word in brackets lowercased: "Living (cils)",
    "(florida Forever Funded Grant Program)". Short ones are acronyms and go back to capitals; longer
    ones get a capital first letter. A missing space before the bracket ("Management(item)") is put back."""
    text = re.sub(r"(\w)\(", r"\1 (", present(value))
    return re.sub(r"\(([^()]+)\)", lambda m: f"({_bracket(m.group(1))})", text)


def plural(count, noun: str, many: str = "") -> str:
    """'1 grant', '3 grants'. many is the plural when it isn't noun + 's'."""
    n = int(count)
    return f"{n:,} {noun if n == 1 else (many or noun + 's')}"


def tidy_text(value) -> str:
    """Sentence case for ALL CAPS sentences such as missions, purposes and instructions."""
    text = present(value)
    return text[:1].upper() + text[1:].lower() if shouting(text) else text


ASSISTANCE = ("Cooperative Agreements", "Direct Appropriations", "Loan Guarantees", "Loans", "Grants", "Property", "Other")


def assistance_label(value) -> str:
    """Florida's assistance types run together ("Cooperative Agreements Grants"); list them plainly."""
    text, found = present(value), []
    for term in ASSISTANCE:
        if term in text:
            found.append("other assistance" if term == "Other" else term.lower())
            text = text.replace(term, " ")
    if not found:
        return ""
    joined = found[0] if len(found) == 1 else ", ".join(found[:-1]) + " and " + found[-1]
    return "Paid as " + joined


def format_address(value, city: str = "") -> str:
    """Tidy an address and add the commas the return leaves out: "1 Main St, Tampa, FL 33602"."""
    text = tidy_name(value, "address")
    m = re.search(r"\s([A-Z]{2})\s(\d{5}(?:-\d{4})?)$", text)
    if not m or m.group(1) not in STATES:
        return text
    head = text[:m.start()]
    town = tidy_name(city, "city") if city else ""
    if town and head.lower().endswith(" " + town.lower()) and len(head) > len(town) + 1:
        head = head[: -len(town) - 1].rstrip(",") + ", " + head[-len(town):]
    return f"{head}, {m.group(1)} {m.group(2)}"
