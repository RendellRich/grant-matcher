"""The export's one dedup pass (grantmatch/dedup.py): the cluster key on every record, "Also listed under", the dated diff
and the scrub on all of them. Names, numbers and addresses here are made up."""
import copy
import gzip
import json
import random
import re
from datetime import date
from pathlib import Path

import numpy as np
import pytest

from grantmatch import changes, dedup, export_web
from grantmatch.export_web import EXAMPLES, GOLDEN_DAY
from grantmatch.match import Profile, load_frame, score
from grantmatch.rank_more import score_florida, score_foundations
from test_pii import FOUNDATION, PROGRAM, leaks, planted

DATA = Path(__file__).resolve().parent.parent / "data"


def gz(path: Path):
    return json.loads(gzip.decompress(path.read_bytes()))


def notice(i, status, number, title="Reading Help for Children", aln=("93.137",), agency="HHS-OPHS", close="2027-03-01", opened="2026-01-01", **more):
    return {"id": str(i), "number": number, "title": title, "agency_code": agency, "agency": "Office of Health", "status": status,
            "open_date": opened, "close_date": close, "aln": list(aln), "description": "Reading help.", "url": f"https://www.grants.gov/search-results-detail/{i}", **more}


# ---------------- the keys ----------------

def test_a_forecast_and_its_posting_are_one_cluster_and_the_posting_is_kept():
    f, p = notice(1, "forecasted", "FOR-1", close=None), notice(2, "posted", "PAR-1")
    merged = dedup.federal([f, p])
    assert [(rule, r["id"], kept["id"]) for rule, r, kept in merged] == [("fed", "1", "2")]
    assert f["cluster"] == p["cluster"] and re.fullmatch(r"fed:[0-9a-f]{12}\.par-1", p["cluster"])
    assert p["_also"] == [{"s": "Grants.gov forecast", "k": "fed:1"}]


def test_a_forecast_opened_after_the_posting_is_a_later_notice_and_is_not_merged():
    posting = notice(1, "posted", "PAR-25-444", opened="2025-11-26")
    reissue = notice(2, "forecasted", "PAR-26-149", opened="2026-03-10")
    assert dedup.federal([posting, reissue]) == [] and "_also" not in posting
    assert reissue["cluster"] != posting["cluster"]
    same_day = [notice(3, "posted", "P-1", title="X", opened="2026-02-01"), notice(4, "forecasted", "F-1", title="X", opened="2026-02-01")]
    assert len(dedup.federal(same_day)) == 1  # on or before: the same day merges


def test_a_notice_with_no_open_date_is_never_merged():
    posting, forecast = notice(1, "posted", "P-1", opened=None), notice(2, "forecasted", "F-1", opened="2025-01-01")
    assert dedup.federal([posting, forecast]) == []


def test_a_postings_key_is_the_same_alone_with_a_forecast_or_with_a_sibling():
    key = lambda recs: next(r["cluster"] for r in recs if r["id"] == "2")
    alone = [notice(2, "posted", "PAR-1")]
    dedup.federal(alone)
    with_forecast = [notice(1, "forecasted", "FOR-1", opened="2025-01-01"), notice(2, "posted", "PAR-1")]
    dedup.federal(with_forecast)
    with_sibling = [notice(2, "posted", "PAR-1"), notice(3, "posted", "PAR-2")]
    dedup.federal(with_sibling)
    with_both = [notice(1, "forecasted", "FOR-1", opened="2025-01-01"), notice(2, "posted", "PAR-1"), notice(3, "posted", "PAR-2")]
    dedup.federal(with_both)
    assert key(alone) == key(with_forecast) == key(with_sibling) == key(with_both) and key(alone).endswith(".par-1")


def test_a_lone_forecast_is_the_digest_alone_and_the_merged_cluster_takes_the_postings_key():
    f = notice(1, "forecasted", "FOR-1")
    dedup.federal([f])
    assert re.fullmatch(r"fed:[0-9a-f]{12}", f["cluster"])
    p = notice(2, "posted", "PAR-1", opened="2026-06-01")
    f2 = notice(1, "forecasted", "FOR-1")
    dedup.federal([f2, p])
    assert f2["cluster"] == p["cluster"] and p["cluster"].startswith(f["cluster"] + ".")


def test_the_real_pairs_the_data_audit_questioned():
    """Ids from data/opportunities.json.gz. The two later notices (a drug-development reissue, a cancer-center reissue) were
    forecasts opened after the posting, so they stay; the Teaching Health Center forecast was opened first and still merges."""
    recs = {r["id"]: r for r in gz(DATA / "opportunities.json.gz")["opportunities"]}
    for pair in (("357529", "363557"), ("360918", "361439"), ("363111", "363324")):
        posting, forecast = (recs[i] for i in pair)
        assert (posting["status"], forecast["status"]) == ("posted", "forecasted")
        merged = dedup.federal([copy.deepcopy(posting), copy.deepcopy(forecast)])
        assert len(merged) == (1 if pair[0] == "363111" else 0), pair
    kept = {(f["id"], p["id"]) for _, f, p in dedup.federal(copy.deepcopy(list(recs.values())))}
    assert kept == {("351252", "354573"), ("356975", "360006"), ("363324", "363111")}


def test_postings_that_share_a_title_are_separate_competitions_with_their_own_keys():
    a, b = notice(1, "posted", "HRSA-27-001"), notice(2, "posted", "HRSA-27-002")
    forecast = notice(3, "forecasted", "HRSA-27-003")
    assert dedup.federal([a, b, forecast]) == []
    assert len({a["cluster"], b["cluster"], forecast["cluster"]}) == 3
    assert a["cluster"].endswith(".hrsa-27-001") and "_also" not in a


def test_a_different_agency_aln_or_title_is_another_notice():
    base = notice(1, "posted", "A-1")
    others = [notice(2, "forecasted", "A-2", agency="NSF"), notice(3, "forecasted", "A-3", aln=("10.001",)),
              notice(4, "forecasted", "A-4", title="Math Help for Children")]
    assert dedup.federal([base, *others]) == []
    assert len({r["cluster"] for r in [base, *others]}) == 4


def test_titles_are_cleaned_the_same_way_whatever_the_case_or_punctuation():
    a, b = notice(1, "posted", "A-1", title="Reading  Help, for Children!"), notice(2, "forecasted", "A-2", title="READING HELP FOR CHILDREN")
    assert len(dedup.federal([a, b])) == 1


def test_the_same_funder_listed_twice_keeps_the_last_and_one_key():
    private = {"ein": "123456789", "kind": "Private foundation", "name": "A"}
    community = {"ein": "123456789", "kind": "Community foundation", "name": "A"}
    other = {"ein": "987654321", "kind": "Private foundation", "name": "B"}
    merged = dedup.funders([private, other, community])
    assert [(r["kind"], kept["kind"]) for _, r, kept in merged] == [("Private foundation", "Community foundation")]
    assert private["cluster"] == community["cluster"] == "ein:123456789" and other["cluster"] == "ein:987654321"
    assert community["_also"] == [{"s": "Private foundation list", "k": "fdn:123456789"}]


def program(id, title="Community Impact Grants", agency="A Community Foundation", url="https://www.example.org/grants/", **more):
    return {"id": id, "title": title, "agency": agency, "url": url, "objectives": "x" * 5, **more}


def test_programs_with_one_link_title_and_agency_are_one_cluster_and_the_fuller_one_is_kept():
    thin, full = program("a-1"), program("local-a-1", objectives="x" * 50, closes="2027-06-01", url="http://example.org/grants")
    merged = dedup.programs([thin, full], "Ohio programs")
    assert [(r["id"], kept["id"]) for _, r, kept in merged] == [("a-1", "local-a-1")]
    assert thin["cluster"] == full["cluster"] and full["_also"] == [{"s": "Ohio programs", "k": "st:a-1"}]


def test_two_funders_sharing_a_page_and_a_title_stay_apart():
    a, b = program("a", agency="North Community Foundation"), program("b", agency="South Community Foundation")
    assert dedup.programs([a, b], "Michigan programs") == [] and a["cluster"] != b["cluster"]


def test_a_link_with_its_own_id_in_the_query_tells_records_apart():
    a, b = program("a", url="https://x.org/p?id=1"), program("b", url="https://x.org/p?id=2")
    assert dedup.programs([a, b], "Florida programs") == []


def test_a_record_with_no_link_is_its_own_cluster():
    r = program("local-1", url="")
    dedup.programs([r], "x")
    assert r["cluster"] == "rec:local-1"


def test_the_result_does_not_depend_on_the_order_the_records_come_in():
    def run(seed):
        recs = [notice(1, "forecasted", "FOR-1"), notice(2, "posted", "PAR-1"), notice(3, "posted", "PAR-2", title="Other"),
                notice(4, "forecasted", "FOR-4", title="Other")]
        random.Random(seed).shuffle(recs)
        merged = dedup.federal(recs)
        return sorted((r["id"], r["cluster"], json.dumps(r.get("_also"))) for r in recs), sorted((r["id"], k["id"]) for _, r, k in merged)
    assert run(1) == run(2) == run(3)


def test_a_key_made_up_of_digits_is_never_read_as_a_phone_number():
    for i in range(300):
        assert not leaks({"cluster": dedup.federal_base(notice(i, "posted", f"N-{i}", title=f"Title {i}"))}, "")


# ---------------- the export ----------------

@pytest.fixture
def shipped(tmp_path, monkeypatch):
    """A federal pair, a funder listed twice and a link twice, with contacts planted in every free-text field, through the
    export's own queue and writers."""
    monkeypatch.setattr(export_web, "BMF_NAMES", set())
    monkeypatch.setattr(export_web, "STUBS", {})
    export_web.QUEUE.clear()
    export_web.REMOVED.clear()
    export_web.DEDUPED["rule"].clear()
    export_web.DEDUPED["file"].clear()
    dirty = {"description": "Questions: call Jordan Sample at 813-555-0147 or jordan@example.org.", "agency": "Office of Health, Attn: Mrs. Example"}
    fed = [notice(1, "forecasted", "FOR-1", **dirty), notice(2, "posted", "PAR-1", **dirty)]
    prog = [{**PROGRAM, "id": "xx-1", "url": "https://example.gov/grant"}, {**PROGRAM, "id": "local-xx-1", "url": "https://example.gov/grant/"}]
    ids2 = np.zeros((2, 384), dtype=np.float16)
    export_web.queue("federal", "federal", {"records": fed}, ["1", "2"], ids2)
    export_web.queue("programs-TX", "programs", {"state": "TX", "records": prog}, ["xx-1", "local-xx-1"], ids2, "Texas programs")
    export_web.flush(tmp_path)
    one = np.zeros((1, 384), dtype=np.float16)
    pair = [copy.deepcopy(FOUNDATION), copy.deepcopy(FOUNDATION)]
    for r in pair:
        export_web.tidy_foundation(r)
    merged = dedup.funders(pair)
    export_web.drop("foundations-FL", merged, "fdn")
    export_web.write(tmp_path, "foundations-FL", {"state": "FL", "records": pair[1:]}, ["999999999"], one)
    return tmp_path


def read(folder, name):
    return gz(folder / f"{name}.json.gz")["records"]


def test_every_exported_record_carries_a_cluster_key(shipped):
    for name in ("federal", "programs-TX", "foundations-FL"):
        assert all(re.fullmatch(r"(?:fed|lnk|ein):[0-9a-z.-]+", r["cluster"]) for r in read(shipped, name)), name


def test_the_duplicates_are_gone_and_the_kept_record_says_where_else_it_is_listed(shipped):
    fed = read(shipped, "federal")
    assert [r["id"] for r in fed] == ["2"] and fed[0]["_also"] == [{"s": "Grants.gov forecast", "k": "fed:1"}]
    tx = read(shipped, "programs-TX")
    assert len(tx) == 1 and tx[0]["_also"][0]["s"] == "Texas programs"
    assert gz(shipped / "programs-TX.json.gz")["vec_ids"] == [tx[0]["id"]]  # the removed record's vector goes too
    log = export_web.dedup_summary()
    assert log["removed"] == 3 and log["by_rule"] == {"ein": 1, "fed": 1, "link": 1}
    assert log["keys"] == ["fdn:999999999", "fed:1", "st:" + ("xx-1" if tx[0]["id"] == "local-xx-1" else "local-xx-1")]


def test_the_new_outputs_hold_no_name_number_or_address(shipped):
    fed, tx = read(shipped, "federal"), read(shipped, "programs-TX")
    keys = {"cluster": [r["cluster"] for r in fed + tx], "also": [r["_also"] for r in fed + tx]}
    log = export_web.dedup_summary()
    previous = changes.update(None, {"fed": {"fed:1": {"d": "2027-03-01", "s": "forecasted"}}, "st": {"st:xx-1": {"d": None, "s": ""}}}, date(2026, 12, 1))
    result = changes.update(previous, changes.current(shipped), date(2026, 12, 2), changes.merged_into(shipped), log,
                            {"federal": {"search2": {"200": 3}}})
    for name, value in {"keys": keys, "log": log, "changes": result}.items():
        assert not leaks(value, name), name
        assert not planted(json.dumps(value)), name
    assert {e["kind"] for e in result["events"]} >= {"merged"}


# ---------------- the measure: no duplicates in a top 15 ----------------

ETO = {"label": "Exceed the Odds (a stand-in: the saved profile is in ETO's own database)", "org_type": "education",
       "mission": "We give children literacy, speech and tutoring support at no cost or on a sliding scale.",
       "keywords": "literacy, dyslexia, speech, tutoring, reading, children, learning disabilities, after school",
       "categories": ["ED", "HU", "ISS"], "state": "FL"}


def profile(ex):
    typed = [k.strip() for k in ex["keywords"].split(",") if k.strip()]
    return Profile(mission=ex["mission"], keywords=typed, categories=ex["categories"], today=GOLDEN_DAY, state=ex["state"])


def duplicate_pairs(records):
    """Every pair of records that is one grant listed twice, read straight from the records: the same posting and forecast,
    the same page, title and agency, or the same EIN. It does not read dedup's cluster keys."""
    def norm(s):
        return re.sub(r"[^a-z0-9]+", " ", str(s or "").lower().replace("&", " and ")).strip()

    def link(u):
        return re.sub(r"^https?://(www\.)?", "", str(u or "").lower()).rstrip("/")

    found = []
    for i, a in enumerate(records):
        for b in records[i + 1:]:
            same_notice = ("agency_code" in a and a.get("agency_code") == b.get("agency_code") and sorted(a.get("aln") or []) == sorted(b.get("aln") or [])
                           and norm(a.get("title")) == norm(b.get("title")) and {a.get("status"), b.get("status")} == {"posted", "forecasted"})
            same_page = (a.get("url") and link(a["url"]) == link(b.get("url")) and norm(a.get("title")) == norm(b.get("title"))
                         and norm(a.get("agency")) == norm(b.get("agency")))
            same_funder = "ein" in a and str(a["ein"]) == str(b.get("ein"))
            if same_notice or same_page or same_funder:
                found.append((a.get("id") or a.get("ein"), b.get("id") or b.get("ein")))
    return found


_RAW = {}


def raw(branch):
    """The snapshot's records for a list, each with a "uid" so a copy can be told from its original."""
    if branch not in _RAW:
        if branch == "federal":
            recs = gz(DATA / "opportunities.json.gz")["opportunities"]
        elif branch == "foundations":
            recs = [r for d in ("foundations", "community") for r in gz(DATA / d / "FL.json.gz")["foundations"]]
        else:
            recs = gz(DATA / "florida.json.gz")["programs"]
        _RAW[branch] = recs
    out = copy.deepcopy(_RAW[branch])
    for i, r in enumerate(out):
        r["uid"] = i
    return out


def ranked(branch, records, p):
    if branch == "federal":
        return score(load_frame(records), p)
    if branch == "foundations":
        return score_foundations(records, p, "FL", [])
    return score_florida(records, p, None, False, [])


def twin_of(branch, rec):
    """The top-ranked record listed a second time the way the rules call a duplicate, under a new identity."""
    twin = {**copy.deepcopy(rec), "uid": 10**6}
    if branch == "federal":  # its forecast or its posting, another opportunity number
        twin.update(id="990001", number="DUP-1", status="forecasted" if rec["status"] == "posted" else "posted")
    elif branch == "programs":
        twin["id"] = "fl-990001"
    return twin  # a funder's twin keeps its EIN


FUNCTIONS = {"federal": "federal", "foundations": "funders", "programs": "programs"}


def top15(branch, ex, monkeypatch, enabled):
    p = profile(ex)
    records = raw(branch)
    top_uid = ranked(branch, records, p).iloc[0]["uid"]
    records.append(twin_of(branch, next(r for r in records if r["uid"] == top_uid)))
    if not enabled:
        monkeypatch.setattr(dedup, FUNCTIONS[branch], lambda *a, **k: [])
    merged = (dedup.federal(records) if branch == "federal" else dedup.funders(records) if branch == "foundations"
              else dedup.programs(records, "Florida programs", "fl"))
    gone = {id(r) for _, r, _ in merged}
    records = [r for r in records if id(r) not in gone]
    by = {r["uid"]: r for r in records}
    return [by[u] for u in ranked(branch, records, p).head(15)["uid"]]


# The dedup check needs a few profiles, not every example: the first three keep it as fast as it was.
CASES = [("eto", ETO), *[(k, EXAMPLES[k]) for k in ("literacy", "food", "arts")]]


@pytest.mark.parametrize("branch", ["federal", "foundations", "programs"])
@pytest.mark.parametrize("name,ex", CASES)
def test_no_top_15_holds_a_duplicate_for_eto_and_the_three_example_profiles(name, ex, branch, monkeypatch):
    """The top-ranked record of each list is added a second time (a forecast for a posting, a funder again, a program under a
    new id), so a duplicate is in every top 15 unless the pass takes it out."""
    got = top15(branch, ex, monkeypatch, True)
    assert len(got) == 15 and duplicate_pairs(got) == []


@pytest.mark.parametrize("branch", ["federal", "foundations", "programs"])
@pytest.mark.parametrize("name,ex", CASES)
def test_the_same_check_fails_when_that_lists_dedup_is_switched_off(name, ex, branch, monkeypatch):
    got = top15(branch, ex, monkeypatch, False)
    assert duplicate_pairs(got), "the copy reaches the top 15, so the test above can fail"


def test_a_funder_with_no_usable_ein_is_never_merged_or_keyed_on_junk():
    odd = [{"name": "A FUND", "city": "TAMPA", "state": "FL", "kind": "x"}, {"name": "B FUND", "city": "TAMPA", "state": "FL", "ein": None},
           {"name": "C FUND", "ein": ""}, {"name": "D FUND", "ein": "Jordan Sample 813-555-0147"}, {"name": "E FUND", "ein": "12345"}]
    assert dedup.funders(odd) == []
    keys = [r["cluster"] for r in odd]
    assert len(set(keys)) == 5 and all(re.fullmatch(r"rec:[0-9a-f]{12}", k) for k in keys)
    assert not planted(json.dumps(keys)) and "None" not in json.dumps(keys)


def test_an_ein_written_with_a_dash_is_the_same_funder():
    a, b = {"ein": "12-3456789", "kind": "Private foundation"}, {"ein": "123456789", "kind": "Community foundation"}
    assert [(r["ein"], k["ein"]) for _, r, k in dedup.funders([a, b])] == [("12-3456789", "123456789")]
    assert a["cluster"] == b["cluster"] == "ein:123456789" and b["_also"][0]["k"] == "fdn:123456789"


def test_two_postings_with_one_number_still_get_two_keys():
    a, b = notice(1, "posted", "P-1"), notice(2, "posted", "P-1")
    assert dedup.federal([a, b]) == [] and a["cluster"] != b["cluster"]
    assert a["cluster"].endswith(".p-1-1") and b["cluster"].endswith(".p-1-2")


def test_the_same_program_in_two_states_keeps_both_records_and_one_key():
    """A profile sees one state's list, so each state keeps its own record. The key is the same, so the meter counts one grant."""
    oregon = [program("local-or-gorge", title="GCF Community Grants", agency="Gorge Community Foundation", url="https://gorgecf.org/grants")]
    washington = [program("local-wa-gorge", title="GCF Community Grants", agency="Gorge Community Foundation", url="https://www.gorgecf.org/grants/")]
    assert dedup.programs(oregon, "Oregon programs") == [] and dedup.programs(washington, "Washington programs") == []
    assert oregon[0]["cluster"] == washington[0]["cluster"] and "_also" not in oregon[0] and "_also" not in washington[0]


def test_the_check_would_notice_a_duplicate():
    pair = [notice(1, "forecasted", "FOR-1"), notice(2, "posted", "PAR-1")]
    assert duplicate_pairs(pair) == [("1", "2")]
    dedup.federal(pair)
    assert duplicate_pairs([pair[1]]) == []
    assert duplicate_pairs([program("a"), program("b", url="http://example.org/grants")]) == [("a", "b")]
    assert duplicate_pairs([{"ein": "1"}, {"ein": "1"}]) == [("1", "1")]


def test_a_lone_forecasts_key_changes_when_another_forecast_of_the_digest_appears_and_a_postings_never_does():
    lone = notice(1, "forecasted", "FOR-1")
    dedup.federal([lone])
    before = lone["cluster"]
    pair = [notice(1, "forecasted", "FOR-1"), notice(2, "forecasted", "FOR-2")]
    dedup.federal(pair)
    assert before.count(".") == 0 and pair[0]["cluster"] == before + ".for-1" and pair[1]["cluster"] == before + ".for-2"


def test_open_dates_are_compared_only_when_both_are_yyyy_mm_dd():
    for opened in ("2026-3-10", "03/10/2026", "2026-03-10T00:00", "", 20260310):
        posting, forecast = notice(1, "posted", "P-1", opened="2026-06-01"), notice(2, "forecasted", "F-1", opened=opened)
        assert dedup.federal([posting, forecast]) == [], opened
        posting, forecast = notice(1, "posted", "P-1", opened=opened), notice(2, "forecasted", "F-1", opened="2026-01-01")
        assert dedup.federal([posting, forecast]) == [], opened
