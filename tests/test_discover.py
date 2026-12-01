"""grantmatch/discover.py with made-up sites. No network: every answer is passed in, and an unlisted address fails."""
import json
import os
import time
from datetime import date

import pytest

from grantmatch import cycles, discover, funders

TODAY = date(2026, 11, 29)
SITE = "https://county.example"
ROBOTS = f"{SITE}/robots.txt"
HOME = f"{SITE}/"
PRIVACY = f"{SITE}/privacy"
GRANTS = f"{SITE}/grants"

MENU = '<ul><li><a href="/news">News</a></li><li><a href="/about">About the county</a></li><li><a href="/parks">Parks and recreation</a></li>' \
       '<li><a href="/roads">Roads and bridges</a></li><li><a href="/grants">Grants</a></li></ul>'
FILLER = "".join(f"<p>The county office is open on weekdays and answers questions about topic {i}.</p>" for i in range(12))
PLAIN = "".join(f"<p>This privacy policy explains what information the county keeps, part {i}.</p>" for i in range(12))


def page(body, title="A page"):
    return f"<html><head><title>{title}</title></head><body>{MENU}{body}</body></html>"


def home(links='<a href="/privacy">Privacy Policy</a>'):
    return page(FILLER + links, "Example County")


def policy(extra="", body=PLAIN):
    return page(body + f"<p>{extra}</p>", "Privacy Policy")


GRANT = page("<p>Nonprofit grants: applications are due January 8, 2027.</p>" + FILLER, "Community Grants")


class Answer:
    def __init__(self, status, body="", headers=None):
        self.status_code, self.body = status, body.encode()
        self.headers = {"content-type": "text/html", **(headers or {})}
        self.is_redirect = "location" in self.headers and status in (301, 302, 303, 307, 308)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def iter_content(self, size):
        yield self.body


@pytest.fixture
def web(monkeypatch):
    """The pretend web: web.pages maps an address to (status, body, headers); web.asked and web.slept record."""
    class Web:
        pages = {ROBOTS: (200, "User-agent: *\nDisallow: /admin/\n", {"content-type": "text/plain"}),
                 HOME: (200, home()), PRIVACY: (200, policy()), GRANTS: (200, GRANT)}
        asked: list = []
        slept: list = []

        def get(self, url, **kwargs):
            assert kwargs.get("allow_redirects") is False
            self.asked.append(url)
            if url == ROBOTS:
                self.headers.append(kwargs["headers"]["User-Agent"])
            return Answer(*self.pages[url])

    fake = Web()
    fake.pages, fake.asked, fake.slept, fake.headers = dict(Web.pages), [], [], []
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", lambda: fake)
    monkeypatch.setattr(discover.time, "sleep", fake.slept.append)
    return fake


def visit(tmp_path, url=HOME, **kwargs):
    seed = {"state": "GA", "site": "county.example", "url": url, "counties": ["Bibb"], "kinds": ["county government"]}
    return discover.visit(seed, tmp_path / "cache", TODAY, **kwargs)


def test_the_order_is_robots_home_policy_then_grants(web, tmp_path):
    result, found = visit(tmp_path)
    assert web.asked == [ROBOTS, HOME, PRIVACY, GRANTS]
    assert [e["kind"] for e in result["events"]] == ["robots", "home", "policy", "grant"]
    assert result["verdict"] == "ALLOWED" and result["policy_urls"] == [PRIVACY]
    assert found == [{"state": "GA", "counties": ["Bibb"], "host": "county.example", "url": GRANTS,
                      "title": "Community Grants", "words": found[0]["words"],
                      "found": {"s": "deadline", "d": "2027-01-08", "q": found[0]["found"]["q"]},
                      "verdict": "ALLOWED", "policy_urls": [PRIVACY]}]
    assert "grants" in found[0]["words"]


def test_a_grant_page_cannot_be_asked_for_before_the_verdict(web, tmp_path):
    host = discover.Host("county.example", tmp_path)
    with pytest.raises(RuntimeError):
        host.page(GRANTS, "grant")
    assert web.asked == []


def test_no_policy_linked(web, tmp_path):
    web.pages[HOME] = (200, home(""))
    result, found = visit(tmp_path)
    assert result["verdict"] == "NO-POLICY" and web.asked == [ROBOTS, HOME, GRANTS] and len(found) == 1


@pytest.mark.parametrize("changes, verdict, last", [
    ({ROBOTS: (403, "")}, "REFUSED", ROBOTS),
    ({ROBOTS: (500, "")}, "REFUSED", ROBOTS),
    ({ROBOTS: (200, "<html>Sign in</html>")}, "REFUSED", ROBOTS),
    ({ROBOTS: (302, "", {"location": "https://login.example/"})}, "REFUSED", ROBOTS),
    ({ROBOTS: (200, "User-agent: ClaudeBot\nDisallow: /\n")}, "REFUSED", ROBOTS),
    ({ROBOTS: (200, "User-agent: *\nDisallow: /privacy\n")}, "REFUSED", HOME),
    ({HOME: (401, "")}, "REFUSED", HOME),
    ({HOME: (429, "")}, "REFUSED", HOME),
    ({HOME: (500, "")}, "UNREAD", HOME),
    ({HOME: (200, "<html><div id=app></div><script>render()</script></html>")}, "UNREAD", HOME),
    ({HOME: (200, page("<p>Just a moment...</p>", "Just a moment..."))}, "UNREAD", HOME),
    ({HOME: (301, "", {"location": "https://elsewhere.example/"})}, "UNREAD", HOME),
    ({HOME: (200, home('<a href="/files/privacy.pdf">Privacy Policy</a>'))}, "UNREAD", HOME),
    ({HOME: (200, home('<a href="/DocumentCenter/View/12">Terms of Use</a>'))}, "UNREAD", HOME),
    ({HOME: (200, home('<a href="#">Privacy Policy</a>'))}, "UNREAD", HOME),
    ({HOME: (200, home("<button>Terms &amp; Services</button>"))}, "UNREAD", HOME),
    ({HOME: (200, home("<p>See our Privacy Policy.</p>"))}, "UNREAD", HOME),
    ({HOME: (200, home('<a href="https://state.example/privacy">Privacy</a>'))}, "UNREAD", HOME),
    ({HOME: (200, home() + "<p>No part of this site may be reproduced.</p>")}, "BAR", HOME),
    ({HOME: (200, home('<a href="/#privacy">Privacy Policy</a>'))}, "UNREAD", HOME),
    ({PRIVACY: (404, "")}, "UNREAD", PRIVACY),
    ({PRIVACY: (403, "")}, "REFUSED", PRIVACY),
    ({PRIVACY: (200, "%PDF", {"content-type": "application/pdf"})}, "UNREAD", PRIVACY),
    ({PRIVACY: (200, policy(body="<div id=app></div>"))}, "UNREAD", PRIVACY),
    ({PRIVACY: (200, policy("This site is governed by the University of Georgia Privacy Policy."))}, "UNREAD", PRIVACY),
    ({PRIVACY: (200, policy('<a href="https://other.example/terms">Terms</a>'))}, "UNREAD", PRIVACY),
    ({PRIVACY: (200, policy("Content is for your personal, non-commercial use only."))}, "BAR", PRIVACY),
    ({PRIVACY: (200, "x" * (cycles.MAX_BYTES + 1))}, "UNREAD", PRIVACY),
])
def test_every_refusal_stops_the_host(web, tmp_path, changes, verdict, last):
    web.pages.update(changes)
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == (verdict, []), result["reason"]
    assert web.asked[-1] == last and GRANTS not in web.asked
    assert result["reason"]


def test_a_policy_linked_from_a_policy_is_read_before_any_grant_page(web, tmp_path):
    web.pages[PRIVACY] = (200, policy('<a href="/terms">Terms of Use</a> <a href="#cookies">Privacy</a><i id=cookies></i>'))
    web.pages[f"{SITE}/terms"] = (200, policy("You agree not to use robots on this site."))
    result, _ = visit(tmp_path)
    assert result["verdict"] == "BAR" and web.asked == [ROBOTS, HOME, PRIVACY, f"{SITE}/terms"]


def test_a_refusal_on_a_grant_page_drops_the_host(web, tmp_path):
    web.pages[GRANTS] = (429, "")
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("REFUSED", [])


def test_a_new_policy_on_a_grant_page_drops_the_host(web, tmp_path):
    web.pages[GRANTS] = (200, GRANT.replace("</body>", '<a href="/grant-terms">Terms and Conditions</a></body>'))
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("UNREAD", []) and web.asked[-1] == GRANTS


@pytest.mark.parametrize("location", ["https://portal.example/apply", f"{SITE}/apply.pdf"])
def test_a_grant_link_that_redirects_off_site_or_to_a_file_is_not_followed(web, tmp_path, location):
    web.pages[GRANTS] = (302, "", {"location": location})
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("ALLOWED", []) and web.asked[-1] == GRANTS


def test_a_bar_notice_on_a_grant_page_drops_the_host(web, tmp_path):
    web.pages[GRANTS] = (200, GRANT.replace("</body>", "<p>This content may not be reproduced.</p></body>"))
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("BAR", [])


def test_county_news_is_not_a_bar_on_a_home_page():
    assert discover.site_notice("Harvest Festival this weekend. Commercial vehicles only. Tickets sold online only.") is None
    assert discover.site_notice("All content is for personal use only.")


def test_a_file_is_never_asked_for(web, tmp_path):
    web.pages[HOME] = (200, home().replace('href="/grants"', 'href="/grants.pdf"'))
    visit(tmp_path)
    assert web.asked == [ROBOTS, HOME, PRIVACY]
    for url in (f"{SITE}/a.docx", f"{SITE}/DocumentCenter/View/9", f"{SITE}/get?file=a.pdf", f"{SITE}/x/download"):
        assert discover.is_file(url)


@pytest.mark.parametrize("robots, delay", [
    ("", 3), ("User-agent: *\nCrawl-delay: 10\n", 10), ("Crawl-delay: 7\nUser-agent: *\nDisallow:\n", 7),
    ("User-agent: *\nRequest-rate: 1/20\n", 20),
])
def test_the_crawl_delay_is_waited_before_every_page(web, tmp_path, robots, delay):
    web.pages[ROBOTS] = (200, robots)
    visit(tmp_path)
    assert len(web.slept) == 3 and all(delay - 1 < s <= delay for s in web.slept)


def test_www_twins_share_one_delay_and_the_projects_own_delays_count(web, tmp_path, monkeypatch):
    monkeypatch.setitem(cycles.CRAWL_DELAYS, "www.county.example", 30.0)
    twin = "https://www.county.example"
    web.pages[HOME] = (301, "", {"location": twin + "/"})
    web.pages[twin + "/robots.txt"] = web.pages[ROBOTS]
    web.pages[twin + "/"] = (200, home(""))
    web.pages[twin + "/grants"] = (200, GRANT)
    result, found = visit(tmp_path)
    assert result["verdict"] == "NO-POLICY" and found and web.asked[:4] == [ROBOTS, HOME, twin + "/robots.txt", twin + "/"]
    assert len(web.slept) == 4 and all(29 < s <= 30 for s in web.slept)


def test_the_delay_is_waited_between_an_http_307_and_its_https_follow_up(web, tmp_path):
    plain = "http://county.example"
    web.pages[HOME] = (307, "", {"location": plain + "/home"})
    web.pages[plain + "/robots.txt"] = (307, "", {"location": ROBOTS + "?plain"})
    web.pages[ROBOTS + "?plain"] = web.pages[ROBOTS]
    web.pages[plain + "/home"] = (307, "", {"location": f"{SITE}/home"})
    web.pages[f"{SITE}/home"] = (200, home(""))
    visit(tmp_path)
    assert f"{SITE}/home" in web.asked
    assert len(web.slept) == len(web.asked) - 1 and all(2 < s <= 3 for s in web.slept)


def test_an_absurd_crawl_delay_refuses_rather_than_waits(web, tmp_path):
    web.pages[ROBOTS] = (200, "User-agent: *\nCrawl-delay: 86400\n")
    assert visit(tmp_path)[0]["verdict"] == "REFUSED" and web.asked == [ROBOTS]


def test_the_cap_limits_requests_per_host(web, tmp_path):
    result, found = visit(tmp_path, cap=2)  # home and the policy, no room for a grant page
    assert result["verdict"] == "ALLOWED" and found == [] and web.asked == [ROBOTS, HOME, PRIVACY]
    web.asked.clear()
    assert visit(tmp_path / "other", cap=1)[0]["verdict"] == "UNREAD"
    assert web.asked == [ROBOTS, HOME]
    assert discover.CAP == 8


def test_no_address_is_asked_twice(web, tmp_path):
    first = visit(tmp_path)[1]
    web.asked.clear()
    result, found = visit(tmp_path)
    assert web.asked == [] and found == first and all(e["cached"] for e in result["events"])


@pytest.mark.parametrize("url", [
    "https://www.nc.gov/", "https://hayswood.org/", "https://sub.pinellas.gov/", "https://omb.illinois.gov/",
    "https://uwwa.org/", "https://www.charlottecountyfl.gov/", "https://www.facebook.com/somefund",
    "https://sites.google.com/view/fund",
])
def test_held_blocked_paused_and_check_by_hand_seeds_are_never_asked(web, tmp_path, url):
    seed = {"state": "GA", "site": discover.site_of(url), "url": url, "counties": ["Bibb"], "kinds": []}
    visited, found, refused = discover.run([seed], 5, tmp_path, TODAY)
    assert (visited, found, web.asked) == ([], [], [])
    assert refused[0]["verdict"] == "SKIPPED" and refused[0]["reason"]


def test_the_run_stops_at_the_limit_and_writes_its_files(web, tmp_path):
    seed = {"state": "GA", "site": "county.example", "url": HOME, "counties": ["Bibb"], "kinds": []}
    second = {**seed, "site": "second.example", "url": "https://second.example/"}
    visited, found, _ = discover.run([seed, second], 1, tmp_path, TODAY)
    assert len(visited) == 1 and "https://second.example/robots.txt" not in web.asked
    assert json.loads((tmp_path / "candidates.json").read_text(encoding="utf-8")) == found
    assert json.loads((tmp_path / "evidence.json").read_text(encoding="utf-8"))[0]["events"][0]["kind"] == "robots"


def test_the_command_needs_a_limit_and_keeps_out_of_data(tmp_path):
    from grantmatch import local

    for argv in (["--state", "GA", "--out", str(tmp_path)],
                 ["--state", "GA", "--limit", "0", "--out", str(tmp_path)],
                 ["--state", "GA", "--limit", "1", "--out", str(local.LOCAL / "found")]):
        with pytest.raises(SystemExit) as e:
            discover.main(argv)
        assert e.value.code == 2


def test_seeds_are_gap_counties_one_per_website():
    places = funders.Places({"GA": {"Bibb": ["Macon"], "Clarke": ["Athens"]}})
    units = [{"state": "GA", "kind": "county", "web": "www.bibb.example", "county_area": "BIBB", "name": "Bibb"},
             {"state": "GA", "kind": "county", "web": "clarke.example", "county_area": "CLARKE", "name": "Clarke"},
             {"state": "GA", "kind": "municipal", "web": "athens.example", "county_area": "CLARKE", "name": "Athens"}]
    fund = {"ein": "1", "kind": "Community foundation", "state": "GA", "city": "Macon", "website": "WWW.CF.EXAMPLE/GRANTS",
            "recipient_states": {"GA": 3}, "grant_count": 3, "sample_grants": []}
    got = discover.seeds("GA", {"Bibb"}, places, units, [fund, {**fund, "ein": "2", "kind": "Public foundation",
                                                               "website": "public.example"},
                                                        {**fund, "ein": "3", "kind": "United Way or federated fund",
                                                         "website": "uw.example"}])
    assert [(s["url"], s["counties"], s["kinds"]) for s in got] == [
        ("https://www.bibb.example/", ["Bibb"], ["county government"]),
        ("https://www.cf.example/", ["Bibb"], ["community foundation"]),
        ("https://uw.example/", ["Bibb"], ["United Way"])]


SEED = {"state": "GA", "site": "county.example", "url": HOME, "counties": ["Bibb"], "kinds": []}


@pytest.mark.parametrize("link", ['<a href="/grants/policies">Grant Policies and Deadlines</a>',
                                  '<a href="/legal-aid-grants">Legal Aid Grants</a>'])
def test_a_grant_link_is_never_asked_for_as_a_policy(web, tmp_path, link):
    web.pages[HOME] = (200, home('<a href="/privacy">Privacy Policy</a> ' + link))
    result, found = visit(tmp_path)
    assert (result["verdict"], found, web.asked) == ("UNREAD", [], [ROBOTS, HOME, PRIVACY])
    # A listed grants path is read as the site root, and a home page that redirects to one is not followed.
    web.asked.clear()
    web.pages[HOME] = (301, "", {"location": "/grants/home"})
    result = visit(tmp_path / "other", url=f"{SITE}/grants/apply")[0]
    assert (result["verdict"], web.asked) == ("UNREAD", [ROBOTS, HOME])


def test_only_links_that_name_a_policy_page_are_asked_for(web, tmp_path):
    web.pages[HOME] = (200, home('<a href="/illegal-dumping">Illegal dumping</a> <a href="/legal-aid">Legal aid</a> '
                                 '<a href="/board-policies">Board policies</a>'))
    web.pages[GRANTS] = web.pages[GRANTS][0], GRANT.replace("</body>", '<a href="/illegal-dumping">Dumping</a></body>')
    result, found = visit(tmp_path)
    assert result["verdict"] == "NO-POLICY" and found and web.asked == [ROBOTS, HOME, GRANTS]
    for url, words in ((PRIVACY, ""), (f"{SITE}/x", "Terms of Use"), (f"{SITE}/legal", ""),
                       (f"{SITE}/x", "Disclaimer"), (f"{SITE}/termsofuse.php", ""), (f"{SITE}/policies", "")):
        assert discover.names_policy(url, words), (url, words)


def test_the_verdict_is_on_disk_before_the_first_grant_request(web, tmp_path):
    seen = []

    def get(url, **kwargs):
        if url == GRANTS:
            seen.extend(json.loads((tmp_path / "evidence.json").read_text(encoding="utf-8")))
            raise KeyError("boom")
        return Answer(*web.pages[url])

    web.get = get
    visited = discover.run([SEED], 1, tmp_path, TODAY)[0]
    assert [(r["verdict"], r["policy_urls"]) for r in seen] == [("ALLOWED", [PRIVACY])]
    assert len(visited) == 1 and visited[0]["verdict"] == "UNREAD" and "boom" in visited[0]["reason"]


def test_a_bot_check_in_a_grant_page_body_stops_the_host(web, tmp_path):
    web.pages[GRANTS] = (200, page("<p>Please verify you are a human to apply for grants.</p>", "county.example"))
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("UNREAD", [])


def test_refused_hosts_are_never_asked_again(web, tmp_path, monkeypatch):
    for host in ("broward.org", "nyc.gov", "www.library.ca.gov", "phila.gov", "crt.louisiana.gov", "aaacf.org"):
        assert discover.skip_reason(f"https://{host}/", set()), host
    listed = tmp_path / "refused-hosts.json"
    listed.write_text('{"hosts": {}}', encoding="utf-8")
    monkeypatch.setattr(discover, "REFUSED_HOSTS", listed)
    web.pages[HOME] = (403, "")
    discover.run([SEED], 1, tmp_path / "out", TODAY)
    web.asked.clear()
    web.pages[HOME] = (200, home())
    # The same folder honours it without being told, and keeps the record.
    visited, _, refused = discover.run([SEED], 1, tmp_path / "out", TODAY)
    assert (visited, web.asked) == ([], []) and [r["verdict"] for r in refused] == ["REFUSED"]
    assert json.loads((tmp_path / "out" / "evidence.json").read_text(encoding="utf-8"))[0]["host"] == "county.example"
    # Once persisted, so does any other folder.
    discover.persist(refused, TODAY)
    visited, _, refused = discover.run([SEED], 1, tmp_path / "new", TODAY)
    assert (visited, web.asked, refused[0]["verdict"]) == ([], [], "SKIPPED")


# Shapes from held hosts: a .doc behind "here" (cfwtx), a footer filled by script (clarkcountynv, dallascityhall).
@pytest.mark.parametrize("changes", [
    {PRIVACY: (200, policy('You can find our Privacy Policy <a href="/_files/a.doc?dn=Privacy%20Policy.doc">here</a>.'))},
    {PRIVACY: (200, policy('Our terms are available <a href="https://parent.example/x">here</a>.'))},
    {PRIVACY: (200, policy('<a href="/files/full.pdf">The whole statement</a>'))},
    {HOME: (200, home("") + "<footer></footer><script src=/f.js></script>")},
    {HOME: (200, home("") + '<div class="mp-footer" id="dch-footer" role="contentinfo">  </div>')},
    {HOME: (200, home() + "<footer><script>draw()</script></footer>")},
])
def test_a_policy_that_may_be_unseen_stops_the_host(web, tmp_path, changes):
    web.pages.update(changes)
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("UNREAD", []) and GRANTS not in web.asked


def test_a_file_in_the_site_menu_does_not_stop_a_policy(web, tmp_path):
    report = '<a href="/files/annual.pdf">Annual report</a>'
    web.pages[HOME] = (200, home('<a href="/privacy">Privacy Policy</a> ' + report))
    web.pages[PRIVACY] = (200, policy(report))
    assert visit(tmp_path)[0]["verdict"] == "ALLOWED"


def test_a_cached_policy_expires(web, tmp_path):
    visit(tmp_path)
    old = time.time() - 31 * 24 * 3600
    for path in (tmp_path / "cache").iterdir():
        os.utime(path, (old, old))
    web.asked.clear()
    visit(tmp_path)
    assert web.asked == [ROBOTS, HOME, PRIVACY, GRANTS]


def test_the_agent_says_what_this_crawl_is_and_robots_rules_still_match_it(web, tmp_path):
    assert "discovery check of public grant pages" in discover.AGENT and "RendellRich/grant-matcher" in discover.AGENT
    web.pages[ROBOTS] = (200, "User-agent: grant-matcher\nDisallow: /\n")
    assert visit(tmp_path)[0]["verdict"] == "REFUSED"
    assert web.headers == [discover.AGENT]


# The kinds of wording that got hosts removed or held (docs/policy-scan.md, grantmatch/cycles.py BLOCKED_HOSTS).
@pytest.mark.parametrize("words", [
    "Content is for your personal, non-commercial use only.",
    "Our material may not be copied without permission.",
    "Electronic data harvesting that hurts performance may result in loss of access.",
    "You may not use any robot, spider or other automatic device to access the site.",
    "Scraping is not allowed.",
    "No automated means may be used to access this site without our written permission.",
    "You agree not to: reproduce, duplicate or resell any part of the service.",
    "You may not:. Copy the material.",
    "Reproduction of this material without express written consent is prohibited.",
    "Commercial use is prohibited without prior written consent.",
    "Information may be viewed for non-commercial purposes.",
    "You may view and print pages for personal use.",
    "We recommend that you contact our webmaster before using any content.",
    "You may not exploit this information for commercial purposes.",
    "Do not put this content into any information retrieval system.",
    "Links that use its content require written consent.",
    "You may not link to this site without permission.",
    "Permission is required before linking.",
    "Site materials may not be used without written permission.",
    "Use the site only for its lawful, intended purposes.",
    "Deep linking is forbidden.",
    "Users may not harvest or collect e-mail addresses.",
    "Any other use requires the express written permission of the County.",
    "Users are not to copy any material from this site.",
    "It is unlawful to copy this content.",
    "The use of any device to monitor or gather content from this site is not allowed.",
    "Please obtain our approval before using photographs or text.",
    "Linking to this website is by permission.",
    "You may print one copy of any page for your own reference.",
    "You may not: access the site in any manner that sends more requests than a human can.",
])
def test_bar_wording(words):
    assert discover.barred("Welcome to our site. " + words + " Thank you.")


@pytest.mark.parametrize("words", [
    "We do not sell or share your personal information.",
    "Your information will not be distributed without your consent.",
    "Cookies cannot be used to run programs.",
    "The county does not endorse linked sites and cannot guarantee their content.",
    "Information on this site is public and may be copied and distributed freely.",
    "Unauthorized attempts to change information on this server are punishable.",
])
def test_ordinary_privacy_wording_is_not_a_bar(words):
    assert discover.barred(words) is None


@pytest.mark.parametrize("words, yes", [
    ("This site is governed by the University of Virginia's Privacy Policy.", True),
    ("Its privacy statement follows the King County privacy policy.", True),
    ("Your use is also subject to our Acceptable Use Policy.", True),
    ("Please see the State of Ohio privacy statement.", True),
    ("The County's terms also apply here.", True),
    ("Your use of this site is governed by these terms.", False),
    ("This agreement is governed by the laws of Georgia.", False),
    ("This site is covered by this Privacy Policy.", False),
])
def test_a_policy_that_defers_to_another(words, yes):
    assert bool(discover.defers(words)) is yes


@pytest.mark.parametrize("label", ["Legal & Policies", "Accessibility & Legal", "Legal Disclosures", "Policy Statement",
                                   "Usage Policy", "Policies and Procedures", "Rules of Use", "Website Agreement", "T&Cs"])
def test_terms_under_another_name_are_read_before_any_grant_page(web, tmp_path, label):
    web.pages[HOME] = (200, home(f'<a href="/privacy">Privacy Policy</a> <a href="/p-two">{label}</a>'))
    web.pages[f"{SITE}/p-two"] = (200, policy("Robots and spiders are not allowed on this site."))
    result, found = visit(tmp_path)
    assert result["verdict"] == "BAR" and not found


def test_a_policy_in_a_frame_is_unread(web, tmp_path):
    web.pages[PRIVACY] = (200, policy('<iframe src="/files/terms.pdf"></iframe>'))
    result, found = visit(tmp_path)
    assert result["verdict"] == "UNREAD" and not found


@pytest.mark.parametrize("title", ["One moment, please", "Pardon Our Interruption"])
def test_more_bot_checks(title):
    assert discover.BOT_CHECK.search(title)


@pytest.mark.parametrize("sentence", [
    "This site is provided solely for your own information.",
    "Content may be used with prior written permission.",
    "The material is licensed only for your personal viewing.",
    "Unauthorised use is a violation.",
])
def test_more_bar_wording(sentence):
    assert discover.ALWAYS.search(sentence)


def test_all_rights_reserved_alone_is_not_a_bar():
    assert not discover.ALWAYS.search("All rights reserved.")


def test_a_policy_in_an_unquoted_frame_is_unread(web, tmp_path):
    web.pages[PRIVACY] = (200, policy("<iframe src=/files/terms.pdf></iframe>"))
    result, found = visit(tmp_path)
    assert result["verdict"] == "UNREAD" and not found


# ---------------- the run budget ----------------

def two_hosts(web):
    """county.example (4 requests with robots.txt) and a copy of it at second.example."""
    for url, answer in list(web.pages.items()):
        web.pages[url.replace("county.example", "second.example")] = answer
    return [SEED, {**SEED, "site": "second.example", "url": "https://second.example/"}]


@pytest.mark.parametrize("budget, verdicts, candidates", [
    (1, ["STOPPED"], 0),  # robots.txt counts; no verdict yet
    (3, ["ALLOWED"], 0),  # stopped before the grant page: the verdict stands
    (6, ["ALLOWED", "STOPPED"], 1),  # the budget is the run's, not the host's
])
def test_the_run_stops_at_its_request_budget(web, tmp_path, capsys, budget, verdicts, candidates):
    visited, found, refused = discover.run(two_hosts(web), 2, tmp_path, TODAY, max_requests=budget)
    assert len(web.asked) == budget and [r["verdict"] for r in visited] == verdicts and len(found) == candidates
    assert refused == []  # a host cut off by the budget is not turned down, so it can't be persisted as refused
    assert "STOPPED: the run reached its budget" in capsys.readouterr().out
    for name, rows in (("evidence", visited), ("candidates", found), ("refused", refused)):
        assert json.loads((tmp_path / f"{name}.json").read_text(encoding="utf-8")) == rows


def test_a_run_that_uses_exactly_its_budget_is_not_stopped(web, tmp_path, capsys):
    visited = discover.run(two_hosts(web), 2, tmp_path, TODAY, max_requests=8)[0]
    assert len(web.asked) == 8 and [r["verdict"] for r in visited] == ["ALLOWED", "ALLOWED"]
    assert "STOPPED" not in capsys.readouterr().out


def test_cached_answers_cost_nothing_and_a_cache_can_be_shared(web, tmp_path):
    cache = tmp_path / "cache"
    discover.run([SEED], 1, tmp_path / "GA", TODAY, cache=cache)
    web.asked.clear()
    visited = discover.run([SEED], 1, tmp_path / "SC", TODAY, max_requests=1, cache=cache)[0]
    assert web.asked == [] and visited[0]["verdict"] == "ALLOWED" and not (tmp_path / "SC" / "cache").exists()


def test_a_large_limit_has_to_be_said_twice(tmp_path, monkeypatch):
    base = ["--state", "GA", "--out", str(tmp_path)]
    monkeypatch.setattr(discover.export_web, "fetch", lambda *a: None)  # stops the run before any seed
    assert discover.MAX_REQUESTS == 400
    for extra in (["--limit", "51"], ["--limit", "1", "--max-requests", "0"]):
        with pytest.raises(SystemExit) as e:
            discover.main(base + extra)
        assert e.value.code == 2
    for extra in (["--limit", "50"], ["--limit", "51", "--i-know-this-is-large"]):
        with pytest.raises(SystemExit, match="no community foundation file"):
            discover.main(base + extra)


# ---------------- terms a policy page names ----------------

# From lancfound.org's privacy page as saved on 2026-11-29 (a short excerpt).
LANCFOUND = ("<p>LCCF will not transfer your personal information to third parties without your consent, except under "
             "the following limited conditions: (a) we have your consent to share the information; or (d) as required "
             "by law or to enforce our Terms of Use.</p>")


@pytest.mark.parametrize("words, name", [
    (LANCFOUND, "Terms of Use"),
    ("<p>For the rest, see our User Agreement.</p>", "User Agreement"),
    ("<p>Our Terms and Conditions explain the rest.</p>", "Terms of Use"),
    ("<p>Read the Acceptable Use rules as well.</p>", "Acceptable Use"),
])
def test_a_policy_naming_terms_nobody_linked_is_unread(web, tmp_path, words, name):
    web.pages[PRIVACY] = (200, page(PLAIN + words, "Privacy Policy"))
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("UNREAD", []) and GRANTS not in web.asked
    assert f"names a {name} that no link read covers" in result["reason"]


@pytest.mark.parametrize("home_links, privacy_links", [
    ('<a href="/privacy">Privacy Policy</a>', '<a href="/terms">Terms of Use</a>'),  # linked by the policy itself
    ('<a href="/privacy">Privacy Policy</a> <a href="/terms">Site rules and terms</a>', ""),  # linked on the home page
])
def test_terms_a_policy_names_and_that_are_read_do_not_stop_it(web, tmp_path, home_links, privacy_links):
    web.pages[HOME] = (200, home(home_links))
    web.pages[PRIVACY] = (200, page(PLAIN + LANCFOUND + privacy_links, "Privacy Policy"))
    web.pages[f"{SITE}/terms"] = (200, policy("These Terms of Use apply to visitors."))
    result, found = visit(tmp_path)
    assert result["verdict"] == "ALLOWED" and found and f"{SITE}/terms" in web.asked


# ---------------- hosts only part of which may be read, and framesets ----------------

@pytest.mark.parametrize("url", ["https://artscouncil.ky.gov/", "https://www.artscouncil.ky.gov/grants/x",
                                 "https://dcjs.virginia.gov/", "https://www.dcjs.virginia.gov/"])
def test_a_host_only_partly_readable_is_never_asked(web, tmp_path, url):
    assert "only the pages under" in discover.skip_reason(url, set())
    site = discover.site_of(url)
    with pytest.raises(discover.Stop, match="only the pages under") as e:
        discover.Host(site, tmp_path).page(f"https://{site}/", "home")
    assert e.value.verdict == "REFUSED" and web.asked == []


def test_a_policy_in_a_frameset_is_unread(web, tmp_path):
    web.pages[PRIVACY] = (200, policy('<frameset><frame src="/files/terms.htm"></frameset>'))
    result, found = visit(tmp_path)
    assert (result["verdict"], found) == ("UNREAD", []) and "frame" in result["reason"]


def test_a_footer_naming_an_agreement_on_every_page_is_unread(web, tmp_path):
    footer = "<p>All visitors accept our User Agreement. Thank you.</p>"
    web.pages[HOME] = (200, home(footer + '<a href="/privacy">Privacy Policy</a>'))  # the same sentence on both pages
    web.pages[PRIVACY] = (200, policy(footer))
    result, found = visit(tmp_path)
    assert result["verdict"] == "UNREAD" and not found



def test_a_site_with_a_hand_kept_entry_is_not_visited():
    assert "hand-kept entry" in discover.skip_reason("https://cfbr.org/", set())
    assert discover.skip_reason("https://new-foundation.example/", set()) is None


@pytest.mark.parametrize("script, verdict", [
    ('var banner = {"link":"<a href=\\"#\\">Cookie Policy</a>"};', "UNREAD"),
    ('document.write("<a href=/privacy-policy/>Privacy Policy</a>")', "UNREAD"),
    ('var settings = {"termsOfService": true, "privacyPolicy": true};', "NO-POLICY")])
def test_a_policy_named_only_in_script_on_a_home_with_no_policy_link_is_unread(web, tmp_path, script, verdict):
    web.pages[HOME] = (200, home("<a href=\"/news\">News</a>") + f"<script>{script}</script>")
    result, found = visit(tmp_path)
    assert result["verdict"] == verdict, result["reason"]
