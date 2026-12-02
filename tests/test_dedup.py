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


def notice(i, status, number, title="Reading Help for Children", aln=("93.137",), agency="HHS-OPHS", close="2027-03-01", **more):
    return {"id": str(i), "number": number, "title": title, "agency_code": agency, "agency": "Office of Health", "status": status,
            "close_date": close, "aln": list(aln), "description": "Reading help.", "url": f"https://www.grants.gov/search-results-detail/{i}", **more}


# ---------------- the keys ----------------

def test_a_forecast_and_its_posting_are_one_cluster_and_the_posting_is_kept():
    f, p = notice(1, "forecasted", "FOR-1", close=None), notice(2, "posted", "PAR-1")
    merged = dedup.federal([f, p])
    assert [(rule, r["id"], kept["id"]) for rule, r, kept in merged] == [("fed", "1", "2")]
    assert f["cluster"] == p["cluster"] and re.fullmatch(r"fed:[0-9a-f]{12}", p["cluster"])
    assert p["_also"] == [{"s": "Grants.gov forecast", "k": "fed:1"}]


def test_the_key_does_not_change_when_the_posting_joins_a_lone_forecast():
    alone = notice(1, "forecasted", "FOR-1")
    dedup.federal([alone])
    both = [notice(1, "forecasted", "FOR-1"), notice(2, "posted", "PAR-1")]
    dedup.federal(both)
    assert both[0]["cluster"] == alone["cluster"]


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
    """Every pair of records that is one grant listed twice, read straight from the records (not from dedup's own keys)."""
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
            if same_notice or same_page or same_funder or (a.get("cluster") and a.get("cluster") == b.get("cluster")):
                found.append((a.get("id") or a.get("ein"), b.get("id") or b.get("ein")))
    return found


def top(df, records, key, n=15):
    by = {str(r[key]): r for r in records}
    return [by[str(i)] for i in df.head(n)[key]]


@pytest.mark.parametrize("name,ex", [("eto", ETO), *EXAMPLES.items()])
def test_no_top_15_holds_a_duplicate_for_eto_and_the_three_example_profiles(name, ex):
    p = profile(ex)
    federal = gz(DATA / "opportunities.json.gz")["opportunities"]
    fed_all = copy.deepcopy(federal)
    removed = dedup.federal(fed_all)
    kept = [r for r in fed_all if r["id"] not in {x["id"] for _, x, _ in removed}]
    assert len(kept) == len(fed_all) - len(removed) and removed, "the snapshot holds forecast and posting pairs"
    assert duplicate_pairs(top(score(load_frame(kept), p), kept, "id")) == []

    foundations = [r for d in ("foundations", "community") for r in gz(DATA / d / "FL.json.gz")["foundations"]]
    dedup.funders(foundations)
    f15 = top(score_foundations(foundations, p, "FL", []), foundations, "ein")
    assert len(f15) == 15 and duplicate_pairs(f15) == []

    programs = copy.deepcopy(gz(DATA / "florida.json.gz")["programs"])
    dedup.programs(programs, "Florida programs", "fl")
    p15 = top(score_florida(programs, p, None, False, []), programs, "id")
    assert len(p15) == 15 and duplicate_pairs(p15) == []


def test_the_check_would_notice_a_duplicate():
    pair = [notice(1, "forecasted", "FOR-1"), notice(2, "posted", "PAR-1")]
    assert duplicate_pairs(pair) == [(("1"), ("2"))]
    dedup.federal(pair)
    assert duplicate_pairs([pair[1]]) == []
    twin = [program("a"), program("b", url="http://example.org/grants")]
    assert duplicate_pairs(twin) == [("a", "b")]
