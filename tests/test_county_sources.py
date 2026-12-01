import gzip
import json

import pytest

from grantmatch import county_sources as cs
from grantmatch.funders import Places

PLACES = Places({"GA": {"Bibb": ["Macon"], "Fulton": ["Atlanta", "Roswell"], "DeKalb": ["Atlanta"], "Clay": []}})


def funder(ein, city="Macon", state="GA", share=10, count=10, grants=(), **more):
    return {"ein": ein, "city": city, "state": state, "grant_count": count, "recipient_states": {"GA": share},
            "sample_grants": [{"city": c, "state": s} for c, s in grants], **more}


def place(*records):
    return cs.place_funders(list(records), "GA", PLACES)


def test_counts_for_its_own_county_and_where_it_gave_best_first():
    placed, _, passing, _ = place(funder("2", city="ROSWELL", grants=[("MACON", "GA"), ("Macon", "FL")]), funder("1"))
    assert placed == {"Bibb": {"private": ["1", "2"]}, "Fulton": {"private": ["2"]}}  # based there comes first
    assert passing["private"] == 2


@pytest.mark.parametrize("record", [
    funder("1", state="NY", grants=[("Macon", "GA")]),  # based in another state
    funder("1", share=5, count=10),  # not more than half in the state
    funder("1", preselected_only=True),
])
def test_national_and_preselected_funders_do_not_count(record):
    placed, notes, passing, _ = place(record)
    assert placed == {} and not passing["private"]
    assert notes == {"Bibb": {cs.LEFT_OUT}}


def test_a_place_in_two_counties_counts_for_neither():
    placed, notes, passing, _ = place(funder("1", city="Atlanta", kind="Community foundation"))
    assert placed == {} and passing["community"] == 1  # still a local funder of the state
    assert notes == {"Fulton": {cs.AMBIGUOUS}, "DeKalb": {cs.AMBIGUOUS}}


def test_a_mailing_name_the_places_file_words_differently():
    places = Places({"TN": {"Davidson": ["Nashville-Davidson"]}})
    assert cs.counties_of("TN", "NASHVILLE", places) == {"Davidson"}
    assert cs.counties_of("TN", "Nowhere", places) == set()


def test_a_leading_mt_or_ft_is_spelled_out():
    places = Places({"TX": {"Franklin": ["Mount Vernon"], "Tarrant": ["Fort Worth"]}})
    assert cs.counties_of("TX", "MT VERNON", places) == {"Franklin"}
    assert cs.counties_of("TX", "Ft. Worth", places) == {"Tarrant"}
    assert cs.counties_of("TX", "Mtvernon", places) == set()


def test_one_past_grant_only():
    outside = funder("1", city="Roswell", grants=[("Macon", "GA")])
    assert place(outside)[3] == {"Bibb"}
    assert place(funder("1", city="Roswell", grants=[("Macon", "GA")] * 2))[3] == set()  # two grants
    assert place(outside, funder("2", city="Roswell", grants=[("Macon", "GA")]))[3] == set()  # two funders
    assert place(funder("1"))[3] == set()  # based there
    row = {"private": {"n": 1, "ids": ["1"]}}
    assert cs.tally({"Bibb": row}, {"Bibb"})[5] == 1
    assert cs.tally({"Bibb": {**row, "hud": {"n": 1, "ids": ["h"]}}}, {"Bibb"})[5] == 0


def test_open_today_needs_a_closing_date_ahead():
    def entry(county, opens=None, closes=None):
        return {"counties": [county], "opens": opens, "closes": closes}

    entries = [entry("a", opens="2026-11-28", closes="2026-12-01"), entry("b", closes="2026-01-01"), entry("c", closes="2027-01-01"),
               entry("d", opens="2027-01-01", closes="2027-02-01"), entry("Statewide", closes="2027-01-01")]
    assert cs.open_today(entries, cs.date(2026, 11, 28)) == {"a"}


def test_florida_counts_only_programs_nonprofits_can_apply_to(tmp_path, monkeypatch):
    def program(i, nonprofit=True, earmark=False):
        return {"id": i, "nonprofit_eligible": nonprofit, "earmark": earmark}

    records = [program("1"), program("2", earmark=True), program("3", nonprofit=False), program("local-x")]
    (tmp_path / "florida.json.gz").write_bytes(gzip.compress(json.dumps({"records": records}).encode()))
    assert cs.catalog_count("FL", tmp_path) == 1
    assert cs.state_cell("FL", 200, 0) == "present: 200 programs nonprofits can apply to (CSFA)"
    monkeypatch.setitem(cs.STATES["FL"], "paused", {"why": "x", "hosts": ["apps.fldfs.com"]})
    assert cs.state_cell("FL", 200, 0) == "present: 200 programs nonprofits can apply to (CSFA, reading paused)"


def test_state_sources_leaves_statewide_programs_out_and_keeps_a_few_ids():
    entries = [{"slug": "all", "counties": ["Statewide"]}, {"slug": "one", "counties": ["Bibb"]}]
    hud = [{"id": "hud-1", "counties": ["Bibb"]}]
    rows = cs.state_sources("GA", ["Bibb", "Clay"], entries, hud, {"Bibb": {"private": list("12345")}})
    assert rows["Clay"] == {}
    assert rows["Bibb"] == {"programs": {"n": 1, "ids": ["local-ga-one"]}, "hud": {"n": 1, "ids": ["hud-1"]},
                            "private": {"n": 5, "ids": ["1", "2", "3"]}}
    assert cs.tally(rows) == [2, 1, 1, 0, 0, 0, 1]


def test_state_cell():
    assert cs.state_cell("NE", None, 0) == "blocked"
    assert cs.state_cell("DE", None, 0) == "missing"
    assert cs.state_cell("NE", None, 2) == "present: 2 by hand"


def test_report_lists_every_empty_county_with_a_reason():
    state = {"counties": {"Bibb": {"private": {"n": 1, "ids": ["1"]}}, "Clay": {}, "DeKalb": {}},
             "notes": {"DeKalb": {cs.AMBIGUOUS, cs.LEFT_OUT}}, "passing": cs.Counter(private=1), "one_grant": set(), "entries": [],
             "hud": 0, "listed": None}
    text = cs.report({"GA": state}, {"2026-11-19"}, cs.date(2026, 11, 28))
    assert "1 of 3 county entries have at least one local source; 2 have none." in text
    for heading, county in ((cs.NOTHING, "Clay"), (f"{cs.AMBIGUOUS} {cs.LEFT_OUT}", "DeKalb")):
        assert "\n".join([f"### {heading}", "", f"- Georgia (1): {county}."]) in text
    assert "- **Georgia**: web pages only, no list built:" in text
    assert chr(0x2014) not in text  # no em dashes in the report


@pytest.mark.parametrize("missing", ["community-GA.json.gz", "foundations-GA.json.gz"])
def test_a_missing_release_file_stops_the_run(monkeypatch, missing):
    def fetch(name):  # no `local` argument, so no snapshot can stand in
        kind = "Community foundation" if name.startswith("community") else None
        return None if name == missing else gzip.compress(json.dumps({"foundations": [{"ein": name, "kind": kind}]}).encode())

    monkeypatch.setattr(cs.export_web, "fetch", fetch)
    with pytest.raises(SystemExit, match=missing):
        cs.foundation_records("GA", None)


def test_an_export_without_community_records_stops_the_run(tmp_path):
    payload = {"records": [{"ein": "1", "kind": "Private foundation"}]}
    (tmp_path / "foundations-GA.json.gz").write_bytes(gzip.compress(json.dumps(payload).encode()))
    with pytest.raises(SystemExit, match="missing"):
        cs.foundation_records("GA", tmp_path)


def test_catalog_count_leaves_out_hand_kept_records(monkeypatch):
    payload = {"programs": [{"id": "wa-1", "closes": None}, {"id": "local-wa-x"}, {"id": "wa-old", "closes": "2020-01-01"}]}
    monkeypatch.setattr(cs.export_web, "fetch", lambda name: gzip.compress(json.dumps(payload).encode()))
    assert cs.catalog_count("CA", None) == 1


def test_a_statewide_foundation_program_counts_as_statewide():
    entry = {"level": "Regional funder", "counties": ["Statewide"], "slug": "x"}
    state = {"counties": {"Bibb": {}}, "notes": {}, "passing": cs.Counter(), "one_grant": set(), "entries": [entry],
             "hud": 0, "listed": None}
    text = cs.report({"GA": state}, {"2026-11-19"}, cs.date(2026, 11, 29))
    row = next(line for line in text.splitlines() if line.startswith("| Georgia |"))
    assert row.startswith("| Georgia | present: 1 by hand |") and "other programs by hand" not in row
    assert "All 1 hold at least one statewide grant program." in text and "Reasons are from" not in text


def test_hand_notes_are_not_sources_and_are_shown():
    state = {"counties": {"Bibb": {}, "Clay": {}}, "notes": {}, "passing": cs.Counter(), "one_grant": set(), "entries": [],
             "hud": 0, "listed": None,
             "links": [{"state": "GA", "county": None, "name": "Arts Council", "url": "https://example.org/", "why": "403."}],
             "reasons": {"Bibb": {"reason": "No funder names it.", "checked": "2026-11-28"}}}
    text = cs.report({"GA": state}, {"2026-11-19"}, cs.date(2026, 11, 28))
    assert "0 of 2 county entries have at least one local source; 2 have none." in text
    assert "| Georgia | check by hand |" in text
    assert "- Georgia, Bibb (checked 2026-11-28): No funder names it." in text
    assert f"### {cs.NOTHING}\n\n- Georgia (1): Clay." in text  # Bibb is listed only under its reason
    assert "- Georgia, statewide or regional: [Arts Council](https://example.org/). 403." in text
    assert cs.held_line() in text


def test_the_report_counts_the_held_file_and_the_committed_one_is_current():
    assert f"holds {len(cs.cycles.HELD_HOSTS):,} more hosts" in cs.held_line()
    assert cs.held_line() in cs.DOC.read_text(encoding="utf-8")


def test_committed_hand_notes_are_valid_and_current():
    counties = json.loads(gzip.decompress((cs.local.LOCAL / "counties.json.gz").read_bytes()))
    links, notes = cs.hand_notes(counties)
    assert links and notes
    for n in notes:  # a county that has since been given a program needs no reason
        assert not any(n["county"] in e["counties"] for e in cs.hand_entries(n["state"])), n


def test_every_county_without_a_source_has_a_written_reason():
    counties = json.loads(gzip.decompress(cs.OUT.read_bytes()))["counties"]  # the committed county-by-county build
    empty = {(s, c) for s, rows in counties.items() for c, row in rows.items() if not row}
    _, notes = cs.hand_notes(json.loads(gzip.decompress((cs.local.LOCAL / "counties.json.gz").read_bytes())))
    noted = {(n["state"], n["county"]) for n in notes}
    assert sorted(empty - noted) == [], "no source and no reason"
    assert sorted(noted - empty) == [], "a reason kept for a county that has a source"


def test_a_hand_note_for_an_unknown_county_stops_the_run(tmp_path, monkeypatch):
    (tmp_path / "check-by-hand.json").write_text('{"links": []}', encoding="utf-8")
    (tmp_path / "county-notes.json").write_text(
        '{"notes": [{"state": "GA", "county": "Atlantis", "reason": "x", "checked": "2026-11-28"}]}', encoding="utf-8")
    monkeypatch.setattr(cs.local, "LOCAL", tmp_path)
    with pytest.raises(SystemExit, match="Atlantis"):
        cs.hand_notes({"GA": {"Bibb": []}})
