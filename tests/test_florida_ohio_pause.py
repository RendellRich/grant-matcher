"""While the registry marks Florida and Ohio "paused" (grantmatch/states.py), no job asks their hosts for anything,
and their refresh jobs still succeed by republishing the last published files unchanged. No network: sessions are
faked and every real socket connection fails the test."""
import gzip
import json
import re
import shlex
import socket
import sys
from datetime import date
from urllib.parse import urlparse

import numpy as np
import pytest
import requests

from grantmatch import cycles, embed, export_web, florida, freshness, illinois, ohio, skipped, states, watch

from test_illinois_pause import Answer, Session

ROOT = export_web.LOCAL.parent
HOSTS = {"FL": ["apps.fldfs.com", "myfloridacfo.com"],
         "OH": ["api.obm.ohio.gov", "grants.ohio.gov", "grantsportal.ohio.gov"]}
ALL = [h for hosts in HOSTS.values() for h in hosts]
ADDRESSES = [florida.BASE + "catalog.aspx", "https://www.myfloridacfo.com/required/terms-of-site-use",
             "http://myfloridacfo.com/x", ohio.LIST, ohio.SITE, ohio.DETAIL.format("abc")]
FETCHED = "2026-11-28T14:50+00:00"


@pytest.fixture(autouse=True)
def florida_paused(monkeypatch):
    """Florida's pause was lifted 2026-12-01; these tests are about the pause switch, so they put it back for the test."""
    monkeypatch.setitem(states.STATES["FL"], "paused",
                        {"why": "because its terms bar copying and republishing; held while permission is decided",
                         "hosts": HOSTS["FL"]})


def gz(obj) -> bytes:
    return gzip.compress(json.dumps(obj).encode("utf-8"))


def program(pid, url):
    return {"id": pid, "title": f"Reading Grant {pid}", "agency": "Agency", "objectives": "Literacy.", "subjects": "",
            "url": url, "closes": None, "nonprofit_eligible": True, "earmark": False, "assistance": "Grant"}


FILES = {
    "florida.json.gz": gz({"fetched_at": FETCHED, "fiscal_year": "2026-2027",
                           "programs": [program("fl-1", florida.BASE + "searchCatalogResultsDetail.aspx?id=1")]}),
    "ohio.json.gz": gz({"fetched_at": FETCHED, "state": "OH", "programs": [program("oh-1", ohio.DETAIL.format("a"))]}),
    "skipped-ohio.json.gz": gz({"fetched_at": FETCHED, "rows": [{"source": "ohio", "id": "oh-9", "name": "Old",
                                                                 "reason": "no_title"}]}),
}


def release():
    return Session({export_web.RELEASE + n: Answer(content=raw) for n, raw in FILES.items()}, default=Answer(404))


def theirs(asked):
    return [u for u in asked if any(h in (urlparse(u).hostname or "") for h in ALL)]


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError(f"a real connection was tried: {args[:2]}")

    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)


class Forbidden:
    """An adapter's own session: any use of it fails the test."""

    def __getattr__(self, name):
        raise AssertionError(f"the adapter's session was used: {name}")


def test_the_registry_pauses_both_states_hosts_and_says_why():
    assert states.check() == []
    for code, hosts in HOSTS.items():
        assert states.STATES[code]["paused"]["hosts"] == hosts
    for url in ADDRESSES:
        assert states.paused_host(url), url
    assert "terms bar copying and republishing; held while permission is decided" in states.paused_host(ADDRESSES[0])
    assert "robots.txt could not be read (certificate error)" in states.paused_host(ohio.LIST)
    for code in HOSTS:
        assert "state's written OK" not in states.STATES[code]["paused"]["why"]


@pytest.mark.parametrize("workflow, adapter, wanted", [
    ("refresh-florida.yml", florida, ["build/florida.json.gz", "build/florida.npz"]),
    ("refresh-ohio.yml", ohio, ["build/ohio.json.gz", "build/ohio.npz", "build/skipped-ohio.json.gz"]),
])
def test_each_refresh_job_succeeds_and_republishes_the_same_data(tmp_path, monkeypatch, capsys, workflow, adapter, wanted):
    """The adapter and embed commands exactly as the workflow runs them; what is left over talks only to GitHub."""
    text = (ROOT / ".github" / "workflows" / workflow).read_text(encoding="utf-8")
    commands = [shlex.split(c)[2:] for c in re.findall(r"run: (python -m grantmatch\.\S+ .+)", text)]
    assert [c[0] for c in commands] == [adapter.__name__, "grantmatch.embed"]
    assert text.count("python -m") == 2 and not any(h in text for h in ALL)
    uploads = re.search(r"gh release upload data-latest (.+?) --clobber", text).group(1).split()
    assert uploads == wanted
    session = release()
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(adapter, "session", Forbidden())
    monkeypatch.setattr(illinois, "session", session)
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    for module, command in zip((adapter, embed), commands):
        monkeypatch.setattr(sys, "argv", command)
        module.main()
    published = [u for u in uploads if not u.endswith(".npz")]
    for u in published:  # byte for byte what was published, old fetched_at and all
        assert (tmp_path / u).read_bytes() == FILES[u.removeprefix("build/")]
    assert embed.load(tmp_path / uploads[1]).keys() == {"fl-1" if adapter is florida else "oh-1"}
    assert session.asked == [export_web.RELEASE + u.removeprefix("build/") for u in published]
    assert not theirs(session.asked)
    said = capsys.readouterr().out
    assert "paused" in said and FETCHED in said


@pytest.mark.parametrize("adapter", [florida, ohio])
@pytest.mark.parametrize("answer", [Answer(500), Answer(404), requests.ConnectionError("down"),
                                    Answer(content=gz({"fetched_at": FETCHED, "programs": []}))],
                         ids=["server error", "no copy anywhere", "no connection", "no programs"])
def test_without_the_published_file_the_run_fails_and_writes_nothing(tmp_path, monkeypatch, adapter, answer):
    monkeypatch.setattr(illinois, "LOCAL", tmp_path / "no-snapshot")
    monkeypatch.setattr(adapter, "session", Forbidden())
    monkeypatch.setattr(illinois, "session", Session(default=answer))
    with pytest.raises(Exception):
        adapter.build(tmp_path / "build" / "out.json.gz")
    assert not (tmp_path / "build").exists()  # the job stops here, so the release keeps its files


def test_no_shipped_code_asks_their_hosts_for_anything(monkeypatch):
    web = Session()
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", lambda: web)
    for url in ADDRESSES:  # the page watch, the website check, the freshness link check and the crawler under them
        assert "is paused" in cycles.off_limits(url), url  # not even robots.txt
        assert freshness.host_delay(url) == 0.0
        assert freshness.link_reading(url)["s"] == "blocked"
        assert watch.read(url)["s"] == "blocked"
        assert cycles.get(url) is None and cycles.check(url, date(2026, 11, 29)) == {"s": "error"}
    assert web.asked == []
    start = "https://agency.example.org/grant"
    web = Session({start: Answer(302, headers={"location": ohio.SITE}),
                   "https://agency.example.org/robots.txt": Answer(404)})
    with pytest.raises(cycles.OffLimits, match="paused"):
        cycles.fetch_page(start)
    assert not theirs(web.asked)


def test_the_freshness_check_asks_them_nothing_and_says_the_pause_is_why(monkeypatch):
    web = Session(default=Answer(content=b""))
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", lambda: web)
    monkeypatch.setattr(freshness, "MAX_PAGES", 10_000)
    planned = []

    def linker(urls):
        mine = theirs(urls)
        planned.extend(mine)
        return freshness.check_links(mine, sleep=lambda s: None)

    result = freshness.check(None, {}, date(2026, 12, 20), release=lambda name, head=False: FILES.get(name),
                             linker=linker)
    assert {states.STATES["FL"]["pages"][0], states.STATES["OH"]["pages"][0], ohio.DETAIL.format("a")} <= set(planned)
    assert web.asked == []
    assert all(result["memory"]["links"][u]["s"] == "blocked" for u in planned)
    for code in HOSTS:
        line = next(x for x in result["text"].splitlines() if f"`state:{code}`" in x and "days old" in x)
        assert f"Reading is paused {states.STATES[code]['paused']['why']}. This is expected." in line


def test_the_skipped_report_reads_only_files_on_disk(tmp_path, monkeypatch):
    for name, raw in FILES.items():
        (tmp_path / name).write_bytes(raw)
    monkeypatch.setattr(requests.Session, "request", lambda *a, **k: pytest.fail("the report made a request"))
    monkeypatch.setattr(sys, "argv", ["skipped", "--parts", str(tmp_path), "--florida", str(tmp_path / "florida.json.gz"),
                                      "--ohio", str(tmp_path / "ohio.json.gz"), "--csv", str(tmp_path / "out.csv"),
                                      "--md", str(tmp_path / "out.md")])
    skipped.main()
    assert (tmp_path / "out.csv").stat().st_size > 0


def test_the_export_marks_both_as_paused_and_keeps_their_data_date(tmp_path, monkeypatch):
    monkeypatch.setattr(export_web, "LOCAL_ONLY", True)
    monkeypatch.setattr(export_web, "fetch", lambda name, local=None: FILES.get(name))
    monkeypatch.setattr(export_web, "foundation_states", lambda: [])
    monkeypatch.setattr(export_web.corporate, "load", lambda: {})
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    monkeypatch.setattr(embed, "embed_query", lambda text: np.ones(384, dtype=np.float32))
    monkeypatch.setattr(sys, "argv", ["export_web", str(tmp_path), "--local"])
    export_web.main()
    meta = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))
    assert meta["florida"] == "2026-2027" and meta["florida_paused"] == states.STATES["FL"]["paused"]["why"]
    assert meta["programs"]["OH"]["paused"] == states.STATES["OH"]["paused"]["why"]
    assert meta["programs"]["OH"]["updated"] == FETCHED
    exported = json.loads(gzip.decompress((tmp_path / "florida.json.gz").read_bytes()))
    assert exported["fetched_at"] == FETCHED and "fl-1" in [r["id"] for r in exported["records"]]
