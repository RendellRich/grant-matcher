"""The files committed to this public repository hold no contact, and no email address as a website.

Each helper returns numbers and file names only, so a failure (even with -vv or -l) never prints a record or an address.
"""
import gzip
import json
from pathlib import Path

import pytest

from grantmatch.display import record_website_problem
from grantmatch.privacy import EMAIL_IN_TEXT, PHONE_IN_TEXT

ROOT = Path(__file__).parent.parent
FILES = ["foundations/FL.json.gz", "community/FL.json.gz"]


def _records(name):
    with gzip.open(ROOT / "data" / name, "rt", encoding="utf-8") as fh:
        return json.load(fh)["foundations"]


def website_counts(name) -> tuple[int, int]:
    """(records, records whose website is an email address)."""
    records = _records(name)
    return len(records), sum(record_website_problem(r) == "email address" for r in records)


def contact_counts(name) -> tuple[int, int]:
    """(records, contact names, phones, emails and mailing addresses still in them)."""
    records = _records(name)
    left = sum(bool((r.get("apply") or {}).get(k)) for r in records for k in ("contact", "phone", "email", "address"))
    return len(records), left + sum(bool(r.get("phone")) for r in records)


@pytest.mark.parametrize("name", FILES)
def test_no_email_address_in_a_committed_website_field(name):
    total, found = website_counts(name)
    assert total > 0
    assert found == 0


def test_no_committed_data_table_holds_an_email_or_phone():
    found = [p.name for p in (ROOT / "data").glob("*.csv")
             if EMAIL_IN_TEXT.search(t := p.read_text(encoding="utf-8")) or PHONE_IN_TEXT.search(t)]
    assert found == []


@pytest.mark.parametrize("name", FILES)
def test_no_contact_in_a_committed_foundation_file(name):
    total, left = contact_counts(name)
    assert total > 0
    assert left == 0
