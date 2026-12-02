"""Check foundations' own websites for open grant cycles and deadlines.

IRS returns are one to two years old and say nothing about whether a funder is taking applications
today. This visits each foundation's website (its home page, and the grants or apply page it links to),
reads the text, and records one of:

  open      the site says applications are open or being accepted now
  deadline  the site gives an application deadline that is still ahead
  closed    the site says it is not taking applications or requests now
  none      the site was read but says nothing either way
  error     the site could not be reached, or it is off limits (off_limits below: robots.txt couldn't be
            read or keeps out this crawler, ClaudeBot or another Anthropic agent, or the host's terms forbid
            automation)

It is a reading of the funder's words, not a promise: the site shows the line it found and when.

Run:
  python -m grantmatch.cycles --out build/cycles.json.gz            # every state on the release
  python -m grantmatch.cycles --out build/cycles.json.gz --states FL --limit 200
"""
from __future__ import annotations

import argparse
import gzip
import html
import json
import os
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from urllib import robotparser
from urllib.parse import unquote, urljoin, urlparse

import requests

from .privacy import write_release
from . import local
from .display import present
from .export_web import fetch, foundation_states
from .states import paused_host

AGENT = "grant-matcher/1.0 (+https://github.com/RendellRich/grant-matcher; weekly check of public grant pages)"
TOKEN = "grant-matcher"  # the name robots.txt rules would use for this crawler
# A site that keeps any of these out is treated as keeping this project out.
ANTHROPIC_AGENTS = ("ClaudeBot", "Claude-User", "Claude-SearchBot", "Claude-Web", "anthropic-ai")
# Hosts whose terms forbid automated reading or copying (for a bar on commercial use alone see data/noncommercial-hosts.json and noncommercial.py), or whose terms
# can't be read to find out. robots.txt doesn't say this, so the list is kept by hand: add a host with its reason
# when a terms page says so. A host covers its subdomains. Last reviewed November 29, 2026.
BLOCKED_HOSTS = {
    "surveymonkey.com": "its Acceptable Uses Policy bars automated extraction without written permission",
    "eunasolutions.com": "the Euna Supplier Network terms bar screen scraping without a license",
    "gobonfire.com": "the Euna Supplier Network terms bar screen scraping without a license",
    "bonfirehub.com": "the Euna Supplier Network terms bar screen scraping without a license",
    "submittable.com": "its terms page sits behind a bot check, so permission can't be established; only Ren can lift the hold",
    "in.gov": "its terms bar putting its content into an information retrieval system",
    "artsboard.wisconsin.gov": "held: only the Department of Health Services' solicitations were released with wisconsin.gov; its robots.txt answers with an error page; only Ren can lift the hold",
    "dnr.wisconsin.gov": "held: only the Department of Health Services' solicitations were released with wisconsin.gov; only Ren can lift the hold",
    "dcf.wisconsin.gov": "held: only the Department of Health Services' solicitations were released with wisconsin.gov; only Ren can lift the hold",
    "nebraska.gov": "its terms bar robots and scrapers without written permission",
    "dhhs.ne.gov": "the Nebraska.gov terms, taken to cover it, bar robots and scrapers without written permission",
    "nmculture.dca.nm.gov": "its terms bar reproducing site content without permission",
    "nmad.dca.nm.gov": "the Cultural Affairs terms, taken to cover it, bar reproducing site content without permission",
    "kansascommerce.gov": "its terms limit reuse",
    "ed.sc.gov": "its terms bar reproducing the site's material without permission",
    "phila.gov": "its terms of use bar distribution or republication in any form without written permission, and commercial use (re-read 2026-11-30: not a commercial-only bar)",
    "cambridgema.gov": "its disclaimer prohibits commercial use without written consent and says the site is for individual use (re-read 2026-11-30: kept held)",
    "detroitmi.gov": "its privacy and disclaimer page prohibits commercial use without written permission",
    "kingcounty.gov": "its terms of use bar publishing or commercially exploiting its content without permission",
    "thechildrenstrust.org": "its terms of use prohibit copying, reproducing or reselling its resources",
    "massculturalcouncil.org": "its terms bar robots and spiders without permission, and commercial use",
    "masscec.com": "its terms bar gathering its content with robots, scrapers or crawlers",
    "www.mass.edu": "its terms bar reproducing site content without permission",  # not mass.edu: doe.mass.edu is separate
    "jaxcf.org": "its terms bar reproducing, linking to or using the site commercially without permission",
    "uwwa.org": "its terms prohibit unauthorized reproduction of its content",
    "highlandsfl.gov": "its terms restrict reproduction and other use without written permission",
    "cfmt.org": "its terms bar reproducing its content and allow personal, non-commercial use only",
    "firstelectric.coop": "its terms of service bar robots and spiders, and commercial use",
    "ckcf4people.org": "its privacy policy bars links that use its content without written consent",
    "cumberlandvalley.coop": "its terms allow viewing and printing pages for personal use",
    "demco.org": "its terms bar robots and data mining, commercial use and deep links",
    "cfozarks.org": "its terms bar linking to or using the site without written permission",
    "cfrichmond.org": "its terms bar robots and spiders, and commercial use",
    "spec.coop": "its terms bar reusing its content for public or commercial purposes without written permission (re-read 2026-11-30: not a commercial-only bar)",
    "lcra.org": "its terms bar robots and spiders, and commercial use",
    "hayswood.org": "held after a denied command; only Ren can lift the hold",
    "gvfoundation.org": "held after a denied command; only Ren can lift the hold",
    "pbaf.org": "held: its privacy policy was not read; only Ren can lift the hold",
    "wfacf.org": "held: its privacy policy was not read; only Ren can lift the hold",
    "cfwtx.org": "held: its privacy policy was not read; only Ren can lift the hold",
    # Batch 7, November 29, 2026 (docs/policy-scan.md): a bar, a policy not read, or a refusal.
    "indianahumanities.org": "held: its privacy policy link goes nowhere, so it was not read; only Ren can lift the hold",
    "lillyendowment.org": "held: its terms bar compiling its content into a database, commercial use and deep links; only Ren can lift the hold",
    "indianalandmarks.org": "held: its terms allow personal use only and bar bulk or commercial reproduction; only Ren can lift the hold",
    "midnebfoundation.org": "held: its robots.txt asks automated visitors to stay out; only Ren can lift the hold",
    "nebcommfound.org": "held: a website privacy policy it links is a PDF that was not read; only Ren can lift the hold",
    "nppd.com": "held: its terms bar distributing or publishing its content and allow noncommercial use only; only Ren can lift the hold",
    "southernpd.com": "held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse; only Ren can lift the hold",
    "custerpower.com": "held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse; only Ren can lift the hold",
    "springview-ne.com": "held: its footer gives the copyright to the Nebraska Public Power District, whose terms bar reuse; only Ren can lift the hold",
    "coppershores.org": "held: its privacy policy names terms of service it does not link; only Ren can lift the hold",
    "uwsn.org": "held: its privacy notice names terms and conditions it does not link; only Ren can lift the hold",
    "lincolncountynv.org": "held: its privacy policy and terms of service links answer 404; only Ren can lift the hold",
    # Batch 8, November 29, 2026 (docs/policy-scan.md): a bar, a policy not read, or a refusal.
    "nhcf.org": "held: its terms of use allow noncommercial use only and bar copying or publishing its content; only Ren can lift the hold",
    "nhhumanities.org": "held: its robots.txt can't be read (it answers with a web page); only Ren can lift the hold",
    "rihumanities.org": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "deuelcountycommunityfoundation.org": "held: its home page answers 404, so its policy links couldn't be found; only Ren can lift the hold",
    "parkstonareafoundation.com": "held: its robots.txt can't be read (the site's certificate does not verify); only Ren can lift the hold",
    # Batch 9, November 29, 2026 (docs/policy-scan.md): a bar, a policy not read, or a refusal.
    "humanitiestennessee.org": "held: its privacy policy names terms of use of the site that it does not link; only Ren can lift the hold",
    "southarts.org": "held: its terms of use bar robots, copying and deep links without written permission; only Ren can lift the hold",
    "zsr.org": "held: its terms and privacy policy are loaded from another company's pages that were not read; only Ren can lift the hold",
    "goldenleaf.org": "held: its disclaimer is a PDF that was not read; only Ren can lift the hold",
    "ndcf.net": "held: its terms allow personal use only and bar reproducing its materials; only Ren can lift the hold",
    "bushfoundation.org": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "ottobremer.org": "held: its terms of use bar robots, copying and deep links; only Ren can lift the hold",
    "utahcf.org": "held: its privacy policy is a PDF that was not read; only Ren can lift the hold",
    # Batch 10, November 29, 2026 (docs/policy-scan.md): a bar, a policy not read, or a refusal.
    "cthumanities.org": "held: a policy it gives only as a PDF was not read; only Ren can lift the hold",
    "cthealth.org": "held: its terms of use bar reproducing or copying its content; only Ren can lift the hold",
    "ctbarfdn.org": "held: its policy allows personal use only and bars reproducing its materials; only Ren can lift the hold",
    "southeasternillinois.org": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "landmarks.org": "held: it names reuse terms that it does not link; only Ren can lift the hold",
    "danehansenfoundation.org": "held: its robots.txt asks automated visitors to stay out; only Ren can lift the hold",
    "heartlandcommunityfoundation.org": "held: its privacy policy is a PDF that was not read; only Ren can lift the hold",
    "gnwkcf.org": "held: a disclosure statement in its legal links is a PDF that was not read; only Ren can lift the hold",
    "mwenergy.com": "held: its terms allow personal, non-commercial viewing only; only Ren can lift the hold",
    "swifoundation.org": "held: its terms and privacy pages are loaded by a script, so they were not read; only Ren can lift the hold",
    "smifoundation.org": "held: its policy allows personal use only and bars reproducing its materials; only Ren can lift the hold",
    "mvec.net": "held: its terms bar reproducing or distributing its materials; only Ren can lift the hold",
    "cfsww.org": "held: its privacy statement names terms of use that it does not link; only Ren can lift the hold",
    # Policy scan, November 28, 2026 (docs/policy-scan.md): a policy not read, or read too late.
    "wacf.org": "held: its privacy, terms and cookie policies are PDFs that were not read; only Ren can lift the hold",
    "portal.ct.gov": "held: grant pages were read before one of its linked privacy pages; only Ren can lift the hold",
    "cfnf.org": "held: its privacy and cookie policies were not read; only Ren can lift the hold",
    "collier.gov": "held: division pages were asked for before its privacy policy and disclaimer; only Ren can lift the hold",
    "plantersemc.com": "held: its privacy statement and terms PDF was not read; only Ren can lift the hold",
    "ngcf.org": "held: its privacy policy link opens only by script and was not read; only Ren can lift the hold",
    "meadowsnewfoundation.org": "held: its privacy and terms buttons open only by script and were not read; only Ren can lift the hold",
    "cfsga.net": "held: its privacy policy was not read; only Ren can lift the hold",
    "lreci.coop": "held: a grant page was asked for before its privacy policy; only Ren can lift the hold",
    "virginiahumanities.org": "held: the University of Virginia privacy policy it follows was not read; only Ren can lift the hold",
    # Second policy pass, November 29, 2026 (docs/policy-scan.md): a bar, a policy not read, or a refusal.
    "arts.wa.gov": "held: its agency policies say to ask its webmaster before using any content; only Ren can lift the hold",
    "commerce.wa.gov": "held: its conditions of use bar exploiting its information for commercial purposes; only Ren can lift the hold",
    "fortmyers.gov": "held: its policies say copyright material may not be copied without permission; only Ren can lift the hold",
    "gulfcoastcf.org": "held: its privacy policy limits reuse of text to non-commercial or personal use; only Ren can lift the hold",
    "hfuw.org": "held: its terms bar using site materials without written permission; only Ren can lift the hold",
    "jwbpinellas.org": "held: its terms allow personal, non-commercial use only; only Ren can lift the hold",
    "polkfl.gov": "held: its terms bar reproducing or copying any part of the service without written permission; only Ren can lift the hold",
    "uwcf.org": "held: its terms allow private, personal, non-commercial use only; only Ren can lift the hold",
    "pinellas.gov": "held: its user agreement says electronic data harvesting that hurts performance may end access; only Ren can lift the hold",
    "pascocountyfl.gov": "held: its legal disclaimer says electronic data harvesting that hurts performance may end access; only Ren can lift the hold",
    "4culture.org": "held: its privacy policy follows the King County policy, and kingcounty.gov is blocked, so it wasn't read; only Ren can lift the hold",
    "clarkcountynv.gov": "held: its policy links appear only by script, so none was read; only Ren can lift the hold",
    "council.nyc.gov": "held: its privacy statement points to the nyc.gov policy, which wasn't read (nyc.gov robots.txt answered 403); only Ren can lift the hold",
    "cscbroward.org": "held: its website privacy policy is a PDF that wasn't opened; only Ren can lift the hold",
    "dallascityhall.com": "held: its policy links appear only by script, so none was read; only Ren can lift the hold",
    "hcfl.gov": "held: its privacy notice names an External Link Policy it doesn't link, which wasn't read; only Ren can lift the hold",
    "iowaattorneygeneral.gov": "held: the server dropped the connection on its privacy statement, so it wasn't read; only Ren can lift the hold",
    "jcod.lacounty.gov": "held: its terms take in County policies it doesn't link, which weren't read; only Ren can lift the hold",
    "mih.ohio.gov": "held: its home page answers 404, so its policy links couldn't be found; only Ren can lift the hold",
    "ohioattorneygeneral.gov": "held: its only privacy statement is a PDF that wasn't read; only Ren can lift the hold",
    "sarasotaarts.org": "held: its linked privacy policy answers 404, so it wasn't read; only Ren can lift the hold",
    "agency.e-cimpact.com": "held: its robots.txt can't be read (it redirects to a sign-in page); only Ren can lift the hold",
    "bradentonpd.com": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "childrensboard.org": "held: its robots.txt keeps Claude-Web out; only Ren can lift the hold",
    "cms1files.revize.com": "held: its robots.txt asks automated visitors to stay out; only Ren can lift the hold",
    "fldoe.org": "held: its robots.txt answered 403; only Ren can lift the hold",
    "ilsos.gov": "held: its robots.txt timed out; only Ren can lift the hold",
    "myfloridalegal.com": "held: its robots.txt answered 403; only Ren can lift the hold",
    "scgov.net": "held: its robots.txt answered 403; only Ren can lift the hold",
    "s3.us-east-1.amazonaws.com": "held: its robots.txt answered 403; only Ren can lift the hold",
    "ohiohistory.org": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "unitedwaysuncoast.org": "held: its robots.txt keeps ClaudeBot out; only Ren can lift the hold",
    "orlando.gov": "held: its robots.txt closes the legal notice, so the terms can't be read; only Ren can lift the hold",
    "arts.nd.gov": "held: a linked nd.gov policy page was read after the grant pages; only Ren can lift the hold",
    "tnartscommission.org": "held: the tn.gov privacy statement its policy points to was never read; only Ren can lift the hold",
    "delcf.org": "its policies page bars using its content without written consent",
    "cfes.org": "its terms allow personal, non-commercial use only and bar reproducing its content",
    "adkcommunityfoundation.org": "its privacy policy limits use of its text to non-commercial or personal use",
    "adirondackfoundation.org": "it redirects to adkcommunityfoundation.org, whose privacy policy bars commercial use",
    "racf.org": "its terms bar scraping, copying and linking without permission",
    "cnycf.org": "its privacy policy bars copying or reproducing its material for commercial purposes",
    "communityfoundationshv.org": "its terms allow personal, noncommercial use only and bar linking that uses its content",
    "communityfund.org": "its privacy policy bars links that use its content without written consent",
    "pacf.org": "its policy bars reproducing its content for any commercial purpose",
    "cfalleghenies.org": "its privacy policy bars copying or reposting its material for commercial purposes",
    "csgiving.org": "its terms bar using its content for commercial purposes without written permission",
    "centrefoundation.org": "its terms bar scraping, copying and republishing its content",
    "kentcountyde.gov": "held: its robots.txt keeps automated visitors off the disclaimer page; only Ren can lift the hold",
    "cbtrust.org": "held: its privacy policy is a PDF that wasn't opened; only Ren can lift the hold",
    "foundationhoc.org": "held: its terms and privacy policy show only through a script; only Ren can lift the hold",
    "cfgcr.org": "held: its home page names a privacy policy but links none; only Ren can lift the hold",
    "frederickcountygives.org": "held: its privacy policy is a PDF that was never requested; only Ren can lift the hold",
    "fcfpartnership.org": "held: its privacy policy is a PDF that wasn't opened; only Ren can lift the hold",
    "lancfound.org": "held: its privacy policy names Terms of Use it doesn't link, which weren't read; only Ren can lift the hold",
    "safdn.org": "held: its privacy policy shows only through a script; only Ren can lift the hold",
    # Company foundation pages, PA Humanities and the California portal, November 29, 2026 (docs/policy-scan.md).
    "walmart.org": "held: the Terms of Use it links (corporate.walmart.com) allow personal, non-commercial use only and bar robots; only Ren can lift the hold",
    "walmart.com": "held: its terms allow personal, non-commercial use only and bar robots; only Ren can lift the hold",
    "publixcharities.org": "held: the Publix terms it links allow personal, noncommercial use only; only Ren can lift the hold",
    "publix.com": "held: its terms allow personal, noncommercial use only and bar republishing; only Ren can lift the hold",
    "truistfoundation.org": "held: the Truist terms it links bar copying or redistributing without written consent; only Ren can lift the hold",
    "truist.com": "held: its terms bar copying or redistributing without written consent; only Ren can lift the hold",
    "td.com": "held: the Digital Platforms Terms of Use that govern it are a PDF that wasn't opened; only Ren can lift the hold",
    "albertsonscompanies.com": "held: its terms bar robots, scraping and commercial use; only Ren can lift the hold",
    "thekrogerco.com": "held: its terms bar reproducing or republishing without written permission; only Ren can lift the hold",
    "duke-energy.com": "held: its terms bar robots and reproducing or publishing its content; only Ren can lift the hold",
    "mosaicco.com": "held: its Terms and Conditions are a PDF that wasn't opened; only Ren can lift the hold",
    "target.com": "held: its terms bar scraping, robots and commercial use; only Ren can lift the hold",
    "bankofamerica.com": "held: the Cookie Policy its privacy notice sends readers to is a PDF that wasn't opened; only Ren can lift the hold",
    "pahumanities.org": "held: its privacy policy names its Terms of Use, whose link goes to another company's page that wasn't read; only Ren can lift the hold",
    "grants.ca.gov": "held: its privacy and use policies are on library.ca.gov, whose robots.txt answered 403; only Ren can lift the hold",
    # Batch 6, November 29, 2026 (docs/policy-scan.md): a bar, a refusal or a policy not read.
    "lapaz.gov": "held: its program page was read before the legal notices page it links; only Ren can lift the hold",
    "skagway.org": "held: it answered this crawler with 403; only Ren can lift the hold",
    "wrangell.com": "held: its robots.txt can't be read; only Ren can lift the hold",
    "azarts.gov": "held: its robots.txt asks automated visitors to stay out; only Ren can lift the hold",
    "azhumanities.org": "held: its terms bar reproducing or distributing its content without written permission; only Ren can lift the hold",
    "swcommunityfoundation.org": "held: its home page names a privacy policy but links none; only Ren can lift the hold",
    "hawaiicommunityfoundation.org": "held: its terms allow noncommercial use only and bar robots and scrapers; only Ren can lift the hold",
    "athertonfamilyfoundation.org": "held: it appears to be run by the Hawaii Community Foundation, whose terms bar robots; only Ren can lift the hold",
    "hawaii.gov": "held: the State of Hawaii's terms bar automated access and commercial use; only Ren can lift the hold",
    "ehawaii.gov": "held: the State of Hawaii's terms bar automated access and commercial use; only Ren can lift the hold",
    "hihumanities.org": "held: its home page answered 500, so its policies couldn't be found; only Ren can lift the hold",
    "oha.org": "held: its terms bar commercial use of its content; only Ren can lift the hold",
    "idahocf.org": "held: its privacy policy asks that a request be sent before publishing its information; only Ren can lift the hold",
    "rockymountainpower.net": "held: its terms bar using its content without written permission; only Ren can lift the hold",
    # Local depth batch 1 audit, November 30, 2026 (docs/policy-scan.md).
    "youngstownfoundation.org": "held: its privacy page says its content cannot be used without written permission; only Ren can lift the hold",
}
# Holds from the bulk terms check (docs/policy-scan.md), too many to list above. Each covers its subdomains.
HELD_FILE = local.LOCAL / "held-hosts.json"


def load_held(path=HELD_FILE) -> dict[str, dict]:
    """Host to its kind and why. A missing, broken or empty file stops the program: it never means nothing is held."""
    hosts = json.loads(path.read_text(encoding="utf-8"))["hosts"]
    bad = [h for h, v in hosts.items() if h != h.lower() or "." not in h or "only Ren can lift the hold" not in v["why"]]
    if not hosts or bad:
        raise ValueError(f"{path.name} is empty or has a bad entry: {bad[:3]}")
    return hosts


HELD_HOSTS = load_held()
MAX_REDIRECTS = 10
MAX_ROBOTS_BYTES = 5_000_000  # far past any real robots.txt; a bigger one counts as unreadable
UNREAD_ROBOTS = "robots.txt could not be read"
TIMEOUT = (6, 12)  # connect, read
MAX_BYTES = 1_500_000
SNIPPET = 160

# ---------------- reading a page ----------------

OPEN = re.compile(
    r"\b(?:applications?|grant (?:cycle|round|portal)|(?:the )?portal|letters? of (?:inquiry|intent)|lois?|proposals?|requests?)"
    r" (?:are|is) (?:now |currently )?(?:open|being accepted|available)\b"
    r"|\b(?:now|currently) accepting (?:grant )?(?:applications|proposals|letters|requests|lois?)\b"
    r"|\bopen grant (?:cycle|round|opportunit\w+)\b"
    r"|\b(?:request for proposals|rfp)\b[^.]{0,40}\b(?:is |are )?(?:now )?(?:open|available|released)\b", re.I)
CLOSED = re.compile(
    r"\b(?:applications?|grant (?:cycle|round|portal)|(?:the )?portal|submissions?) (?:are|is) (?:now |currently )?closed\b"
    r"|\b(?:not|no longer) (?:currently |presently )?(?:accepting|considering|reviewing) (?:new |any )?"
    r"(?:grant )?(?:applications|proposals|requests|unsolicited|lois?|letters)\b"
    r"|\bdo(?:es)? not (?:accept|consider|review) unsolicited\b|\bby invitation only\b|\binvitation[- ]only\b"
    r"|\bclosed to (?:new )?(?:applications|requests|proposals)\b", re.I)
DUE_WORDS = re.compile(
    r"\b(?:deadline|due|apply by|submit(?:ted)? by|applications? (?:close|accepted (?:until|through))|closes?|"
    r"letters? of (?:inquiry|intent)|lois?|cycle|round|rfp)\b", re.I)
# Dates near these words are about something other than applying (a final report, an event).
NOT_DUE = re.compile(r"\b(?:reports?|gala|golf|tournament|dinner|luncheon|breakfast|tickets?|registration|concert|event)\b", re.I)
# A link to an application, which many sites keep up all year: a weaker sign than saying "open".
APPLY_LINK = re.compile(r"^\s*(?:apply(?: now| online| here| for (?:a |an )?(?:grant|funding))?|grant application|start (?:an |your )?application"
                        r"|submit (?:a |an )?(?:grant )?(?:request|application|proposal|loi))\s*$", re.I)
MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
DATE = re.compile(
    r"\b(?P<mon>jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? (?P<day>\d{1,2})(?:st|nd|rd|th)?,? (?P<year>20\d\d)\b"
    r"|\b(?P<m>\d{1,2})/(?P<d>\d{1,2})/(?P<y>20\d\d)\b", re.I)
GRANT_LINK = re.compile(r"\b(?:grants?|apply|application|funding|rfp|opportunit\w*|how to apply|guidelines|nonprofits?)\b", re.I)
SKIP_LINK = re.compile(r"\.(?:pdf|docx?|xlsx?|jpe?g|png|zip)(?:$|\?)|^mailto:|^tel:|^javascript:|facebook|twitter|instagram|linkedin|youtube", re.I)
# A path that serves a file: an extension, or a bare /download (mass.gov's file links). Not followed as a grants page.
FILE_PATH = re.compile(r"(?:/download|\.(?:pdf|docx?|xls[xm]?|pptx?|csv|rtf|od[tsp]|txt|zip|jpe?g|png|gif))/?$", re.I)


def page_text(raw: str) -> str:
    """The words a person would read: scripts, styles and tags removed, spacing collapsed."""
    raw = re.sub(r"(?is)<(script|style|noscript|svg|template)\b.*?</\1>", " ", raw)
    raw = re.sub(r"(?s)<!--.*?-->", " ", raw)
    raw = re.sub(r"(?i)<br\s*/?>", " ", raw)  # a line break inside a heading is not the end of a sentence
    raw = re.sub(r"(?i)</(p|div|li|h\d|tr|section|article)>", ". ", raw)
    text = html.unescape(re.sub(r"<[^>]+>", " ", raw))
    return re.sub(r"\s+", " ", text).strip()


def links(raw: str, base: str) -> list[tuple[str, str]]:
    out = []
    for m in re.finditer(r"""(?is)<a\b[^>]*?href\s*=\s*["']([^"'#]+)["'][^>]*>(.*?)</a>""", raw):
        href, label = m.group(1).strip(), page_text(m.group(2))
        if SKIP_LINK.search(href):
            continue
        out.append((urljoin(base, href), label))
    return out


def grants_page(raw: str, base: str) -> str | None:
    """The page on the same site most likely to describe grants and how to apply."""
    host = urlparse(base).netloc.lower().removeprefix("www.")
    best, best_score = None, 0
    for url, label in links(raw, base):
        p = urlparse(url)
        if p.scheme not in ("http", "https") or p.netloc.lower().removeprefix("www.") != host:
            continue
        if url.rstrip("/") == base.rstrip("/") or FILE_PATH.search(p.path):
            continue
        score = 2 * len(GRANT_LINK.findall(label)) + len(GRANT_LINK.findall(p.path.replace("-", " ").replace("/", " ")))
        if score > best_score:
            best, best_score = url, score
    return best


def _date(m: re.Match) -> date | None:
    try:
        if m.group("mon"):
            return date(int(m.group("year")), MONTHS[m.group("mon").lower()[:3]], int(m.group("day")))
        return date(int(m.group("y")), int(m.group("m")), int(m.group("d")))
    except (ValueError, KeyError):
        return None


def snippet(text: str, start: int, end: int) -> str:
    """The sentence around a match, cut to SNIPPET characters."""
    def begin(before: int) -> int:  # start of the sentence that ends before `before`
        i = text.rfind(". ", 0, before)
        return 0 if i < 0 else i + 2

    left = max(begin(start), start - 80, 0)
    if end - left < 40 and left > 0:  # a bare date or heading: take in the sentence before for context
        left = max(begin(left - 2), start - 100, 0)
    right = text.find(". ", end)
    right = min(right + 1 if right >= 0 else len(text), end + 100)
    s = text[left:right].strip()
    return s if len(s) <= SNIPPET else s[:SNIPPET - 1].rstrip() + "…"


def deadlines(text: str, today: date) -> list[tuple[date, int, int]]:
    """Dates still ahead (within about a year) that sit near words about applying."""
    found = []
    for m in DATE.finditer(text):
        d = _date(m)
        if not d or not (today <= d <= date(today.year + 1, 12, 31)):
            continue
        near = text[max(0, m.start() - 120):m.end() + 40]
        if DUE_WORDS.search(near) and not NOT_DUE.search(near):
            found.append((d, m.start(), m.end()))
    return sorted(found)


def fullest(pattern: re.Pattern, text: str) -> str:
    """Of the first few places a pattern matches, the one in the fullest sentence: headlines are often cut short."""
    found = [snippet(text, m.start(), m.end()) for m in list(pattern.finditer(text))[:5]]
    return max(found, key=lambda s: (len(s.split()), -found.index(s))) if found else ""


def classify(text: str, today: date) -> dict:
    """What the page says about applying now. Keys: s (status), d (next deadline), q (the words found)."""
    due = deadlines(text, today)
    o, c = OPEN.search(text), CLOSED.search(text)
    if o and (not c or o.start() < c.start() or due):
        out = {"s": "open", "q": fullest(OPEN, text)}
        if due:
            out["d"] = due[0][0].isoformat()
        return out
    if due:
        d, a, b = due[0]
        return {"s": "deadline", "d": d.isoformat(), "q": snippet(text, a, b)}
    if c:
        return {"s": "closed", "q": fullest(CLOSED, text)}
    return {"s": "none"}


def merge(home: dict, inner: dict | None) -> dict:
    """The grants page speaks for the funder more directly than the home page, except when it says nothing."""
    if not inner or inner["s"] == "none":
        return home
    if home["s"] == "open" and inner["s"] == "deadline":
        return {**home, "d": inner["d"]}
    return inner


# ---------------- fetching ----------------

def site_url(raw) -> str:
    """A usable https URL from what the return wrote ('WWW.EXAMPLE.ORG', 'N/A', 'example.org/grants')."""
    s = present(raw).strip().strip("/").replace(" ", "")
    if not s or "." not in s or "@" in s:
        return ""
    s = s.lower() if s.isupper() else s
    if not re.match(r"^https?://", s, re.I):
        s = "https://" + s
    host = urlparse(s).netloc
    if not host or "." not in host or host.endswith((".", "-")):
        return ""
    return s


# Hosts only part of which may be read: host -> the path every address has to start with. Nothing else on the host is
# asked for (robots.txt aside), a redirect included. Kentucky: Ren's decision, 2026-11-27. Virginia's Criminal Justice
# Services: the permission is for its grant pages (docs/virginia-permission-request.md), which are /grants and what is
# under it; its file folders (/sites, /filebrowser) fall outside too. Both names of that host, so a redirect can't slip by.
ONLY_UNDER = {"artscouncil.ky.gov": "/grants/", "www.dcjs.virginia.gov": "/grants", "dcjs.virginia.gov": "/grants"}
# Hosts whose Crawl-delay is held to on every request, the first page after robots.txt included. arts.ms.gov puts its
# line before any User-agent line, where Python's parser misses it. www.mass.gov asks for no delay; its 2.5 seconds were
# this project's own, and MIN_DELAY, which every host gets, is now longer.
CRAWL_DELAYS = {"arts.ms.gov": 10.0, "volunteermississippi.org": 10.0, "www.volunteermississippi.org": 10.0,
                "www.mass.gov": 2.5,
                # Written down too, so a standalone DC run, which reads no robots.txt, keeps it.
                "communityaffairs.dc.gov": 10.0,
                # Hand-kept entry pages whose robots.txt asks for a delay (read 2026-11-28).
                "cfcga.org": 10.0, "blackbeltfound.org": 10.0,
                "cfgm.org": 10.0, "www.pinebeltfoundation.org": 10.0,
                "www.clcf.net": 10.0,
                # Kept hosts of the second policy pass (robots.txt read 2026-11-29).
                "arts.alamedacountyca.gov": 10.0, "www.floridahealth.gov": 10.0, "humanitiesiowa.org": 10.0,
                "www.humanitiesiowa.org": 10.0, "www.leefl.gov": 10.0, "www.maricopa.gov": 10.0,
                "miamidadearts.org": 10.0, "www.miamidadearts.org": 10.0, "www.queensbp.nyc.gov": 10.0,
                "www.tarrantcountytx.gov": 30.0, "tarrantcountytx.gov": 30.0,
                 # Kept hosts of batch 5 (robots.txt read 2026-11-28), www twins included.
                 "cendelfoundation.org": 3.0, "www.cendelfoundation.org": 3.0, "sussexcountyde.gov": 10.0, "www.sussexcountyde.gov": 10.0,
                 "tfec.org": 3.0, "www.tfec.org": 3.0,
                 "cfnj.org": 10.0, "www.cfnj.org": 10.0,
                 # Kept hosts of batch 6 (robots.txt read 2026-11-29), www twins included.
                 "alaskacf.org": 10.0, "www.alaskacf.org": 10.0, "petersburgcf.org": 10.0, "www.petersburgcf.org": 10.0,
                 "elpomar.org": 10.0, "www.elpomar.org": 10.0,
                 "searhc.org": 10.0, "www.searhc.org": 10.0, "lakeandpen.com": 15.0, "www.lakeandpen.com": 15.0,
                # Kept hosts of batch 7 (robots.txt read 2026-11-29), www twins included.
                "mainehumanities.org": 3.0, "www.mainehumanities.org": 3.0, "michiganhumanities.org": 30.0, "www.michiganhumanities.org": 30.0, "humanitiesnebraska.org": 10.0, "www.humanitiesnebraska.org": 10.0, "otcf.org": 10.0, "www.otcf.org": 10.0, "ninapulliamtrust.org": 10.0, "www.ninapulliamtrust.org": 10.0, "nvartscouncil.org": 10.0, "www.nvartscouncil.org": 10.0,
                # Kept host of batch 8 (robots.txt read 2026-11-29), www twin included.
                "sdhumanities.org": 3.0, "www.sdhumanities.org": 3.0,
                # Kept hosts of batch 9 (robots.txt read 2026-11-29), www twins included.
                "wisconsinhumanities.org": 20.0,
                "www.wisconsinhumanities.org": 20.0, "sanjuancountyut.gov": 20.0, "www.sanjuancountyut.gov": 20.0,
                # Kept host of batch 10 (robots.txt read 2026-11-29), www twin included.
                "innovia.org": 10.0, "www.innovia.org": 10.0,
                # Kept hosts of local depth batch 1 (robots.txt read 2026-11-30), www twins included.
                "sbfoundation.org": 30.0, "www.sbfoundation.org": 30.0, "bpcf.org": 10.0, "www.bpcf.org": 10.0,
                "richlandcountyfoundation.org": 10.0, "www.richlandcountyfoundation.org": 10.0,
                "nchumanities.org": 10.0, "www.nchumanities.org": 10.0,
                # Kept hosts of local depth batch 2 (robots.txt read 2026-11-30), www twins included.
                "loudoun.gov": 10.0, "www.loudoun.gov": 10.0, "thunderbirdscharities.org": 10.0,
                "www.thunderbirdscharities.org": 10.0,
                # Released hosts of the noncommercial release (robots.txt read 2026-11-30), www twin included. Its
                # Crawl-delay line stands before any User-agent line, where Python's parser misses it.
                "mayersonfoundation.org": 10.0, "www.mayersonfoundation.org": 10.0,
                "pcefonline.com": 10.0, "www.pcefonline.com": 10.0,
                # MI Funding Hub asks 3 seconds between requests (robots.txt read 2026-11-30).
                "mifundinghub.org": 3.0, "www.mifundinghub.org": 3.0}
MIN_DELAY = 3.0  # seconds between requests to any one host, whatever its robots.txt says or leaves out
# A host asking more is skipped, not read faster: one such site could hold a job until its timeout.
MAX_DELAY = 120.0
_last_turn: dict[str, float] = {}  # host, "www." dropped -> when its latest request may go
_turn_lock = threading.Lock()
_local = threading.local()
_robots: dict[str, tuple[robotparser.RobotFileParser, list[str]] | None] = {}  # None: couldn't be read
_robots_lock = threading.Lock()


class OffLimits(Exception):
    """A page the project's crawling rule says not to read; the message is why."""


def blocked_by_terms(url: str) -> str | None:
    """Why this address's host is on the blocklist or in data/held-hosts.json (a subdomain counts), or None."""
    host = (urlparse(url).hostname or "").lower().rstrip(".")
    for blocked, why in BLOCKED_HOSTS.items():
        if host == blocked or host.endswith("." + blocked):
            return why
    labels = host.split(".")
    for i in range(len(labels) - 1):  # the host, then each name above it: looked up, not scanned
        if held := HELD_HOSTS.get(".".join(labels[i:])):
            return held["why"]
    return None


def outside_only_under(url: str) -> str | None:
    """Why this address is outside the only part of an ONLY_UNDER host that may be read, or None."""
    p = urlparse(url)
    under = ONLY_UNDER.get((p.hostname or "").lower().rstrip("."))
    # A "." or ".." part, written out or encoded, is refused: what is sent could be a different path than the one checked.
    if under and ({".", ".."} & set(unquote(p.path).split("/"))
                  or not (p.path == under or p.path.startswith(under.rstrip("/") + "/"))):
        return f"only the pages under {under} on this host may be read"
    return None


def robots_disallows(lines: list[str], token: str, path: str) -> bool:
    """Whether robots.txt keeps `token` off `path`, read as RFC 9309 says: the groups naming it (else "*"), `*`
    and `$` in paths, the longest matching rule winning and Allow on a tie. Python's own parser ignores the
    wildcards, so this is checked on top of it."""
    groups: list[tuple[list[str], list[tuple[bool, str]]]] = []
    named = True  # the next User-agent line starts a new group
    for line in lines:
        key, colon, value = line.split("#", 1)[0].partition(":")
        key, value = key.strip().lower(), value.strip()
        if not colon:
            continue
        if key == "user-agent":
            if named:
                groups.append(([], []))
                named = False
            groups[-1][0].append(value.split("/")[0].strip().lower())
        elif key in ("allow", "disallow", "crawl-delay", "request-rate"):
            named = True  # the group's list of agents is over
            if groups and key in ("allow", "disallow"):
                groups[-1][1].append((key == "allow", value))
    token = token.lower()
    mine = [g for g in groups if any(a and a != "*" and token.startswith(a) for a in g[0])] \
        or [g for g in groups if "*" in g[0]]
    best = (0, True)  # no rule at all means allowed
    path = unquote(path)
    for _, group_rules in mine:
        for allow, pattern in group_rules:
            if not pattern:  # "Disallow:" with nothing after it disallows nothing
                continue
            end = pattern.endswith("$")
            regex = ".*".join(re.escape(unquote(part)) for part in pattern.removesuffix("$").split("*"))
            if re.match(regex + ("$" if end else ""), path):
                best = max(best, (len(pattern), allow))
    return not best[1]


def _asked_delay(rules: tuple[robotparser.RobotFileParser, list[str]]) -> float:
    """The Crawl-delay asked of us: our group's, or a line written before any User-agent line (Python's parser misses
    those). Another bot's group asks nothing of us."""
    asked = [float(rules[0].crawl_delay(AGENT) or 0)]
    for line in rules[1]:
        if re.match(r"\s*user-agent\s*:", line, re.I):
            break
        if m := re.match(r"\s*crawl-delay\s*:\s*(\d+(?:\.\d+)?)", line, re.I):
            asked.append(float(m[1]))
    return max(asked)


def wait_turn(url: str) -> None:
    """Hold a request until its host's delay has passed since the last one to it, across threads: MIN_DELAY, or longer
    where CRAWL_DELAYS or a robots.txt already read asks. A host and its www. twin, over http or https, share one
    clock, so a redirect between them waits too. Different hosts don't wait for each other."""
    p = urlparse(url)
    host = (p.hostname or "").lower().removeprefix("www.")
    roots = [f"{p.scheme}://{p.netloc}"] + [f"{s}://{w}{host}" for s in ("http", "https") for w in ("", "www.")]
    asked = [_asked_delay(rules) for root in roots if (rules := _robots.get(root))]
    # Never over MAX_DELAY: a twin asking more is refused itself, and mustn't stall the other name.
    delay = min(MAX_DELAY, max(MIN_DELAY, CRAWL_DELAYS.get(host, 0), CRAWL_DELAYS.get("www." + host, 0), *asked))
    with _turn_lock:
        now = time.monotonic()
        # Counted from the last request with this one's delay, so a delay robots.txt has just asked for applies at once.
        at = max(now, _last_turn[host] + delay) if host in _last_turn else now
        _last_turn[host] = at
    if at > now:
        time.sleep(at - now)


class _Paced(requests.adapters.HTTPAdapter):
    def send(self, request, **kwargs):  # called once for each request sent, redirect hops included
        wait_turn(request.url)
        return super().send(request, **kwargs)


def paced_session() -> requests.Session:
    """For a reader with its own headers: each request waits its turn, so a Crawl-delay already read from robots.txt
    is kept. This only paces; whether a page may be read at all is still off_limits' question."""
    s = requests.Session()
    s.mount("http://", _Paced())
    s.mount("https://", _Paced())
    return s


def _robots_for(root: str) -> tuple[robotparser.RobotFileParser, list[str]] | None:
    """The site's rules, or None when they couldn't be read. Only two answers settle it: 200 (the rules) and 404 or
    410 (there are none). A 200 that is a web page (a sign-in, a bot check, a "not found" page) isn't the rules. That,
    a 403, a server error, a timeout, a refused connection or anything else leaves them unknown,
    and an unknown robots.txt is not read as "go ahead": RFC 9309 asks that much for server and network errors, and
    this project asks it of a 403 too."""
    with _robots_lock:
        if root in _robots:
            return _robots[root]
    lines = None
    try:
        url = root + "/robots.txt"
        # Redirects are followed here, one at a time, so each waits its turn; requests would send it at once.
        for _ in range(MAX_REDIRECTS + 1):
            wait_turn(url)
            # Asked for as text: some servers answer 406 to a request for HTML.
            r = session().get(url, timeout=TIMEOUT, allow_redirects=False, headers={"Accept": "text/plain,*/*;q=0.8"})
            if not r.is_redirect:
                break
            url = urljoin(url, r.headers["location"])
        if r.status_code in (404, 410):
            lines = []
        elif r.status_code == 200 and len(r.content) <= MAX_ROBOTS_BYTES:
            text = r.text.lstrip("\ufeff")
            if not text.lstrip().startswith("<"):  # no robots.txt line starts with a tag; a web page does
                lines = text.splitlines()
    except requests.RequestException:
        pass
    found = None
    if lines is not None:
        rp = robotparser.RobotFileParser()
        rp.parse(lines)
        found = (rp, lines)
    with _robots_lock:
        _robots[root] = found
    return found


def off_limits(url: str) -> str | None:
    """Why the project may not read this page, or None when it may. A host whose state's reads are paused
    (grantmatch/states.py), a site whose terms are on the blocklist, whose robots.txt couldn't be read, or whose
    robots.txt keeps out this crawler, ClaudeBot or another Anthropic agent, is off limits; the user agent is never
    changed to get around it."""
    why = paused_host(url)
    if why:
        return why  # nothing is asked of the host, robots.txt included
    why = blocked_by_terms(url)
    if why:
        return f"site terms: {why}"  # nothing is asked of the host, robots.txt included
    why = outside_only_under(url)
    if why:
        return why  # nothing is asked of the host, robots.txt included
    p = urlparse(url)
    rules = _robots_for(f"{p.scheme}://{p.netloc}")
    if rules is None:
        return UNREAD_ROBOTS
    rp, lines = rules
    path = (p.path or "/") + (f"?{p.query}" if p.query else "")
    if not rp.can_fetch(AGENT, url) or robots_disallows(lines, TOKEN, path):
        return "robots.txt asks automated visitors to stay out"
    if _asked_delay(rules) > MAX_DELAY:
        return f"robots.txt asks for more than {MAX_DELAY:.0f} seconds between requests"
    for agent in ANTHROPIC_AGENTS:
        if not rp.can_fetch(agent, url) or robots_disallows(lines, agent, path):
            return f"robots.txt keeps {agent} out, which this project treats as off limits"
    return None


def allowed(url: str) -> bool:
    return off_limits(url) is None


def fetch_page(url: str, **kwargs) -> requests.Response:
    """GET that checks every address, redirects included, before asking for it. Raises OffLimits."""
    for _ in range(MAX_REDIRECTS + 1):
        why = off_limits(url)
        if why:
            raise OffLimits(why)
        wait_turn(url)
        r = session().get(url, allow_redirects=False, **kwargs)
        if not r.is_redirect:
            return r
        r.close()
        url = urljoin(url, r.headers["location"])
    raise requests.TooManyRedirects(url)


def session() -> requests.Session:
    if not hasattr(_local, "s"):
        s = requests.Session()
        s.headers.update({"User-Agent": AGENT, "Accept": "text/html,application/xhtml+xml"})
        _local.s = s
    return _local.s


def get(url: str) -> tuple[str, str] | None:
    """The page's final URL and HTML, or None when it isn't reachable, isn't HTML, or is off limits. The HTTP status it got
    is left in _local.status for check(): None when no request was made (off limits), 0 when nothing answered."""
    _local.status = None
    try:
        with fetch_page(url, timeout=TIMEOUT, stream=True) as r:
            _local.status = r.status_code
            if not r.ok or "html" not in r.headers.get("content-type", "html").lower():
                return None
            body = b""
            for chunk in r.iter_content(65536):
                body += chunk
                if len(body) > MAX_BYTES:
                    break
            try:
                return r.url, body.decode("utf-8")
            except UnicodeDecodeError:  # most pages without UTF-8 are Windows-1252, whatever the header says
                enc = r.encoding if r.encoding and r.encoding.lower() not in ("iso-8859-1", "latin-1") else "cp1252"
                return r.url, body.decode(enc, errors="replace")
    except (OffLimits, requests.RequestException, UnicodeError, ValueError) as e:
        if _local.status is None and not isinstance(e, OffLimits):
            _local.status = 0
        return None


def check(url: str, today: date) -> dict:
    """What the site says (classify), plus "h", the HTTP status the home page answered with: it is what the weekly job
    already got, kept so the export can tell a page that is gone from one that is only quiet. No "h" when the site is off
    limits and was not asked."""
    _local.status = None
    home = get(url)
    # Plain http is a second try for a broken certificate, never a way round a page that is off limits.
    if home is None and url.startswith("https://") and allowed(url):
        home = get("http://" + url[len("https://"):])
    status = getattr(_local, "status", None)

    def said(found: dict) -> dict:
        return found if status is None else {**found, "h": status}

    if home is None:
        return said({"s": "error"})
    final, raw = home
    result = {**classify(page_text(raw), today), "u": final}
    pages = [(final, raw)]
    inner_url = grants_page(raw, final)
    if inner_url:
        # A second page of the same site waits as long as its robots.txt asks (already read for the first page).
        at = urlparse(inner_url)
        rules = _robots.get(f"{at.scheme}://{at.netloc}")
        asked = rules[0].crawl_delay(AGENT) if rules else None
        if asked:
            time.sleep(min(float(asked), MAX_DELAY))
        inner = get(inner_url)
        if inner:
            pages.append(inner)
            found = classify(page_text(inner[1]), today)
            if found["s"] != "none":
                merged = merge(result, found)
                result = {**merged, "u": inner[0] if merged is found else result["u"]}
    if result["s"] == "none":
        for base, page in reversed(pages):  # the grants page's own link first
            link = apply_link(page, base)
            if link:
                return said({"s": "apply", "u": link})
    return said(result)


def apply_link(raw: str, base: str) -> str | None:
    """Where an "Apply now" or "Grant application" link goes, including outside portals."""
    for url, label in links(raw, base):
        if urlparse(url).scheme in ("http", "https") and APPLY_LINK.match(label):
            return url
    return None


# ---------------- the run ----------------

def targets(states: list[str]) -> dict[str, str]:
    """EIN to website, for every foundation on the release with a usable website."""
    out: dict[str, str] = {}
    for state in states:
        for prefix in ("foundations", "community"):
            raw = fetch(f"{prefix}-{state}.json.gz", f"{prefix}/{state}.json.gz")
            if not raw:
                continue
            for rec in json.loads(gzip.decompress(raw))["foundations"]:
                url = site_url(rec.get("website"))
                if url:
                    out[str(rec["ein"])] = url
    return out


def run(sites: dict[str, str], today: date, workers: int = 48) -> dict[str, dict]:
    results: dict[str, dict] = {}
    by_url: dict[str, list[str]] = {}
    for ein, url in sites.items():
        by_url.setdefault(url.lower(), []).append(ein)  # funders sharing a site are visited once
    started = time.time()
    with ThreadPoolExecutor(workers) as pool:
        jobs = {pool.submit(check, sites[eins[0]], today): eins for eins in by_url.values()}
        for n, job in enumerate(as_completed(jobs), 1):
            try:
                found = job.result()
            except Exception:  # one odd site never stops the run
                found = {"s": "error"}
            for ein in jobs[job]:
                results[ein] = found
            if n % 500 == 0:
                print(f"{n}/{len(jobs)} sites in {time.time() - started:.0f}s", flush=True)
    return results


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", required=True)
    ap.add_argument("--states", help="comma-separated; default every state on the release")
    ap.add_argument("--limit", type=int, default=0, help="check only this many sites (for a trial)")
    ap.add_argument("--workers", type=int, default=48)
    args = ap.parse_args()
    states = args.states.split(",") if args.states else foundation_states()
    sites = targets(states)
    sites.update(local.site_targets())  # hand-kept programs (data/local-<ST>.json), keyed local-...
    if args.limit:
        sites = dict(list(sites.items())[:args.limit])
    print(f"{len(sites)} foundations with a website in {len(states)} states", flush=True)
    today = date.today()
    results = run(sites, today, args.workers)
    counts: dict[str, int] = {}
    for r in results.values():
        counts[r["s"]] = counts.get(r["s"], 0) + 1
    print("results:", counts)
    payload = {"checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "sites": results}
    write_release(args.out, payload)  # creates a fresh runner's build/ folder


if __name__ == "__main__":
    main()
