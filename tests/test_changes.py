import gzip
import json
from datetime import date

from grantmatch.changes import current, load_freshest, load_previous, update

D1, D2, D3, D4 = date(2026, 11, 17), date(2026, 11, 18), date(2026, 11, 19), date(2026, 11, 20)


def fed(**recs):
    return {f"fed:{k}": {"d": d, "s": s} for k, (d, s) in recs.items()}


def kinds(result):
    return [(e["k"], e["kind"], e["from"], e["to"]) for e in result["events"]]


def test_first_run_is_a_baseline_with_no_events():
    r = update(None, {"fed": fed(a=("2027-03-01", "posted")), "fdn": None}, D1)
    assert r["baseline"] is True and r["events"] == []
    assert r["records"] == {"fed:a": {"d": "2027-03-01", "s": "posted"}}


def test_moved_set_cleared_and_posted():
    prev = update(None, {"fed": fed(a=("2027-02-15", "posted"), b=(None, "forecasted"), c=("2027-01-10", "posted")), "fdn": None}, D1)
    r = update(prev, {"fed": fed(a=("2027-03-01", "posted"), b=("2027-04-01", "posted"), c=(None, "posted")), "fdn": None}, D2)
    assert r["baseline"] is False
    assert sorted(kinds(r)) == sorted([
        ("fed:a", "moved", "2027-02-15", "2027-03-01"),
        ("fed:b", "set", None, "2027-04-01"),
        ("fed:b", "posted", "forecasted", "posted"),
        ("fed:c", "cleared", "2027-01-10", None),
    ])
    assert all(e["at"] == "2026-11-18" for e in r["events"])


def test_unchanged_data_makes_no_events():
    now = {"fed": fed(a=("2027-02-15", "posted")), "fdn": {"fdn:1": {"d": None, "s": "open"}}}
    prev = update(None, now, D1)
    assert update(prev, now, D2)["events"] == []


def test_funder_websites_close_and_reopen():
    prev = update(None, {"fed": None, "fdn": {"fdn:1": {"d": "2027-01-15", "s": "deadline"}, "fdn:2": {"d": None, "s": "closed"}}}, D1)
    r = update(prev, {"fed": None, "fdn": {"fdn:1": {"d": None, "s": "closed"}, "fdn:2": {"d": None, "s": "open"}}}, D2)
    assert ("fdn:1", "closed", "deadline", "closed") in kinds(r)
    assert ("fdn:2", "reopened", "closed", "open") in kinds(r)


def test_a_one_day_dropout_makes_no_event_and_a_longer_one_is_gone():
    many = {str(i): ("2027-01-01", "posted") for i in range(10)}
    prev = update(None, {"fed": fed(**many), "fdn": None}, D1)
    without = {k: v for k, v in many.items() if k != "3"}
    day2 = update(prev, {"fed": fed(**without), "fdn": None}, D2)
    assert day2["events"] == [] and day2["records"]["fed:3"]["m"] == "2026-11-18"
    back = update(day2, {"fed": fed(**many), "fdn": None}, D3)
    assert back["events"] == [] and "m" not in back["records"]["fed:3"]
    day3 = update(day2, {"fed": fed(**without), "fdn": None}, D3)
    day4 = update(day3, {"fed": fed(**without), "fdn": None}, D4)
    assert day3["events"] == []
    assert kinds(day4) == [("fed:3", "gone", "2027-01-01", None)]
    assert "fed:3" not in day4["records"]


def test_a_failed_or_short_fetch_is_carried_over_quietly():
    many = {str(i): ("2027-01-01", "posted") for i in range(10)}
    prev = update(None, {"fed": fed(**many), "fdn": {"fdn:1": {"d": None, "s": "open"}}}, D1)
    missing = update(prev, {"fed": None, "fdn": {"fdn:1": {"d": None, "s": "open"}}}, D2)
    assert missing["events"] == [] and missing["records"] == prev["records"]
    short = update(prev, {"fed": fed(**{"0": ("2027-05-05", "posted")}), "fdn": {"fdn:1": {"d": None, "s": "open"}}}, D2)
    assert short["events"] == [] and short["records"]["fed:0"]["d"] == "2027-01-01"


def test_old_events_are_dropped_after_60_days():
    prev = {"records": {}, "events": [{"k": "fed:x", "kind": "moved", "from": "a", "to": "b", "at": "2026-09-01"},
                                      {"k": "fed:y", "kind": "moved", "from": "a", "to": "b", "at": "2026-10-01"}]}
    r = update(prev, {"fed": {}, "fdn": None}, D1)
    assert [e["k"] for e in r["events"]] == ["fed:y"]


def test_reads_the_exported_files(tmp_path):
    def gz(name, payload):
        (tmp_path / name).write_bytes(gzip.compress(json.dumps(payload).encode()))
    gz("federal.json.gz", {"records": [{"id": 9, "close_date": "2027-02-01T00:00:00", "status": "posted"}, {"id": 8, "close_date": "", "status": "forecasted"}]})
    gz("foundations-FL.json.gz", {"records": [
        {"ein": "111111111", "_cycle": {"s": "deadline", "d": "2027-01-15", "q": "x", "at": "2026-11-15"}},
        {"ein": "121212121", "_cycle": {"s": "apply", "u": "https://x"}}, {"ein": "131313131"}]})
    now = current(tmp_path)
    assert now["fed"] == {"fed:9": {"d": "2027-02-01", "s": "posted"}, "fed:8": {"d": None, "s": "forecasted"}}
    assert now["fdn"] == {"fdn:111111111": {"d": "2027-01-15", "s": "deadline"}}
    assert current(tmp_path / "nothing") == {"fed": None, "fdn": None, "fl": None, "st": None}


def test_previous_file_that_cannot_be_read_is_none(tmp_path):
    assert load_previous(None) is None
    assert load_previous(str(tmp_path / "missing.json")) is None
    bad = tmp_path / "bad.json"
    bad.write_text("not json", encoding="utf-8")
    assert load_previous(str(bad)) is None


NEW = "https://grantmatcher.solutionsbyrich.com/data/changes.json"
OLD = "https://rendellrich.github.io/grant-matcher/data/changes.json"


def serve(monkeypatch, answers):
    """Fakes requests.get: each URL answers a dict (as JSON), an HTML page, a status code, or a dropped connection."""
    import requests

    class Answer:
        def __init__(self, a):
            self.a = a
            self.ok = not isinstance(a, int)

        def json(self):
            if isinstance(self.a, dict):
                return self.a
            raise ValueError("not JSON")

    def get(url, timeout):
        a = answers[url]
        if a == "down":
            raise requests.ConnectionError(url)
        return Answer(a)

    monkeypatch.setattr("grantmatch.changes.requests.get", get)


def copy(at):
    return {"updated_at": at, "baseline": False, "records": {"fed:1": {"d": "2027-03-01", "s": "posted"}}, "events": []}


def test_the_new_address_is_used_when_it_reads(monkeypatch):
    serve(monkeypatch, {NEW: copy("2026-12-07"), OLD: "down"})
    assert load_freshest([NEW, OLD])["updated_at"] == "2026-12-07"


def test_github_io_is_used_when_the_new_address_fails(monkeypatch):
    for bad in ("<!DOCTYPE html><html></html>", 404, "down", {"not": "a changes file"}):
        serve(monkeypatch, {NEW: bad, OLD: copy("2026-12-06")})
        assert load_freshest([NEW, OLD]) == copy("2026-12-06")


def test_the_fresher_copy_wins_and_a_tie_goes_to_the_first(monkeypatch):
    serve(monkeypatch, {NEW: copy("2026-12-05"), OLD: copy("2026-12-07")})  # a Cloudflare push failed: the new address is behind
    assert load_freshest([NEW, OLD])["updated_at"] == "2026-12-07"
    serve(monkeypatch, {NEW: copy("2026-12-07"), OLD: copy("2026-12-05")})
    assert load_freshest([NEW, OLD])["updated_at"] == "2026-12-07"
    tie_new, tie_old = copy("2026-12-07"), copy("2026-12-07")
    tie_old["events"] = [{"k": "fed:1", "kind": "posted", "at": "2026-12-07"}]
    serve(monkeypatch, {NEW: tie_new, OLD: tie_old})
    assert load_freshest([NEW, OLD]) is tie_new


def test_a_missing_or_numeric_updated_at_loses_to_a_dated_copy(monkeypatch):
    for odd in ({k: v for k, v in copy("x").items() if k != "updated_at"}, {**copy("x"), "updated_at": 20261207}):
        serve(monkeypatch, {NEW: odd, OLD: copy("2026-12-06")})
        assert load_freshest([NEW, OLD])["updated_at"] == "2026-12-06"
        serve(monkeypatch, {NEW: copy("2026-12-06"), OLD: odd})
        assert load_freshest([NEW, OLD])["updated_at"] == "2026-12-06"


def test_no_copy_that_reads_is_none_and_the_run_is_a_baseline(monkeypatch):
    serve(monkeypatch, {NEW: 404, OLD: "down"})
    assert load_freshest([NEW, OLD]) is None
    assert load_freshest([]) is None
    assert update(load_freshest([NEW, OLD]), {"fed": {"fed:1": {"d": None, "s": "posted"}}}, D1)["baseline"] is True


# ---------------- the dated diff: added, removed, deadline moved, link failed, now invitation-only, merged ----------------

def st(**recs):
    return {f"st:{k}": v for k, v in recs.items()}


def flagged_baseline(now):
    return update(update(None, now, D1), now, D1)  # a second file, so the flags exist and the next run compares them


def test_added_removed_moved_link_failed_and_invitation_only_are_counted_by_day():
    before = {"st": st(a={"d": "2027-01-10", "s": ""}, b={"d": None, "s": ""}, c={"d": None, "s": ""}, d={"d": None, "s": ""}), "fed": None}
    prev = flagged_baseline(before)
    now = {"st": st(a={"d": "2027-02-10", "s": ""}, b={"d": None, "s": "", "l": 1}, c={"d": None, "s": "", "i": 1}, e={"d": None, "s": ""}), "fed": None}
    day2 = update(prev, now, D2)  # d is missing for one day only
    assert sorted(kinds(day2)) == sorted([("st:a", "moved", "2027-01-10", "2027-02-10"), ("st:b", "link_failed", None, None),
                                          ("st:c", "invitation_only", None, None), ("st:e", "added", None, None)])
    day3 = update(day2, now, D3)
    assert ("st:d", "removed", None, None) not in kinds(day3)
    day4 = update(day3, now, D4)  # d has now been gone two days
    assert ("st:d", "removed", None, None) in kinds(day4) and "st:d" not in day4["records"]
    assert day4["diffs"][0] == {"at": "2026-11-20", "added": 0, "invitation_only": 0, "link_failed": 0, "moved": 0, "removed": 1, "dedup": None}
    assert day4["diffs"][1] == {"at": "2026-11-18", "added": 1, "invitation_only": 1, "link_failed": 1, "moved": 1, "removed": 0, "dedup": None}


def test_a_link_that_stays_dead_or_a_program_that_stays_invitation_only_is_said_once():
    now = {"st": st(a={"d": None, "s": "", "l": 1, "i": 1}), "fed": None}
    prev = flagged_baseline({"st": st(a={"d": None, "s": ""}), "fed": None})
    first = update(prev, now, D2)
    assert [e["kind"] for e in first["events"]] == ["invitation_only", "link_failed"]
    assert update(first, now, D3)["events"] == first["events"]


def test_the_first_file_with_flags_sets_them_without_events():
    old = {"records": {"st:a": {"d": None, "s": ""}}, "events": []}  # written before the flags existed
    r = update(old, {"st": st(a={"d": None, "s": "", "l": 1, "i": 1}), "fed": None}, D2)
    assert r["events"] == [] and r["flags"] is True and r["records"]["st:a"]["l"] == 1


def test_a_source_with_nothing_before_it_is_a_baseline_not_all_new():
    old = {"records": {"fed:1": {"d": None, "s": "posted"}}, "events": [], "flags": True}
    r = update(old, {"fed": {"fed:1": {"d": None, "s": "posted"}}, "st": st(a={"d": None, "s": ""}), "fdn": None}, D2)
    assert r["events"] == [] and "st:a" in r["records"]


def test_a_federal_forecast_the_export_folded_into_its_posting_is_a_merge_not_a_gone_notice():
    both = fed(f=(None, "forecasted"), p=("2027-03-01", "posted"), **{str(i): (None, "posted") for i in range(10)})
    prev = update(None, {"fed": both, "fdn": None}, D1)
    after = {k: v for k, v in both.items() if k != "fed:f"}
    r = update(prev, {"fed": after, "fdn": None}, D2, {"fed:f": "fed:p"})
    assert kinds(r) == [("fed:f", "merged", None, "fed:p")] and "fed:f" not in r["records"]
    assert update(r, {"fed": after, "fdn": None}, D3)["events"] == r["events"]  # and nothing more later


def test_the_dedup_count_of_each_day_is_kept_with_the_days_diff_and_the_last_runs_keys():
    dedup = {"removed": 5, "by_rule": {"fed": 5}, "by_file": {"federal": 5}, "keys": ["fed:1", "fed:2"]}
    day1 = update(None, {"fed": fed(a=(None, "posted"))}, D1, dedup=dedup, sources={"federal": {"search2": {"200": 4}}})
    day2 = update(day1, {"fed": fed(a=(None, "posted"))}, D2, dedup={**dedup, "removed": 4, "by_rule": {"fed": 4}, "keys": ["fed:1"]})
    assert [(d["at"], d["dedup"]) for d in day2["diffs"]] == [("2026-11-18", {"removed": 4, "by_rule": {"fed": 4}}),
                                                               ("2026-11-17", {"removed": 5, "by_rule": {"fed": 5}})]
    assert day2["dedup"]["keys"] == ["fed:1"] and day1["sources"] == {"federal": {"search2": {"200": 4}}}


def test_the_export_flags_become_the_changes_flags(tmp_path):
    (tmp_path / "programs-OH.json.gz").write_bytes(gzip.compress(json.dumps({"records": [
        {"id": "oh-1", "closes": "2027-02-01", "_link": "dead"}, {"id": "local-oh-2", "by_invitation": True},
        {"id": "oh-3", "_apply": {"restrictions": "Does not accept unsolicited requests."}}, {"id": "oh-4"}]}).encode()))
    (tmp_path / "foundations-OH.json.gz").write_bytes(gzip.compress(json.dumps({"records": [
        {"ein": "111111111", "_site_http": 404}, {"ein": "222222222", "preselected_only": True}, {"ein": "333333333", "_cycle": {"s": "open"}},
        {"ein": "444444444", "_site_http": 503}, {"ein": "Jordan Sample 813-555-0147", "_site_http": 404}]}).encode()))
    (tmp_path / "meta.json").write_text(json.dumps({"http": {"websites": {"checked_at": "2026-12-01"}}}), encoding="utf-8")
    now = current(tmp_path)
    assert now["st"] == {"st:oh-1": {"d": "2027-02-01", "s": "", "l": 1}, "st:local-oh-2": {"d": None, "s": "", "i": 1},
                         "st:oh-3": {"d": None, "s": "", "i": 1}, "st:oh-4": {"d": None, "s": ""}}
    # a funder is followed once its site is read or has failed; a gone page (404) fails at once, a down one (503) is "u", the check's day
    assert now["fdn"] == {"fdn:111111111": {"d": None, "s": "", "l": 1}, "fdn:333333333": {"d": None, "s": "open"},
                          "fdn:444444444": {"d": None, "s": "", "u": "2026-12-01"}}  # and a funder with no usable EIN is not keyed


def test_a_site_that_is_down_fails_only_at_a_second_check_on_another_day():
    down = lambda day: {"fdn": {"fdn:444444444": {"d": None, "s": "", "u": day}}, "fed": None}
    prev = flagged_baseline(down("2026-12-01"))
    same_check = update(prev, down("2026-12-01"), D2)  # another run, the same weekly file
    assert same_check["events"] == [] and "l" not in same_check["records"]["fdn:444444444"]
    second = update(same_check, down("2026-12-08"), date(2026, 12, 8))
    assert [e["kind"] for e in second["events"]] == ["link_failed"] and second["records"]["fdn:444444444"]["l"] == 1
    third = update(second, down("2026-12-15"), date(2026, 12, 15))  # still down: said once, still failed
    assert [e["kind"] for e in third["events"]] == ["link_failed"] and third["records"]["fdn:444444444"]["l"] == 1
    back = update(third, {"fdn": {"fdn:444444444": {"d": None, "s": "open"}}, "fed": None}, date(2026, 12, 22))
    assert "l" not in back["records"]["fdn:444444444"] and "u" not in back["records"]["fdn:444444444"]


def test_a_page_that_is_gone_fails_at_once():
    prev = flagged_baseline({"fdn": {"fdn:111111111": {"d": None, "s": "open"}}, "fed": None})
    r = update(prev, {"fdn": {"fdn:111111111": {"d": None, "s": "", "l": 1}}, "fed": None}, D2)
    assert [e["kind"] for e in r["events"]] == ["link_failed"]
