"""foundation-states.json (EIN to state, public, for the email guard) and the "_old_after" stamp on every exported record."""
import copy
import gzip
import io
import json
import re
import sys

import numpy as np

from grantmatch import embed, export_web, server_data
from grantmatch.freshness import MAX_DAYS
from test_pii import FOUNDATION, PROGRAM, leaks, planted

FETCHED = "2026-11-19T14:50+00:00"


def run_export(tmp_path, monkeypatch):
    other = {**copy.deepcopy(FOUNDATION), "ein": "888888888", "state": "GA", "name": "OTHER FUND", "city": "ATLANTA"}
    odd = {**copy.deepcopy(FOUNDATION), "ein": "Jordan Sample 813-555-0147", "state": "c/o Jordan"}  # junk that must not be shipped
    foundations = gzip.compress(json.dumps({"fetched_at": FETCHED, "foundations": [copy.deepcopy(FOUNDATION), other, odd]}).encode())
    buf = io.BytesIO()
    np.savez(buf, ids=np.array([FOUNDATION["ein"], "888888888", odd["ein"]]), vecs=np.ones((3, 384), dtype=np.float16))
    il = gzip.compress(json.dumps({"fetched_at": FETCHED, "state": "IL", "count": 1, "programs": [
        {"id": "il-1", "title": "Reading Grant", "agency": "Agency", "objectives": "Literacy.", "subjects": "", "url": "https://example.org/1",
         "closes": None, "nonprofit_eligible": True, "applicant_types": "Nonprofit organizations"}]}).encode())
    files = {"illinois.json.gz": il, "foundations-FL.json.gz": foundations, "foundations-FL.npz": buf.getvalue()}
    monkeypatch.setitem(export_web.STATES["FL"], "held", {"since": "2026-11-30", "why": "x"})
    monkeypatch.setattr(export_web, "fetch", lambda name, local=None: files.get(name))
    monkeypatch.setattr(export_web, "foundation_states", lambda: ["FL"])
    monkeypatch.setattr(export_web.corporate, "load", lambda: {})
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    monkeypatch.setattr(embed, "embed_query", lambda text: np.ones(384, dtype=np.float32))
    monkeypatch.setattr(sys, "argv", ["export_web", str(tmp_path), "--local"])
    export_web.main()


def test_the_export_writes_ein_and_state_and_nothing_else(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    got = json.loads((tmp_path / "foundation-states.json").read_text(encoding="utf-8"))
    assert got == {"888888888": "GA", "999999999": "FL"}  # a record's own state; the malformed pair is not shipped
    assert all(re.fullmatch(r"\d{9}", e) and re.fullmatch(r"[A-Z]{2}", s) for e, s in got.items())
    assert not leaks(got, "foundation-states") and not planted(json.dumps(got))


def test_the_file_is_one_of_the_small_public_files_and_goes_up_with_the_rest(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    assert server_data.PUBLIC.match("foundation-states.json") and server_data.UPLOAD.match("foundation-states.json")
    site = tmp_path / "site"
    assert "foundation-states.json" in server_data.copy_public(tmp_path, site)


def test_every_exported_record_says_after_how_many_days_its_source_is_old(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    read = lambda name: json.loads(gzip.decompress((tmp_path / f"{name}.json.gz").read_bytes()))["records"]
    assert {r["_old_after"] for r in read("foundations-FL")} == {MAX_DAYS["monthly"]} == {45}
    il = read("programs-IL")  # Illinois has a daily job; the hand-kept entries beside its calls have 90
    assert {r["_old_after"] for r in il if not r["id"].startswith("local-")} == {MAX_DAYS["daily"]} == {3}
    hand = [r for r in read("florida") if r["id"].startswith("local-")]
    assert hand and {r["_old_after"] for r in hand} == {90}


def test_the_limits_are_the_ones_docs_freshness_lists():
    old = export_web.old_after
    assert old("federal", {"id": "1"}) == 3 and old("florida", {"id": "fl-1"}) == 10 and old("programs-WV", {"id": "wv-1"}) == 10
    assert old("programs-NY", {"id": "ny-1"}) == 14 and old("programs-MO", {"id": "mo-1"}) == 14  # no refresh job: 14
    assert old("programs-GA", {"id": "local-ga-x"}) == 90 and old("foundations-FL", {"ein": "1"}) == 45
    assert old("programs-CA", {"id": "ca-1"}) == 3
    text = (export_web.LOCAL.parent / "docs" / "freshness.md").read_text(encoding="utf-8")
    for row in ("| Federal grants |", "| Florida catalog |", "| Private and community foundations |", "| Hand-kept files and company programs |"):
        assert row in text
