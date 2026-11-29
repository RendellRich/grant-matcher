"""North Dakota's and Tennessee's arts sites are held (docs/policy-scan.md): nothing asks them for anything, and
their adapters republish the last published files unchanged. No network: sessions are faked."""
import gzip
import json

import pytest

from grantmatch import cycles, export_web, illinois, northdakota, refresh_states, states, tennessee

from test_illinois_pause import Answer, Session

HELD = {"ND": (northdakota, "arts.nd.gov"), "TN": (tennessee, "tnartscommission.org")}
FETCHED = "2026-11-26T08:54+00:00"


@pytest.mark.parametrize("code", HELD)
def test_nothing_asks_a_held_agency_site(monkeypatch, code):
    adapter, host = HELD[code]
    web = Session()
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", lambda: web)
    assert states.STATES[code]["paused"]["hosts"] == [host]
    for url in (*states.STATES[code]["pages"], adapter.LIST, f"https://{host}/x", f"https://www.{host}/x"):
        assert states.paused_host(url) and cycles.off_limits(url), url
        assert "only Ren can lift the hold" in cycles.blocked_by_terms(url), url
    assert web.asked == []


@pytest.mark.parametrize("code", HELD)
def test_the_weekly_job_keeps_the_old_file_and_date_without_asking_the_agency(tmp_path, monkeypatch, code):
    adapter, host = HELD[code]
    name = states.STATES[code]["file"]
    data = gzip.compress(json.dumps({"fetched_at": FETCHED, "programs": [{"id": "x-1"}]}).encode("utf-8"))
    release = Session({export_web.RELEASE + f"{name}.json.gz": Answer(content=data)}, default=Answer(404))
    monkeypatch.setattr(illinois, "session", release)
    monkeypatch.setattr(illinois, "LOCAL", tmp_path / "no-snapshot")
    web = Session()
    monkeypatch.setattr(cycles, "session", lambda: web)
    done, failed = refresh_states.refresh(tmp_path, [code])
    assert (done, failed) == ([code], {})
    assert (tmp_path / f"{name}.json.gz").read_bytes() == data  # unchanged, old fetched_at and all
    assert web.asked == [] and not [u for u in release.asked if host in u]


@pytest.mark.parametrize("code", HELD)
def test_the_shipped_snapshot_is_what_gets_republished(tmp_path, monkeypatch, code):
    adapter, _ = HELD[code]
    name = states.STATES[code]["file"]
    monkeypatch.setattr(illinois, "session", Session(default=Answer(404)))
    out = tmp_path / f"{name}.json.gz"
    assert adapter.build(out) > 0
    assert out.read_bytes() == (export_web.LOCAL / f"{name}.json.gz").read_bytes()
