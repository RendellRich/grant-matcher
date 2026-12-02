"""The HTTP status the refresh jobs already get is kept, with no new request: the weekly funder website check (cycles.py), the
Florida catalog refresh (florida.py) and the Grants.gov API calls (fetch.py). It reaches meta.json and changes.json as counts."""
import gzip
import json
from datetime import date

import pytest
import requests

from grantmatch import cycles, export_web, fetch, florida
from test_pii import leaks, planted

TODAY = date(2026, 12, 2)


class Page:
    def __init__(self, status=200, text="<html><body>Applications are open. Apply by January 15, 2027.</body></html>"):
        self.status_code, self.ok, self.url = status, status < 400, "https://example.org/grants"
        self.headers, self.encoding, self.text = {"content-type": "text/html"}, "utf-8", text
        self.content = text.encode()

    def iter_content(self, n):
        yield self.content

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def asking(monkeypatch, *answers):
    """fetch_page answers in turn: a Page, or an exception to raise."""
    asked = []
    queue = list(answers)

    def fetch_page(url, **kw):
        asked.append(url)
        got = queue.pop(0)
        if isinstance(got, Exception):
            raise got
        return got

    monkeypatch.setattr(cycles, "fetch_page", fetch_page)
    monkeypatch.setattr(cycles, "allowed", lambda url: True)
    return asked


def test_a_site_that_answers_404_is_recorded_with_its_status(monkeypatch):
    asking(monkeypatch, Page(404, ""), Page(404, ""))  # https, then the plain http second try
    assert cycles.check("https://example.org/", TODAY) == {"s": "error", "h": 404}


def test_a_site_that_never_answers_is_status_0(monkeypatch):
    asking(monkeypatch, requests.ConnectionError(), requests.ConnectionError())
    assert cycles.check("https://example.org/", TODAY) == {"s": "error", "h": 0}


def test_a_page_that_opens_carries_its_status_and_the_same_reading_as_before(monkeypatch):
    asking(monkeypatch, Page(200))
    got = cycles.check("https://example.org/", TODAY)
    assert got["h"] == 200 and got["s"] in ("open", "deadline") and "h" not in cycles.classify("Applications are open.", TODAY)


def test_the_home_pages_status_is_kept_when_a_second_page_is_read(monkeypatch):
    home = ('<html><body>Our giving. <a href="/grants">Grant guidelines</a></body></html>')
    asking(monkeypatch, Page(200, home), Page(500, ""))
    monkeypatch.setattr(cycles, "grants_page", lambda raw, base: "https://example.org/grants")
    assert cycles.check("https://example.org/", TODAY)["h"] == 200


def test_a_site_that_is_off_limits_was_not_asked_and_has_no_status(monkeypatch):
    asking(monkeypatch, cycles.OffLimits("robots.txt keeps this crawler out"))
    monkeypatch.setattr(cycles, "allowed", lambda url: False)  # and no plain http second try
    assert cycles.check("https://example.org/", TODAY) == {"s": "error"}


def test_the_export_stamps_only_the_funders_whose_site_is_gone_or_down(monkeypatch):
    sites = {"checked_at": "2026-12-01T10:00:00+00:00", "sites": {
        "1": {"s": "error", "h": 404}, "2": {"s": "error", "h": 0}, "3": {"s": "error", "h": 503}, "4": {"s": "error", "h": 403},
        "5": {"s": "open", "h": 200, "u": "https://a.org"}, "6": {"s": "error"}, "7": {"s": "error", "h": 429}}}
    monkeypatch.setattr(export_web, "SITES", [sites])
    assert export_web.website_failures() == {"1": 404, "2": 0, "3": 503}
    assert export_web.website_cycles() == {"5": {"s": "open", "u": "https://a.org", "at": "2026-12-01"}}  # no "h" on a card
    assert export_web.website_http() == {"checked_at": "2026-12-01", "2xx": 1, "4xx": 3, "5xx": 1, "none": 1}


# ---------------- Florida and Grants.gov ----------------

class Reply:
    def __init__(self, status, text="", payload=None):
        self.status_code, self.text, self._payload = status, text, payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"{self.status_code}", response=self)

    def json(self):
        return self._payload


def test_the_florida_refresh_keeps_the_status_of_every_page_it_read(monkeypatch, tmp_path):
    page = "<html>State Project Title\nA Reading Program\nAgency\nDepartment of Reading\nApplicant Type\nNonprofit\nReturn To Top</html>"
    answers = {"1": Reply(200, page), "2": Reply(404), "3": Reply(200, page), "4": Reply(200, page), "5": Reply(200, page),
               "6": Reply(200, page), "7": Reply(200, page), "8": Reply(200, page), "9": Reply(200, page), "10": Reply(200, page),
               "11": Reply(200, page), "12": Reply(200, page), "13": Reply(200, page), "14": Reply(200, page), "15": Reply(200, page),
               "16": Reply(200, page), "17": Reply(200, page), "18": Reply(200, page), "19": Reply(200, page), "20": Reply(200, page),
               "21": Reply(200, page)}

    class Session:
        def post(self, url, **kw):
            return Reply(200, " ".join(f"searchCatalogResultsDetail.aspx?id={i}" for i in answers))

        def get(self, url, **kw):
            return answers[url.rsplit("=", 1)[1]]

    monkeypatch.setattr(florida, "session", Session())
    monkeypatch.setattr(florida, "PAUSE_SECONDS", 0)
    monkeypatch.setitem(florida.STATES["FL"], "paused", None)
    out = tmp_path / "florida.json.gz"
    florida.build(out)
    payload = json.loads(gzip.decompress(out.read_bytes()))
    assert payload["http"] == {"list": 200, "detail": {"200": 20, "404": 1}}
    assert payload["count"] == 20  # the 404 is a skipped page, as before


def test_the_grants_gov_refresh_keeps_the_status_of_each_endpoint(monkeypatch, tmp_path):
    hit = {"id": 7, "number": "N-1", "title": "A Grant", "agencyCode": "HHS", "agency": "Health", "oppStatus": "posted", "closeDate": "01/15/2027"}
    calls = []

    class Session:
        def post(self, url, json=None, **kw):
            calls.append(url.rsplit("/", 1)[1])
            if url.endswith("search2"):
                return Reply(200, payload={"errorcode": 0, "data": {"oppHits": [hit], "hitCount": 1}})
            if len([c for c in calls if c == "fetchOpportunity"]) == 1:
                return Reply(429)  # one throttled try, then it answers
            return Reply(200, payload={"errorcode": 0, "data": {"synopsis": {"responseDate": "01/15/2027"}, "cfdas": [{"cfdaNumber": "93.1"}]}})

    monkeypatch.setattr(fetch, "session", Session())
    monkeypatch.setattr(fetch.time, "sleep", lambda s: None)
    out = tmp_path / "opportunities.json.gz"
    fetch.build(out)
    payload = json.loads(gzip.decompress(out.read_bytes()))
    assert payload["api_status"] == {"fetchOpportunity": {"200": 1, "429": 1}, "search2": {"200": 1}}
    assert payload["count"] == 1


def test_a_refresh_that_could_not_reach_the_api_counts_status_0(monkeypatch):
    class Session:
        def post(self, *a, **k):
            raise requests.ConnectionError()

    monkeypatch.setattr(fetch, "session", Session())
    monkeypatch.setattr(fetch.time, "sleep", lambda s: None)
    fetch.STATUS.clear()
    with pytest.raises(RuntimeError):
        fetch._post("search2", {})
    assert dict(fetch.STATUS["search2"]) == {"0": 4}


def test_the_status_files_hold_no_text_from_a_record():
    """Statuses are numbers and fixed words, so there is nothing for the scrub to take out; check a made-up payload anyway."""
    payload = {"api_status": {"search2": {"200": 3}}, "http": {"list": 200, "detail": {"200": 4}}, "sites": {"1": {"s": "error", "h": 404}}}
    assert not leaks(payload, "status") and not planted(json.dumps(payload))
