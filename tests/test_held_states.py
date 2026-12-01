"""North Dakota's and Tennessee's state sources are held (docs/policy-scan.md): the calls read before are removed and
nothing asks the sites for anything. (Washington's was held too until Ren's policy change of November 30, 2026, which
lets a source whose terms bar only commercial use through, flagged; tests/test_state_catalogs.py.) No network:
sessions are faked."""
import gzip
import json
import sys

import pytest

from grantmatch import cycles, embed, export_web, refresh_states, skipped, states, washington

from test_illinois_pause import Session

HELD = {"ND": ("northdakota", "arts.nd.gov"), "TN": ("tennessee", "tnartscommission.org")}


@pytest.mark.parametrize("code", HELD)
def test_a_held_state_has_no_calls_to_publish_and_no_job_asks_its_site(monkeypatch, code):
    file, host = HELD[code]
    web = Session()
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "session", lambda: web)
    entry = states.STATES[code]
    assert entry["status"] == "html" and "held" in entry["source"] and "removed" in entry["source"]
    assert code not in states.STATE_PROGRAMS and code not in states.REPORT
    assert code not in refresh_states.weekly_states()
    assert not (export_web.LOCAL / f"{file}.json.gz").exists()
    for url in (f"https://{host}/x", f"https://www.{host}/x"):
        assert cycles.off_limits(url) and "only Ren can lift the hold" in cycles.blocked_by_terms(url), url
    assert web.asked == []
    by_hand = (export_web.LOCAL / "check-by-hand.json").read_text(encoding="utf-8")
    assert [e for e in json.loads(by_hand)["links"] if e["state"] == code and host in e["url"]]
    assert host in (export_web.LOCAL.parent / "docs/permission-requests.md").read_text(encoding="utf-8")


def test_the_friday_report_still_takes_a_held_states_options_and_leaves_its_calls_out(tmp_path, monkeypatch):
    (tmp_path / "parts").mkdir()
    old = tmp_path / "washington.json.gz"
    call = {"id": "wa-1", "title": "Held call", "nonprofit_eligible": False, "earmark": False, "agency": "X", "url": ""}
    old.write_bytes(gzip.compress(json.dumps({"programs": [call]}).encode()))
    argv = ["skipped", "--parts", str(tmp_path / "parts"), "--csv", str(tmp_path / "o.csv"), "--md", str(tmp_path / "o.md")]
    for name in skipped.HELD_SOURCES:
        argv += [f"--{name}", str(old)]
    monkeypatch.setattr(sys, "argv", argv)
    skipped.main()
    assert "Held call" not in (tmp_path / "o.md").read_text(encoding="utf-8")
