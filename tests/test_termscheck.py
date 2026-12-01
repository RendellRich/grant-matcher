"""grantmatch/termscheck.py with made-up sites. No network: test_discover's pretend web answers."""
import csv
import gzip
import hashlib
import json
import os
import time

import requests

from grantmatch import cycles, discover, termscheck

from test_discover import GRANTS, HOME, PRIVACY, ROBOTS, home, policy, web  # noqa: F401  (web is a fixture)


def check(tmp_path):
    return termscheck.check("county.example", tmp_path)


def test_only_robots_the_home_page_and_its_policies_are_asked_with_the_projects_agent(web, tmp_path):  # noqa: F811
    result = check(tmp_path)
    assert result["verdict"] == "PASS" and web.asked == [ROBOTS, HOME, PRIVACY] and GRANTS not in web.asked
    assert web.headers == [cycles.AGENT]
    assert all(s >= 2.9 for s in web.slept) and len(web.slept) == 2
    assert sorted((r["host"], r["status"], r["path"]) for r in termscheck.log_rows(tmp_path)) == \
        [("county.example", 200, "/"), ("county.example", 200, "/privacy"), ("county.example", 200, "/robots.txt")]


def test_verdicts_keep_a_refusal_apart_from_no_answer(web, tmp_path):  # noqa: F811
    def verdict(name, **pages):
        web.pages = {**type(web).pages, **pages}
        return check(tmp_path / name)["verdict"]

    assert verdict("none", **{HOME: (200, home(""))}) == "PASS-NONE"
    assert verdict("bar", **{PRIVACY: (200, policy("Robots are not allowed."))}) == "FAIL-BAR"
    assert verdict("403", **{ROBOTS: (403, "")}) == "UNREAD"
    assert verdict("503", **{ROBOTS: (503, "")}) == "UNREAD"
    assert verdict("500", **{HOME: (500, "")}) == "UNREAD"
    assert verdict("away", **{HOME: (301, "", {"location": "https://elsewhere.example/"})}) == "UNREAD"

    answer = web.get
    for name, failing in (("robots", ROBOTS), ("page", PRIVACY)):
        def get(url, failing=failing, **kwargs):
            if url == failing:
                raise requests.exceptions.SSLError()
            return answer(url, **kwargs)

        web.get = get
        assert verdict(name) == "TRANSPORT", name


def test_a_robots_redirect_to_a_held_twin_is_not_followed(web, tmp_path, monkeypatch):  # noqa: F811
    monkeypatch.setitem(cycles.BLOCKED_HOSTS, "www.county.example", "held: a test")
    web.pages = {**web.pages, ROBOTS: (301, "", {"location": "https://www.county.example/robots.txt"})}
    host = discover.Host("county.example", tmp_path)
    try:
        host.rules(HOME)
    except discover.Stop as e:
        assert e.reason == "held: a test"
    assert web.asked == [ROBOTS]


def test_a_name_under_a_site_turned_down_in_the_run_is_not_asked(monkeypatch, tmp_path):
    asked = []

    def fake(netloc, cache, budget=None, **kwargs):
        asked.append(netloc)
        return {"site": netloc, "netloc": netloc, "verdict": "FAIL-BAR", "reason": "", "events": []}

    monkeypatch.setattr(termscheck, "check", fake)
    out = termscheck.run(["give.county.example", "county.example"], tmp_path)
    assert asked == ["county.example"] and [r["verdict"] for r in out] == ["FAIL-BAR", "SKIPPED"]
    termscheck.run(["county.example"], tmp_path)  # resumed: nothing is asked twice
    assert asked == ["county.example"]


def test_glued_web_addresses_are_not_listed_as_hosts(tmp_path):
    values = ["httpsarascholarship.example", "HTTPWWW.GLUED.EXAMPLE", "apps.irs.govapp eos details",
              "HTTPS: //SPACED.EXAMPLE", "https://httpreal.example", "www.httpalsoreal.example", "plain.example"]
    records = [{"ein": str(i), "state": "GA", "website": v} for i, v in enumerate(values)]
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    rows, counts = termscheck.build_list(tmp_path)
    assert sorted(host for host, _ in rows) == ["httpreal.example", "plain.example", "spaced.example",
                                                "www.httpalsoreal.example"]
    assert counts["not a host name"] == 3 and counts["no record"] == 4


def test_a_host_that_is_the_records_email_with_the_at_sign_lost_is_not_listed(tmp_path):
    email = "jane.sample" + "@smallfund.example"  # made-up
    records = [{"ein": "1", "state": "GA", "website": email.replace("@", ""), "apply": {"email": email}},
               {"ein": "2", "state": "GA", "website": "smallfund.example", "apply": {"email": email}}]
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    rows, counts = termscheck.build_list(tmp_path)
    assert [host for host, _ in rows] == ["smallfund.example"] and counts["not a host name"] == 1


def test_a_request_with_no_answer_is_asked_again_once_and_nothing_else_is(web, tmp_path):  # noqa: F811
    answer, failing, tries = web.get, {PRIVACY}, []

    def get(url, **kwargs):
        tries.append(url)
        if url in failing:
            raise requests.exceptions.ConnectionError()
        return answer(url, **kwargs)

    web.get = get
    out = termscheck.run(["county.example"], tmp_path)
    # the policy page failed twice: never a PASS with a policy unread, and the answers it did get weren't asked again
    assert [r["verdict"] for r in out] == ["TRANSPORT"] and tries == [ROBOTS, HOME, PRIVACY, PRIVACY]
    termscheck.run(["county.example"], tmp_path)
    assert len(tries) == 4  # exactly once, a later run included
    rows = termscheck.log_rows(tmp_path)
    assert sorted(r["path"] for r in rows) == ["/", "/privacy", "/privacy", "/robots.txt"]


def test_a_retry_that_gets_through_goes_on_to_the_policy(web, tmp_path):  # noqa: F811
    answer, tries = web.get, []

    def get(url, **kwargs):
        tries.append(url)
        if url == ROBOTS and tries.count(ROBOTS) == 1:
            raise requests.exceptions.ConnectTimeout()
        return answer(url, **kwargs)

    web.get = get
    assert [r["verdict"] for r in termscheck.run(["county.example"], tmp_path)] == ["PASS"]
    assert tries == [ROBOTS, ROBOTS, HOME, PRIVACY]


def test_a_held_site_is_not_retried(web, tmp_path, monkeypatch):  # noqa: F811
    tries = []

    def get(url, **kwargs):
        tries.append(url)
        raise requests.exceptions.ConnectionError()

    web.get = get
    termscheck.check("county.example", tmp_path)
    saved = termscheck.check("county.example", tmp_path)
    (tmp_path / "results.jsonl").write_text(json.dumps(saved) + "\n", encoding="utf-8")
    monkeypatch.setitem(cycles.HELD_HOSTS, "county.example", {"why": "held: a test"})
    assert [r["verdict"] for r in termscheck.run(["county.example"], tmp_path)] == ["TRANSPORT"]
    assert tries == [ROBOTS]


def test_reference_sites_are_left_out_of_the_list(tmp_path):
    values = ["https://www2.guidestar.org/x", "apps.irs.gov/app/eos", "candid.org", "projects.propublica.org",
              "notcandid.org.example"]
    records = [{"ein": str(i), "state": "GA", "website": v} for i, v in enumerate(values)]
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    rows, counts = termscheck.build_list(tmp_path)
    assert [h for h, _ in rows] == ["notcandid.org.example"] and counts["reference site"] == 4


def aged(cache, url, hours):
    """Makes the cached answer for `url` that many hours old."""
    path = cache / (hashlib.sha256(url.encode()).hexdigest() + ".json")
    then = time.time() - hours * 3600
    os.utime(path, (then, then))


def test_a_retry_reads_a_robots_txt_over_a_day_old_again_before_the_page(web, tmp_path):  # noqa: F811
    answer, tries, down = web.get, [], {PRIVACY}

    def get(url, **kwargs):
        tries.append(url)
        if url in down:
            raise requests.exceptions.ConnectionError()
        return answer(url, **kwargs)

    web.get = get
    assert termscheck.check("county.example", tmp_path)["verdict"] == "TRANSPORT"
    aged(tmp_path, ROBOTS, 25)
    aged(tmp_path, PRIVACY, 31 * 24)  # an old error is still kept for the log, and retried once
    down.clear()
    tries.clear()
    assert termscheck.check("county.example", tmp_path, retry=True)["verdict"] == "PASS"
    assert tries == [ROBOTS, PRIVACY]  # the home page's answer is still in date
    assert len(list(tmp_path.glob("*.first.json"))) == 1


def test_offline_sends_nothing_whatever_is_or_is_not_cached(web, tmp_path):  # noqa: F811
    def no_request(url, **kwargs):
        raise AssertionError(f"offline asked {url}")

    termscheck.check("county.example", tmp_path)
    for url in (ROBOTS, HOME, PRIVACY):
        aged(tmp_path, url, 90 * 24)
    web.get = no_request
    assert [r["verdict"] for r in termscheck.run(["county.example"], tmp_path, offline=True)] == ["PASS"]
    (tmp_path / (hashlib.sha256(PRIVACY.encode()).hexdigest() + ".json")).unlink()
    for names in (["county.example"], ["other.example"]):
        assert [r["verdict"] for r in termscheck.run(names, tmp_path, offline=True)] == ["NOT-CACHED"]


def test_a_saved_answer_that_cant_be_read_is_named_and_the_rest_are_logged(web, tmp_path, capsys):  # noqa: F811
    termscheck.check("county.example", tmp_path)
    (tmp_path / "locked.json").mkdir()  # reading it raises OSError, as a locked file does
    assert len(termscheck.log_rows(tmp_path)) == 3 and "locked.json" in capsys.readouterr().out


def test_an_email_address_typed_as_a_website_is_not_listed(tmp_path):
    # made-up names
    values = ["janesample" + "gmail.com", "INFO.SAMPLEORG" + "GMAIL.COM", "sample.person.aol.com",
              "samplepersonbellsouth.net", "gmail.com", "comcast.com", "sample.example"]
    records = [{"ein": str(i), "state": "GA", "website": v} for i, v in enumerate(values)]
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    rows, counts = termscheck.build_list(tmp_path)
    assert counts["not a host name"] == 4
    assert not [h for h, _ in rows if h.endswith(("aol.com", "bellsouth.net")) or "sample" in h and "gmail" in h]


def test_a_comment_closed_with_a_bang_and_hidden_characters_do_not_hide_anything(web, tmp_path):  # noqa: F811
    hidden = home('<!-- menu --!><footer><a href="/privacy">Priv\u00adacy Policy</a></footer><!-- end -->')
    web.pages = {**web.pages, HOME: (200, hidden), PRIVACY: (200, policy("Pages are for per&shy;sonal use only."))}
    result = check(tmp_path)
    assert result["verdict"] == "FAIL-BAR" and PRIVACY in web.asked


def test_junk_last_labels_and_every_reference_site_are_left_off_the_list(tmp_path):
    # made-up names
    junk = ["sample.orgdonate", "sample.comfoundation", "sample.netscholarship", "sample.mainstreetboulevard",
            "sample.orgpage.htm"]
    real = ["sample.org", "sample.com", "sample.net", "sample.foundation", "sample.community", "sample.company",
            "sample.network", "sample.travelersinsurance", "sample.xn--p1ai"]
    values = [*junk, *real, "www.guidestar.com", "guidestar.com/profile/1"]
    records = [{"ein": str(i), "state": "GA", "website": v} for i, v in enumerate(values)]
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    rows, counts = termscheck.build_list(tmp_path)
    assert sorted(h for h, _ in rows) == sorted(real)
    assert counts["not a host name"] == len(junk) and counts["reference site"] == 1  # one host, listed twice


def test_the_held_file_is_the_results_tables_fail_bar_and_unread_rows_and_holds_no_transport_host():
    with (termscheck.DOCS / "terms-check-results.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    held = {r["host"]: r["hold_kind"] for r in rows if r["verdict"] in ("FAIL-BAR", "UNREAD")}
    assert held == {host: v["kind"] for host, v in cycles.HELD_HOSTS.items()}
    unanswered = [r["host"] for r in rows if r["verdict"] == "TRANSPORT"]
    assert unanswered and not [h for h in unanswered if cycles.blocked_by_terms(f"https://{h}/")]


def test_the_bar_evidence_has_one_row_per_hand_read_site_and_a_reason_for_every_cleared_bar():
    def table(name):
        with (termscheck.DOCS / name).open(encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))

    verdicts = {r["host"]: r["verdict"] for r in table("terms-check-results.csv")}
    rows = table("terms-check-bars.csv")
    assert len({r["host"] for r in rows}) == len(rows)
    for r in rows:  # no reason: a real bar. A reason: a false one, held as unread until a hand reading releases it
        allowed = ("UNREAD", "PASS", "PASS-NONE") if r["reason_cleared"] else ("FAIL-BAR",)
        assert verdicts[r["host"]] in allowed, r["host"]
        quote = [w for w in r["bar_sentence"].split() if w != "..."]
        assert 0 < len(quote) <= 14 and "@" not in r["bar_sentence"] and "?" not in r["page_path"], r["host"]
    assert {h for h, v in verdicts.items() if v == "FAIL-BAR"} <= {r["host"] for r in rows}
