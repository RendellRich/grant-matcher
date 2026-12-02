"""M8 accuracy gate as pytest: one test per hand-labelled judgment, one per profile for the 9-of-10 bar.

    python -m pytest tests/test_accuracy_gate.py -v -s     # -s prints the per-case, per-profile table
    python tests/accuracy_gate.py                          # the same table; exit 0 cleared, 1 below the bar, 2 waiting on M1
"""
import re
from datetime import date
from pathlib import Path

import pytest

import accuracy_gate as gate
from grantmatch import freshness, match, rank_more
from grantmatch.states import STATES

RESULTS = gate.run()
WAITS_ON_M1 = "M1 (cross-source dedup) has not landed: nothing drops duplicates yet. Wire gate.DEDUP_HOOK to it."


def judgments():
    for res in RESULTS:
        for v in res.verdicts:
            marks = [pytest.mark.xfail(strict=False, reason=WAITS_ON_M1)] if v.item["expect"] == "dedup" else []
            yield pytest.param(v, id=f"{res.profile['id']}-{v.item['case']}-{v.item['id'].replace('local-', '')}", marks=marks)


@pytest.mark.parametrize("verdict", list(judgments()))
def test_judgment(verdict):
    assert verdict.ok, f"{verdict.item['reason']} Wanted {verdict.item['expect']}, got {verdict.got}: {verdict.why}"


@pytest.mark.parametrize("res", RESULTS, ids=lambda r: r.profile["id"])
def test_profile_meets_the_bar(res):
    assert len(res.verdicts) >= 10, "each profile needs at least 10 labelled judgments"
    assert res.passed, f"{res.profile['label']}: {res.correct} of {len(res.verdicts)} correct, the bar is {gate.BAR:.0%}"


def test_required_cases_are_covered_for_every_profile():
    for res in RESULTS:
        cases = {v.item["case"].split("-")[0] for v in res.verdicts}
        assert {"a", "c", "d", "good"} <= cases, res.profile["id"]
        kinds = {v.item["case"] for v in res.verdicts}
        assert {"c-research", "c-government", "c-invitation", "c-duplicate", "d-freshness"} <= kinds, res.profile["id"]
    eto = next(r for r in RESULTS if r.profile["id"] == "eto")
    assert any(v.item["case"] == "b-manatee-pinellas" for v in eto.verdicts), "the Manatee-only case is for a Pinellas profile"


def test_the_gate_has_teeth(monkeypatch):
    """Take the caps away and the gate must fail: it is measuring the scorer, not agreeing with it."""
    monkeypatch.setattr(match, "POSSIBLE_TOP", 100)
    monkeypatch.setattr(rank_more, "POSSIBLE_TOP", 100)
    assert any(not r.passed for r in gate.run())


def test_real_programs_held_at_possible_would_reach_strong_without_the_cap(monkeypatch):
    """The real Manatee and Tampa Bay entries, with key words from their own text and a perfect meaning match, score 60
    uncapped. Held at 59 with the cap, so the case is a real worst case and not a program that was never close."""
    def boosted():
        return {r.id: r for res in gate.run() for r in res.ranked if r.id.startswith("boosted-")}
    held = boosted()
    assert set(held) == {"boosted-manatee-childrens", "boosted-cftb-annual-competitive"}
    assert {r.score for r in held.values()} == {match.POSSIBLE_TOP} and {r.tier for r in held.values()} == {"Possible"}
    monkeypatch.setattr(match, "POSSIBLE_TOP", 100)
    monkeypatch.setattr(rank_more, "POSSIBLE_TOP", 100)
    assert {r.tier for r in boosted().values()} == {"Strong"}


def test_report_prints(capsys):
    text = gate.report(RESULTS)
    with capsys.disabled():
        print(text)
    assert "GATE" in text


# ---------------- freshness caps ----------------

def test_freshness_limits_are_the_ones_the_freshness_check_uses():
    assert match.STALE_FEDERAL == freshness.MAX_DAYS["twice a day"]
    assert match.STALE_FOUNDATIONS == freshness.MAX_DAYS["monthly"]
    assert match.STALE_HAND_KEPT == freshness.MAX_DAYS["by hand"]
    assert match.STALE_PROGRAMS == {"daily": freshness.MAX_DAYS["daily"], "weekly": freshness.MAX_DAYS["weekly"]}
    assert match.STALE_NO_JOB == freshness.MAX_DAYS["no job yet"]


def test_score_ts_has_the_same_state_limits():
    ts = (Path(__file__).resolve().parent.parent / "web" / "src" / "score.ts").read_text(encoding="utf-8")
    table = re.search(r"STALE_PROGRAMS: Record<string, number> = \{(.*?)\};", ts, re.S).group(1)
    theirs = {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", table)}
    ours = {st: match.program_stale_days(st) for st in STATES if match.program_stale_days(st) != match.STALE_NO_JOB}
    assert theirs == ours
    for name in ("STALE_FEDERAL", "STALE_FOUNDATIONS", "STALE_HAND_KEPT", "STALE_NO_JOB"):
        assert f"const {name} = {getattr(match, name)};" in ts


def test_not_updated_reads_the_limit_as_days_past():
    today = date(2026, 12, 2)
    assert match.not_updated("2026-11-29", today, 3) is None  # exactly at the limit
    assert match.not_updated("2026-11-28T08:00+00:00", today, 3) == "Not updated since Nov 28, 2026"
    assert match.not_updated("", today, 3) is None  # a live export carries no stamp: nothing is capped
    assert match.not_updated(None, today, 3) is None
    assert match.not_updated(float("nan"), today, 3) is None


# ---------------- findings the gate records but the scorer does not fix ----------------

@pytest.mark.xfail(strict=False, reason=(
    "Finding F1. A program that has opened and states no closing date ('opens December 1, no closing date') is shown "
    "'Between rounds' and loses 15 points (rank_more.between_rounds, ready.ts windowCheck). Recommended: treat opens on "
    "or before today with no closes as open, in both scorers and ready.ts, and say 'closing date not listed'."))
def test_opened_with_no_close_date_is_not_between_rounds():
    row = {"id": "local-cf-sarasota-community-impact-grants", "opens": "2026-12-01", "closes": None, "rolling": None}
    assert not rank_more.between_rounds(row, date(2026, 12, 2))


def _alone_tier(source, record, profile_id="eto"):
    """The tier one record gets from the gate's scorers, with the meaning match and key words at their best."""
    profile = next(p for p in gate.fixtures()["profiles"] if p["id"] == profile_id)
    item = {"id": "alone", "source": source, "fit": 1.0, "record": record}
    item = {**item, "record": {**record}}
    profile = {**profile, "items": [item]}
    return gate.rank(profile)[0].tier


@pytest.mark.xfail(strict=False, reason=(
    "Finding F2. A federal title that names only another state or territory ('... - Guam') loses 25 points, so a perfect "
    "match is still Strong (75). Recommended: add the other-place case to the Possible cap in match.score and score.ts "
    "(PLACE_PENALTY branch), the same way targeted notices are capped."))
def test_federal_notice_for_another_state_is_not_strong():
    text = "dyslexia structured literacy reading tutoring ADHD autism speech children"
    assert _alone_tier("federal", {"title": "Literacy Centers - Guam", "description": text}) != "Strong"


@pytest.mark.xfail(strict=False, reason=(
    "Finding F3. A foundation whose own website says it is not taking new requests ('closed' in the weekly website "
    "check, _cycle.s) is only noted on the card: display only, never scored, so a perfect match is still Strong. "
    "Recommended: cap at Possible when _cycle.s is 'closed', in rank_more.score_foundations and score.ts."))
def test_foundation_whose_website_says_closed_is_not_strong():
    record = {"name": "Closed Fund", "top_purposes": ["dyslexia structured literacy reading tutoring ADHD autism speech children"],
              "city": "Clearwater", "_checked": "2026-12-01", "_cycle": {"s": "closed", "at": "2026-11-20"},
              "sample_grants": [{"to": "A Center", "city": "Clearwater", "state": "FL", "purpose": "reading tutoring", "amount": 9000}]}
    assert _alone_tier("foundation", record) != "Strong"
