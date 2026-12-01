"""Florida's state catalog (data/florida.json.gz, the Catalog of State Financial Assistance) is held off the site
until the Department of Financial Services gives written permission (Ren, 2026-11-30). The hand-entered local
programs stay. Nothing of the catalog may be exported, counted or scored."""
import gzip
import json
import sys

import numpy as np
import pytest

from grantmatch import county_sources as cs
from grantmatch import embed, export_web, florida, skipped, states

CATALOG = [{"id": "fl-48.001", "title": "Catalog program", "objectives": "x", "nonprofit_eligible": True, "earmark": False,
            "subjects": "", "applicant_types": "Nonprofit organizations", "fiscal_year": "2026-2027"}]


def test_the_registry_holds_the_catalog_and_still_validates():
    assert states.check() == []
    assert states.held("FL")["since"] == "2026-11-30" and states.held("CA") is None
    assert states.STATES["FL"]["paused"]  # the hosts stay off limits too


def export(tmp_path, monkeypatch, florida_files):
    asked = []

    def fetch(name, local=None):
        asked.append(name)
        return florida_files.get(name)

    monkeypatch.setattr(export_web, "LOCAL_ONLY", True)
    monkeypatch.setattr(export_web, "fetch", fetch)
    monkeypatch.setattr(export_web, "foundation_states", lambda: [])
    monkeypatch.setattr(export_web.corporate, "load", lambda: {})
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    monkeypatch.setattr(embed, "embed_query", lambda text: np.ones(384, dtype=np.float32))
    monkeypatch.setattr(sys, "argv", ["export_web", str(tmp_path), "--local"])
    export_web.main()
    return asked


def test_no_florida_catalog_record_or_file_is_exported(tmp_path, monkeypatch):
    files = {"florida.json.gz": gzip.compress(json.dumps({"fetched_at": "2026-11-13T00:00+00:00", "fiscal_year": "2026-2027",
                                                           "programs": CATALOG}).encode()),
             "florida.npz": b"never read"}
    asked = export(tmp_path, monkeypatch, files)
    assert "florida.json.gz" not in asked and "florida.npz" not in asked  # not even downloaded
    exported = json.loads(gzip.decompress((tmp_path / "florida.json.gz").read_bytes()))
    ids = [r["id"] for r in exported["records"]]
    assert ids and all(i.startswith("local-") for i in ids)  # the hand-entered programs stay, and only those
    assert exported["fiscal_year"] == ""
    assert len(ids) == len(exported["vec_ids"]) == len((tmp_path / "florida.f16").read_bytes()) // (2 * exported["dim"])
    assert not list(tmp_path.glob("*.npz"))
    meta = json.loads((tmp_path / "meta.json").read_text(encoding="utf-8"))
    assert meta["florida_held"]["since"] == "2026-11-30" and "written permission" in meta["florida_held"]["why"]
    assert "florida_paused" not in meta
    everything = b"".join(gzip.decompress(p.read_bytes()) for p in tmp_path.glob("*.json.gz"))
    assert b"fl-48.001" not in everything and b"Catalog program" not in everything


def test_a_catalog_record_can_not_reach_the_export(monkeypatch):
    with pytest.raises(SystemExit, match="held"):
        export_web.florida_records({"programs": [dict(CATALOG[0], title="T", url="https://x")], "fiscal_year": ""})


def test_turning_the_hold_off_brings_the_catalog_back(tmp_path, monkeypatch):
    monkeypatch.delitem(states.STATES["FL"], "held")
    files = {"florida.json.gz": gzip.compress(json.dumps({"fetched_at": "2026-11-13T00:00+00:00", "fiscal_year": "2026-2027",
                                                           "programs": CATALOG}).encode())}
    export(tmp_path, monkeypatch, files)
    exported = json.loads(gzip.decompress((tmp_path / "florida.json.gz").read_bytes()))
    assert "fl-48.001" in [r["id"] for r in exported["records"]]


def test_counts_and_the_skipped_report_leave_the_catalog_out(tmp_path):
    assert cs.catalog_count("FL", None) == 0 and cs.catalog_count("FL", tmp_path) == 0
    assert "held pending written permission" in cs.state_cell("FL", 0, 39)
    assert skipped.STATES["FL"]["held"]


def test_the_weekly_refresh_publishes_nothing_while_the_catalog_is_held():
    from pathlib import Path
    text = (Path(__file__).resolve().parent.parent / ".github" / "workflows" / "refresh-florida.yml").read_text(encoding="utf-8")
    assert "steps.held.outputs.held != 'true'" in text
    publish = text[text.index("Publish as data-latest"):]
    assert publish.index("if: steps.held.outputs.held != 'true'") < publish.index("gh release upload")
    assert florida.STATES["FL"]["held"]
