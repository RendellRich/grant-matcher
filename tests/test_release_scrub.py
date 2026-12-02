"""Every file a workflow uploads to the data-latest release is written through grantmatch/privacy.py.

A new upload, or a writer that goes around the scrub, fails here. Every name and number is made up; no network."""
import ast
import copy
import csv
import gzip
import json
import re
import shlex
from datetime import date
from pathlib import Path

import pytest

from grantmatch import fetch, foundations, privacy, skipped, watch, webpages
from grantmatch.states import STATES
from test_pii import FEDERAL, FOUNDATION, ORGS, PROGRAM, leaks, planted

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = ROOT / ".github" / "workflows"
ADAPTERS = sorted({s["module"] for s in STATES.values() if s.get("module")})

# What each uploaded name is written by. "": it holds no free text (vectors are numbers and record ids, coverage is
# counts, states.json is a list of state codes).
UPLOADS = {
    **{f"build/{s}.json.gz": [s] for s in ("california", "florida", "illinois", "iowa", "ohio", "washington")},
    **{f"build/skipped-{s}.json.gz": [s, "fetch"] for s in ("california", "illinois", "iowa", "ohio", "washington")},
    "build/opportunities.json.gz": ["fetch"], "build/skipped-federal.json.gz": ["fetch"],
    "build/cycles.json.gz": ["cycles"], "build/watch-state.json.gz": ["watch"], "build/skipped-grants.csv": ["skipped"],
    "$(cat build/upload.txt)": ["refresh_states", *ADAPTERS],  # the weekly states, each by its own adapter
    "upload/*": ["foundations", "community"],  # with vectors, coverage.json and states.json beside them
    **{f"build/{s}.npz": "" for s in ("california", "florida", "illinois", "iowa", "ohio", "washington")},
    "build/embeddings.npz": "",
}
# the ways a module may put a file on disk that goes up
THROUGH = re.compile(r"\b(?:write_release|write_release_lines|republish|write_skips|webpages\.write|webpages\.keep_open|keep_published|scrub_row|"
                     r"refresh_one)\(")
AROUND = re.compile(r"gzip\.GzipFile\(|gzip\.compress\(|gzip\.open\(.*[\"']w|\.write_bytes\(")


def uploads() -> dict[str, set[str]]:
    """Upload argument -> the workflows that upload it."""
    out: dict[str, set[str]] = {}
    for path in sorted(WORKFLOWS.glob("*.yml")):
        text = path.read_text(encoding="utf-8")
        found = re.findall(r"gh release upload data-latest (.+?) --clobber", text)
        assert len(found) == len(re.findall(r"gh release upload", text)), f"{path.name}: an upload this test can't read"
        assert not re.search(r"gh release create data-latest[^\n|;]*\.(?:gz|csv|npz|json)\b", text), path.name
        for line in found:
            for arg in ([line] if line.startswith("$(") else shlex.split(line)):
                out.setdefault(arg, set()).add(path.name)
    return out


def test_every_upload_is_one_this_test_knows():
    found = uploads()
    assert found, "no uploads found: the workflows changed shape"
    assert not set(found) - set(UPLOADS), "a new upload: scrub what writes it and add it to UPLOADS"


def test_the_workflows_add_nothing_to_an_upload_by_another_route():
    """What the writers don't see: files a workflow itself puts beside an upload. A new line here needs a scrub first."""
    added = sorted(line.strip() for path in WORKFLOWS.glob("*.yml") for line in path.read_text(encoding="utf-8").splitlines()
                   if re.search(r"(?:\bcp\b|>>?|--out)[^#]*\bupload(?:/|\.txt)|uploads\.github\.com|releases/[^ ]*/assets", line)
                   and not line.strip().startswith("#"))
    assert added == sorted([
        ': > build/upload.txt',
        'echo "build/$f.json.gz" >> build/upload.txt',
        'echo "build/$f.npz" >> build/upload.txt',
        '--cache cache/foundation-vectors.npz --parts parts/*.npz --out-cache upload/foundation-vectors.npz',
        'for f in build/$dir/*.json.gz; do st=$(basename "$f" .json.gz); cp "$f" "upload/$dir-$st.json.gz"; cp "build/$dir/$st.npz" "upload/$dir-$st.npz"; done',
        'if [ -f "build/$dir/skipped.jsonl.gz" ]; then cp "build/$dir/skipped.jsonl.gz" "upload/skipped-$dir.jsonl.gz"; fi',
        'if [ -f "build/skipped-$f.json.gz" ]; then echo "build/skipped-$f.json.gz" >> build/upload.txt; fi',
        'run: python -m grantmatch.coverage --foundations build/foundations --community build/community --out upload/coverage.json',
        '| python -c "import json,sys; print(json.dumps([s.strip() for s in sys.stdin if s.strip()]))" > upload/states.json',
    ]), added


def source(module: str) -> str:
    return (ROOT / "grantmatch" / f"{module}.py").read_text(encoding="utf-8")


@pytest.mark.parametrize("module", sorted({m for ms in UPLOADS.values() for m in ms}))
def test_each_module_that_writes_an_upload_goes_through_the_scrub(module):
    text = source(module)
    ast.parse(text)
    assert THROUGH.search(text), f"{module}.py writes an uploaded file and never calls the scrub"
    assert not AROUND.search(text), f"{module}.py writes bytes itself; use privacy.write_release"


def test_only_the_scrub_writes_release_files():
    """No other module gzips a file, apart from the ones that write committed or bucket data, which are never uploaded."""
    not_uploaded = {"privacy", "counties", "county_sources", "countymap", "export_web", "funders", "server_data"}
    around = [p.stem for p in (ROOT / "grantmatch").glob("*.py") if p.stem not in not_uploaded and AROUND.search(p.read_text(encoding="utf-8"))]
    assert not around


def read(path: Path):
    return json.loads(gzip.decompress(path.read_bytes()))


def clean_of(value) -> None:
    assert not leaks(value) and not planted(json.dumps(value))


def test_every_kind_of_release_file_is_scrubbed_on_the_way_out(tmp_path):
    kinds = {
        "programs": {"fetched_at": "x", "programs": [dict(PROGRAM)]},
        "opportunities": {"fetched_at": "x", "opportunities": [dict(FEDERAL)]},
        "foundations": {"fetched_at": "x", "foundations": [copy.deepcopy(FOUNDATION)]},
        "sites": {"checked_at": "x", "sites": {"1": {"s": "open", "q": "Email jordan@example.org by January 5."}}},
        "watch": {"entry": {"fp": "a", "text": "Apply now. Contact Jordan Sample at 813-555-0147."}, "_freshness": {"links": {}}},
        "rows": {"fetched_at": "x", "rows": [{"id": "1", "name": "A FOUNDATION C/O JORDAN SAMPLE", "city": "PO BOX 7",
                                             "website": "jordan@example.org", "detail": "Call Jordan Sample at 813-555-0147."}]},
    }
    for kind, payload in kinds.items():
        before = copy.deepcopy(payload)
        privacy.write_release(tmp_path / f"{kind}.json.gz", payload, ORGS)
        assert payload == before, "the caller's records are not changed"
        written = read(tmp_path / f"{kind}.json.gz")
        records = written.get("foundations") or written.get("programs") or written.get("opportunities") or written
        clean_of(records)


def test_an_unknown_kind_of_file_is_refused(tmp_path):
    with pytest.raises(ValueError, match="doesn't know"):
        privacy.write_release(tmp_path / "x.json.gz", {"people": []})
    assert not (tmp_path / "x.json.gz").exists()


def test_the_writers_themselves(tmp_path):
    out = tmp_path / "s.json.gz"
    webpages.write("WY", "src", [{**PROGRAM, "nonprofit_eligible": True}], [], out, tmp_path / "sk.json.gz", "Wyoming")
    clean_of(read(out)["programs"])
    fetch.write_skips(tmp_path / "f.json.gz", [{"id": "1", "title": "A grant", "detail": "Call Jordan Sample at 813-555-0147."}])
    clean_of(read(tmp_path / "f.json.gz")["rows"])
    seen = {"1": {"filed": 2020, "why": "", "name": "A FOUNDATION C/O JORDAN SAMPLE", "city": "PO BOX 7",
                  "website": "813-555-0147", "state": "FL", "tax_year": "2020"}}
    foundations.write_left_out(tmp_path / "left.jsonl.gz", seen, set(), 2026, "foundation")
    clean_of([json.loads(line) for line in gzip.decompress((tmp_path / "left.jsonl.gz").read_bytes()).splitlines()])
    clean_of(skipped.scrub_row({"id": "1", "title": "A grant", "detail": "Write to Mr. Sample, PO Box 5."}))
    privacy.republish(tmp_path / "old.json.gz", gzip.compress(json.dumps({"programs": [PROGRAM]}).encode()))
    clean_of(read(tmp_path / "old.json.gz")["programs"])


def test_a_foundation_build_writes_scrubbed_state_files(tmp_path, monkeypatch):
    rec = copy.deepcopy(FOUNDATION)
    rec.pop("_cycle")
    rec.pop("hist")
    asked = []
    monkeypatch.setattr(foundations, "batch_ids", lambda year: {"b": {"1"}})
    monkeypatch.setattr(foundations, "process_batch", lambda *a, **k: [rec])
    monkeypatch.setattr(foundations, "irs_names", lambda wanted: asked.append(wanted) or ORGS)
    foundations.build([2026], tmp_path)
    written = read(tmp_path / "FL.json.gz")["foundations"]
    clean_of(written)
    assert written[0]["sample_grants"][0]["to"] == "SALVATION ARMY" and len(asked) == 1  # one read of the IRS file


def test_the_page_watch_keeps_and_quotes_no_contact(tmp_path):
    page = ("Our grants support reading programs across the county every year. "
            "Contact Jordan Sample at jordan@example.org or 813-555-0147 for the application. "
            "Applications are now open and close on January 5, 2027.")
    before = {"fp": "old", "text": "Our grants support reading programs across the county every year.", "status": []}
    found, memory = watch.assess({"checked": ""}, {"s": "ok", "text": page}, before, date(2026, 12, 1), 90)
    clean_of({"found": found, "text": memory["text"]})
    assert memory["fp"] == watch.fingerprint(page)  # a change is still seen on the whole page
    watch.save_state(tmp_path / "w.json.gz", {"k": memory})
    clean_of(read(tmp_path / "w.json.gz")["k"]["text"])


def test_the_page_watch_never_quotes_a_contact_from_the_earlier_reading():
    before = {"fp": "old", "status": [], "text": "Our grants support reading programs across the county every year. "
                                                 "Contact Jordan Sample at jordan@example.org or 813-555-0147 for the application."}
    page = "Our grants support reading programs across the county every year. Applications close on January 5, 2027."
    found, _ = watch.assess({"checked": ""}, {"s": "ok", "text": page}, before, date(2026, 12, 1), 90)
    assert found and not planted(json.dumps(found))


def test_the_weekly_report_scrubs_its_rows_before_the_csv_and_the_issue():
    text = source("skipped")
    assert text.index("rows = [scrub_row(r) for r in rows]") < text.index("out, text = build(rows")
    assert csv  # the CSV is written from build()'s output
