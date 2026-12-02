"""foundation-states.json (EIN to the files it ships in, public, for the email guard), meta.json "files" (a record count for every
data file) and the "_old_after" stamp on every exported record."""
import copy
import gzip
import io
import json
import re
import sys

import numpy as np

from datetime import date

from grantmatch import changes, embed, export_web, server_data
from grantmatch.dedup import ein_of
from grantmatch.freshness import MAX_DAYS
from test_pii import FOUNDATION, PROGRAM, leaks, planted

FETCHED = "2026-11-19T14:50+00:00"


def run_export(tmp_path, monkeypatch):
    other = {**copy.deepcopy(FOUNDATION), "ein": "888888888", "state": "GA", "name": "OTHER FUND", "city": "ATLANTA"}
    odd = {**copy.deepcopy(FOUNDATION), "ein": "Jordan Sample 813-555-0147", "state": "c/o Jordan"}  # junk that must not be shipped
    dashed = {**copy.deepcopy(FOUNDATION), "ein": "99-9999999", "kind": "Community foundation"}  # the same funder, written with a dash
    abroad = {**copy.deepcopy(FOUNDATION), "ein": "777777777", "state": "TX", "name": "TEXAS FUND", "city": "AUSTIN"}  # gives in Florida
    foundations = gzip.compress(json.dumps({"fetched_at": FETCHED, "foundations": [copy.deepcopy(FOUNDATION), other, abroad, odd, dashed]}).encode())
    georgia = gzip.compress(json.dumps({"fetched_at": FETCHED, "foundations": [copy.deepcopy(other)]}).encode())
    sites = ({"checked_at": "2026-12-01T10:00:00+00:00", "sites": {
        odd["ein"]: {"s": "error", "h": 404}, "888888888": {"s": "error", "h": 503}}})
    buf = io.BytesIO()
    np.savez(buf, ids=np.array([FOUNDATION["ein"], "888888888", "777777777", odd["ein"], dashed["ein"]]), vecs=np.ones((5, 384), dtype=np.float16))
    ga = io.BytesIO()
    np.savez(ga, ids=np.array(["888888888"]), vecs=np.ones((1, 384), dtype=np.float16))
    il = gzip.compress(json.dumps({"fetched_at": FETCHED, "state": "IL", "count": 1, "programs": [
        {"id": "il-1", "title": "Reading Grant", "agency": "Agency", "objectives": "Literacy.", "subjects": "", "url": "https://example.org/1",
         "closes": None, "nonprofit_eligible": True, "applicant_types": "Nonprofit organizations"}]}).encode())
    files = {"illinois.json.gz": il, "foundations-FL.json.gz": foundations, "foundations-FL.npz": buf.getvalue(),
             "foundations-GA.json.gz": georgia, "foundations-GA.npz": ga.getvalue()}
    monkeypatch.setattr(export_web, "website_sites", lambda: sites)  # a --local run reads no release file
    monkeypatch.setitem(export_web.STATES["FL"], "held", {"since": "2026-11-30", "why": "x"})
    monkeypatch.setattr(export_web, "fetch", lambda name, local=None: files.get(name))
    monkeypatch.setattr(export_web, "foundation_states", lambda: ["FL", "GA"])
    monkeypatch.setattr(export_web.corporate, "load", lambda: {})
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    monkeypatch.setattr(embed, "embed_query", lambda text: np.ones(384, dtype=np.float32))
    monkeypatch.setattr(sys, "argv", ["export_web", str(tmp_path), "--local"])
    export_web.main()


def test_the_export_writes_ein_and_files_and_nothing_else(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    got = json.loads((tmp_path / "foundation-states.json").read_text(encoding="utf-8"))
    # the files a record ships in, not the funder's own state; a funder in two files lists both, sorted; the malformed EIN is not shipped
    assert got == {"777777777": ["FL"], "888888888": ["FL", "GA"], "999999999": ["FL"]}
    assert all(re.fullmatch(r"\d{9}", e) and s == sorted(s) and all(re.fullmatch(r"[A-Z]{2}", x) for x in s) for e, s in got.items())
    assert not leaks(got, "foundation-states") and not planted(json.dumps(got))


def test_the_file_goes_to_the_bucket_and_never_onto_the_public_site(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    assert not server_data.PUBLIC.match("foundation-states.json") and server_data.UPLOAD.match("foundation-states.json")
    site = tmp_path / "site"
    assert "foundation-states.json" not in server_data.copy_public(tmp_path, site) and not (site / "foundation-states.json").exists()
    assert "meta.json" in server_data.copy_public(tmp_path, site)  # the small public files still go

    sent = []

    class Session:
        def post(self, url, json=None, **kw):
            sent.extend(json["names"])
            return type("R", (), {"raise_for_status": lambda self: None, "json": lambda self: {"links": {n: n for n in json["names"]}}})()

        def put(self, url, data=None, **kw):
            return type("R", (), {"ok": True, "status_code": 200})()

    server_data.upload(tmp_path, "https://ingest.example/x", "t", Session())
    assert "foundation-states.json" in sent  # it is uploaded with the rest
    workflow = (export_web.LOCAL.parent / ".github" / "workflows" / "deploy-site.yml").read_text(encoding="utf-8")
    assert "foundation-states" not in workflow and "cp export" not in workflow  # no workflow line copies it by name or by wildcard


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
    assert len(records) == 4  # the dashed twin was merged; the junk-EIN funder is kept as a record of its own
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


def test_a_funder_whose_home_state_is_not_the_files_state_is_listed_under_the_file(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    got = json.loads((tmp_path / "foundation-states.json").read_text(encoding="utf-8"))
    florida = json.loads(gzip.decompress((tmp_path / "foundations-FL.json.gz").read_bytes()))["records"]
    home = {ein_of(r): r["state"] for r in florida if ein_of(r)}
    assert home["777777777"] == "TX" and got["777777777"] == ["FL"]  # Texas funder, Florida file
    assert home["888888888"] == "GA" and got["888888888"] == ["FL", "GA"]  # Georgia funder, in both
    assert set(got) == {ein_of(r) for f in ("FL", "GA") for r in json.loads(gzip.decompress((tmp_path / f"foundations-{f}.json.gz").read_bytes()))["records"]
                        if ein_of(r)}  # every shipped funder with a real EIN, and no other


def test_meta_counts_the_records_of_every_data_file(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    files = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))["files"]
    shipped = {p.name for p in tmp_path.iterdir() if re.fullmatch(r"(?:federal|florida|programs-[A-Z]{2}|foundations-[A-Z]{2})\.json\.gz|(?:funders|nc)-[A-Z]{2}\.json", p.name)}
    assert shipped and set(files) == shipped and all(set(v) == {"records"} for v in files.values())
    for name, got in files.items():
        data = json.loads(gzip.decompress((tmp_path / name).read_bytes()) if name.endswith(".gz") else (tmp_path / name).read_bytes())
        assert got["records"] == len(data["records"] if isinstance(data, dict) else data), name
    assert files["foundations-FL.json.gz"]["records"] == 4 and files["foundations-GA.json.gz"]["records"] == 1
    assert not leaks(files, "files") and not planted(json.dumps(files))
    assert server_data.PUBLIC.match("meta.json")  # meta.json is already one of the public files


def test_a_file_counted_in_meta_is_the_count_after_the_dedup_pass(tmp_path, monkeypatch):
    run_export(tmp_path, monkeypatch)
    meta = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))
    assert meta["dedup"]["removed"] == 1 and meta["files"]["foundations-FL.json.gz"]["records"] == 4  # five read, the dashed twin merged
