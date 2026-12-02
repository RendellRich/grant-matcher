"""The top line's program counts (web/src/coveragegen.ts says them): one rule, pinned by a fixture the TypeScript test reads
too, and the export really writes the counts and dates into meta.json."""
import gzip
import json
import sys

import numpy as np

from grantmatch import embed, export_web

FIXTURE = json.loads((export_web.LOCAL.parent / "tests" / "fixtures" / "program-pool.json").read_text(encoding="utf-8"))
FETCHED = "2026-11-19T14:50+00:00"


def gz(obj) -> bytes:
    return gzip.compress(json.dumps(obj).encode("utf-8"))


def test_counted_follows_the_pinned_fixture():
    rows = FIXTURE["rows"]
    assert export_web.counted(rows) == FIXTURE["expected"] == sum(1 for r in rows if r["counts"])
    for r in rows:  # row by row, so a failure names the row
        assert export_web.counted([r]) == int(r["counts"]), r["id"]


def test_a_list_that_never_says_who_may_apply_counts_none():
    nj = [{"nonprofit_eligible": True, "earmark": False, "applicant_types": "Who may apply isn't stated on the state's listing; read the notice"}] * 29
    assert export_web.counted(nj) == 0


def test_the_export_writes_the_counts_and_dates(tmp_path, monkeypatch):
    def program(n, who):
        return {"id": f"il-{n}", "title": f"Reading Grant {n}", "agency": "Agency", "objectives": "Literacy.", "subjects": "",
                "url": f"https://example.org/{n}", "closes": None, "nonprofit_eligible": True, "applicant_types": who}

    il = gz({"fetched_at": FETCHED, "state": "IL", "count": 3,
             "programs": [program(1, "Nonprofit organizations"), program(2, "Local governments; Non-Profit"), program(3, "Not stated on the agency's page")]})
    monkeypatch.setitem(export_web.STATES["FL"], "held", {"since": "2026-11-30", "why": "x"})  # Florida's hand-kept programs, no catalog
    monkeypatch.setattr(export_web, "LOCAL_ONLY", True)
    monkeypatch.setattr(export_web, "fetch", lambda name, local=None: il if name == "illinois.json.gz" else None)
    monkeypatch.setattr(export_web, "foundation_states", lambda: [])
    monkeypatch.setattr(export_web.corporate, "load", lambda: {})
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    monkeypatch.setattr(embed, "embed_query", lambda text: np.ones(384, dtype=np.float32))
    monkeypatch.setattr(sys, "argv", ["export_web", str(tmp_path), "--local"])
    export_web.main()
    meta = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))
    # a built state: the count is what its exported file holds by the rule; of the three catalog programs two name nonprofits
    il_records = json.loads(gzip.decompress((tmp_path / "programs-IL.json.gz").read_bytes()))["records"]
    assert meta["programs"]["IL"]["count"] == export_web.counted(il_records) > 0
    assert export_web.counted([r for r in il_records if r["id"].startswith("il-")]) == 2
    # Florida: counted from the records it exports, with the day they were read
    fl = json.loads(gzip.decompress((tmp_path / "florida.json.gz").read_bytes()))["records"]
    assert meta["florida_count"] == export_web.counted(fl) > 0
    assert meta["florida_updated"] == f"{max(r['checked'] for r in fl)}T12:00+00:00"
    # every state with a programs file has a count
    assert all("count" in info for info in meta["programs"].values())
