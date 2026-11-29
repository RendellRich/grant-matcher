"""The foundation files committed to this public repository hold no email address as a website."""
import gzip
import json
from pathlib import Path

import pytest

from grantmatch.display import website_problem

DATA = Path(__file__).parent.parent / "data"


@pytest.mark.parametrize("name", ["foundations/FL.json.gz", "community/FL.json.gz"])
def test_no_email_address_in_a_committed_website_field(name):
    with gzip.open(DATA / name, "rt", encoding="utf-8") as fh:
        records = json.load(fh)["foundations"]
    # a count only, so a failure never prints an address
    found = sum(website_problem(r.get("website")) == "email address" for r in records)
    assert records and found == 0
