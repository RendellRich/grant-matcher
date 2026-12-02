"""Sources whose terms or licence bar commercial use.

Grant Matcher sells paid plans, so a commercial-use bar means hold: no new host is released because its only bar is on
commercial use (`licence_page`). The hosts released while it charged nothing are listed in data/noncommercial-hosts.json,
the register. Until Ren rules on each (the hold rule, `hold_due`), their listings ship only as facts-only stubs (`split`)
kept out of the paid files, so no search, download, calendar file, report or count includes them.

`commercial_only` and `judge` still say what kind of sentence a clause is; that fills the register's bar_type.
"""
from __future__ import annotations

import json
import re
from urllib.parse import urlparse

from . import local
from .display import STATE_NAMES
from .states import STATES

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


# ---------------- the register, the stubs and the hold rule ----------------
VALUES = {"commercial_ok": ("yes", "no", "unknown"), "bar_type": ("terms", "licence"), "status": ("stub", "held")}
STUB_NOTE = "Facts only. See the source for full details."


def check_register(register: dict[str, dict]) -> None:
    """Stops the build when a row lacks a field a person has to fill in."""
    bad = [f"{host}: {k}" for host, row in register.items() for k, values in VALUES.items() if row.get(k) not in values]
    bad += [f"{host}: {k}" for host, row in register.items() for k in ("reviewed", "review_by", "page") if not row.get(k)]
    bad += [f"{host}: credit" for host, row in register.items() if row.get("bar_type") == "licence" and not row.get("credit")]
    if bad:
        raise SystemExit("data/noncommercial-hosts.json is missing or has a bad value for: " + ", ".join(bad))


def host_row(url: str, register: dict[str, dict]) -> str:
    """The registered host this address is on (a subdomain counts), or ""."""
    host = (urlparse(str(url or "")).hostname or "").removeprefix("www.")
    return next((h for h in register if host == h or host.endswith("." + h)), "")


def _stub(rec: dict, host: str, row: dict, state: str) -> dict:
    """Facts only: the title, the area, the dates the source states, our own line, the link and the credit. No copied text."""
    agency = str(rec.get("agency") or "")
    copied = str(rec.get("checked") or rec.get("_checked") or row["reviewed"])[:10]
    return {"id": rec.get("id", ""), "title": rec.get("title", ""),
            "area": rec.get("area") or STATE_NAMES.get(state, state),
            "opens": rec.get("opens") or "", "closes": rec.get("closes") or "",
            "summary": f"{agency} lists this grant program." if agency else "A grant program listed by this source.",
            "url": rec.get("url", ""), "note": STUB_NOTE,
            "credit": row.get("credit", f"Source: {host}.").replace("{date}", copied),
            "nc": True, "bar_type": row["bar_type"]}


def split(records: list[dict], state: str, register: dict[str, dict] | None = None) -> tuple[list[dict], list[dict]]:
    """(the records that may go in the paid files, the facts-only stubs). A listing is non-commercial when it is flagged
    noncommercial_only or its link is on a registered host; a flagged one whose source has no row stops the build."""
    register = load() if register is None else register
    keep, stubs = [], []
    for r in records:
        if "ein" in r:  # a foundation's record is from its IRS return; only words quoted from its website could be barred
            cycle = r.get("_cycle")
            if isinstance(cycle, dict) and host_row(r.get("website") if "//" in str(r.get("website")) else
                                                    f"https://{r.get('website')}", register):
                r["_cycle"] = {k: v for k, v in cycle.items() if k != "q"}
            keep.append(r)
            continue
        host = host_row(r.get("url"), register) or host_row(r.get("web"), register)
        flagged = bool(r.get("noncommercial_only"))
        if flagged and not host:  # an adapter's listing links to the agency's own page: the source is what the adapter reads
            host = next((h for page in STATES.get(state, {}).get("pages", []) if (h := host_row(page, register))), "")
        if not (host or flagged):
            keep.append(r)
        elif not host:
            raise SystemExit(f"{r.get('id')}: a non-commercial listing whose source has no row in data/noncommercial-hosts.json")
        elif register[host]["status"] != "held":
            stubs.append(_stub(r, host, register[host], state))
    return keep, stubs


def hold_due(register: dict[str, dict]) -> list[str]:
    """The hold rule: a host whose terms of use bar commercial use, or whose bar is unknown, is held. It only says which
    hosts are due: each hold is applied on Ren's yes, as a line in data/held-hosts.json."""
    return sorted(h for h, row in register.items() if row.get("status") != "held" and row.get("commercial_ok") != "yes"
                  and (row.get("bar_type") == "terms" or row.get("commercial_ok") == "unknown"))


# ---------------- licences that limit use to personal or noncommercial use (Ren's yes of November 30, 2026) ---------
# Ren released the hosts held only because their wording lets a reader use the site for personal or noncommercial
# purposes. A licence that GRANTS such use passes. Any bar on copying, downloading, reproducing, republishing, public
# display, compiling into a database, automated reading or scraping, linking, or asking permission keeps the host
# held, and so does a licence that grants less than "use" (viewing only, one transitory copy). A host is released only
# when every sentence the terms check flags on every page it reads is such a licence (`licence_page`), and at least
# one of them is quoted.
LIMIT = re.compile(
    r"\bnon-? ?commercial\w*|\bnot[- ]for[- ]profit use\b|\bpersonal(?:,| and| or)? (?:use|purposes?|(?:non-?)?commercial"
    r"|informational|educational|reference)|\bfor (?:your|the user'?s?|their|its) (?:own )?(?:personal|private)\b"
    r"|\binformational (?:and|or) (?:non-?commercial|personal)|\binformational,? (?:personal|non-?commercial)", re.I)
GRANT = re.compile(
    r"\b(?:you|users?|visitors?|anyone|one|readers?)\b[^.]{0,40}?\b(?:may|can|are (?:free|welcome|permitted|allowed|invited|"
    r"granted)|is (?:free|welcome|permitted|allowed))\b|\b(?:permission|licen[sc]e|right)\b[^.]{0,30}\b(?:is|are) "
    r"(?:hereby )?granted\b|\b(?:may|can) (?:be )?(?:used|viewed|downloaded|printed|accessed|copied|reproduced|reprinted"
    r"|displayed|shared|saved|read|stored)\b|\bis (?:granted|licensed|provided|available|intended|offered|made available)"
    r"\b|\bare (?:for|intended|provided|available|licensed)\b|\bgrants? (?:you|users?)\b|\bgrants? (?:a |an )?(?:limited )?(?:right|licen[sc]e|permission)\b|\bfree to\b"
    r"|\b(?:we|you are) (?:encourage|invite|welcome)\b"
    r"|\b(?:solely|only|exclusively)\b[^.]{0,40}\b(?:personal|non-?commercial|informational)\b"
    r"|\b(?:personal|non-?commercial|informational)\b[^.]{0,40}\b(?:only|purposes?)\b", re.I)
NEGATION = (r"(?:\b(?:may|must|shall|can|should|will|do|does|are|is|be|to) (?:not|never)\b|\bcannot\b|\bnot (?:be )?"
            r"(?:permitted|allowed|authori[sz]ed)\b|\bprohibit\w*|\bforbid\w*|\bunauthori[sz]ed\b|\bno (?:part|portion|"
            r"material|content|person)\b|\bwithout\b|\bagrees? not to\b|\bunlawful\b|\billegal\b|\bnor\b|\bnot\b)")
# The uses a licence may not take away.
VERBS = (r"(?:cop(?:y|ies|ied|ying)|reproduc\w*|re-?publi\w*|publish\w*|re-?distribut\w*|distribut\w*|download\w*|"
         r"(?:publicly|public) (?:display|perform)\w*|display\w*|perform\w*|compil\w*|database|mirror\w*|transmi\w*|"
         r"adapt\w*|sell\w*|resell\w*|exploit\w*|re-?us(?:e|ed|ing)\b|deriv\w*|post\w*|upload\w*|"
         r"stor(?:e|ing)\b|extract\w*|harvest\w*|scrap\w*|crawl\w*|spider\w*|robot\w*|bots?\b|automat\w*|retriev\w*|"
         r"link\w*|fram(?:e|ed|es|ing)\b|print\w*)")
AUTOMATION = re.compile(r"\brobots?\b(?!\.txt)|\bbots?\b|\bspiders?\b|\bscrap\w*|\bcrawl\w*|\bdata[- ]?min\w*|\bretrieval (?:systems?|software|tools?|programs?|applications?|devices?)"
                        r"|\bharvest\w*|\bautomat\w*|\bsystematic\w*|\bdeep[- ]?link\w*|\bdatabase|\bcompil\w*|\bmirror\w*",
                        re.I)
ASKS_FIRST = re.compile(
    r"\b(?:prior|written|express|explicit|advance)\b[^.]{0,30}\b(?:permission|consent|approval|authori[sz]ation)\b"
    r"|\bwithout (?:[\w'’,-]+ ){0,5}?(?:permission|consent|approval|authori[sz]ation|licen[sc]e)\b"
    r"|\b(?:permission|consent|approval|authori[sz]ation)\b[^.]{0,40}\b(?:required|needed|necessary|must be|is not"
    r"|are not)\b|\b(?:requires?|obtain\w*|seek|request|ask|contact|e-?mail|notify)\b[^.]{0,50}\b(?:permission|"
    r"consent|approval|authori[sz]ation|before)\b|\bfor permission\b", re.I)
BARRED_USE = re.compile(NEGATION + r"[^.;]{0,60}?\b" + VERBS, re.I)
# A grant of less than use: viewing or reading only, one temporary copy.
LESS_THAN_USE = re.compile(r"\bonly\b[^.;]{0,40}\b(?:view\w*|read\w*|browse\w*)\b|\b(?:view\w*|read\w*|browse\w*)\b[^.;]{0,30}"
                           r"\bonly\b|\btransitory\b|\bone copy\b|\b(?:a )?single copy\b|\btemporar\w+", re.I)
# The sentence sets a list of exceptions after its grant.
EXCEPTIONS = re.compile(r"\b(?:except|other than|but|you agree not|you may not|"
                        r"however)\b", re.I)
# A bar on commercial use itself is the one bar a licence for noncommercial use may make.
COMMERCIAL_USE = re.compile(r"\b(?:for |in |as )?(?:any |a )?(?:commercial|for-?profit)\w*(?: (?:use|purposes?|gain|"
                            r"advantage|activity|activities|exploitation|reasons?|(?:or|and) (?:private|personal|financial) "
                            r"(?:gain|use|purposes?)))*|\bresal\w*|\bresell\w*", re.I)


# "Permission to reproduce the text for commercial use must be obtained": asking first for commercial use only is the
# commercial bar, which a licence for noncommercial use may make.
COMMERCIAL_PERMISSION = re.compile(
    r"\b(?:do not|may not|must not|cannot)\b[^.;]{0,80}?\bfor commercial\w*(?: \w+)?(?: (?:purposes?|use|gain))? without [^.;]*"
    r"(?:permission|consent)[^.;]*|"
    r"\b(?:may not|cannot|must not) (?:copy|store|reproduce)[^.;]{0,60}\bother than (?:your )?(?:personal|non-?commercial)[^.;]*|"
    r"\b(?:does|do) not grant (?:you |anyone )?(?:any )?(?:permission|licen[sc]e|right)s? to[^.;]{0,80}?commercial\w*[^.;]*|"
    r"\b(?:prior |written |express )*(?:permission|consent|approval|a licen[sc]e)\b[^.;]{0,80}?\bcommercial\w*\b[^.;]{0,60}?"
    r"\b(?:must|is|are|will|should|has to) (?:be )?(?:obtained|required|needed|sought|requested)\b[^.;]*"
    r"|\bcommercial\w*\b[^.;]{0,60}?\b(?:requires?|needs?)\b[^.;]{0,20}?\b(?:prior |written |express )*(?:permission|consent|"
    r"approval)\b[^.;]*", re.I)


def limit_only(sentence: str) -> bool:
    """Whether this sentence is a licence that grants personal or noncommercial use and bars nothing else: it limits
    use to personal, informational or noncommercial purposes and says nothing that bars copying, downloading,
    reproduction, republishing, public display, compiling into a database, automated reading or scraping, or linking,
    or that asks for permission. When unsure it says False, so only a plain licence is let through."""
    s = COMMERCIAL_PERMISSION.sub(" ", sentence)
    if not LIMIT.search(s):
        return False
    if AUTOMATION.search(s) or ASKS_FIRST.search(s) or LESS_THAN_USE.search(s):
        return False
    rest = COMMERCIAL_USE.sub(" ", s)
    if BARRED_USE.search(rest) or EXCEPTIONS.search(rest):
        return False
    return bool(GRANT.search(s))


# Flagged by the terms check's loose rules but not about reusing the site's content. About the visitor's own data or
# accepting the agreement: never a bar, unless the sentence also names automated reading or asks permission.
VISITOR_OR_AGREEMENT = re.compile(
    r"\b(?:your|visitors?'?s?|users?'?s?|donors?'?s?|member'?s?) (?:\w+ ){0,2}(?:e-?mail|information|data|name|address|"
    r"account|password|submission)|\bdo not track|\bdoes not (?:publish|share|sell) (?:donor|member|your)|\b(?:this|the) information is (?:only )?used\b|\bto use it in another manner"
    r"|\b(?:do(?:es)? not|will not|never) (?:sell|rent|swap|share|trade|disclose)\b[^.]{0,80}\b(?:lists?|information|data|"
    r"e-?mail|donors?|names?)\b|\blinked (?:materials?|sites?|web ?sites?|pages?)\b|\bdoes not (?:filter|edit|publish|review)(?:,? (?:or )?(?:filter|edit|publish|review))* "
    r"(?:comments?|posts?|submissions?)|\be-?mail address|\bpersonal(?:ly[- ]identifiable)? (?:information|data)\b"
    r"|\b(?:we|foundation|it|[a-z]{2,8}) (?:do(?:es)? not|don't|will not|never) (?:\w+ )?(?:share|sell|rent|loan|trade"
    r"|disclose)\b|\bcookies?\b|\bsecurity of any information|\bwill only be used\b|\bindemnif\w*", re.I)
# "If you do not agree ... do not use this site": accepting the agreement, not a bar on its content.
AGREEMENT = re.compile(r"^\W*(?:if|should) you\b[^,.]{0,60}\b(?:do not|don't|disagree|cease)|\bdiscontinue using|\bterminat\w+", re.I)
# Conduct, links out, advice and age disclaimers: not about reusing content either, but only when no word of copying,
# content or materials is in the sentence.
CONDUCT_OR_DISCLAIMER = re.compile(
    r"\bviolat\w+ (?:any )?(?:applicable )?(?:law|regulation)|\bunauthori[sz]ed access\b|\binterfere with\b"
    r"|\bsubmit false\b|\bnot directed (?:to|at|toward)\b|\bchildren under\b|\bsubstitute for\b|\bprofessional advi"
    r"|\blinks? (?:from this site )?to (?:the )?(?:web ?sites?|sites?|other|third)|\bthird[- ]party (?:web ?sites?|"
    r"sites?|links)\b|\bnot (?:be )?(?:liable|responsible)\b|\bwarrant\w*|\bcannot ensure\b", re.I)
CONTENT_WORDS = re.compile(r"\b(?:copy|copies|copying|reproduc\w*|republish\w*|redistribut\w*|download\w*|display\w*|"
                           r"content|materials?|text|images?|photographs?)\b", re.I)


# Keeping a work whole is a condition of use, not a bar on copying: "may not be modified in any way".
MODIFY = re.compile(r",? ?(?:provided|as long as|so long as)(?: that)? you (?:do )?not (?:delete|remove|alter|modify|change|obscure)\w*[^.]*"
                    r"|\b(?:provided )?(?:that )?(?:you )?(?:may |must |shall |do |does |is |are |can )?(?:not|never) (?:be )?"
                    r"(?:modif\w*|alter\w*|chang\w*)(?: or (?:delete|remove|alter)\w*)?(?: in any way| any (?:[A-Za-z,-]+ ){0,6}?"
                    r"(?:notices?|notations?|legends?|marks?))?(?=\s*(?:[.;:)]|$|,? ?(?:and|if|unless|so long|as long|provided)\b))",
                    re.I)
CONTENT_BARS = re.compile(r"\b(?:cop(?:y|ies|ying)|reproduc\w*|republish\w*|redistribut\w*|display\w*|download\w*|derivative|publicly)\b", re.I)


# A Creative Commons licence that bars commercial use grants every other use.
CC_NONCOMMERCIAL = re.compile(r"\bcreative commons\b|\bCC[- ]BY[- ]NC\b|\bnon-?commercial \d(?:\.\d)? international\b", re.I)
LINKS_OUT = re.compile(r"\blinks? (?:from this (?:web)?site )?to (?:the )?(?:web ?sites?|sites?|other|third)|\bthird[- ]party "
                       r"(?:web ?sites?|sites?|links)\b|\blinks? to (?:external|outside)\b", re.I)
# Photographs, art, logos and marks only: Grant Matcher reads text and never copies an image.
IMAGES = re.compile(r"\b(?:photograph|photo|illustration|artwork|graphic|image|picture|logo|trademark|trade dress|video|"
                    r"icon|design)s?\b", re.I)
TEXT_OBJECTS = re.compile(r"\b(?:text|contents?|information|data|site|web ?site|pages?|documents?|publications?|reports?|"
                          r"articles?|materials?|works?|software|services?)\b", re.I)


# The same bars said the other way round: "any other use of the content is strictly prohibited".
REV_BARRED = re.compile(r"\b" + VERBS + r"[^.;]{0,120}?\b(?:(?:is|are|be) (?:strictly |expressly |absolutely )?(?:prohibited|"
                        r"forbidden|not permitted|not allowed|unlawful)|unauthori[sz]ed)\b|\b(?:prohibited|forbidden) from "
                        r"[^.;]{0,40}?" + VERBS, re.I)


def has_bar(sentence: str) -> bool:
    """Whether a flagged sentence says something the licence may not take away: automated reading, copying and the
    rest of VERBS barred, a bar said the other way round, a grant of less than use, or asking permission first for
    something other than commercial use. A sentence that says none of these is flagged by the terms check's loose
    rules (a disclaimer, a limit on what the content is for) and is not a bar."""
    s = COMMERCIAL_PERMISSION.sub(" ", MODIFY.sub(" ", sentence))
    s = re.sub(r"\byour (?:prior |express |written )?(?:consent|permission)\b", " ", s, flags=re.I)
    return bool(AUTOMATION.search(s) or ASKS_FIRST.search(s) or BARRED_USE.search(COMMERCIAL_USE.sub(" ", s))
                or REV_BARRED.search(COMMERCIAL_USE.sub(" ", s)) or LESS_THAN_USE.search(s))


LINK_EMBED = re.compile(r"\b(?:you may )?(?:establish|create|make|provide)\b[^.]{0,30}\b(?:hypertext )?links?\b[^.]{0,120}?"
                        r"\b(?:attributes?|incorporates?|relies upon|frames?|embeds?)\b", re.I)
BEYOND_USE = re.compile(r"\bfundrais\w*|\bpolitical\b|\blobby\w*|\bcampaigns?\b|\bconsistent with (?:the |our |its )?(?:foundation|mission)",
                        re.I)
CONDUCT_LIST = re.compile(r"\b(?:violate|unlawful|malicious|viruses|malware|harmful|unauthori[sz]ed access|interfere|disrupt|"
                          r"harass\w*|defam\w*|libel\w*|fraudulent|lawful purposes)\b", re.I)


def judge(sentence: str) -> str:
    """"licence" (it grants personal or noncommercial use and bars nothing else), "neutral" (flagged by the terms
    check's loose rules but not about reusing the site's content) or "bar"."""
    sentence = re.sub(r"\b(?:text|information|publications|data), databases, ", "", sentence, flags=re.I)  # a list of kinds of content
    if re.search(r"\bdo not track\b|\bclinical judgment\b|\bsubstitute for (?:a |your )?(?:physician|doctor|professional)\b", sentence, re.I):
        return "neutral"  # a browser setting and a medical disclaimer: not about reusing the content
    sentence = re.sub(r":(?:\s*\.+)+", ":", sentence)  # "You must not:. Republish ..." is a list: join it up
    s = MODIFY.sub(" ", sentence)
    if s != sentence:  # a condition that the work stays whole is not a bar
        if limit_only(s):
            return "licence"
        if not (LIMIT.search(s) or AUTOMATION.search(s) or ASKS_FIRST.search(s) or CONTENT_BARS.search(s)
                or BARRED_USE.search(s)):
            return "neutral"
    s = sentence
    if re.search(r"\bpublic(?:ly)? (?:display|perform)", s, re.I):  # a licence that bars public display is a bar
        return "bar"
    if BEYOND_USE.search(s):  # "not for fundraising, political campaigns, lobbying": more than a licence for noncommercial use
        return "bar"
    if limit_only(s):
        return "licence"
    if commercial_only(s) and not AUTOMATION.search(s) and not BARRED_USE.search(COMMERCIAL_USE.sub(" ", s)):
        return "licence"
    if COMMERCIAL_PERMISSION.search(s) and not has_bar(s):  # "does not grant permission to use it commercially"
        return "licence"
    asks = ASKS_FIRST.search(re.sub(r"\byour (?:prior |express |written )?(?:consent|permission)\b|\bdonor provides (?:explicit )?permission\b", " ", s))
    if not AUTOMATION.search(s) and not asks:
        if (VISITOR_OR_AGREEMENT.search(s) and not CONTENT_BARS.search(s)) or AGREEMENT.search(s) or (CONDUCT_OR_DISCLAIMER.search(s) and not CONTENT_WORDS.search(s)):
            return "neutral"
    if not AUTOMATION.search(s):
        words = re.findall(r"[A-Za-z']+", s)
        if len(words) <= 8 and not re.search(r"\b(?:may|must|shall|can|will|not|never|granted?|permit\w*|prohibit\w*|allowed|"
                                             r"agree)\b", s, re.I):
            return "neutral"  # a heading: the clause is in the sentences after it
        if LINKS_OUT.search(s) and not ASKS_FIRST.search(s):
            return "neutral"
        # Linking is allowed; only a link that embeds the site's content needs consent. Grant Matcher links plainly
        # and never embeds a page, so this is not a bar on use (assumption of this release, said in the PR).
        if LINK_EMBED.search(s):
            return "neutral"
        if CC_NONCOMMERCIAL.search(s):
            return "licence"
        pictures = re.sub(r"\b(?:graphic|non-text) (?:materials?|files?)\b", "image", s, flags=re.I)
        pictures = re.sub(r"\bnon-text\b", "image", pictures, flags=re.I)
        if re.search(r"\bphotographs?\b[^.]{0,30}\billustrations?|\bartwork\b", pictures, re.I):
            pictures = re.sub(r"\b(?:web ?)?sites?\b|\bpages?\b", " ", pictures, flags=re.I)  # "appearing on the site"
        if IMAGES.search(pictures) and not TEXT_OBJECTS.search(pictures):
            return "neutral"
        # Rules of conduct (no viruses, no unlawful use): not about reusing the content.
        # "attempt to access systems or accounts without authorization" is about access, not about reusing content
        access = re.sub(r"\b(?:access|accounts?|systems?|data)\b[^.]{0,60}\bwithout (?:authori[sz]ation|permission)", " ", s, flags=re.I)
        if CONDUCT_LIST.search(s) and not (CONTENT_BARS.search(s) or ASKS_FIRST.search(access)):
            return "neutral"
        # A removal that cannot reach copies third parties made, and rights in linked materials that belong to others
        if re.search(r"\bremoval may not\b|\blinked (?:materials?|sites?|pages?)\b[^.]{0,60}\b(?:belong|owned|copyright)", s, re.I) and not re.search(r"\b(?:our|we|us)\b", s, re.I):
            return "neutral"
        # Third parties' own text or images: the bar is theirs, on content that is not the site's own.
        if not re.search(r"\b(?:our|ours|we|us)\b", s, re.I) and re.search(
                r"\b(?:owned by|of|from) (?:other|third|those|these)\b[^.]{0,30}\b(?:copyright )?(?:owners?|holders?|parties|"
                     r"licensors?)\b|\bthose copyright owners\b", s, re.I):
            return "neutral"
    return "bar" if has_bar(s) else "neutral"


def licence_page(flagged: list[str]) -> tuple[list[str], str]:
    """(licences, first bar) for the sentences a page's terms check flagged, in order. A licence for personal or
    noncommercial use, or a bar on commercial use alone, is a bar too: Grant Matcher sells plans, so it means hold.
    The page may be used only when the bar is empty. Neutral sentences are neither."""
    for s in flagged:
        if judge(s) != "neutral":
            return [], s
    return [], ""
