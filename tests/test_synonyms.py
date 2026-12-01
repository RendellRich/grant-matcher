"""Synonyms for key words (grantmatch/synonyms.py, web/src/synonyms.json). The cases are shared with the browser's
tests (web/test/synonyms.test.ts), which read the same file, so both languages must give the same answers."""
import json
import re
from datetime import date
from pathlib import Path

import pytest

from grantmatch import synonyms
from grantmatch.match import Profile, _keyword_hits, _keyword_matches, load_frame, score

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "synonyms.json").read_text(encoding="utf-8"))
FILE = json.loads(synonyms.SYNONYMS.read_text(encoding="utf-8"))


@pytest.mark.parametrize("case", FIXTURE["matches"], ids=lambda c: c["name"])
def test_shared_match_cases(case):
    assert _keyword_matches(case["keywords"], case["text"]) == (case["exact"], case["related"])


def test_exact_hits_are_unchanged_by_synonyms():
    assert _keyword_hits(["tutors", "ADHD", "art"], "Tutoring for adhd; partners") == ["tutors", "ADHD"]


def test_the_group_file_is_reviewable():
    groups = FILE["groups"]
    assert 60 <= len(groups) <= 150
    seen = {}
    for g in groups:
        assert g["topic"] and len(g["terms"]) >= 3, g["topic"]
        for t in g["terms"]:
            assert t == t.strip() and "—" not in t and "–" not in t
            k = synonyms.stem(t)
            assert k not in seen, f"{t!r} is in both {seen.get(k)!r} and {g['topic']!r}"
            seen[k] = g["topic"]
    # a very short term would match inside other words once it is looked for at a word start
    assert all(len(t) >= 3 for t in seen)


def test_the_examples_ren_approved():
    for words in (["dyslexia", "literacy", "reading"], ["after-school", "out-of-school time", "youth development"],
                  ["food pantry", "food insecurity", "hunger"], ["autism", "developmental disabilities", "special needs"],
                  ["seniors", "older adults", "aging"], ["mental health", "behavioral health"]):
        for a in words:
            assert set(words) - {a} <= set(synonyms.synonyms_of(a)), a


def test_the_lookup_is_symmetric():
    for g in FILE["groups"]:
        for a in g["terms"]:
            for b in g["terms"]:
                if synonyms.stem(a) != synonyms.stem(b):
                    assert b.lower() in synonyms.synonyms_of(a), (a, b)


def _scored(case):
    records = [{
        "id": r["id"], "number": "X-1", "title": r["title"], "agency_code": "ED", "agency": "Department of Education",
        "status": "posted", "open_date": "2026-10-01", "close_date": "2027-03-01", "award_ceiling": 100000.0,
        "award_floor": None, "estimated_funding": None, "number_of_awards": 1.0, "cost_sharing": False,
        "applicant_types": ["12"], "categories": ["ED"], "category_labels": ["Education"], "instruments": ["G"],
        "aln": [], "description": r["description"], "eligibility_text": "", "url": "https://example.org/" + r["id"],
    } for r in case["records"]]
    p = Profile(mission="Reading help.", keywords=case["keywords"], today=date(2026, 11, 13))
    return score(load_frame(records), p, semantic={r["id"]: case["sim"] for r in case["records"]}).set_index("id")


@pytest.mark.parametrize("name", ["federal", "federal_group"])
def test_scores_match_the_shared_cases(name):
    case = FIXTURE[name]
    out = _scored(case)
    for want in case["expected"]:
        got = out.loc[want["id"]]
        assert (int(got["score"]), list(got["reasons"])) == (want["score"], want["reasons"]), want["id"]


def test_a_related_word_scores_half_of_an_exact_one():
    out = _scored(FIXTURE["federal"])
    assert out.loc["related", "score"] * 2 == out.loc["exact", "score"]


def test_three_key_words_of_one_group_get_one_related_credit():
    # exact hits are worth a third each (three equal key words); a related group is worth half of one exact hit
    out = _scored(FIXTURE["federal_group"])
    assert 0 < out.loc["related", "score"] <= out.loc["a", "score"] / 2


@pytest.mark.parametrize("case", FIXTURE["false_texts"], ids=lambda c: c["text"])
def test_generic_words_do_not_make_a_related_hit(case):
    assert _keyword_matches(case["keywords"], case["text"]) == ([], [])


def test_florida_reasons_put_related_words_after_mentions_and_before_eligibility():
    from grantmatch.rank_more import score_florida, score_foundations
    p = Profile(mission="Reading help.", keywords=["dyslexia"], today=date(2026, 11, 13))
    prog = {"id": "fl-1", "csfa": "", "title": "Literacy Grant", "agency": "A", "objectives": "Reading for children.",
            "assistance": "Grant", "applicant_types": "Nonprofits.", "nonprofit_eligible": True, "earmark": False,
            "restrictions": "", "application": "Apply online.", "award": "", "deadlines": "", "contact": "", "web": "",
            "subjects": "", "url": "https://example.org/a", "status": "active"}
    out = score_florida([prog], p, {"fl-1": 0.4})
    assert list(out.iloc[0]["reasons"])[:2] == ["Uses related words for dyslexia", "Open to nonprofits"]


def test_no_em_dash_in_the_reason_text():
    src = Path(synonyms.__file__).read_text(encoding="utf-8") + Path(synonyms.SYNONYMS).read_text(encoding="utf-8")
    assert not re.search("[—–]", src)
