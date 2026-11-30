"""Ren's policy change of November 30, 2026: Grant Matcher is free, so terms that bar only commercial use no longer hold
a host. Nothing else is relaxed. No network."""
import csv
import json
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
        assert urlparse(rec["page"]).hostname.removeprefix("www.").endswith(host), host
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
             "goldsekerfoundation.org", "merchantsfoundation.org", "philafound.org", "robinhood.org", "phila.gov", "nc.gov", "youngstownfoundation.org", "halletttrusts.org"]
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


def test_a_page_is_a_licence_only_when_every_flagged_sentence_passes_and_one_is_quoted():
    licence = "These materials may be used or reproduced for noncommercial or personal use only."
    assert noncommercial.licence_page([licence, "Personal Use."]) == ([licence], "")
    bar = "You may not modify or copy the materials."
    assert noncommercial.licence_page([licence, bar]) == ([licence], bar)


def test_the_release_scan_table_agrees_with_the_held_file_and_the_kept_list():
    from grantmatch import termscheck

    with (DOCS / "noncommercial-release-scan.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == len({r["host"] for r in rows}) == 196
    released = {r["host"] for r in rows if r["outcome"] == "released"}
    assert released == {"erbff.org", "mayersonfoundation.org", "morganfamilyfdn.org"}
    kept = noncommercial.load()
    for r in rows:
        if r["outcome"] == "released":
            assert r["host"] in kept and r["host"] not in cycles.HELD_HOSTS, r["host"]
        else:
            assert r["host"] in cycles.HELD_HOSTS and r["host"] not in kept and r["reason"].startswith("held: "), r["host"]
        assert len(r["evidence"].split()) <= 16 and "@" not in r["evidence"] and "?" not in r["evidence"], r["host"]
    # every host the table calls held is still a "terms bar" hold, so only Ren can lift it
    assert {cycles.HELD_HOSTS[r["host"]]["kind"] for r in rows if r["outcome"] == "held"} == {"terms bar"}
    assert termscheck.DOCS == DOCS
    # the pages the 3 released hosts were read on are the ones their clauses came from
    for host in released:
        assert kept[host]["page"].startswith("https://") and "commercial" in kept[host]["clause"].lower()


def test_the_erb_foundation_entries_are_marked_noncommercial_and_name_what_is_not_known():
    entries = {e["slug"]: e for e in json.loads((local.LOCAL / "local-MI.json").read_text(encoding="utf-8"))["programs"]}
    for slug, counties in (("erbff-arts-culture", ["Macomb", "Oakland", "Wayne"]), ("erbff-great-lakes", ["Statewide"])):
        e = entries[slug]
        assert e["counties"] == counties and e["noncommercial_only"] is True and e["rolling"] is True and not e["closes"]
        assert "guidelines" in e["source_note"] and e["url"].startswith("https://www.erbff.org/")
        assert not local.check(e, local.county_places("MI"), "MI")
