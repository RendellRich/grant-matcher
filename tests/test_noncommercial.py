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
