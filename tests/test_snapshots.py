"""The files committed to this public repository hold no email address as a website, with its "@" or without it.

Each helper returns numbers and file names only, so a failure (even with -vv or -l) never prints a record or an address.
"""
import gzip
import json
from pathlib import Path

import pytest

from grantmatch.display import at_dropped, record_website_problem

ROOT = Path(__file__).parent.parent
FILES = ["foundations/FL.json.gz", "community/FL.json.gz"]


def _records(name):
    with gzip.open(ROOT / "data" / name, "rt", encoding="utf-8") as fh:
        return json.load(fh)["foundations"]


def website_counts(name) -> tuple[int, int]:
    """(records, records whose website is an email address)."""
    records = _records(name)
    return len(records), sum(record_website_problem(r) == "email address" for r in records)


def lost_at_counts() -> tuple[int, dict]:
    """(email addresses in the committed foundation files, {terms-check file: times one stands there with no "@"})."""
    lost = set()
    for name in FILES:
        for r in _records(name):
            lost |= at_dropped((r.get("apply") or {}).get("email"))
    docs = ROOT / "docs"
    found = {}
    for path in [*sorted(docs.glob("terms-check-*.csv")), docs / "policy-scan-log.jsonl"]:
        text = path.read_text(encoding="utf-8").lower()
        if n := sum(text.count(address) for address in lost):
            found[path.name] = n
    return len(lost), found


@pytest.mark.parametrize("name", FILES)
def test_no_email_address_in_a_committed_website_field(name):
    total, found = website_counts(name)
    assert total > 0
    assert found == 0


def test_no_committed_email_stands_without_its_at_sign_in_the_terms_check_files():
    total, found = lost_at_counts()
    assert total > 0
    assert found == {}
