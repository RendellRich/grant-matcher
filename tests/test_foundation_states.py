"""foundation-states.json (EIN to state, public, for the email guard) and the "_old_after" stamp on every exported record."""
import copy
import gzip
import io
import json
import re
import sys

import numpy as np

from datetime import date

from grantmatch import changes, embed, export_web, server_data
from grantmatch.freshness import MAX_DAYS
from test_pii import FOUNDATION, PROGRAM, leaks, planted

FETCHED = "2026-11-19T14:50+00:00"


def run_export(tmp_path, monkeypatch):
    other = {**copy.deepcopy(FOUNDATION), "ein": "888888888", "state": "GA", "name": "OTHER FUND", "city": "ATLANTA"}
    odd = {**copy.deepcopy(FOUNDATION), "ein": "Jordan Sample 813-555-0147", "state": "c/o Jordan"}  # junk that must not be shipped
    dashed = {**copy.deepcopy(FOUNDATION), "ein": "99-9999999", "kind": "Community foundation"}  # the same funder, written with a dash
    foundations = gzip.compress(json.dumps({"fetched_at": FETCHED, "foundations": [copy.deepcopy(FOUNDATION), other, odd, dashed]}).encode())
    sites = ({"checked_at": "2026-12-01T10:00:00+00:00", "sites": {
        odd["ein"]: {"s": "error", "h": 404}, "888888888": {"s": "error", "h": 503}}})
    buf = io.BytesIO()
    np.savez(buf, ids=np.array([FOUNDATION["ein"], "888888888", odd["ein"], dashed["ein"]]), vecs=np.ones((4, 384), dtype=np.float16))
    il = gzip.compress(json.dumps({"fetched_at": FETCHED, "state": "IL", "count": 1, "programs": [
        {"id": "il-1", "title": "Reading Grant", "agency": "Agency", "objectives": "Literacy.", "subjects": "", "url": "https://example.org/1",
         "closes": None, "nonprofit_eligible": True, "applicant_types": "Nonprofit organizations"}]}).encode())
    files = {"illinois.json.gz": il, "foundations-FL.json.gz": foundations, "foundations-FL.npz": buf.getvalue()}
    monkeypatch.setattr(export_web, "website_sites", lambda: sites)  # a --local run reads no release file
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


def test_a_funder_with_a_junk_ein_leaves_no_trace_in_the_cluster_the_also_line_or_changes_json(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    records = json.loads(gzip.decompress((tmp_path / "foundations-FL.json.gz").read_bytes()))["records"]
    assert len(records) == 3  # the dashed twin was merged; the junk-EIN funder is kept as a record of its own
    kept = {r["cluster"]: r for r in records}
    assert set(kept) >= {"ein:999999999", "ein:888888888"} and sum(k.startswith("rec:") for k in kept) == 1
    assert kept["ein:999999999"]["_also"] == [{"s": "Private foundation list", "k": "fdn:999999999"}]
    assert next(r for r in records if r["cluster"].startswith("rec:"))["_site_http"] == 404
    meta = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))
    assert meta["dedup"]["keys"] == ["fdn:999999999"]
    now = changes.current(tmp_path)
    result = changes.update(None, now, date(2026, 12, 2), changes.merged_into(tmp_path), meta["dedup"], meta["http"])
    shipped = {"cluster": [r["cluster"] for r in records], "also": [r.get("_also") for r in records], "dedup": meta["dedup"],
               "changes": result, "states": json.loads((tmp_path / "foundation-states.json").read_text(encoding="utf-8"))}
    assert not planted(json.dumps(shipped)) and "Jordan" not in json.dumps(shipped) and "813-555" not in json.dumps(shipped)
    assert not leaks(shipped, "shipped")
    assert all(re.fullmatch(r"fdn:\d{9}", k) for k in now["fdn"]) and now["fdn"]["fdn:888888888"] == {"d": None, "s": "open", "u": "2026-12-01"}
