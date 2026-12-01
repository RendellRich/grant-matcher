"""Sources whose terms or licence bar commercial use. Grant Matcher sells plans, so such a bar means hold: the sources
released before then are registered (data/noncommercial-hosts.json) and ship only as facts-only stubs. No network."""
import csv
import re
import json
from pathlib import Path
from urllib.parse import urlparse

import pytest

from grantmatch import cycles, local, noncommercial

DOCS = local.LOCAL.parent / "docs"


@pytest.mark.parametrize("sentence", [
    "Any use of this Site for commercial purposes is strictly prohibited.",
    "Its terms of use prohibit commercial use without written permission.",
    "The document may be used for informational, non-commercial purposes only.",
    "You may not resell the information.",
])
def test_a_sentence_that_bars_only_commercial_use_is_let_through(sentence):
    assert noncommercial.commercial_only(sentence)


@pytest.mark.parametrize("sentence", [
    "You may not copy or reproduce the content for commercial use without permission.",
    "Material is for your personal, non-commercial transitory viewing only.",
    "You may not use any robot, spider or scraper, or access the site for commercial purposes.",
    "No part of this site may be reproduced or used for commercial purposes without prior written permission.",
    "Do not link to the site for commercial gain.",
    "Content may not be used without permission.",
    "Material may be downloaded for personal, non-commercial use only.",
    "You may not compile the content into a database or use it commercially.",
])
def test_a_sentence_with_any_other_bar_is_not(sentence):
    assert not noncommercial.commercial_only(sentence)


def test_every_kept_host_has_a_quoted_clause_that_bars_only_commercial_use_and_is_no_longer_held():
    hosts = noncommercial.load()
    assert hosts
    for host, rec in hosts.items():
        assert rec["noncommercial_only"] is True and rec["page"].startswith("https://") and rec["read"] == "2026-11-30", host
        assert rec["clause"] and "commercial" in rec["clause"].lower(), host
        # a host covered by another site's terms (fundhub.wa.gov by the Department of Commerce's) names that site
        assert urlparse(rec["page"]).hostname.removeprefix("www.").endswith(rec.get("terms_host", host)), host
        assert not cycles.blocked_by_terms(f"https://{host}/") and not cycles.blocked_by_terms(f"https://www.{host}/"), host
        assert host not in cycles.HELD_HOSTS and host not in cycles.BLOCKED_HOSTS


def test_kept_hosts_are_marked_in_the_terms_check_tables_and_a_hold_is_never_left_behind():
    with (DOCS / "terms-check-results.csv").open(encoding="utf-8", newline="") as f:
        verdicts = {r["host"]: (r["verdict"], r["hold_kind"]) for r in csv.DictReader(f)}
    for host in noncommercial.load():
        assert verdicts[host] == ("PASS-NONCOMMERCIAL", ""), host
    with (DOCS / "terms-check-bars.csv").open(encoding="utf-8", newline="") as f:
        assert not [r for r in csv.DictReader(f) if r["host"] in noncommercial.load()]


def test_hosts_read_late_and_found_without_a_bar_are_released_and_the_rest_stay_held():
    released = ["coastalelectric.coop", "riogrande.coop", "cfdrr.org", "nchumanities.org", "coastalcommunityfoundation.org"]
    for host in released:
        assert not cycles.blocked_by_terms(f"https://www.{host}/grants"), host
    stays = ["pbaf.org", "wfacf.org", "cfwtx.org", "cfsga.net", "lreci.coop", "collier.gov", "goldmanprize.org",
             "merchantsfoundation.org", "philafound.org", "robinhood.org", "phila.gov", "youngstownfoundation.org", "halletttrusts.org"]
    for host in stays:
        assert cycles.blocked_by_terms(f"https://{host}/"), host


def test_an_entry_on_a_commercial_only_host_says_so():
    hosts = noncommercial.load()
    for path in local.LOCAL.glob("local-??.json"):
        for e in json.loads(path.read_text(encoding="utf-8"))["programs"]:
            host = (urlparse(e["url"]).hostname or "").removeprefix("www.")
            if host in hosts:
                assert e.get("noncommercial_only") is True, e["slug"]


def test_noncommercial_only_must_be_true_when_set():
    entry = json.loads((local.LOCAL / "local-GA.json").read_text(encoding="utf-8"))["programs"][0]
    assert not [p for p in local.check(entry, {}) if "noncommercial_only" in p]
    assert local.check({**entry, "noncommercial_only": False}, {}) == ["noncommercial_only must be true when set"]
    assert local.to_record({**entry, "noncommercial_only": True}, {}, state="GA")["noncommercial_only"] is True


def test_sbfoundation_apex_and_www_share_one_30_second_clock(monkeypatch):
    """Its robots.txt asks for a 30 second Crawl-delay (read 2026-11-30). The first batch's scan asked the apex and the
    www name 0 seconds apart because the delay was not listed yet."""
    from types import SimpleNamespace

    slept = []
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: 1000.0, sleep=slept.append))
    monkeypatch.setattr(cycles, "_last_turn", {})
    cycles.wait_turn("https://sbfoundation.org/nonprofits/")
    cycles.wait_turn("https://www.sbfoundation.org/nonprofits/grant-opportunities/")
    cycles.wait_turn("https://sbfoundation.org/criticalneeds/")
    assert slept == [30.0, 60.0]


# ---------------- the personal or noncommercial release (Ren's yes of November 30, 2026) ----------------

@pytest.mark.parametrize("sentence", [
    # the cfmco, morgan family and Cleveland template
    "These materials may be used, downloaded, reproduced or reprinted, provided that this copyright notice appears on all "
    "copies and provided that such use, download, reproduction or reprint is for noncommercial and personal use only.",
    "These text materials may be used, downloaded, reproduced or reprinted, if a copyright notice appears on all copies "
    "and if such use, download, reproduction or reprint is for noncommercial or personal use only.",
    # the ceres template: commercial use alone needs permission
    "Our text may be used or reproduced for non-commercial purposes, provided that the following copyright is included: "
    "Copyright The Ceres Foundation. Permission to reproduce the text for commercial use must be obtained from us in writing.",
    "You may access, copy, download and print the material contained on the site for your personal and non-commercial use, "
    "provided you do not modify or delete any copyright, trademark or other proprietary notices.",
    "We encourage you to browse the Site and download material displayed on the Site for non-commercial, personal use.",
    "We grant you permission to print individual pages from the Site for your own personal, noncommercial use.",
])
def test_a_licence_for_personal_or_noncommercial_use_passes_limit_only(sentence):
    assert noncommercial.judge(sentence) == "licence"


@pytest.mark.parametrize("sentence", [
    # santafecf.org and the usual template: one copy, viewing only, and then a bar on copying and public display
    "Permission is granted to temporarily download one copy of the materials (information or software) on the website for "
    "personal, non-commercial transitory viewing only.",
    "Under this license you may not: modify or copy the materials; use the materials for any commercial purpose, or for any "
    "public display (commercial or non-commercial).",
    # ewinghalsell.org
    "You may perform basic printing functions to facilitate your personal use of this website, but you may not otherwise "
    "download, copy, print or reproduce this website or any part of this website.",
    "The right to download and store the materials is granted for the user's personal use only. Any other reproduction, "
    "transmission, performance, display or editing of these materials without our express written permission is strictly prohibited.",
    "You may not use any robot, spider or scraper, or compile the content into a database, for personal use.",
    "You may use the content for non-commercial purposes only with our prior written permission.",
    "It is provided to you solely for your own personal, noncommercial use and not for purposes of resale, distribution, "
    "public display or performance.",
    "The information provided, or any portion thereof, shall not be altered, published or sold for any purpose.",
    "The materials cannot be used for for-profit ventures, fundraising, political campaigns or lobbying.",
])
def test_any_bar_on_copying_display_automation_or_permission_keeps_the_host_held(sentence):
    assert noncommercial.judge(sentence) == "bar"


@pytest.mark.parametrize("sentence", [
    "The text materials contained in the website may not be modified in any way.",
    "Prior permission to use, download, reproduce or reprint any photograph, illustration, artwork or other graphic "
    "material must be obtained from the copyright owner, regardless of intended use.",
    "You may establish a hypertext link to this site from your website, so long as the page containing the link properly "
    "attributes the linked site and does not state or imply any sponsorship of your site.",
    "If you do not agree to abide by these Terms of Use, do not use this website or download materials from this website.",
    "The Foundation does not share, loan, rent or sell individual information of any kind that we receive from donors.",
    "Personal Use.",
])
def test_a_sentence_the_loose_rules_flag_that_is_not_about_reusing_content_is_not_a_bar(sentence):
    assert noncommercial.judge(sentence) == "neutral"


@pytest.mark.parametrize("bar", [
    "These materials may be used or reproduced for noncommercial or personal use only.",
    "Any use of this Site for commercial purposes is strictly prohibited.",
    "You may not modify or copy the materials.",
])
def test_a_commercial_use_bar_means_hold(bar):
    assert noncommercial.licence_page(["Personal Use.", bar]) == ([], bar)
    assert noncommercial.licence_page(["Personal Use."]) == ([], "")


# ---------------- the register, the stubs and the hold rule ----------------

def test_every_registered_host_says_its_commercial_answer_bar_type_status_and_dates():
    register = noncommercial.load()
    noncommercial.check_register(register)
    for field in ("commercial_ok", "bar_type", "status", "reviewed", "review_by"):
        broken = {h: dict(r) for h, r in register.items()}
        del broken["nc.gov"][field]
        with pytest.raises(SystemExit, match=f"nc.gov: {field}"):
            noncommercial.check_register(broken)


def test_the_hold_rule_names_terms_and_unknown_hosts_and_no_hold_is_applied_yet():
    register = noncommercial.load()
    due = noncommercial.hold_due(register)
    assert "hhs.texas.gov" in due and "ceresgiving.org" not in due
    assert noncommercial.hold_due({"x.org": {"commercial_ok": "unknown", "bar_type": "licence", "status": "stub"}}) == ["x.org"]
    assert not [h for h in due if h in cycles.HELD_HOSTS or h in cycles.BLOCKED_HOSTS]  # Ren's Decision 3 is pending


RECORD = {"id": "x-1", "title": "A grant", "agency": "An agency", "objectives": "COPIED WORDS", "url": "https://example.org/g",
          "closes": "2027-01-15", "checked": "2026-11-30", "source_note": "COPIED NOTE", "contact": "COPIED CONTACT"}


def test_a_flagged_record_or_one_on_a_registered_host_ships_only_as_a_facts_only_stub():
    flagged = {**RECORD, "id": "x-2", "noncommercial_only": True, "url": "https://www.cfmco.org/grant"}
    on_host = {**RECORD, "id": "x-3", "url": "https://resources.hhs.texas.gov/rfa/1"}
    by_source = {**RECORD, "id": "x-4", "noncommercial_only": True, "url": "https://agency.example.net/p"}  # NC's listing
    keep, stubs = noncommercial.split([RECORD, flagged, on_host, by_source], "NC")
    assert keep == [RECORD] and [s["id"] for s in stubs] == ["x-2", "x-3", "x-4"]
    assert [s["bar_type"] for s in stubs] == ["licence", "terms", "terms"] and all(s["nc"] for s in stubs)
    assert "COPIED" not in json.dumps(stubs)
    assert stubs[0]["note"] == "Facts only. See the source for full details." and stubs[0]["closes"] == "2027-01-15"
    assert "copied 2026-11-30" in stubs[1]["credit"] and "endorsed" in stubs[1]["credit"]


def test_a_non_commercial_listing_with_no_register_row_stops_the_build():
    with pytest.raises(SystemExit, match="no row"):
        noncommercial.split([{**RECORD, "noncommercial_only": True}], "FL")


def test_no_file_says_grant_matcher_is_free():
    import gzip

    claim = b"grant matcher is " + b"free"
    root = local.LOCAL.parent
    paths = [p for d in ("grantmatch", "data", "web/src", "docs", "supabase/functions") for p in (root / d).rglob("*")
             if p.suffix in (".py", ".ts", ".tsx", ".md", ".json", ".gz") and "node_modules" not in p.parts]
    paths += [root / "README.md", root / "PRODUCT.md", root / "web" / "index.html"]
    found = []
    for p in paths:
        raw = p.read_bytes()
        if (gzip.decompress(raw) if p.suffix == ".gz" else raw).lower().find(claim) >= 0:
            found.append(str(p.relative_to(root)))
    assert not found


def test_every_hand_kept_record_flagged_noncommercial_has_a_registered_source():
    register = noncommercial.load()
    count = 0
    for st in local.states():
        records = local.load(state=st)
        flagged = [r for r in records if r.get("noncommercial_only")]
        _, stubs = noncommercial.split(records, st, register)
        assert {r["id"] for r in flagged} <= {s["id"] for s in stubs}
        count += len(flagged)
    assert count == 10


def test_the_release_scan_table_agrees_with_the_held_file_and_the_kept_list():
    with (DOCS / "noncommercial-release-scan.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len({r["host"] for r in rows}) == 196
    released = {r["host"] for r in rows if r["outcome"] == "released"}
    assert released == {"erbff.org", "mayersonfoundation.org", "morganfamilyfdn.org", "cfmco.org", "clevelandfoundation.org",
                        "peoplewhocare.org", "ceresgiving.org", "intlfoundation.org", "wennergren.org",
                        "pcefonline.com", "keizerrotary.org",
                        # Ren decided the "any other use needs written permission" case, so these four were released too
                        "uwvbr.org", "goldsekerfoundation.org", "ef.org", "fwjf.org"}
    kept = noncommercial.load()
    for r in rows:
        assert r["page"].startswith("https://"), r["host"]
        if r["outcome"] == "released":
            assert r["host"] in kept and r["host"] not in cycles.HELD_HOSTS, r["host"]
            assert r["clause"] and not r["bar_sentence"] and kept[r["host"]]["page"] == r["page"], r["host"]
            assert kept[r["host"]]["clause"][-60:].lower().encode("ascii", "ignore").decode() in r["clause"].lower(), r["host"]
        else:
            assert r["host"] in cycles.HELD_HOSTS and r["host"] not in kept and r["reason"].startswith("held: "), r["host"]
            assert r["bar_sentence"], r["host"]  # every hold carries the sentence or the answer that decided it, whole
        assert "@" not in json.dumps(r) and "?" not in r["bar_sentence"], r["host"]
    # every host the table calls held is still a "terms bar" hold, so only Ren can lift it
    assert {cycles.HELD_HOSTS[r["host"]]["kind"] for r in rows if r["outcome"] == "held"} == {"terms bar"}
    for host in released:
        assert "commercial" in kept[host]["clause"].lower() and kept[host]["page"].startswith("https://")
    # Ren decided the "other uses need written permission" case (November 30, 2026): the rule is the same for every host
    assert len(released) == 15 and len([r for r in rows if r["outcome"] == "held"]) == 181
    for host in ("fwjf.org", "uwvbr.org", "goldsekerfoundation.org", "ef.org"):
        assert host in kept and host not in cycles.HELD_HOSTS and "Ren decided" in next(
            r for r in rows if r["host"] == host)["reason"], host
    # the 19 above, and the four sources of the state catalogs release (nc.gov, wisconsin.gov, fundhub.wa.gov, hhs.texas.gov)
    assert len(kept) == 23 and len(cycles.HELD_HOSTS) == json.loads((Path(__file__).parent / "expected-counts.json").read_text(encoding="utf-8"))["held_hosts"]


def test_every_reason_in_the_scan_table_names_a_word_its_bar_sentence_says():
    """A hold for copying, automated reading or asking permission must show that wording in the sentence beside it."""
    words = {"held: bars copying": r"cop(?:y|ies|ying)|reproduc|republish|distribut|download|display|modif|mirror|transmi|derivative"
                                   r"|publish|reus|sell|exploit|store|print|compil|database|permission|consent",
             "held: bars automated": r"robot|bot|spider|scrap|crawl|automat|data[- ]?min|harvest|systematic|retriev|mirror|database|compil",
             "held: asks permission": r"permission|consent|authori|approval|written",
             "held: grants less than use": r"copy|view|read|temporar|transitory|single"}
    with (DOCS / "noncommercial-release-scan.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    checked = 0
    for r in rows:
        for lead, pattern in words.items():
            if r["reason"].startswith(lead):
                assert re.search(pattern, r["bar_sentence"], re.I), (r["host"], r["reason"], r["bar_sentence"][:120])
                checked += 1
    assert checked > 100


def test_the_released_hosts_keep_their_crawl_delay_for_both_names():
    for host in ("mayersonfoundation.org", "pcefonline.com"):
        assert cycles.CRAWL_DELAYS[host] == cycles.CRAWL_DELAYS["www." + host] == 10.0, host


@pytest.mark.parametrize("sentence", [
    "Copyrights for linked materials belong to their respective publishers/owners and may require permission to use in whole or in part.",
    "You agree not to use the website to:. Violate any applicable law or regulation.. Attempt to access systems, data, or "
    "accounts without authorization.. Upload or transmit viruses, malware, or harmful code.",
    "FWJF does not publish donor names in newsletters or annual reports unless the donor provides explicit permission.",
])
def test_third_party_rights_conduct_rules_and_donor_data_are_not_bars_on_reusing_content(sentence):
    assert noncommercial.judge(sentence) == "neutral"


def test_a_list_after_a_colon_is_judged_as_one_sentence():
    assert noncommercial.judge("You must not:. Republish material from the Foundation. . Reproduce, duplicate or copy material.") == "bar"
    assert noncommercial.judge("MJF grants a limited right to use the Information provided that it is not modified in any way "
                               "and is used for informational and non-commercial personal use.") == "licence"


def test_the_new_entries_of_the_release_are_marked_noncommercial_and_stay_clear_of_held_hosts():
    expected = {"CA": {"cfmco-impact-grants", "cfmco-small-grants"},
                "OH": {"cflc-health-human-services-cycle", "cflc-education-youth-cycle", "cflc-arts-culture-strengthening-cycle",
                       "cflc-mini-grants", "cleveland-foundation-standard-grant"},
                "MI": {"erbff-arts-culture", "erbff-great-lakes"},
                "MD": {"goldseker-grantmaking"}}
    for st, slugs in expected.items():
        entries = {e["slug"]: e for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]}
        for slug in slugs:
            e = entries[slug]
            host = (urlparse(e["url"]).hostname or "").removeprefix("www.")
            assert e["noncommercial_only"] is True and host in noncommercial.load(), slug
            assert not cycles.blocked_by_terms(e["url"]), slug
            assert not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", json.dumps(e)), slug  # no email address of anyone
            assert not e["closes"] or e["closes"] >= "2026-11-30", slug
            assert e["closes"] or e.get("opens") or e.get("rolling"), slug
            assert not local.check(e, local.county_places(st), st), slug


def test_the_erb_foundation_entries_are_marked_noncommercial_and_name_what_is_not_known():
    entries = {e["slug"]: e for e in json.loads((local.LOCAL / "local-MI.json").read_text(encoding="utf-8"))["programs"]}
    for slug, counties in (("erbff-arts-culture", ["Macomb", "Oakland", "Wayne"]), ("erbff-great-lakes", ["Statewide"])):
        e = entries[slug]
        assert e["counties"] == counties and e["noncommercial_only"] is True and e["rolling"] is True and not e["closes"]
        assert "guidelines" in e["source_note"] and e["url"].startswith("https://www.erbff.org/")
        assert not local.check(e, local.county_places("MI"), "MI")
