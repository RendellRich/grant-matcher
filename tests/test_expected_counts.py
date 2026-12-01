"""The data this repository holds, pinned exactly (tests/expected-counts.json). A batch that adds or removes an entry
or holds a host edits that file in the same change, so nothing disappears unnoticed."""
import json
from pathlib import Path

from grantmatch import cycles, local

EXPECTED = json.loads((Path(__file__).parent / "expected-counts.json").read_text(encoding="utf-8"))


def entries(st):
    return json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]


def test_every_state_has_exactly_the_expected_number_of_entries():
    assert {st: len(entries(st)) for st in local.states()} == EXPECTED["local_entries"]


def test_every_baseline_slug_is_still_present():
    for st, slugs in EXPECTED["slugs"].items():
        assert set(slugs) <= {e["slug"] for e in entries(st)}, st


def test_the_held_host_count_is_the_expected_one():
    assert len(cycles.HELD_HOSTS) == EXPECTED["held_hosts"]
