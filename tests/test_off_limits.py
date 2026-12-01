"""What the shipped crawlers may not read (grantmatch/cycles.py off_limits). No network: robots.txt is passed in."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from types import SimpleNamespace
from urllib import robotparser
from urllib.parse import urlparse

import pytest
import requests

from grantmatch import cycles, local, watch


def robots(monkeypatch, text, root="https://example.org"):
    """Pretend `root` serves this robots.txt; any other request fails the test."""
    lines = text.splitlines()
    rp = robotparser.RobotFileParser()
    rp.parse(lines)
    monkeypatch.setattr(cycles, "_robots", {root: (rp, lines)})

    def no_network():
        raise AssertionError("no request may be made")

    monkeypatch.setattr(cycles, "session", no_network)


def test_an_open_site_is_allowed(monkeypatch):
    robots(monkeypatch, "User-agent: *\nDisallow: /admin/\n")
    assert cycles.off_limits("https://example.org/grants") is None
    assert cycles.allowed("https://example.org/grants")
    assert not cycles.allowed("https://example.org/admin/x")


@pytest.mark.parametrize("agent", ["ClaudeBot", "claudebot", "anthropic-ai", "Claude-Web", "Claude-User",
                                   "Claude-SearchBot"])
def test_a_site_that_keeps_an_anthropic_agent_out_is_off_limits(monkeypatch, agent):
    robots(monkeypatch, f"User-agent: {agent}\nDisallow: /\n\nUser-agent: *\nAllow: /\n")
    assert "off limits" in cycles.off_limits("https://example.org/grants")


def test_a_site_that_keeps_this_crawler_out_is_off_limits(monkeypatch):
    robots(monkeypatch, "User-agent: grant-matcher\nDisallow: /\n")
    assert cycles.off_limits("https://example.org/grants") == "robots.txt asks automated visitors to stay out"


def test_a_claudebot_rule_for_one_path_blocks_only_that_path(monkeypatch):
    robots(monkeypatch, "User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /private/\n")
    assert not cycles.allowed("https://example.org/private/rfp")
    assert cycles.allowed("https://example.org/grants")


def test_wildcards_and_end_marks_are_read():
    lines = "User-agent: ClaudeBot\nDisallow: /*.pdf$\nDisallow: /search*?page=\nAllow: /public/*.pdf$".splitlines()
    assert cycles.robots_disallows(lines, "ClaudeBot", "/docs/rfp.pdf")
    assert not cycles.robots_disallows(lines, "ClaudeBot", "/docs/rfp.pdf.html")
    assert not cycles.robots_disallows(lines, "ClaudeBot", "/public/rfp.pdf")  # the longer Allow wins
    assert cycles.robots_disallows(lines, "ClaudeBot", "/search/all?page=2")
    assert not cycles.robots_disallows(lines, "grant-matcher", "/docs/rfp.pdf")  # not its group
    assert not cycles.robots_disallows(["User-agent: *", "Disallow:"], "ClaudeBot", "/x")
    # a crawl delay ends a group's list of agents, so another bot's ban never spreads to everyone
    delayed = "User-agent: *\nCrawl-delay: 10\n\nUser-agent: OtherBot\nDisallow: /".splitlines()
    assert not cycles.robots_disallows(delayed, "grant-matcher", "/x")
    assert cycles.robots_disallows(delayed, "OtherBot", "/x")


@pytest.mark.parametrize("url", [
    "https://apply.surveymonkey.com/x", "https://humanitiesiowa.submittable.com/submit", "https://county.bonfirehub.com/p",
    "https://www.in.gov/sba/grants", "https://dhhs.ne.gov/x",
])
def test_a_host_whose_terms_forbid_automation_is_off_limits_without_asking_it_anything(monkeypatch, url):
    robots(monkeypatch, "User-agent: *\nAllow: /\n")
    assert cycles.off_limits(url).startswith("site terms: ")


def test_the_blocklist_matches_whole_host_names_only():
    assert cycles.blocked_by_terms("https://notin.gov/x") is None
    assert cycles.blocked_by_terms("https://www.sc.gov/x") is None
    assert cycles.blocked_by_terms("https://example.org/surveymonkey.com") is None
    assert all(why and host == host.lower() for host, why in cycles.BLOCKED_HOSTS.items())


class Reply:
    def __init__(self, location=None, status=200):
        self.headers = {"location": location} if location else {"content-type": "text/html"}
        self.is_redirect = bool(location)
        self.status_code, self.ok = status, status < 400

    def close(self):
        pass


def test_a_redirect_to_a_blocked_host_is_never_followed(monkeypatch):
    robots(monkeypatch, "User-agent: *\nAllow: /\n")
    asked = []

    class Session:
        def get(self, url, **kwargs):
            assert kwargs["allow_redirects"] is False
            asked.append(url)
            return Reply("https://org.submittable.com/submit")

    monkeypatch.setattr(cycles, "session", Session)
    with pytest.raises(cycles.OffLimits):
        cycles.fetch_page("https://example.org/apply")
    assert asked == ["https://example.org/apply"]
    assert cycles.get("https://example.org/apply") is None
    assert watch.read("https://example.org/apply")["s"] == "blocked"


def test_the_watcher_reports_a_blocked_page_with_why_and_keeps_the_entry(monkeypatch):
    robots(monkeypatch, "User-agent: ClaudeBot\nDisallow: /\n")
    reading = watch.read("https://example.org/grants")
    assert reading["s"] == "blocked" and "ClaudeBot" in reading["why"]
    row = {"list": "local-FL", "key": "k", "name": "Synthetic Grant", "checked": "2026-11-25",
           "url": "https://example.org/grants"}
    results, _ = watch.run([row], {}, date(2026, 11, 26), 90, workers=1, reader=watch.read)
    text = watch.report(results, date(2026, 11, 26), first_run=True)
    assert "Blocked by robots.txt or site terms" in text and "## Synthetic Grant" in text


def test_a_blocked_page_is_not_retried_over_plain_http(monkeypatch):
    robots(monkeypatch, "User-agent: ClaudeBot\nDisallow: /\n")
    tried = []
    monkeypatch.setattr(cycles, "get", lambda url: tried.append(url))
    assert cycles.check("https://example.org/", date(2026, 11, 25)) == {"s": "error"}
    assert tried == ["https://example.org/"]


def test_robots_txt_is_asked_for_as_text_and_its_rules_are_read(monkeypatch):
    sent = {}

    class Session:
        def get(self, url, **kwargs):
            sent.update(kwargs["headers"], url=url)
            reply = Reply()
            reply.text = "\ufeffUser-agent: ClaudeBot\r\nDisallow: /\r\n"
            reply.content = reply.text.encode("utf-8")
            return reply

    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", Session)
    assert "ClaudeBot" in cycles.off_limits("https://example.org/grants")
    assert sent["url"] == "https://example.org/robots.txt" and sent["Accept"].startswith("text/plain")


def test_the_crawl_delay_is_waited_across_redirects(monkeypatch):
    """robots.txt and a page, each sent from http to https and one to the www. twin: every follow-up waits."""
    now, asked = [1000.0], []
    hops = {"http://example.org/robots.txt": "https://example.org/robots.txt",
            "http://example.org/grants": "https://www.example.org/grants"}

    class Session:
        def get(self, url, **kwargs):
            assert kwargs["allow_redirects"] is False
            asked.append((now[0], url))
            reply = Reply(hops.get(url), status=307 if url in hops else 200)
            reply.text, reply.content = "", b""
            return reply

    monkeypatch.setattr(cycles, "session", Session)
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: now[0],
                                                        sleep=lambda s: now.__setitem__(0, now[0] + s)))
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "_last_turn", {})
    monkeypatch.setitem(cycles.CRAWL_DELAYS, "example.org", 10.0)
    cycles.fetch_page("http://example.org/grants")
    assert [u for _, u in asked] == ["http://example.org/robots.txt", "https://example.org/robots.txt",
                                     "http://example.org/grants", "https://www.example.org/robots.txt",
                                     "https://www.example.org/grants"]
    assert all(b[0] - a[0] >= 10 for a, b in zip(asked, asked[1:]))


def paced(monkeypatch, robots_txt="", hops=()):
    """A fake clock and web: returns the (time, url) of every request. `hops` maps an address to its 307 target."""
    now, asked, hops = [1000.0], [], dict(hops)

    class Session:
        def get(self, url, **kwargs):
            asked.append((now[0], url))
            reply = Reply(hops.get(url), status=307 if url in hops else 200)
            reply.text, reply.content = robots_txt, robots_txt.encode()
            return reply

    monkeypatch.setattr(cycles, "session", Session)
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: now[0],
                                                        sleep=lambda s: now.__setitem__(0, now[0] + s)))
    monkeypatch.setattr(cycles, "_robots", {})
    return asked


def gaps(asked):
    return [b[0] - a[0] for a, b in zip(asked, asked[1:])]


def test_an_unlisted_host_gets_three_seconds_between_requests_redirects_included(monkeypatch):
    asked = paced(monkeypatch, hops={"http://www.county.example/grants": "https://www.county.example/grants"})
    assert "www.county.example" not in cycles.CRAWL_DELAYS
    cycles.fetch_page("http://www.county.example/grants")
    assert [u for _, u in asked] == ["http://www.county.example/robots.txt", "http://www.county.example/grants",
                                     "https://www.county.example/robots.txt", "https://www.county.example/grants"]
    assert gaps(asked) == [3, 3, 3]


def test_a_longer_robots_delay_wins_on_every_request_to_the_host_and_its_twin(monkeypatch):
    asked = paced(monkeypatch, "User-agent: *\nCrawl-delay: 10\n",
                  {"https://slow.example/a": "https://www.slow.example/a"})
    cycles.fetch_page("https://slow.example/a")
    # the twin's robots.txt, the follow-up itself and the first page after robots.txt all wait what the host asked
    assert len(asked) == 4 and gaps(asked) == [10, 10, 10]


def test_parallel_workers_queue_on_one_host_and_not_across_hosts(monkeypatch):
    slept = []
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: 1000.0, sleep=slept.append))
    urls = ["https://one.example/a", "http://www.one.example/b", "https://one.example/c", "https://www.one.example/d",
            "https://two.example/", "https://three.example/"]
    with ThreadPoolExecutor(len(urls)) as pool:
        list(pool.map(cycles.wait_turn, urls))
    assert sorted(slept) == [3, 6, 9]


def serving(monkeypatch, answer):
    """Every robots.txt request gets `answer`: a (status, text) pair, or an exception to raise. Nothing else may be
    asked for."""
    asked = []

    class Session:
        def get(self, url, **kwargs):
            assert url.endswith("/robots.txt"), url
            asked.append(url)
            if isinstance(answer, Exception):
                raise answer
            reply = Reply(status=answer[0])
            reply.text = answer[1]
            reply.content = answer[1].encode("utf-8")
            return reply

    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", Session)
    return asked


@pytest.mark.parametrize("answer", [
    (403, "Access Denied"), (401, ""), (503, ""), (500, ""), (429, ""), (406, ""), (202, ""),
    requests.Timeout(), requests.ConnectionError(), requests.exceptions.SSLError(), requests.TooManyRedirects(),
    (200, "#" * (cycles.MAX_ROBOTS_BYTES + 1)),
    (200, "<!DOCTYPE html>\n<html><body>Please verify you are a person</body></html>"),
    (200, "\ufeff\r\n  <html><head><title>Not found</title></head></html>"),
], ids=["403", "401", "503", "500", "429", "406", "202", "timeout", "refused", "bad-certificate", "redirect-loop",
        "too-big", "html-page", "html-after-blank-lines"])
def test_a_robots_txt_that_cant_be_read_puts_the_site_off_limits(monkeypatch, answer):
    asked = serving(monkeypatch, answer)
    url = "https://example.org/grants"
    assert cycles.off_limits(url) == "robots.txt could not be read"
    assert cycles.get(url) is None
    assert watch.read(url) == {"s": "blocked", "why": "robots.txt could not be read"}
    assert cycles.check(url, date(2026, 11, 25)) == {"s": "error"}
    assert asked == ["https://example.org/robots.txt"]  # asked once, and no try over plain http


@pytest.mark.parametrize("status", [404, 410])
def test_a_site_with_no_robots_txt_has_no_rules(monkeypatch, status):
    serving(monkeypatch, (status, "<html>Not found</html>"))
    assert cycles.off_limits("https://example.org/grants") is None


def test_a_large_robots_txt_is_read_to_the_end(monkeypatch):
    serving(monkeypatch, (200, "# filler\n" * 80_000 + "User-agent: *\nDisallow: /grants\n"))
    assert not cycles.allowed("https://example.org/grants")
    assert cycles.allowed("https://example.org/about")


def test_an_empty_robots_txt_has_no_rules(monkeypatch):
    serving(monkeypatch, (200, ""))
    assert cycles.off_limits("https://example.org/grants") is None


@pytest.mark.parametrize("host", [
    "hayswood.org", "gvfoundation.org", "pbaf.org", "wfacf.org", "cfwtx.org",
    # the policy scan of November 28 (docs/policy-scan.md)
    "wacf.org", "plantersemc.com", "cfnf.org", "ngcf.org", "meadowsnewfoundation.org",
    "cfsga.net", "lreci.coop",
    "collier.gov", "portal.ct.gov", "virginiahumanities.org",
    # the second policy pass of November 29 (docs/policy-scan.md)
    "arts.wa.gov", "commerce.wa.gov", "fortmyers.gov", "gulfcoastcf.org", "hfuw.org", "jwbpinellas.org",
    "polkfl.gov", "uwcf.org", "pinellas.gov", "pascocountyfl.gov", "4culture.org", "clarkcountynv.gov",
    "council.nyc.gov", "cscbroward.org", "dallascityhall.com", "hcfl.gov", "iowaattorneygeneral.gov",
    "jcod.lacounty.gov", "mih.ohio.gov", "ohioattorneygeneral.gov", "sarasotaarts.org", "agency.e-cimpact.com",
    "bradentonpd.com", "childrensboard.org", "cms1files.revize.com", "fldoe.org", "ilsos.gov", "myfloridalegal.com",
    "scgov.net", "s3.us-east-1.amazonaws.com", "ohiohistory.org", "unitedwaysuncoast.org", "orlando.gov",
    "arts.nd.gov", "tnartscommission.org", "humanitiesiowa.submittable.com",
    # batch 5 holds
    "kentcountyde.gov", "cbtrust.org", "foundationhoc.org", "cfgcr.org", "fcfpartnership.org", "safdn.org",
    "frederickcountygives.org", "lancfound.org",
    # company pages, PA Humanities and the California portal
    "walmart.org", "walmart.com", "publixcharities.org", "publix.com", "truistfoundation.org", "truist.com", "td.com", "albertsonscompanies.com",
    "thekrogerco.com", "duke-energy.com", "mosaicco.com", "target.com", "bankofamerica.com", "pahumanities.org", "grants.ca.gov",
    # batch 6 holds
    "lapaz.gov", "skagway.org", "wrangell.com", "azarts.gov", "azhumanities.org", "swcommunityfoundation.org",
    "hawaiicommunityfoundation.org", "athertonfamilyfoundation.org", "sfca.hawaii.gov", "hta.hawaii.gov",
    "portal.ehawaii.gov", "hihumanities.org", "oha.org", "idahocf.org", "rockymountainpower.net",
    # batch 7 holds
    "indianahumanities.org", "lillyendowment.org", "indianalandmarks.org", "midnebfoundation.org", "nebcommfound.org",
    "nppd.com", "southernpd.com", "custerpower.com", "springview-ne.com", "coppershores.org", "uwsn.org",
    "lincolncountynv.org",
    # batch 8 holds
    "nhcf.org", "nhhumanities.org", "rihumanities.org", "deuelcountycommunityfoundation.org",
    "parkstonareafoundation.com",
    # batch 10 holds
    "cthumanities.org", "cthealth.org", "ctbarfdn.org", "southeasternillinois.org", "landmarks.org",
    "danehansenfoundation.org", "heartlandcommunityfoundation.org", "gnwkcf.org", "mwenergy.com", "swifoundation.org",
    "smifoundation.org", "mvec.net", "cfsww.org"])
def test_a_held_host_is_refused_and_no_entry_points_at_it(monkeypatch, host):
    robots(monkeypatch, "")  # fails the test if anything is requested
    for url in (f"https://{host}/grants", f"https://www.{host}/grants"):
        assert "only Ren can lift the hold" in cycles.blocked_by_terms(url) and cycles.off_limits(url)
    for path in local.LOCAL.glob("local-??.json"):
        for e in json.loads(path.read_text(encoding="utf-8"))["programs"]:
            for url in filter(None, (e.get("url"), e.get("web"))):
                at = urlparse(url).hostname
                assert at != host and not at.endswith("." + host), (path.name, e["slug"])


def test_a_host_asking_a_huge_delay_is_skipped_not_waited_for(monkeypatch):
    asked = paced(monkeypatch, "User-agent: *\nCrawl-delay: 86400\n", {})
    assert "more than 120 seconds" in cycles.off_limits("https://huge.example/a")
    assert len(asked) == 1  # robots.txt only



def test_a_host_asking_exactly_120_seconds_is_read_and_waited_for(monkeypatch):
    asked = paced(monkeypatch, "User-agent: *\nCrawl-delay: 120\n")
    cycles.fetch_page("https://limit.example/a")
    assert len(asked) == 2 and gaps(asked) == [120]


def test_a_refused_twins_huge_delay_does_not_stall_the_other_name(monkeypatch):
    slept = []
    clock = [1000.0]

    def sleep(s):
        slept.append(s)
        clock[0] += s

    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: clock[0], sleep=sleep))
    huge = SimpleNamespace(crawl_delay=lambda agent: 86400)
    monkeypatch.setitem(cycles._robots, "https://www.twin.example", (huge, []))
    cycles.wait_turn("https://www.twin.example/robots.txt")
    cycles.wait_turn("https://twin.example/a")
    assert slept == [cycles.MAX_DELAY]


KINDS = {"terms bar", "site said no", "site error", "program could not read"}


def test_every_host_in_the_held_file_is_refused_without_a_request_and_no_entry_points_at_one(monkeypatch):
    robots(monkeypatch, "")  # fails the test if anything is requested
    for host, held in cycles.HELD_HOSTS.items():
        assert host == host.lower().removeprefix("www.") and held["kind"] in KINDS, host
        assert held["why"].startswith("held: ") and held["why"].endswith("; only Ren can lift the hold"), host
        for url in (f"https://{host}/x", f"https://www.{host}/x", f"http://a.b.{host}/x"):
            assert cycles.blocked_by_terms(url) and cycles.off_limits(url), url
    for path in local.LOCAL.glob("local-??.json"):
        for e in json.loads(path.read_text(encoding="utf-8"))["programs"]:
            for url in filter(None, (e.get("url"), e.get("web"))):
                labels = urlparse(url).hostname.split(".")
                assert not any(".".join(labels[i:]) in cycles.HELD_HOSTS for i in range(len(labels))), (path.name, url)


def test_a_held_file_entry_covers_subdomains_and_whole_names_only(monkeypatch):
    monkeypatch.setattr(cycles, "HELD_HOSTS", {"held.example": {"why": "held: x; only Ren can lift the hold"}})
    for url in ("https://held.example/", "https://WWW.Held.Example./a", "https://give.apply.held.example/"):
        assert cycles.blocked_by_terms(url) == "held: x; only Ren can lift the hold", url
    assert cycles.blocked_by_terms("https://notheld.example/") is None
    assert cycles.blocked_by_terms("https://held.example.org/") is None


@pytest.mark.parametrize("text", [
    None, "", "{", "[]", "{}", '{"hosts": {}}', '{"hosts": {"a.example": {"why": "held"}}}',
    '{"hosts": {"A.Example": {"why": "only Ren can lift the hold"}}}', '{"hosts": {"a.example": "x"}}',
], ids=["missing", "empty", "cut-off", "a-list", "no-hosts", "none-held", "no-wording", "capitals", "not-a-record"])
def test_a_missing_or_broken_held_file_stops_the_program(tmp_path, text):
    path = tmp_path / "held-hosts.json"
    if text is not None:
        path.write_text(text, encoding="utf-8")
    with pytest.raises((OSError, ValueError, KeyError, TypeError, AttributeError)):
        cycles.load_held(path)


def test_a_crawl_delay_written_before_any_user_agent_line_is_kept(monkeypatch):
    lines = ["Crawl-delay: 10", "User-agent: *", "Disallow: /private"]
    rp = cycles.robotparser.RobotFileParser()
    rp.parse(lines)
    slept, clock = [], [1000.0]
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: clock[0], sleep=slept.append))
    monkeypatch.setitem(cycles._robots, "https://early.example", (rp, lines))
    cycles.wait_turn("https://early.example/a")
    cycles.wait_turn("https://early.example/b")
    assert slept == [10.0]
    long = ["Crawl-delay: 300", "User-agent: *"]
    rp = cycles.robotparser.RobotFileParser()
    rp.parse(long)
    monkeypatch.setitem(cycles._robots, "https://slow.example", (rp, long))
    assert "more than 120 seconds" in cycles.off_limits("https://slow.example/a")


def test_another_bots_crawl_delay_asks_nothing_of_us():
    lines = ["User-agent: Bingbot", "Crawl-delay: 300", "", "User-agent: *", "Crawl-delay: 5"]
    rp = cycles.robotparser.RobotFileParser()
    rp.parse(lines)
    assert cycles._asked_delay((rp, lines)) == 5
