"""Terms that bar only commercial use (Ren's policy change of November 30, 2026).

Grant Matcher is a free, noncommercial public service, so a site whose terms only bar commercial use or resale is
allowed. Nothing else is relaxed: robots.txt, bars on automated access, copying, reuse, linking or permission, logins,
bot checks and unread policies still hold a host. `data/noncommercial-hosts.json` lists every host kept because of this
rule, with the clause quoted, so the list can be dropped if the service ever charges.

`commercial_only` is the one test: a sentence that talks about commercial use and says nothing else that bars. When
unsure it says False, so a sentence is only let through when it is plain.
"""
from __future__ import annotations

import json
import re

from . import local

FILE = local.LOCAL / "noncommercial-hosts.json"
COMMERCIAL = re.compile(r"\bcommercial\w*|\bfor[- ]profit\b|\bresal\w+|\bresell\w*", re.I)
# Anything else a sentence says that bars or may bar this use: automated reading, copying or reusing, linking,
# permission, personal or viewing-only use, or taking content into a database.
OTHER_BAR = re.compile(
    r"\brobots?\b|\bbots?\b|\bspiders?\b|\bscrap\w*|\bcrawl\w*|\bdata[- ]?min\w*|\bretrieval\b|\bharvest\w*|\bautomat\w*"
    r"|\bdeep[- ]?link\w*|\blink\w*|\bfram(?:e|ed|es|ing)\b|\bpermission|\bconsent|\bauthori[sz]\w*|\bcop(?:y|ies|ied|ying)\b"
    r"|\breproduc\w*|\bre-?publi\w*|\bdistribut\w*|\bpersonal|\bprivate\b|\bviewing\b|\bone copy\b|\bmodif\w*|\bdatabase"
    r"|\bcompil\w*|\bdownload\w*|\bmirror\w*|\btransmi\w*|\bderivative|\bexploit\w*|\bextract\w*|\bsystematic\w*"
    r"|\blicen[sc]\w*", re.I)


# "Commercial use without written permission" asks permission only for commercial use, which is the commercial bar.
COMMERCIAL_NEEDS_PERMISSION = re.compile(
    r"\b(commercial\w*\b[^.]{0,60}?)\bwithout (?:[\w']+ ){0,3}?(?:permission|consent|approval)\b", re.I)


def commercial_only(sentence: str) -> bool:
    """Whether this sentence bars only commercial use or resale: it names commercial use and nothing else that bars."""
    rest = COMMERCIAL_NEEDS_PERMISSION.sub(r"\1", sentence)
    return bool(COMMERCIAL.search(rest)) and not OTHER_BAR.search(rest)


def load(path=FILE) -> dict[str, dict]:
    """Host to its record: the clause quoted, the page it is on and the day it was read."""
    return json.loads(path.read_text(encoding="utf-8"))["hosts"]
