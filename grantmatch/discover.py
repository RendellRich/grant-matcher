"""Find CANDIDATE county government and community foundation grant pages for counties with no hand-kept program.

Nothing here is a source. It writes a list for a person to check by hand and writes nothing in data/, except
data/refused-hosts.json when asked to with --persist-refusals. See docs/discover.md.

Order per host, enforced in Host.page: robots.txt, the site root, every policy link on it (and on those pages), a verdict,
and only then grant pages. A program can't judge terms as a person does, so this only ever refuses: anything unsure
is BAR or UNREAD, and after BAR, UNREAD or a refusal nothing more is asked of the host.

Run:  python -m grantmatch.discover --state GA --limit 5 --out build/discover/GA [--census gov_units.zip | --download]
A run sends at most --max-requests requests, and a --limit over 50 also needs --i-know-this-is-large.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import time
from datetime import date, datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib import robotparser
from urllib.parse import urldefrag, urljoin, urlparse

import requests

from . import county_sources, cycles, export_web, funders, local
from .states import paused_host

# This crawl's own agent; robots.txt rules for "grant-matcher" match it as they match cycles.AGENT.
AGENT = "grant-matcher/1.0 (+https://github.com/RendellRich/grant-matcher; discovery check of public grant pages)"
REFUSED_HOSTS = local.LOCAL / "refused-hosts.json"
CAP = 8  # requests per host, redirects included, robots.txt not
MAX_REQUESTS = 400  # requests per run, all hosts together, robots.txt included
MAX_LIMIT = 50  # a larger --limit has to be said twice
MIN_DELAY, MAX_DELAY = 3.0, 120.0
MIN_TEXT = 500  # fewer characters than this is a script shell or a stub
ROBOTS_AGE = 24 * 3600  # RFC 9309: don't use a cached robots.txt for longer
PAGE_AGE = 30 * 24 * 3600  # an older cached page is asked again, so no verdict rests on an old policy
ALLOW = ("ALLOWED", "NO-POLICY")
PLATFORMS = ("sites.google.com", "x.com")  # besides what cycles.SKIP_LINK names

# ---------------- reading terms: every rule here can only refuse ----------------

RESTRICT = re.compile(
    r"without (?:[\w']+[ ,]+){0,5}?(?:permission|consent|authori[sz]ation|approval|licen[sc]e)\b|prohibit|forbid"
    r"|\b(?:may|must|shall|can|should|will|do|does) not\b|\bcannot\b|\bnot (?:be )?(?:permitted|allowed|authori[sz]ed)\b"
    r"|\bagrees? not to\b|\bunauthori[sz]ed\b|\bnever\b|\bonly\b|\brestricted\b|\bno (?:part|portion|material|content)\b"
    r"|\b(?:is|are) not to\b|\bunlawful\b|\billegal to\b"
    r"|\b(?:permission|consent|authori[sz]ation|licen[sc]e)\b[^.]{0,40}\b(?:required|needed|necessary|must)\b"
    r"|\b(?:requires?|obtain\w*|seek|request)\b[^.]{0,40}\b(?:permission|consent)\b", re.I)
# Words that bar on their own: automated reading, non-commercial or personal use, asking first.
ALWAYS = re.compile(
    r"\b(?:robots?(?!\.txt)|bots?|spiders?|scrap(?:e|es|ed|er|ers|ing)|crawl(?:s|ed|er|ers|ing)?|data[- ]?mining"
    r"|retrieval system|non-? ?commercial\w*|(?:deep[- ]?link)\w*)\b"
    # "Harvest" only with what a program would take: a county page may well name a harvest festival.
    r"|\b(?:data|electronic|e-?mail|information|content|address) harvest"
    r"|\bharvest\w*\b[^.]{0,40}\b(?:data|information|content|e-?mail|address)"
    r"|\b(?:personal|private)(?:,)? (?:(?:and|or) )?(?:(?:non-?commercial|informational|private|personal|internal),?"
    r" (?:(?:and|or) )?)*(?:use|purposes?)\b"
    r"|\b(?:lawful|intended)[, ]+(?:and )?(?:intended|lawful) purposes?\b"
    r"|\b(?:ask|contact|e-?mail|notify)\b[^.]{0,60}\bbefore (?:using|reusing|copying|reproducing|linking)\b"
    r"|\bpermission (?:to|before) (?:use|reuse|copy|copying|reproduce|reprint|link|linking)\b"
    r"|\b(?:obtain|seek|request|get)\b[^.]{0,40}\b(?:permission|consent|approval)\b[^.]{0,40}"
    r"\bbefore (?:using|reusing|copying|reproducing|linking|downloading|publishing)\b"
    r"|\blink(?:s|ing)?\b[^.]{0,60}\bby (?:[\w']+ )?permission\b"
    r"|\b(?:one|a single) (?:[\w']+ )?copy\b[^.]{0,60}\b(?:pages?|site|materials?|content|reference)\b"
    r"|\bsolely for (?:your|their) (?:own )?(?:[\w']+ )?(?:information|reference|use|viewing)\b"
    r"|\b(?:used?|reproduced|copied) (?:only )?with (?:the )?(?:prior )?(?:express )?(?:written )?(?:permission|consent)\b"
    r"|\blicen[sc]ed (?:only |solely )?for (?:your )?(?:own )?(?:personal )?viewing\b"
    r"|\bunauthori[sz]ed (?:use|reproduction|copying)\b[^.]{0,60}\b(?:violation|unlawful|illegal)\b", re.I)
# These bar only in a sentence that also restricts.
COPYING = re.compile(
    r"\bcop(?:y|ies|ied|ying)\b|\breproduc|\bre-?publi|\bpublish|\bre-?distribut|\bdistribut|\bre-?us(?:e|ed|ing)\b"
    r"|\bretransmi|\btransmi(?:t|tted|ssion)\b|\bmodif(?:y|ied|ication)|\bduplicat|\bdisseminat|\bexploit"
    r"|\bre-?s[ea]l|\bsell|\bsold\b|\bderivative|\breprint|\bdownload|\bdisplay|\bbe used\b|\bcommercial"
    r"|\b(?:use|using) (?:of )?(?:any |the |this |our |its )?(?:content|materials?|information|text|images?|data|site)\b"
    r"|(?:permission|consent)\b[^.]{0,60}\blink(?:s|ing)?\b|\blink(?:s|ing)?\b[^.]{0,60}\b(?:permission|consent)\b"
    r"|\b(?:automated|automatic\w*|programmatic\w*|electronic|mechanical) (?:[\w']+ ){0,2}?(?:means|access|quer|system"
    r"|tool|program|process|software|method|device|script|extraction|collection|retrieval)"
    r"|\bsystematic\w* (?:retriev|download|extract|collect)"
    r"|\b(?:link\w*|fram(?:e|ed|es|ing))\b[^.]{0,30}?\b(?:this|our|the) (?:[\w']+ )?(?:web ?site|site|pages?)\b(?! of)"
    r"|\bmay not (?:[\w']+ ){0,4}?(?:link|frame)\b|\b(?:other|further) use\b[^.]{0,60}\b(?:permission|consent|prohibit)"
    r"|\b(?:monitor|gather|collect|extract)\w* (?:[\w']+ ){0,3}?(?:content|materials?)\b"
    r"|\baccess(?:ing)? (?:the|this|our) (?:web ?)?site (?:in (?:any|a) (?:manner|way)|by|through|using|with)\b", re.I)
# A sentence about the visitor's own data is not about reusing the site. Applies to COPYING only.
ABOUT_VISITOR = re.compile(
    r"\byour (?:prior |express |written )?(?:consent|permission)\b|\bcookies?\b"
    r"|\bpersonal(?:ly[- ]identifiable)? (?:information|data)\b"
    r"|\b(?:information|data) (?:that )?(?:we )?(?:collect|you (?:provide|submit|give|send))"
    r"|\bwe (?:do not|don't|will not|never|will never) (?:knowingly )?(?:sell|share|rent|trade|disclose|distribute|collect)",
    re.I)
DEFERS = re.compile(
    r"\b(?:governed by|covered by|subject to|follows?|adheres? to|in accordance with|incorporat\w+|supplements"
    r"|as set (?:out|forth) in)\s+(?:(?:the|our|its|their|that)\b\s*)?(?:(?!this\b|these\b)[\w'’&.-]+\s+){0,6}?"
    r"(?:polic(?:y|ies)|terms|privacy statement|privacy notice|user agreement|conditions of use)\b"
    r"|\b(?:see|refer to|review|consult)\b[^.]{0,40}\b(?:state|county|university|city|parent|district)(?:['’]s)?\b"
    r"[^.]{0,30}\b(?:polic|terms|privacy)"
    r"|\b(?:polic(?:y|ies)|terms)\b[^.]{0,40}\balso appl", re.I)
# On a home or grant page, which is not a policy, only a sentence about the site or its content can bar.
ABOUT_SITE = re.compile(r"web ?site|\b(?:this|our|the) site\b|\bcontents?\b|\bmaterials?\b|reproduc|copyright|©"
                        r"|\b(?:robots?|scrap(?:ing|ers?)|non-?commercial)\b", re.I)
BOT_CHECK = re.compile(
    r"just a moment|verify(?:ing)? (?:that )?you(?: are|'re) (?:a )?human|checking your browser|are you a (?:human|robot)"
    r"|enable javascript and cookies|access denied|request unsuccessful|attention required|bot verification"
    r"|complete the security check|one moment,? please|pardon our interruption", re.I)
# A footer with nothing in it once scripts are gone is filled by script, so its policy links can't be seen.
EMPTY_FOOTER = re.compile(r"""<(footer)\b[^>]*>\s*</\1>"""
                          r"""|<(div|section)\b[^>]*\s(?:role=["']contentinfo["']|id=["']footer["'])[^>]*>\s*</\2>""", re.I)


# What can hide words from the rules: soft hyphens and zero-width characters, written out or as entities, and the
# comment close "--!>", which Python's parser doesn't take, so it swallows the rest of the page, footer links included.
HIDDEN = re.compile("[\u00ad\u200b\u200c\u200d\u2060\ufeff]|&(?:shy|zwnj|zwj);|&#0*(?:173|820[345]|8288|65279);"
                    "|&#x0*(?:ad|200[bcd]|2060|feff);", re.I)


def tidy(raw: str) -> str:
    return HIDDEN.sub("", raw.replace("--!>", "-->"))


def sentences(text: str) -> list[str]:
    return re.split(r"(?<=[.!?;])\s+", text)


def barred(text: str) -> str | None:
    """The first sentence that bars automated reading, reuse, commercial use or linking, or None."""
    parts = sentences(text)
    for i, s in enumerate(parts):
        if ALWAYS.search(s):
            return s[:300]
        if RESTRICT.search(s) and not ABOUT_VISITOR.search(s):
            # "You may not:" followed by a list: the verbs are in the next parts.
            if re.search(r"(?::|\b(?:to|not|from))[ .]*$", s):
                s = " ".join(parts[i:i + 10])
            if COPYING.search(s):
                return s[:300]
    return None


def site_notice(text: str) -> str | None:
    """barred() for a page that is not a policy."""
    return barred(" ".join(s for s in sentences(text) if ABOUT_SITE.search(s)))


def bot_check(title: str, text: str) -> bool:
    return bool(BOT_CHECK.search(title) or (len(text) < 3000 and BOT_CHECK.search(text)))


def defers(text: str) -> str | None:
    m = DEFERS.search(text)
    return cycles.snippet(text, m.start(), m.end()) if m else None


# ---------------- finding policy links ----------------

POLICY_WORDS = re.compile(
    r"\b(?:terms|privacy|disclaimers?|legal|copyright|user agreement|acceptable use|conditions of use|policies"
    r"|(?:use|web ?site|site|web|internet|online|linking|link|cookie) polic(?:y|ies))\b|rules of use|agreement|t ?& ?cs|usage polic|policy statement", re.I)
POLICY_PATH = re.compile(r"privacy|terms|disclaimer|legal|copyright|user-?agreement|acceptable-?use|conditions-?(?:of-?)?use"
                         r"|polic(?:y|ies)", re.I)
# Which of those links are asked for: ones that name a terms, privacy, use, legal or disclaimer page, by their words
# or a part of their path. "Grant policies", "legal aid" and "illegal dumping" don't.
NAMES_POLICY = re.compile(
    r"privacy|disclaimer|copyright|\bterms\b|terms ?(?:of|and)|conditions ?of ?use|user ?agreement|acceptable ?use"
    r"|\blegal ?(?:notices?|info|statement|terms|polic)|^(?:our )?(?:legal|polic(?:y|ies))$"
    r"|\b(?:use|web ?site|site|web|internet|online|linking|link|cookie|agency|county|city) ?polic(?:y|ies)"
    r"|\blegal\b(?! aid)|\busage polic|\bpolicy statement|\bpolicies (?:and|&) procedures|\brules of use"
    r"|\b(?:web ?site|site|user|usage) agreement|\bt ?& ?cs\b", re.I)
# A button or a link with no address that says this opens a policy only by script.
SCRIPT_WORDS = re.compile(r"\b(?:privacy|terms|disclaimer|legal|user agreement|copyright (?:policy|notice)"
                          r"|cookie (?:policy|notice|statement))\b", re.I)
# A policy named in a script block or JSON on a home page that links none (a cookie banner, a footer built by script)
# may open a policy the program can't see. Separators are required, so a setting called termsOfService is not one.
SCRIPT_BLOCK = re.compile(r"(?is)<script\b[^>]*>(.*?)</script>")
SCRIPT_POLICY = re.compile(r"privacy[-_ /]+(?:polic|statement|notice)|terms[-_ /]+(?:of[-_ /]+(?:use|service)"
                           r"|and[-_ /]+conditions)|user[-_ /]+agreement|acceptable[-_ /]+use|cookie[-_ /]+polic", re.I)
NAMED = (("privacy policy", r"privacy (?:policy|statement|notice)", r"privacy|legal|polic"),
         ("terms", r"terms (?:of (?:use|service)|and conditions|& conditions)|conditions of use", r"terms|condition|legal|agreement"),
         ("disclaimer", r"\bdisclaimer\b", r"disclaimer|legal|polic|terms"))
# A policy page that names one of these needs a read page that covers it: (name, how it is said, what the words or
# path of that page's link say). Stricter than NAMED: "Legal" or "Policies" alone doesn't cover a terms document.
OWN_NAMED = (("Terms of Use", r"terms of (?:use|service)|terms (?:and|&) conditions|conditions of use",
              r"terms|condition|t ?& ?cs"),
             ("User Agreement", r"user agreement", r"agreement|terms"),
             ("Acceptable Use", r"acceptable[- ]use", r"acceptable|terms"))


class Page(HTMLParser):
    """The title, the links and buttons (their address, if any, and words) and the ids of one page."""

    def __init__(self, raw: str):
        super().__init__()
        self.title, self.base, self.links, self.ids = "", "", [], set()
        self._open, self._in_title = None, False
        self.feed(raw)
        self.close()
        self._end()

    def handle_starttag(self, tag, attrs):
        a = {k: v or "" for k, v in attrs}
        self.ids.update(v for v in (a.get("id"), a.get("name")) if v)
        said = [a.get("aria-label", ""), a.get("title", ""), a.get("alt", "")]
        if tag in ("a", "button"):
            self._end()
            self._open = [tag, a.get("href"), said]
        elif tag == "area":
            self.links.append((tag, a.get("href"), " ".join(said)))
        elif tag == "link" and re.search(r"privacy-policy|terms-of-service", a.get("rel", "")):
            self.links.append((tag, a.get("href"), a["rel"]))
        elif tag == "base" and not self.base:
            self.base = a.get("href", "")
        elif tag == "title" and not self.title:
            self._in_title = True
        elif tag == "img" and self._open:
            self._open[2] += said

    def handle_endtag(self, tag):
        if tag in ("a", "button"):
            self._end()
        elif tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif self._open:
            self._open[2].append(data)

    def _end(self):
        if self._open:
            tag, href, said = self._open
            self.links.append((tag, href, " ".join(" ".join(said).split())))
            self._open = None


def names_policy(url: str, words: str) -> bool:
    parts = [re.sub(r"[-_ ]+|%20", " ", p.rsplit(".", 1)[0]) for p in urlparse(url).path.split("/") if p]
    return any(NAMES_POLICY.search(s) for s in [words, *parts])


def grantish(url: str, words: str = "") -> bool:
    """Whether the words or path read as a grants link, which is never asked for before the verdict."""
    p = urlparse(url)
    return bool(cycles.GRANT_LINK.search(words + " " + re.sub(r"[-_/.=&+]|%20", " ", f"{p.path} {p.query}")))


def policy_links(page: Page, base: str, in_page_ok: bool = False) -> list[tuple[str, str]]:
    """(address, words) of every terms, privacy, use, legal or disclaimer link. The address is "" for one that opens
    only by script. `in_page_ok`: a #part of this same page is a table of contents, not another policy."""
    out = []
    for tag, href, words in page.links:
        href = (href or "").strip()
        if href.lower().startswith(("mailto:", "tel:")):
            continue
        if href in ("", "#") or href.startswith("#") or href.lower().startswith("javascript:"):
            if SCRIPT_WORDS.search(words) and not (in_page_ok and href[1:] in page.ids):
                out.append(("", words))
            continue
        url = urldefrag(urljoin(urljoin(base, page.base), href))[0]
        if POLICY_WORDS.search(words) or POLICY_PATH.search(urlparse(url).path):
            out.append((url, words))
    return out


# ---------------- one host ----------------

def site_of(url: str) -> str:
    return (urlparse(url).hostname or "").lower().rstrip(".").removeprefix("www.")


def clean(url: str) -> str | None:
    """The address as it is asked for and cached: no fragment, no port or sign-in, a lower-case host."""
    try:
        p = urlparse(urldefrag(url.strip())[0])
        if p.scheme not in ("http", "https") or not p.hostname or p.port or p.username:
            return None
    except ValueError:
        return None
    return p._replace(netloc=p.hostname, path=p.path or "/").geturl()


def is_file(url: str) -> bool:
    p = urlparse(url)
    return bool(cycles.FILE_PATH.search(p.path) or cycles.SKIP_LINK.search(p.path)
                or re.search(r"\.(?:pdf|docx?|xlsx?|pptx?|zip|csv)\b", p.query, re.I)
                or re.search(r"/(?:documentcenter/view|viewfile|showpublisheddocument|showdocument|download)\b", p.path, re.I))


class Stop(Exception):
    """Nothing more is asked of this host."""

    def __init__(self, verdict: str, reason: str):
        super().__init__(reason)
        self.verdict, self.reason = verdict, reason


class OutOfRequests(Exception):
    """The run's budget is spent. Not a verdict on the host being read."""


class Budget:
    """The requests a whole run may still send. Cached answers cost nothing."""

    def __init__(self, left: int = MAX_REQUESTS):
        self.left, self.hit = left, False

    def spend(self) -> None:
        if self.left <= 0:
            self.hit = True
            raise OutOfRequests("the run's request budget was reached before this host was finished")
        self.left -= 1


class Host:
    def __init__(self, site: str, cache: Path, cap: int = CAP, budget: Budget | None = None, agent: str = AGENT,
                 keep: bool = False, retry: bool = False):
        self.site, self.cache, self.cap, self.budget, self.agent = site, cache, cap, budget or Budget(), agent
        self.keep, self.retry = keep, retry  # keep (offline only): an answer of any age. retry: not a cached error
        self.verdict, self.events, self.pages, self.rooted = None, [], 0, set()
        self.delay = max(MIN_DELAY, cycles.CRAWL_DELAYS.get(site, 0), cycles.CRAWL_DELAYS.get("www." + site, 0))
        self.last = None

    def ask(self, url: str, kind: str) -> dict:
        """One request, or its cached answer (robots.txt for a day, anything else for 30)."""
        path = self.cache / (hashlib.sha256(url.encode()).hexdigest() + ".json")
        age = ROBOTS_AGE if kind == "robots" else PAGE_AGE
        cached = path.exists() and (self.keep or time.time() - path.stat().st_mtime < age)
        first = path.with_name(path.stem + ".first.json")
        if self.retry and path.exists() and not first.exists() \
                and json.loads(path.read_text(encoding="utf-8")).get("error"):  # of any age
            path.replace(first)  # kept for the request log; while it is there, this address isn't retried again
            cached = False
        if cached:
            got = json.loads(path.read_text(encoding="utf-8"))
            self.last = time.monotonic()  # a resumed run waits too before its first new request
        else:
            self.budget.spend()
            if self.last is not None:
                time.sleep(max(0.0, self.last + self.delay - time.monotonic()))
            cycles.wait_turn(url)  # the clock every thread shares, www. twin included
            got = {"url": url, "status": 0, "location": "", "type": "", "text": None}
            try:
                accept = {"Accept": "text/plain,*/*;q=0.8"} if kind == "robots" else {}
                with cycles.session().get(url, timeout=cycles.TIMEOUT, stream=True, allow_redirects=False,
                                          headers={"User-Agent": self.agent, **accept}) as r:
                    got.update(status=r.status_code, type=r.headers.get("content-type", "").lower(),
                               location=r.headers.get("location", "") if r.is_redirect else "")
                    if r.status_code == 200 and (kind == "robots" or "html" in got["type"]):  # no file is downloaded
                        body = b""
                        for chunk in r.iter_content(65536):
                            body += chunk
                            if len(body) > cycles.MAX_BYTES:
                                break
                        if len(body) <= cycles.MAX_BYTES:  # a cut-off page could hide a bar, so none of it is kept
                            try:
                                got["text"] = body.decode("utf-8-sig")
                            except UnicodeDecodeError:
                                got["text"] = body.decode("cp1252", errors="replace")
            except (requests.RequestException, ValueError) as e:
                got["error"] = type(e).__name__
            self.last = time.monotonic()
            got["at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
            self.cache.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(got), encoding="utf-8")
        self.events.append({"at": got["at"], "kind": kind, "url": url, "status": got["status"], "cached": cached,
                            "file": path.name, "error": got.get("error")})
        if got["status"] in (401, 403, 429):
            raise Stop("REFUSED", f"{got['status']} from {url}")
        return got

    def rules(self, url: str) -> None:
        """Reads robots.txt for this address's root and hands it to cycles.off_limits."""
        p = urlparse(url)
        root = f"{p.scheme}://{p.netloc}"
        if root in self.rooted:
            return
        why = paused_host(url) or cycles.blocked_by_terms(url) or cycles.outside_only_under(url)
        if why:
            raise Stop("REFUSED", why)
        target = root + "/robots.txt"
        for _ in range(4):
            if why := paused_host(target) or cycles.blocked_by_terms(target):  # a redirect to a held www. twin
                raise Stop("REFUSED", why)
            got = self.ask(target, "robots")
            target = clean(urljoin(target, got["location"])) if got["location"] else None
            if not target or site_of(target) != self.site:
                break
        text = got["text"]
        if got["status"] in (404, 410):
            lines = []
        elif got["status"] == 200 and text is not None and not text.lstrip().startswith("<"):
            lines = text.splitlines()
        else:
            raise Stop("REFUSED", cycles.UNREAD_ROBOTS)
        rp = robotparser.RobotFileParser()
        rp.parse(lines)
        cycles._robots[root] = (rp, lines)
        self.rooted.add(root)
        # Any group's delay counts, the longest one: Python's parser misses some.
        for line in lines:
            if m := re.match(r"\s*crawl-delay\s*:\s*(\d+(?:\.\d+)?)", line, re.I):
                self.delay = max(self.delay, float(m[1]))
            if m := re.match(r"\s*request-rate\s*:\s*(\d+)\s*/\s*(\d+)\s*([smh])?", line, re.I):
                seconds = int(m[2]) * {"s": 1, "m": 60, "h": 3600}[(m[3] or "s").lower()]
                self.delay = max(self.delay, seconds / max(int(m[1]), 1))
        if self.delay > MAX_DELAY:
            raise Stop("REFUSED", f"robots.txt asks for {self.delay:.0f} seconds between requests")

    def page(self, url: str, kind: str) -> tuple[str, dict]:
        """(final address, answer) for one page, every redirect checked before it is followed."""
        if kind == "grant" and self.verdict not in ALLOW:
            raise RuntimeError("a grant page may not be asked for before the policy verdict allows it")
        for _ in range(4):
            address = clean(url)
            if not address or site_of(address) != self.site:
                raise Stop("UNREAD", f"a {kind} address is off the seed's site: {url}")
            if is_file(address):
                raise Stop("UNREAD", f"a {kind} address is a file: {address}")
            if kind != "grant" and grantish(address):  # redirects included
                raise Stop("UNREAD", f"a {kind} address reads as a grants page, so it isn't asked for: {address}")
            self.rules(address)
            if why := cycles.off_limits(address):
                raise Stop("REFUSED", f"{why} ({address})")
            if self.pages >= self.cap:
                raise Stop("UNREAD", "more pages to read than the per-host cap allows")
            self.pages += 1
            got = self.ask(address, kind)
            if not got["location"]:
                return address, got
            url = urljoin(address, got["location"])
        raise Stop("UNREAD", f"too many redirects: {url}")


def read(host: Host, url: str, kind: str) -> tuple[str, str, Page, str]:
    """(final address, HTML, parsed, text) of a home or policy page; anything else stops the host."""
    final, got = host.page(url, kind)
    if got["status"] != 200 or got["text"] is None:
        what = got.get("error") or f"status {got['status']}, {got['type'] or 'no type'}"
        raise Stop("UNREAD", f"the {kind} page could not be read ({what}): {final}")
    raw = tidy(got["text"])
    page, text = Page(raw), cycles.page_text(raw)
    if bot_check(page.title, text):
        raise Stop("UNREAD", f"bot check on {final}")
    if why := (barred if kind == "policy" else site_notice)(text):
        raise Stop("BAR", f"{final}: {why}")
    return final, raw, page, text


def key(url: str) -> tuple[str, str, str]:
    p = urlparse(url)
    return site_of(url), p.path.rstrip("/"), p.query


FRAME = re.compile(r"(?is)<(?:iframe|frame|embed|object)\b[^>]*?\b(?:src|data)\s*=\s*[\"']?([^\"'\s>]+)")


def policies(host: Host, url: str) -> tuple[str, str, list[str], set]:
    """Reads the home page and every policy it leads to. Returns (home address, home HTML, policy addresses, their
    keys), or raises Stop."""
    home, raw, page, text = read(host, url, "home")
    if len(text) < MIN_TEXT or len(page.links) < 5:
        raise Stop("UNREAD", f"the home page is script-only or near-empty: {home}")
    if EMPTY_FOOTER.search(re.sub(r"(?is)<(script|noscript)\b.*?</\1>|<!--.*?-->", " ", raw)):
        raise Stop("UNREAD", f"the home page's footer is filled by script, so its links can't be seen: {home}")
    queue = policy_links(page, home)
    carried = {key(urljoin(urljoin(home, page.base), href)) for _, href, _ in page.links if href}
    done, read_urls = {key(home), key(url)}, []
    if any(link and key(link) in done for link, _ in queue):
        raise Stop("UNREAD", f"a policy link on the home page leads back to the home page: {home}")
    for name, said, linked in NAMED:
        if re.search(said, text, re.I) and not any(
                re.search(linked, f"{u} {w}", re.I) for u, w in queue if not u or names_policy(u, w)):
            raise Stop("UNREAD", f"the home page names a {name} it doesn't link")
    if not queue and (words := SCRIPT_POLICY.search(" ".join(SCRIPT_BLOCK.findall(raw)))):
        raise Stop("UNREAD", f'the home page names a policy only in script or JSON text ("{words[0]}"), so its link was not seen')
    home_text = text
    shared = set(text.split(". "))
    links, read_keys, mentions = [], set(), {}  # mentions: (OWN_NAMED name, what covers it) -> the first page saying it
    while queue:
        link, words = queue.pop(0)
        if not link:
            raise Stop("UNREAD", f'a policy opens only by script ("{words[:60]}")')
        links.append((link, words))  # kept even when already read: its words may be what covers a mention
        if key(link) in done:
            continue
        if grantish(link, words):
            raise Stop("UNREAD", f'a policy link reads as a grants link, so it isn\'t asked for ("{words[:60]}": {link})')
        if not names_policy(link, words):
            continue
        done.add(key(link))
        final, body, page, text = read(host, link, "policy")
        done.add(key(final))
        read_keys |= {key(link), key(final)}
        own = ". ".join(s for s in text.split(". ") if s not in shared)  # without the menus and footer
        if len(own) < MIN_TEXT or re.search(r"not found|\b404\b", page.title, re.I):
            raise Stop("UNREAD", f"the policy page is script-only, near-empty or missing: {final}")
        if why := defers(own):
            raise Stop("UNREAD", f"it defers to another policy ({final}): {why}")
        for name, said, covers in OWN_NAMED:
            if re.search(said, own, re.I):
                mentions.setdefault((name, covers), final)
        for _, href, said in page.links:
            target = clean(urljoin(urljoin(final, page.base), href)) if href else None
            if target and key(target) not in carried and (
                    is_file(target) or (re.search(r"\bhere\b", said, re.I) and site_of(target) != host.site)):
                raise Stop("UNREAD", f"the policy page points to a file or another site that wasn't read: {target}")
        framed = FRAME.findall(re.sub(r"(?is)<noscript\b.*?</noscript>|<!--.*?-->", " ", body))
        if [src for src in framed if src not in FRAME.findall(raw)]:
            raise Stop("UNREAD", f"the policy page holds a frame or embedded file that wasn't read: {final}")
        read_urls.append(final)
        queue += policy_links(page, final, in_page_ok=True)
    # The home page too: a footer both pages share is dropped from a policy page's own text.
    for name, said, covers in OWN_NAMED:
        if re.search(said, home_text, re.I):
            mentions.setdefault((name, covers), home)
    # Checked once every link is read: a later page may be the one that covers an earlier page's mention.
    covering = [f"{words} {urlparse(u).path}" for u, words in links if key(u) in read_keys]
    covering += [urlparse(u).path for u in read_urls]
    for (name, covers), where in mentions.items():
        if not any(re.search(covers, c, re.I) for c in covering):
            raise Stop("UNREAD", f"a policy page names a {name} that no link read covers: {where}")
    return home, raw, read_urls, done


def visit(seed: dict, cache: Path, today: date, cap: int = CAP, note=lambda result: None,
          budget: Budget | None = None) -> tuple[dict, list[dict]]:
    """(what happened at one host, its candidate grant pages). `note` gets the record as soon as there is a verdict,
    before any grant page is asked for. If the run's budget ends first, the verdict is STOPPED."""
    host = Host(seed["site"], cache, cap, budget)
    found, urls, reason = [], [], ""
    result = {"state": seed["state"], "host": seed["site"], "seed": seed["url"], "counties": seed["counties"],
              "kinds": seed["kinds"], "verdict": None, "reason": "", "policy_urls": [], "delay": host.delay,
              "events": host.events}
    try:
        home, raw, urls, done = policies(host, urljoin(seed["url"], "/"))  # the site root, whatever path was listed
        host.verdict = "ALLOWED" if urls else "NO-POLICY"
        result.update(verdict=host.verdict, policy_urls=urls, delay=host.delay)
        note(result)
        base, seen = home, {key(home)} | done
        for _ in range(2):  # the home page's grants page, then that page's
            link = cycles.grants_page(raw, base)
            if not link or key(link) in seen or is_file(link):
                break
            seen.add(key(link))
            try:
                base, got = host.page(link, "grant")
            except Stop as e:
                if e.verdict != "UNREAD":
                    raise
                break  # off site, a file or past the cap: not asked for, and the verdict stands
            if got["status"] in (404, 410) or (got["status"] == 200 and got["text"] is None):
                break
            if got["status"] != 200:
                raise Stop("UNREAD", f"a grant page answered {got.get('error') or got['status']}: {base}")
            raw = got["text"]
            page, text = Page(raw), cycles.page_text(raw)
            if bot_check(page.title, text):
                raise Stop("UNREAD", f"bot check on {base}")
            if why := site_notice(text):
                raise Stop("BAR", f"{base}: {why}")
            new = [u or w for u, w in policy_links(page, base, in_page_ok=True)
                   if not u or (key(u) not in done and (names_policy(u, w) or grantish(u, w)))]
            if new:
                raise Stop("UNREAD", f"a grant page links a policy the home page didn't lead to: {new[0][:200]}")
            words = sorted({w.lower() for w in cycles.GRANT_LINK.findall(text)})
            if any(w.startswith("grant") for w in words):
                found.append({"state": seed["state"], "counties": seed["counties"], "host": seed["site"], "url": base,
                              "title": " ".join(page.title.split())[:200], "words": words[:12],
                              "found": cycles.classify(text, today), "verdict": host.verdict, "policy_urls": urls})
    except Stop as e:
        host.verdict, reason, found = e.verdict, e.reason, []
    except OutOfRequests as e:  # a verdict already reached stands, with what was found; the host is not turned down
        host.verdict, reason = host.verdict or "STOPPED", str(e)
    except Exception as e:  # one odd page never stops the run or loses the host's record
        host.verdict, reason, found = "UNREAD", f"{type(e).__name__}: {e}", []
    result.update(verdict=host.verdict, reason=reason, policy_urls=urls, delay=host.delay)
    return result, found


# ---------------- seeds and the run ----------------

def check_by_hand() -> set[str]:
    links = json.loads((local.LOCAL / "check-by-hand.json").read_text(encoding="utf-8"))["links"]
    return {site_of(r["url"]) for r in links}


def entry_hosts() -> set[str]:
    """Sites a hand-kept entry already points at: read by hand, so a crawl would only find them again."""
    out = set()
    for path in local.LOCAL.glob("local-*.json"):
        for e in json.loads(path.read_text(encoding="utf-8")).get("programs", []):
            out.add(site_of(e["url"]))
    return out


def skip_reason(url: str, by_hand: set[str]) -> str | None:
    """Why a seed is not visited at all."""
    host = site_of(url)
    if cycles.SKIP_LINK.search(url) or host in PLATFORMS:
        return "a file or a page on another company's platform"
    for address in (f"https://{host}/", f"https://www.{host}/"):
        if why := paused_host(address) or cycles.blocked_by_terms(address) or cycles.outside_only_under(address):
            return why
    if any(host == h or host.endswith("." + h) for h in by_hand):
        return "listed in data/check-by-hand.json"
    if host in entry_hosts():
        return "already has a hand-kept entry in data/local-*.json"
    for refused, why in json.loads(REFUSED_HOSTS.read_text(encoding="utf-8"))["hosts"].items():
        if host == refused or host.endswith("." + refused):
            return f"in data/refused-hosts.json: {why}"
    return None


def seeds(state: str, gaps: set[str], places: funders.Places, units: list[dict], foundations: list[dict]) -> list[dict]:
    """One seed per website: county governments from the Census listing and community foundations from the release,
    each with its gap counties, those serving most gap counties first. Websites are as reported, never guessed; only http is made https."""
    out: dict[str, dict] = {}

    def add(web: str, counties, kind: str) -> None:
        url = clean(re.sub(r"^http://", "https://", web, flags=re.I)) if web else None
        url = url and urljoin(url, "/")
        counties = set(counties) & gaps
        if url and counties:
            seed = out.setdefault(site_of(url), {"state": state, "site": site_of(url), "url": url, "counties": set(),
                                                 "kinds": set()})
            seed["counties"] |= counties
            seed["kinds"].add(kind)

    for u in units:
        if u["state"] == state and u["kind"] == "county":
            county = places.county(state, u["county_area"]) or places.county(state, u["name"])
            add(funders.website(u["web"]), [county] if county else [], "county government")
    placed = county_sources.place_funders(foundations, state, places)[0]
    for rec in foundations:
        ein = str(rec.get("ein"))
        united = rec.get("kind") == "United Way or federated fund"  # placed as "public", with public foundations
        add(cycles.site_url(rec.get("website")),
            [c for c, kinds in placed.items() if ein in kinds.get("public" if united else "community", [])],
            "United Way" if united else "community foundation")
    return [{**s, "counties": sorted(s["counties"]), "kinds": sorted(s["kinds"])} for _, s in sorted(out.items(), key=lambda kv: (-len(kv[1]["counties"]), kv[0]))]


def run(found_seeds: list[dict], limit: int, out: Path, today: date, max_requests: int = MAX_REQUESTS,
        cache: Path | None = None) -> tuple[list[dict], list[dict], list[dict]]:
    """Visits up to `limit` hosts, rewriting the three files after each. Returns (visited, candidates, refused)."""
    budget, cache = Budget(max_requests), cache or out / "cache"
    out.mkdir(parents=True, exist_ok=True)
    by_hand = check_by_hand()

    def saved(name: str) -> list[dict]:
        path = out / f"{name}.json"
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []

    # A host an earlier run in this folder turned down stays turned down, and its records are kept.
    refused = [r for r in saved("refused") if r["verdict"] != "SKIPPED"]
    held = {r["host"] for r in refused}
    earlier = [r for r in saved("evidence") if r["host"] in held]
    visited, candidates = [], []

    def write() -> None:
        for name, rows in (("evidence", earlier + visited), ("candidates", candidates), ("refused", refused)):
            (out / f"{name}.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")

    def note(result: dict) -> None:
        visited.append(result)
        write()

    for seed in found_seeds:
        if seed["site"] in held:
            print(f"{seed['site']}: turned down by an earlier run in this folder, not asked", flush=True)
            continue
        why = skip_reason(seed["url"], by_hand)
        if why:
            refused.append({"state": seed["state"], "host": seed["site"], "url": seed["url"],
                            "counties": seed["counties"], "verdict": "SKIPPED", "reason": why})
        elif len(visited) < limit:
            result, found = visit(seed, cache, today, note=note, budget=budget)
            if not visited or visited[-1] is not result:  # no verdict was reached, so note() never ran
                visited.append(result)
            candidates += found
            if result["verdict"] not in (*ALLOW, "STOPPED"):
                refused.append({"state": seed["state"], "host": seed["site"], "url": seed["url"],
                                "counties": seed["counties"], "verdict": result["verdict"], "reason": result["reason"]})
            print(f"{seed['site']}: {result['verdict']} {result['reason'][:160]}", flush=True)
            write()
            if budget.hit:
                print(f"STOPPED: the run reached its budget of {max_requests} requests (--max-requests). "
                      "The remaining seeds were not asked.", flush=True)
                break
    write()
    return visited, candidates, refused


def persist(refused: list[dict], today: date) -> None:
    """Adds the hosts turned down on a visit to the tracked list, which every --out folder honours."""
    data = json.loads(REFUSED_HOSTS.read_text(encoding="utf-8"))
    for r in refused:
        if r["verdict"] != "SKIPPED":
            data["hosts"].setdefault(r["host"], f"{r['verdict']} {today}: {r['reason'][:200]}")
    REFUSED_HOSTS.write_text(json.dumps(data, indent=1) + "\n", encoding="utf-8", newline="\n")


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--state", required=True)
    ap.add_argument("--limit", type=int, required=True, help="visit at most this many hosts")
    ap.add_argument("--max-requests", type=int, default=MAX_REQUESTS,
                    help=f"stop the run after this many uncached requests (default {MAX_REQUESTS})")
    ap.add_argument("--i-know-this-is-large", action="store_true", help=f"allow a --limit above {MAX_LIMIT}")
    ap.add_argument("--cache", type=Path, help="a cache folder to share between runs (default: cache/ in --out)")
    ap.add_argument("--out", type=Path, required=True, help="a folder for candidates, refusals, evidence and cache")
    ap.add_argument("--census", type=Path, help="a saved copy of the Census Government Units zip")
    ap.add_argument("--download", action="store_true", help="download that zip into --out")
    ap.add_argument("--persist-refusals", action="store_true",
                    help="add the hosts this folder turned down to data/refused-hosts.json")
    args = ap.parse_args(argv)
    if args.limit < 1 or args.max_requests < 1:
        ap.error("--limit and --max-requests must be at least 1")
    if args.limit > MAX_LIMIT and not args.i_know_this_is_large:
        ap.error(f"--limit above {MAX_LIMIT} needs --i-know-this-is-large")
    if any(p and p.resolve().is_relative_to(local.LOCAL.resolve()) for p in (args.out, args.cache)):
        ap.error("--out and --cache may not be inside data/: candidates are not data")
    state = args.state.upper()
    census = args.census
    if args.download and not census:
        args.out.mkdir(parents=True, exist_ok=True)
        census = funders.download(funders.CENSUS_FILE, args.out)
        del cycles._local.s  # download() changes the session's headers; the crawl starts with a fresh one
    units = funders.census_units(census.read_bytes()) if census else []
    counties = json.loads(gzip.decompress((local.LOCAL / "counties.json.gz").read_bytes()))
    if state not in counties:
        ap.error(f"unknown state {state}")
    rows = json.loads(gzip.decompress(county_sources.OUT.read_bytes()))["counties"][state]
    gaps = {c for c, row in rows.items() if "programs" not in row}
    raw = export_web.fetch(f"community-{state}.json.gz", f"community/{state}.json.gz")
    if not raw:
        raise SystemExit(f"no community foundation file for {state}")
    found = seeds(state, gaps, funders.Places(counties), units, json.loads(gzip.decompress(raw))["foundations"])
    visited, candidates, refused = run(found, args.limit, args.out, date.today(), args.max_requests, args.cache)
    if args.persist_refusals:
        persist(refused, date.today())
    tally: dict[str, int] = {}
    for r in visited:
        tally[r["verdict"]] = tally.get(r["verdict"], 0) + 1
    if not census:
        print("No Census file given: county government websites were NOT included, community foundations only.")
    print(f"{state}: {len(gaps)} gap counties, {len(found)} seed sites, "
          f"{sum(r['verdict'] == 'SKIPPED' for r in refused)} skipped unasked, {len(visited)} visited {tally}, "
          f"{sum(not e['cached'] for r in visited for e in r['events'])} requests sent, "
          f"{len(candidates)} candidate pages. Candidates are not sources: check each by hand. Written to {args.out}")


if __name__ == "__main__":
    main()
