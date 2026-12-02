"""The "Start from an example" profiles (grantmatch/export_web.py EXAMPLES): each one is made up, fills the form with
answers the page accepts, and the page can group it. Whether each returns real matches is checked on the exported
data by web/test/examples.test.ts."""
import json
import re
from pathlib import Path

import pytest

from grantmatch.export_web import EXAMPLES
from grantmatch.privacy import EMAIL_IN_TEXT, PHONE_IN_TEXT
from grantmatch.states import STATES

WEB = Path(__file__).resolve().parent.parent / "web" / "src"
ORG_TYPES = {t["id"] for t in json.loads((WEB / "terms.json").read_text(encoding="utf-8"))["org_types"]}
SCORE = (WEB / "score.ts").read_text(encoding="utf-8")
CATEGORIES = set(re.findall(r'\b([A-Z]{1,3}): "', SCORE[SCORE.index("export const CATEGORY_NAMES"):SCORE.index("export const STATE_NAMES")]))
BANDS = set(re.findall(r'"([^"]*\$[^"]*)":', SCORE[SCORE.index("export const BUDGET_BANDS"):SCORE.index("export const BUDGET_BANDS") + 600]))
FIELDS = {"label", "org_type", "group", "chip", "mission", "keywords", "categories", "state", "cities",
          "has_501c3", "fiscal_sponsor", "year_founded", "budget_band"}


def test_the_three_original_examples_keep_their_keys_and_the_default_comes_first():
    assert list(EXAMPLES)[0] == "literacy"
    assert {"literacy", "food", "arts"} <= set(EXAMPLES)
    assert [k for k, e in EXAMPLES.items() if e.get("chip")] == ["literacy", "food", "arts"]


def test_the_categories_and_bands_the_checks_read_were_found():
    assert {"ED", "FN", "AR", "ISS", "HL"} <= CATEGORIES
    assert "$50k to $250k" in BANDS and "Under $10k" in BANDS


@pytest.mark.parametrize("key", list(EXAMPLES))
def test_each_example_fills_the_form_with_answers_the_page_accepts(key):
    ex = EXAMPLES[key]
    assert set(ex) <= FIELDS and {"label", "org_type", "group", "mission", "keywords", "categories", "state", "cities"} <= set(ex)
    assert re.fullmatch(r"[a-z]+", key)
    assert ex["org_type"] in ORG_TYPES
    assert ex["state"] in STATES
    assert ex["categories"] and set(ex["categories"]) <= CATEGORIES
    assert not {"IS", "O"} & set(ex["categories"])  # "Information and statistics" and "Other" fit no cause here
    # a label over 28 characters is cut off in the menu on a phone
    assert ex["label"].strip() and len(ex["label"]) <= 28 and ex["group"].strip()
    assert len(ex["mission"].split()) >= 12 and len([k for k in ex["keywords"].split(",") if k.strip()]) >= 6
    assert ex.get("has_501c3", "Yes") in ("Yes", "Pending", "No")
    assert ex.get("budget_band", "$50k to $250k") in BANDS
    assert re.fullmatch(r"(\d{4})?", ex.get("year_founded", ""))
    assert isinstance(ex.get("fiscal_sponsor", False), bool)


def test_every_example_is_made_up_and_in_the_site_s_plain_style():
    labels = [e["label"] for e in EXAMPLES.values()]
    assert len(set(labels)) == len(labels)
    missions = [e["mission"] + " " + e["keywords"] for e in EXAMPLES.values()]
    assert len(set(missions)) == len(missions)
    for key, ex in EXAMPLES.items():
        text = " ".join(str(v) for v in ex.values())
        assert not re.search("[\N{EM DASH}\N{EN DASH}]", text), key
        assert not re.search(r"\w- ", text), key  # a hyphenated word broken across a wrapped line
        assert not EMAIL_IN_TEXT.search(text) and not PHONE_IN_TEXT.search(text) and "http" not in text and "www." not in text, key


def test_the_who_you_are_examples_set_the_answers_their_label_says():
    assert EXAMPLES["newnp"]["has_501c3"] == "Pending" and int(EXAMPLES["newnp"]["year_founded"]) >= 2025
    assert EXAMPLES["sponsored"]["fiscal_sponsor"] is True and EXAMPLES["sponsored"]["has_501c3"] == "No"
