"""County and city programs entered by hand (data/local-FL.json, grantmatch/local.py)."""
import gzip
import json

import pytest

from pathlib import Path

from grantmatch import changes, local
from grantmatch.match import Profile
from grantmatch.rank_more import score_florida

# Exact counts, edited with every batch that adds or removes an entry (tests/test_expected_counts.py)
COUNTS = json.loads((Path(__file__).parent / "expected-counts.json").read_text(encoding="utf-8"))

COUNTIES = {"Manatee": ["Bradenton", "Palmetto"], "Pinellas": ["Clearwater", "St. Petersburg"]}
PROFILE = Profile(mission="Free literacy tutoring for children with dyslexia.", keywords=["literacy", "children"])


def entry(**kw):
    base = {"slug": "sample-county-kids", "title": "Synthetic Children's Fund", "agency": "Sample County",
            "level": "County", "counties": ["Manatee"], "objectives": "Programs for children and families.",
            "who": "Nonprofits with 501(c)(3) status.", "requires_501c3": True, "application": "Apply online.",
            "award": "Not stated.", "opens": "2026-12-07", "closes": "2027-01-29", "url": "https://example.org/kids",
            "checked": "2026-11-18"}
    base.update(kw)
    return base


def test_the_real_file_loads_and_every_key_suits_eto():
    records = local.load()
    assert records, "data/local-FL.json should have programs"
    for r in records:
        assert r["id"].startswith("local-") and len(f"fl:{r['id']}") <= 63
        assert r["nonprofit_eligible"] and not r["earmark"]
        assert r["places"] or r["area"] == "all of Florida"  # statewide entries name no places


def test_bad_entries_are_named():
    problems = local.check(entry(slug="Bad Slug", counties=["Atlantis"], opens="Dec 7", requires_501c3="yes",
                                 url="http://example.org", title=""), COUNTIES)
    assert "missing title" in problems
    assert any("slug" in p for p in problems)
    assert "unknown county 'Atlantis'" in problems
    assert any(p.startswith("opens") for p in problems)
    assert "requires_501c3 must be true, false or null" in problems
    assert "url must start with https://" in problems
    assert local.check(entry(opens="2027-02-01"), COUNTIES) == ["opens is after closes"]


def test_a_file_with_a_bad_entry_stops_the_run(tmp_path):
    path = tmp_path / "local.json"
    path.write_text(json.dumps({"programs": [entry(), entry()]}), encoding="utf-8")
    with pytest.raises(ValueError, match="slug used twice"):
        local.load(path, COUNTIES)


def test_record_shape_places_and_deadline_text():
    r = local.to_record(entry(), COUNTIES, "2026-2027")
    assert r["id"] == "local-sample-county-kids"
    assert r["area"] == "Manatee County"
    assert {"manatee", "manatee county", "bradenton", "palmetto"} <= set(r["places"])
    assert r["deadlines"] == "Applications open December 7, 2026 and close January 29, 2027."
    two = local.to_record(entry(counties=["Manatee", "Pinellas"]), COUNTIES)
    assert two["area"] == "Manatee and Pinellas counties"
    assert local.to_record(entry(opens=None, closes=None), COUNTIES)["deadlines"].startswith("No set window")


def test_scoring_by_county_and_501c3_status():
    rec = local.to_record(entry(), COUNTIES)

    def one(p, cities):
        return score_florida([rec], p, cities=cities).iloc[0]

    there = one(PROFILE, ["Bradenton"])
    assert "Funds work in Manatee County, where you work" in there["reasons"]
    elsewhere = one(PROFILE, ["Clearwater"])
    assert elsewhere["cautions"] == ["Only for work in Manatee County"]
    assert there["score"] - elsewhere["score"] == 40
    assert one(PROFILE, [])["cautions"] == ["Only for work in Manatee County; add your cities to check"]
    assert one(PROFILE, ["manatee county"])["cautions"] == []

    pending = Profile(mission=PROFILE.mission, keywords=PROFILE.keywords, has_501c3="Pending")
    got = one(pending, ["Bradenton"])
    assert got["cautions"] == ["Requires 501(c)(3) status; apply once your IRS letter arrives"]
    assert there["score"] - got["score"] == 10
    sponsor = Profile(mission=PROFILE.mission, keywords=PROFILE.keywords, has_501c3="No", fiscal_sponsor=True)
    assert one(sponsor, ["Bradenton"])["cautions"] == [
        "Requires 501(c)(3) status; ask whether you can apply through your fiscal sponsor"]


def test_state_programs_are_unchanged_by_cities():
    state = {"id": "fl-1", "csfa": "48.001", "title": "Reading Grants", "agency": "Department of Education",
             "objectives": "Literacy tutoring.", "assistance": "Grants", "applicant_types": "Nonprofit",
             "nonprofit_eligible": True, "earmark": False, "restrictions": "", "application": "", "award": "",
             "deadlines": "", "contact": "", "web": "", "subjects": "Education", "fiscal_year": "", "url": "https://example.org"}
    a = score_florida([state], PROFILE).iloc[0]
    b = score_florida([state], PROFILE, cities=["Clearwater"]).iloc[0]
    assert (a["score"], a["reasons"], a["cautions"]) == (b["score"], b["reasons"], b["cautions"])


def test_changes_carry_the_closing_date_and_website_status(tmp_path):
    rec = local.to_record(entry(), COUNTIES)
    rec["_cycle"] = {"s": "closed", "at": "2026-11-18"}
    state = {"id": "fl-1", "title": "State"}
    (tmp_path / "florida.json.gz").write_bytes(gzip.compress(json.dumps({"records": [state, rec]}).encode()))
    now = changes.current(tmp_path)
    assert now["fl"] == {"fl:local-sample-county-kids": {"d": "2027-01-29", "s": "closed"}}
    assert changes.events_for("fl:local-x", {"d": "2027-01-29", "s": "closed"}, {"d": "2027-01-29", "s": "open"},
                              "2026-12-07") == [{"k": "fl:local-x", "kind": "reopened", "from": "closed", "to": "open",
                                                 "at": "2026-12-07"}]


def test_site_targets_skip_pdfs_for_the_page_beside_them(tmp_path):
    path = tmp_path / "local.json"
    path.write_text(json.dumps({"programs": [
        entry(), entry(slug="pdf-only-program", url="https://example.org/packet.pdf", web="https://example.org/funding")]}),
        encoding="utf-8")
    assert local.site_targets(path) == {"local-sample-county-kids": "https://example.org/kids",
                                        "local-pdf-only-program": "https://example.org/funding"}


def test_county_programs_never_move_a_state_programs_score():
    state = [{"id": f"fl-{i}", "csfa": "", "title": t, "agency": "Agency", "objectives": o, "assistance": "Grants",
              "applicant_types": "Nonprofit", "nonprofit_eligible": True, "earmark": False, "restrictions": "",
              "application": "", "award": "", "deadlines": "", "contact": "", "web": "", "subjects": "", "fiscal_year": "",
              "url": "https://example.org"}
             for i, (t, o) in enumerate([("Reading Grants", "Literacy tutoring for children."),
                                         ("Water Projects", "Stormwater upgrades."), ("Arts", "Murals.")])]
    rec = local.to_record(entry(objectives="Literacy for children, children, children."), COUNTIES)
    sims = {"fl-0": 0.6, "fl-1": 0.2, "fl-2": 0.3, rec["id"]: 0.9}
    alone = score_florida(state, PROFILE, sims, cities=["Bradenton"]).set_index("id")["score"]
    mixed = score_florida(state + [rec], PROFILE, sims, cities=["Bradenton"]).set_index("id")["score"]
    assert mixed.drop(rec["id"]).sort_index().tolist() == alone.sort_index().tolist()


def test_statewide_and_community_foundation_entries():
    state = local.to_record(entry(level="State", counties=["Statewide"]), COUNTIES)
    assert state["area"] == "all of Florida" and state["places"] == [] and state["level"] == "State"
    assert local.check(entry(level="State", counties=["Statewide"]), COUNTIES) == []
    assert "not both" in " ".join(local.check(entry(counties=["Statewide", "Manatee"]), COUNTIES))
    cf = local.to_record(entry(level="Community foundation", counties=["Manatee"]), COUNTIES)
    assert cf["level"] == "Community foundation" and "manatee" in cf["places"]


def test_every_state_file_loads_with_its_own_keys():
    assert {"FL", "WA", "OH", "IA", "IL"} <= set(local.states())
    for st in ("OH", "IA", "IL"):
        rows = local.load(state=st)
        assert rows and all(r["id"].startswith(f"local-{st.lower()}-") and len(f"fl:{r['id']}") <= 63 for r in rows)
    wa = local.load(state="WA")
    assert wa and all(r["id"].startswith("local-wa-") and len(f"fl:{r['id']}") <= 63 for r in wa)
    assert all(r["places"] or r["area"] == "all of Washington" for r in wa)
    fl_ids = {r["id"] for r in local.load()}
    assert not fl_ids & {r["id"] for r in wa}


def test_florida_keeps_its_keys_and_other_states_add_theirs():
    assert local.record_id("kids", "FL") == "local-kids"
    assert local.record_id("kids", "wa") == "local-wa-kids"
    r = local.to_record(entry(counties=["Statewide"]), COUNTIES, state="WA")
    assert r["id"] == "local-wa-sample-county-kids" and r["area"] == "all of Washington" and r["places"] == []


def test_rolling_must_be_true_or_false_and_has_no_closing_date():
    assert "rolling must be true or false" in " ".join(local.check(entry(rolling="yes"), COUNTIES))
    assert "rolling programs have no closes date" in " ".join(local.check(entry(rolling=True), COUNTIES))
    r = local.to_record(entry(rolling=True, opens=None, closes=None), COUNTIES)
    assert r["rolling"] is True
    assert local.to_record(entry(), COUNTIES)["rolling"] is False


def test_programs_between_rounds_rank_below_open_ones():
    from datetime import date
    from grantmatch import rank_more
    from grantmatch.match import Profile
    day = date(2026, 11, 18)
    base = local.to_record(entry(counties=["Statewide"], opens=None, closes=None), COUNTIES, state="IA")
    assert rank_more.between_rounds(base, day)
    assert not rank_more.between_rounds({**base, "rolling": True}, day)
    assert not rank_more.between_rounds({**base, "opens": "2027-01-01", "closes": "2027-02-05"}, day)
    assert rank_more.between_rounds({**base, "opens": "2026-01-01", "closes": "2026-02-06"}, day)
    assert not rank_more.between_rounds({**base, "_cycle": {"s": "deadline", "at": "2026-11-12"}}, day)
    assert not rank_more.between_rounds({**base, "id": "il-4319"}, day)
    open_ = {**base, "id": "local-ia-open", "rolling": True}
    closed = {**base, "id": "local-ia-closed"}
    p = Profile(mission="Free literacy tutoring for children.", keywords=["literacy", "children"], today=day)
    out = rank_more.score_florida([closed, open_], p)
    assert list(out["id"]) == ["local-ia-open", "local-ia-closed"]
    assert out.iloc[0]["score"] - out.iloc[1]["score"] == 15
    assert rank_more.BETWEEN_ROUNDS in out.iloc[1]["cautions"]


TX = {"Harris": ["Houston", "Pasadena"], "Tarrant": ["Arlington", "Bedford", "Fort Worth"]}
NY = {"Kings": ["New York"], "New York": ["New York"]}


def test_a_city_program_names_only_its_places():
    e = entry(level="City", counties=["Harris"], area="Houston", places=["Houston"])
    assert local.check(e, TX, "TX") == []
    r = local.to_record(e, TX, state="TX")
    assert r["places"] == ["houston"] and r["area"] == "Houston"
    p = Profile(mission=PROFILE.mission, keywords=PROFILE.keywords)

    def where(cities):
        row = score_florida([r], p, cities=cities).iloc[0]
        return [x for x in list(row["reasons"]) + list(row["cautions"]) if "Houston" in x]

    assert where(["Houston"]) == ["Funds work in Houston, where you work"]
    assert where(["Pasadena"]) == ["Only for work in Houston"]  # same county, outside the city


def test_places_left_out_of_a_county():
    e = entry(counties=["Tarrant"], area="Tarrant County outside Fort Worth", exclude_places=["Fort Worth"])
    assert local.check(e, TX, "TX") == []
    r = local.to_record(e, TX, state="TX")
    assert r["places"] == ["arlington", "bedford", "tarrant", "tarrant county"]
    assert r["area"] == "Tarrant County outside Fort Worth"


def test_places_are_checked_against_the_counties():
    def problems(state="TX", known=TX, **kw):
        return local.check(entry(**{"counties": ["Harris"], **kw}), known, state)

    assert problems(area="Dallas", places=["Dallas"]) == ["places: 'Dallas' is not a place in its counties"]
    assert problems(area="x", exclude_places=["Harris"]) == ["exclude_places: 'Harris' is not a place in its counties"]
    assert problems(places=["Houston"]) == ["places needs an area, the words the card uses for them"]
    assert problems(area="Houston and the city of Pasadena") == []  # area alone rewords the counties
    assert problems(area=" ") == ["area must be words"]
    assert "use places or exclude_places, not both" in problems(area="x", places=["Houston"], exclude_places=["Pasadena"])
    assert "places must be a list of place names" in problems(area="x", places="Houston")
    assert "a statewide program has no places" in problems(counties=["Statewide"], area="x", places=["Houston"])
    assert problems("NY", NY, counties=["Kings"], area="Brooklyn", places=["Brooklyn", "Kings County"]) == []
    assert problems(area="x", places=["Brooklyn"]) == ["places: 'Brooklyn' is not a place in its counties"]


def test_a_source_note_is_carried_only_when_there_is_one():
    assert "source_note" not in local.to_record(entry(), COUNTIES)
    r = local.to_record(entry(source_note="The page gives two dates."), COUNTIES)
    assert r["source_note"] == "The page gives two dates."
    assert local.check(entry(source_note=""), COUNTIES) == ["source_note must be a sentence"]


def test_every_county_and_city_file_is_clean():
    import re
    from grantmatch import cycles
    email = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
    for st in ("AZ", "CA", "NY", "PA", "TX", "IL"):
        # statewide programs (Arizona Community Foundation) name no places
        rows = [r for r in local.load(state=st) if r["level"] != "State" and not r["area"].startswith("all of ")]
        assert rows, st
        for r in rows:
            assert r["id"].startswith(f"local-{st.lower()}-") and len(f"fl:{r['id']}") <= 63
            assert r["places"] and r["area"] and r["checked"] >= "2026-11-25"
            assert not [k for k, v in r.items() if isinstance(v, str) and email.search(v)], r["id"]
            for url in (r["url"], r["web"]):
                assert not cycles.blocked_by_terms(url), url


def test_the_seven_rechecked_florida_entries_are_loaded_with_what_their_guidelines_say():
    import re
    from datetime import date
    from pathlib import Path

    from grantmatch import cycles, rank_more

    assert not (Path(local.LOCAL) / "pending").exists()
    records = {r["id"]: r for r in local.load()}
    # the seventh, Broward's sponsorships, was removed in the second policy pass (docs/policy-scan.md)
    new = {i: r for i, r in records.items() if "miami-dade-" in i}
    assert len(new) == 6
    assert {i: r["requires_501c3"] for i, r in new.items()} == {
        "local-miami-dade-community-grants": None,        # a 501(c)(3) fiscal agent or another 501(c) type will do
        "local-miami-dade-cultural-advancement": True,
        "local-miami-dade-cultural-development": True,
        "local-miami-dade-developing-arts": None,         # not-for-profit, or through a fiscal agent
        "local-miami-dade-festivals-events": None,        # other 501(c) types case by case
        "local-miami-dade-hannibal-cox": None,            # other 501(c) types case by case
    }
    assert all(r["match"].startswith("100%") for r in new.values())
    assert [i for i, r in records.items() if r.get("by_invitation")] == ["local-miami-dade-cultural-advancement"]
    assert local.check(entry(by_invitation="yes"), COUNTIES) == ["by_invitation must be true or false"]
    assert "by_invitation" not in local.to_record(entry(by_invitation=False), COUNTIES)
    cg = new["local-miami-dade-community-grants"]
    assert (cg["opens"], cg["closes"]) == ("2027-01-22", "2027-02-18")  # not open on the day it was checked
    day = date(2026, 11, 25)
    assert not rank_more.between_rounds(cg, day)
    assert rank_more.between_rounds(new["local-miami-dade-cultural-advancement"], day)
    email = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
    for r in new.values():
        assert r["checked"] == "2026-11-25" and r["places"] and r["url"].startswith("https://")
        assert not cycles.blocked_by_terms(r["url"])
        assert not [v for v in r.values() if isinstance(v, str) and (email.search(v) or "\u2014" in v)], r["id"]


def test_no_florida_slug_reads_as_another_states_key():
    from grantmatch.display import STATE_NAMES
    for e in json.loads(local.file_for("FL").read_text(encoding="utf-8"))["programs"]:
        assert e["slug"][2] != "-" or e["slug"][:2].upper() not in STATE_NAMES, e["slug"]


def test_a_state_with_no_catalog_gets_a_local_only_file(tmp_path, monkeypatch):
    import numpy as np

    from grantmatch import embed, export_web

    monkeypatch.setattr(export_web, "LOCAL_ONLY", True)
    monkeypatch.setattr(embed, "embed_texts", lambda texts: np.ones((len(texts), 384), dtype=np.float32))
    # CA, IL and NY have their own adapters, and since November 30 so do MI, NC, TX, WA and WI
    states = ["AK", "AL", "AZ", "CO", "CT", "DE", "GA", "HI", "ID", "IN", "KS", "LA", "MA", "ME", "MS", "ND",
              "NE", "NH", "NM", "NV", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "UT", "VA", "VT"]
    assert export_web.local_only_states() == states
    meta = {}
    export_web.write_local_only(tmp_path, meta)
    export_web.flush(tmp_path)  # the files wait for the one dedup pass
    assert sorted(meta["programs"]) == states
    # A mix of state calls and local ones is local and mixed (web/src words it as state or local programs).
    mixed = ("AK", "AL", "AZ", "CO", "DE", "GA", "HI", "ID", "IN", "KS", "LA", "MA", "MS", "ND", "NH", "NM", "NV", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "VA", "VT")
    assert all(meta["programs"][s]["local_only"] and meta["programs"][s]["local"] for s in mixed)
    assert all(meta["programs"][s]["mixed"] is True for s in mixed)
    assert not export_web.is_mixed([{"level": "County"}, {"level": "City"}])
    assert meta["programs"]["CT"]["source"] == "state programs entered by hand"
    ga = meta["programs"]["GA"]
    assert ga["local_only"] and ga["local"] and ga["file"] == "programs-GA" and ga["updated"] == "2026-11-30T12:00+00:00"
    payload = json.loads(gzip.decompress((tmp_path / "programs-GA.json.gz").read_bytes()))
    assert payload["vec_ids"] == [r["id"] for r in payload["records"]]
    assert [r["id"] for r in payload["records"] if r["level"] == "State"] == ["local-ga-georgia-humanities-grants"]
    assert all(r["_title"] for r in payload["records"])
    assert ga["count"] == export_web.counted(payload["records"])  # the page's top line says how many programs a state has


def test_a_built_states_hand_kept_programs_join_its_tab():
    """Needs the network: hand_kept reads the published release."""
    import socket

    from grantmatch import export_web
    try:
        socket.create_connection(("github.com", 443), timeout=5).close()
    except Exception:  # offline, or sockets blocked (a blocker may raise anything)
        pytest.skip("needs the network, and sockets are blocked or there is none")
    for st, n in COUNTS["hand_kept_local"].items():
        if st == "WA":
            continue
        rows = export_web.hand_kept(st)
        assert export_web.has_local(rows) and sum(r["level"] != "State" for r in rows) == n, st
    assert export_web.has_local(export_web.hand_kept("OH"))  # since the local depth batch of November 30, 2026
    # King County's programs were removed (docs/policy-scan.md): Washington's local entries are Gorge's, batch 10's two and
    # local depth batch 2's four (November 30, 2026)
    assert sum(r["level"] != "State" for r in export_web.hand_kept("WA")) == COUNTS["hand_kept_local"]["WA"]
    assert export_web.hand_kept("PR") == [] and "PR" not in local.states()


def test_a_required_match_costs_points_when_you_cant_cost_share():
    assert local.check(entry(match="25%"), COUNTIES) == []
    assert local.check(entry(match=""), COUNTIES) == ["match must say how much, for example 25%"]
    plain = local.to_record(entry(), COUNTIES)
    assert "match" not in plain  # records without one are as they were
    r = local.to_record(entry(match="25%"), COUNTIES)

    def one(rec, share):
        p = Profile(mission=PROFILE.mission, keywords=PROFILE.keywords, can_cost_share=share)
        return score_florida([rec], p, cities=["Bradenton"]).iloc[0]

    assert "Requires matching funds (25%)" in one(r, False)["cautions"]
    assert one(plain, False)["score"] - one(r, False)["score"] == 20
    assert one(r, True)["score"] == one(plain, True)["score"]


def test_a_tax_status_answer_can_be_neither_yes_nor_no():
    e = entry(requires_501c3=None)
    assert local.check(e, COUNTIES) == []
    missing = {k: v for k, v in e.items() if k != "requires_501c3"}
    assert local.check(missing, COUNTIES) == ["requires_501c3 must be true, false or null"]
    r = local.to_record(e, COUNTIES)
    assert r["requires_501c3"] is None
    pending = Profile(mission=PROFILE.mission, keywords=PROFILE.keywords, has_501c3="No")
    assert not [c for c in score_florida([r], pending, cities=["Bradenton"]).iloc[0]["cautions"] if "501(c)(3)" in c]


def test_the_match_and_tax_status_rules_found_in_the_guidelines():
    records = {r["id"]: r for st in ("AZ", "CA", "IL", "TX", "WA") for r in local.load(state=st)}
    matches = {i: r["match"] for i, r in records.items() if "match" in r}
    assert matches == {
        "local-az-maricopa-home-chdo-py27": "25%", "local-ca-lac-arts-ogp": "100% cash",
        "local-ca-lac-arts-ciag": "100% cash", "local-il-cook-esg-2026": "100%", "local-tx-tarrant-esg-py2027": "100%",
        "local-tx-htx-exhibition-grants": "1:1 cost share",
    }
    required = sorted(i for i, r in records.items() if r.get("level") not in (None, "State") and r["requires_501c3"] is True)
    # tests/expected-counts.json: the first batches' guidelines, plus Merced County and Bainbridge (2026-12-01).
    assert required == COUNTS["requires_501c3_true"]
    sb = records["local-ca-sbc-cdbg-py2027"]
    assert len(sb["places"]) == 14 and "surrounding communities" in sb["source_note"]


def test_words_about_a_match_agree_with_the_match_field():
    # The card reads a program's words too (web/src/ready.ts), so they must not suggest a match that isn't required.
    import re
    for st in ("AZ", "CA", "IL", "NV", "NY", "PA", "TX", "WA"):
        for r in local.load(state=st):
            if r["level"] == "State" or "match" in r:
                continue
            words = " ".join((r["applicant_types"], r["application"], r["award"], r["deadlines"]))
            if re.search(r"matching|\bmatch\b", words, re.I):
                assert re.search(r"no match required", words, re.I), r["id"]


def test_the_kansas_hand_entry_is_loaded_and_watched():
    from grantmatch import freshness

    ks = local.load(state="KS")
    assert (ks[0]["id"], ks[0]["closes"]) == ("local-ks-early-childhood-block-grant", "2027-01-08")
    assert ks[0]["level"] == "State" and all(len(f"fl:{r['id']}") <= 63 for r in ks)
    watched = {(row["list"], row["key"]) for row in freshness.hand_pages(local.LOCAL)}
    assert ("local-KS", "early-childhood-block-grant") in watched
    assert {r["id"] for r in ks} <= set(local.site_targets())


def test_massachusetts_and_mississippi_hand_entries_are_loaded_and_watched():
    from grantmatch import cycles, freshness

    ma, ms = local.load(state="MA"), [r for r in local.load(state="MS") if r["level"] == "State"]
    assert [(r["id"], r["closes"], r["rolling"]) for r in ma + ms] == [
        ("local-ma-pathmaker-training-provider", "2027-04-16", False),
        ("local-ma-cyber-resilient-massachusetts", None, True),
        ("local-ma-social-enterprise-operating", "2026-12-07", False),
        ("local-ma-wastewater-energy-recovery", None, True),
        ("local-ma-masstrails", "2027-02-02", False),
        ("local-ma-forest-reserves", "2027-02-18", False),
        ("local-ma-landscape-partnership", "2027-03-11", False),
        ("local-ma-tribal-land-acquisition", "2026-12-17", False),
        ("local-ma-community-transit", None, False),
        ("local-ma-coastal-resilience", None, False),
        ("local-ma-helping-hand-mini-grant", None, False),
        ("local-ma-cambridgecf-community-fund", "2027-01-20", False),
        ("local-ma-cfncm-environmental-animal-welfare", "2027-03-12", False),
        ("local-ma-cfncm-organizational-development", "2027-05-04", False),
        ("local-ma-boston-age-strong-rolling-grants", "2027-03-23", False),
        ("local-ma-gwcf-nonprofit-effectiveness", None, True),
        ("local-ms-sexual-risk-avoidance-education", "2026-12-10", False),
        ("local-ms-americorps-state-formula", "2027-01-15", False),
        ("local-ms-creative-aging-grant", "2027-03-01", False)]
    # entered only where the page says a nonprofit may apply
    assert all("nonprofit" in r["applicant_types"].lower() or "501(c)(3)" in r["applicant_types"] for r in ma + ms)
    assert all(len(f"fl:{r['id']}") <= 63 for r in ma + ms)
    assert all(r["level"] == "State" for r in ma[:11] + ms)  # the first eleven are state calls; the rest are batch 2's
    watched = {row["key"] for row in freshness.hand_pages(local.LOCAL) if row["list"] in ("local-MA", "local-MS")}
    assert {r["id"].split("-", 2)[2] for r in ma + ms} <= watched  # MS also holds community foundation entries
    assert {r["id"] for r in ma + ms} <= set(local.site_targets())
    # no entry reads a host whose terms keep this use out; doe.mass.edu isn't swept up by the www.mass.edu entry
    assert not any(cycles.blocked_by_terms(u) for r in ma + ms for u in (r["url"], r["web"]))
    for url in ("https://massculturalcouncil.org/", "https://www.masscec.com/", "https://www.mass.edu/"):
        assert cycles.blocked_by_terms(url), url
    assert not cycles.blocked_by_terms("https://www.doe.mass.edu/")


def test_the_phone_permission_is_recorded_and_its_scope_kept():
    from urllib.parse import urlparse

    from grantmatch import export_web

    root = export_web.LOCAL.parent
    words = "verbal, by phone to Ren, 2026-11-27, not yet in writing"
    for name in ("grantmatch/states.py", "data/local-MA.json", "docs/state-coverage.md",
                 "docs/virginia-permission-request.md", "README.md"):
        assert words in (root / name).read_text(encoding="utf-8"), name
    for name in ("docs/state-coverage.md", "docs/virginia-permission-request.md"):  # the second phone permission
        text = (root / name).read_text(encoding="utf-8")
        assert "2026-11-28" in text and "Ren got permission by phone to keep adding" in text, name
    # Massachusetts: mass.gov and the earlier Technology Collaborative pages only, never doe.mass.edu
    hosts = {urlparse(u).hostname for r in local.load(state="MA") if r["level"] == "State" for u in (r["url"], r["web"])}
    assert hosts == {"www.mass.gov", "masstech.org"}
    # no call page is a file to download
    assert not [r["id"] for r in local.load(state="MA") if r["url"].endswith("/download")]
    # Neither permitted Virginia source gave a call, and no other state host (the Arts Commission's included) is entered
    va = {urlparse(r[k]).hostname for r in local.load(state="VA") for k in ("url", "web") if r[k]}
    assert va and not [h for h in va if h == "virginia.gov" or h.endswith(".virginia.gov")]


def test_every_county_without_a_source_in_the_fourth_batch_has_a_reason_and_refusals_are_blocked():
    import gzip

    from grantmatch import cycles

    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    counts = {st: sum(n["state"] == st for n in notes) for st in ("MO", "OK", "TX", "VA", "WV")}
    assert counts == {"MO": 19, "OK": 9, "TX": 24, "VA": 7, "WV": 2}
    for st in counts:
        path = local.file_for(st)
        rows = json.loads(path.read_text(encoding="utf-8"))["programs"] if path.exists() else []
        entered = {c for e in rows for c in e["counties"]}
        assert not [n["county"] for n in notes if n["state"] == st and n["county"] in entered], st
    for host in ("cfozarks.org", "cfrichmond.org", "spec.coop", "lcra.org"):
        assert cycles.blocked_by_terms(f"https://www.{host}/grants"), host


def test_delaware_to_new_york_entries_are_loaded_and_watched_and_refused_hosts_blocked():
    from urllib.parse import urlparse

    from grantmatch import cycles, freshness

    by_state = {st: local.load(state=st) for st in ("DE", "MD", "NJ", "NY", "PA")}
    assert all(len(by_state[st]) == COUNTS["local_entries"][st] for st in {"DE": 5, "MD": 4, "NJ": 6, "NY": 7, "PA": 6})
    rows = [r for state_rows in by_state.values() for r in state_rows]
    assert {r["id"] for r in rows} <= set(local.site_targets())
    watched = {f"local-{row['list'][-2:].lower()}-{row['key']}" for row in freshness.hand_pages(local.LOCAL)}
    assert {r["id"] for r in rows} <= watched and all(len(f"fl:{r['id']}") <= 63 for r in rows)
    assert not [r["id"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])]
    for host in ("delcf.org", "cfes.org", "adkcommunityfoundation.org", "adirondackfoundation.org", "racf.org",
                 "cnycf.org", "communityfoundationshv.org", "communityfund.org", "pacf.org", "cfalleghenies.org",
                 "csgiving.org", "centrefoundation.org", "lancfound.org"):
        assert cycles.blocked_by_terms(f"https://www.{host}/grants"), host
    # Delaware and Pennsylvania each have a statewide program; Sullivan County keeps a reason
    assert all(any(r["area"].startswith("all of ") for r in by_state[st]) for st in ("DE", "PA"))
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    assert [n["county"] for n in notes if n["state"] == "PA"] == ["Sullivan"]
    delays = {urlparse(r["url"]).hostname: cycles.CRAWL_DELAYS.get(urlparse(r["url"]).hostname) for r in rows}
    assert {h: d for h, d in delays.items() if d} == {
        "sussexcountyde.gov": 10.0, "cendelfoundation.org": 3.0, "www.tfec.org": 3.0,
        "cfnj.org": 10.0, "www.queensbp.nyc.gov": 10.0, "www.bpcf.org": 10.0}


def test_every_request_to_arts_ms_gov_waits_its_crawl_delay(monkeypatch):
    from datetime import date
    from types import SimpleNamespace
    from urllib import robotparser

    import requests

    from grantmatch import cycles, freshness, watch

    layout = "Crawl-delay: 10\n# START YOAST BLOCK\nUser-agent: *\nDisallow:\n"  # as arts.ms.gov serves it
    parser = robotparser.RobotFileParser()
    parser.parse(layout.splitlines())
    assert parser.crawl_delay(cycles.AGENT) is None  # why the delay is written down in cycles.CRAWL_DELAYS

    now, asked = [1000.0], []

    def get(url, **kwargs):
        asked.append((now[0], url))
        r = requests.Response()
        r.status_code, r.url, r.encoding = 200, url, "utf-8"
        r.headers["content-type"] = "text/html"
        r._content = (layout if url.endswith("/robots.txt") else "<p>x</p>").encode()
        r._content_consumed = True
        return r

    monkeypatch.setattr(cycles, "session", lambda: SimpleNamespace(get=get))
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: now[0],
                                                        sleep=lambda s: now.__setitem__(0, now[0] + s)))
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "_last_turn", {})
    monkeypatch.setattr(cycles, "grants_page", lambda raw, base: "https://arts.ms.gov/grants/")
    page = "https://arts.ms.gov/grants-for-organizations/creative-aging-grant/"
    cycles.check(page, date(2026, 11, 27))  # the website check: robots.txt, the page, a second page
    watch.read(page)  # the page watch
    freshness.link_reading(page)  # the freshness check
    assert [u.removeprefix("https://arts.ms.gov") for _, u in asked][:3] == [
        "/robots.txt", "/grants-for-organizations/creative-aging-grant/", "/grants/"]
    assert len(asked) == 5 and all(b[0] - a[0] >= 10 for a, b in zip(asked, asked[1:]))
    assert freshness.host_delay(page) == 10


def test_mass_gov_requests_are_spaced_across_a_jobs_pages(monkeypatch):
    from types import SimpleNamespace

    import requests

    from grantmatch import cycles, freshness, watch

    now, asked = [1000.0], []

    def get(url, **kwargs):
        asked.append((now[0], url))
        r = requests.Response()
        r.status_code, r.url, r.encoding = 200, url, "utf-8"
        r.headers["content-type"] = "text/html"
        r._content = b"User-agent: *\n" if url.endswith("/robots.txt") else b"<p>x</p>"
        r._content_consumed = True
        return r

    clock = SimpleNamespace(monotonic=lambda: now[0], sleep=lambda s: now.__setitem__(0, now[0] + s))
    monkeypatch.setattr(cycles, "session", lambda: SimpleNamespace(get=get))
    monkeypatch.setattr(cycles, "time", clock)
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "_last_turn", {})
    pages = list(dict.fromkeys(u for r in local.load(state="MA") for u in (r["url"], r["web"])
                               if u.startswith("https://www.mass.gov/")))
    for page in pages:
        watch.read(page)  # the page watch
    assert len(pages) == 9 and len(asked) == 10  # robots.txt and each entry page and second page
    assert all(b[0] - a[0] >= 2.5 for a, b in zip(asked, asked[1:]))
    assert freshness.host_delay(pages[0]) == 2.5


def test_volunteer_mississippi_waits_between_robots_txt_and_every_page(monkeypatch):
    from datetime import date
    from types import SimpleNamespace

    import requests

    from grantmatch import cycles

    now, asked = [1000.0], []

    def get(url, **kwargs):
        asked.append((now[0], url))
        r = requests.Response()
        r.status_code, r.url, r.encoding = 200, url, "utf-8"
        r.headers["content-type"] = "text/html"
        r._content = b"User-agent: *\nCrawl-delay: 10\n" if url.endswith("/robots.txt") else b"<p>x</p>"
        r._content_consumed = True
        return r

    clock = SimpleNamespace(monotonic=lambda: now[0], sleep=lambda s: now.__setitem__(0, now[0] + s))
    monkeypatch.setattr(cycles, "session", lambda: SimpleNamespace(get=get))
    monkeypatch.setattr(cycles, "time", clock)
    monkeypatch.setattr(cycles, "_robots", {})
    monkeypatch.setattr(cycles, "_last_turn", {})
    monkeypatch.setattr(cycles, "grants_page", lambda raw, base: "https://www.volunteermississippi.org/grants/")
    cycles.check("https://www.volunteermississippi.org/funding-opportunities/", date(2026, 11, 27))
    assert len(asked) == 3 and all(b[0] - a[0] >= 10 for a, b in zip(asked, asked[1:]))


def test_the_website_check_waits_a_hosts_crawl_delay_before_its_second_page(monkeypatch):
    from datetime import date
    from urllib import robotparser

    from grantmatch import cycles

    rules = robotparser.RobotFileParser()
    rules.parse(["User-agent: *", "Crawl-delay: 10"])
    seen = []
    monkeypatch.setattr(cycles, "_robots", {"https://example.org": (rules, [])})
    monkeypatch.setattr(cycles, "get", lambda url: seen.append(url) or (url, "<p>x</p>"))
    monkeypatch.setattr(cycles, "grants_page", lambda raw, base: "https://example.org/grants/")
    monkeypatch.setattr(cycles.time, "sleep", seen.append)
    cycles.check("https://example.org/a", date(2026, 11, 27))
    assert seen == ["https://example.org/a", 10.0, "https://example.org/grants/"]


def test_kept_hosts_wait_the_delay_their_robots_txt_asks(monkeypatch):
    """The delays robots.txt asked for on November 29 (docs/policy-scan.md): Python's parser isn't relied on."""
    from types import SimpleNamespace

    from grantmatch import cycles

    want = {"arts.alamedacountyca.gov": 10, "www.floridahealth.gov": 10, "www.leefl.gov": 10, "www.maricopa.gov": 10,
            "miamidadearts.org": 10, "www.miamidadearts.org": 10, "www.queensbp.nyc.gov": 10,
            "humanitiesiowa.org": 10, "www.tarrantcountytx.gov": 30}
    now = [1000.0]
    monkeypatch.setattr(cycles, "time", SimpleNamespace(monotonic=lambda: now[0],
                                                        sleep=lambda s: now.__setitem__(0, now[0] + s)))
    monkeypatch.setattr(cycles, "_last_turn", {})
    for host, delay in want.items():
        cycles.wait_turn(f"https://{host}/robots.txt")
        start = now[0]
        cycles.wait_turn(f"https://{host}/page")
        assert now[0] - start >= delay, host


def test_batch_states_have_a_statewide_program_and_regional_funders():
    from grantmatch import cycles
    for st in ("AL", "GA", "NC", "SC"):
        rows = local.load(state=st)
        # North Carolina's statewide program was removed in the policy scan (docs/policy-scan.md)
        assert st == "NC" or any(r["level"] == "State" and r["places"] == [] for r in rows), st
        assert all(r["id"].startswith(f"local-{st.lower()}-") and len(f"fl:{r['id']}") <= 63 for r in rows)
        assert not [r["url"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])], st
    for host in ("https://www.jaxcf.org/", "https://uwwa.org/", "https://www.highlandsfl.gov/"):
        assert cycles.blocked_by_terms(host), host
    assert local.check(entry(level="Regional funder"), COUNTIES) == []


def test_third_batch_states_hold_local_entries_and_louisiana_a_statewide_one():
    from grantmatch import cycles

    for st in ("AR", "KY", "LA", "MS", "TN"):
        rows = local.load(state=st)
        assert any(r["level"] != "State" for r in rows), st
        assert all(r["id"].startswith(f"local-{st.lower()}-") and len(f"fl:{r['id']}") <= 63 for r in rows)
        assert not [r["url"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])], st
    assert [r["id"] for r in local.load(state="LA") if r["level"] == "State"] == ["local-la-leh-program-mini-grants"]
    for host in ("https://www.cfmt.org/", "https://firstelectric.coop/", "https://ckcf4people.org/",
                 "https://www.cumberlandvalley.coop/", "https://demco.org/"):
        assert cycles.blocked_by_terms(host), host


def test_dates_the_page_gives_without_a_year_are_labelled():
    records = {r["id"]: r for st in ("TX", "VA") for r in local.load(state=st)}
    for key in ("local-tx-cfa-windham-rural", "local-va-rec-power-of-change",
                "local-va-cfnova-community-investment"):
        assert "year not stated on the page" in records[key]["deadlines"], key


def test_batch_six_states_have_a_statewide_program_and_every_county_a_source_or_a_reason():
    from grantmatch import cycles

    by_state = {st: local.load(state=st) for st in ("AK", "AZ", "CO", "HI", "ID")}
    assert all(len(by_state[st]) == COUNTS["local_entries"][st] for st in {"AK": 5, "AZ": 6, "CO": 4, "HI": 1, "ID": 2})
    rows = [r for state_rows in by_state.values() for r in state_rows]
    assert {r["id"] for r in rows} <= set(local.site_targets())
    assert all(len(f"fl:{r['id']}") <= 63 for r in rows)
    assert not [r["id"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])]
    for st, state_rows in by_state.items():
        assert any(r["area"].startswith("all of ") for r in state_rows), st
    # the counties that had no source of any kind before this batch (docs/county-coverage.md)
    gaps = {"AK": {"Aleutians East", "Bristol Bay", "Lake and Peninsula", "Petersburg", "Skagway", "Wrangell", "Yakutat"},
            "AZ": {"Apache", "La Paz"}, "CO": {"Mineral", "San Juan"},
            "ID": {"Bear Lake", "Benewah", "Butte", "Cassia", "Oneida"}}
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    for st, counties in gaps.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        named = {c for e in entries for c in e["counties"]}
        noted = {n["county"] for n in notes if n["state"] == st}
        assert counties - named == noted, st


def test_batch_seven_states_have_a_statewide_program_and_every_county_a_source_or_a_reason():
    from grantmatch import cycles

    by_state = {st: local.load(state=st) for st in ("IN", "ME", "MI", "NE", "NV")}
    assert all(len(by_state[st]) == COUNTS["local_entries"][st] for st in {"IN": 3, "ME": 2, "MI": 13, "NE": 1, "NV": 2})
    rows = [r for state_rows in by_state.values() for r in state_rows]
    assert {r["id"] for r in rows} <= set(local.site_targets())
    assert all(len(f"fl:{r['id']}") <= 63 for r in rows)
    assert not [r["id"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])]
    for st, state_rows in by_state.items():
        assert any(r["area"].startswith("all of ") for r in state_rows), st
    # the counties that had no source of any kind before this batch (docs/coverage-50-states.md section (c))
    gaps = {"IN": set(), "ME": set(), "MI": {"Baraga", "Luce", "Montmorency", "Oscoda"},
            "NE": {"Banner", "Blaine", "Boyd", "Butler", "Franklin", "Gosper", "Grant", "Keya Paha", "Loup",
                   "McPherson", "Pierce", "Wheeler"},
            "NV": {"Esmeralda", "Eureka", "Lander", "Lincoln"}}
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    for st, counties in gaps.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        named = {c for e in entries for c in e["counties"]}
        noted = {n["county"] for n in notes if n["state"] == st}
        assert counties - named == noted, st


def test_batch_eight_states_have_a_statewide_program_and_every_county_a_source_or_a_reason():
    from grantmatch import cycles

    by_state = {st: local.load(state=st) for st in ("NH", "NM", "OR", "RI", "SD")}
    assert all(len(by_state[st]) == COUNTS["local_entries"][st] for st in {"NH": 2, "NM": 2, "OR": 4, "RI": 3, "SD": 8})
    rows = [r for state_rows in by_state.values() for r in state_rows]
    assert {r["id"] for r in rows} <= set(local.site_targets())
    assert all(len(f"fl:{r['id']}") <= 63 for r in rows)
    assert not [r["id"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])]
    for st, state_rows in by_state.items():
        assert any(r["area"].startswith("all of ") for r in state_rows), st
    # the counties that had no source of any kind before this batch (docs/coverage-50-states.md section (c))
    gaps = {"NH": set(), "NM": set(), "RI": set(), "OR": {"Gilliam", "Sherman", "Wheeler"},
            "SD": set(("Aurora Beadle Bennett Buffalo Campbell Clark Deuel Dewey Douglas Faulk Gregory Haakon Hand "
                       "Hanson Harding Hutchinson Hyde Jerauld Jones Kingsbury McCook Mellette Miner Sanborn Sully "
                       "Tripp Union Ziebach").split()) | {"Bon Homme", "Fall River"}}
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    for st, counties in gaps.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        named = {c for e in entries for c in e["counties"]}
        noted = {n["county"] for n in notes if n["state"] == st}
        assert counties - named == noted, st


def test_batch_nine_states_have_a_statewide_program_and_new_gaps_have_a_source_or_a_reason():
    from grantmatch import cycles

    states = ("CT", "NC", "ND", "TN", "UT", "VT", "VA", "WI")
    by_state = {st: local.load(state=st) for st in states}
    assert all(len(by_state[st]) == COUNTS["local_entries"][st] for st in {
        "CT": 1, "NC": 3, "ND": 4, "TN": 6, "UT": 1, "VT": 3, "VA": 9, "WI": 1})
    rows = [r for state_rows in by_state.values() for r in state_rows]
    assert {r["id"] for r in rows} <= set(local.site_targets())
    assert all(len(f"fl:{r['id']}") <= 63 for r in rows)
    assert not [r["id"] for r in rows if cycles.blocked_by_terms(r["url"]) or cycles.blocked_by_terms(r["web"])]
    for st, state_rows in by_state.items():
        assert any(r["area"].startswith("all of ") for r in state_rows), st
    # held in this batch (docs/policy-scan.md, "Batch 9")
    assert all(cycles.blocked_by_terms(f"https://{host}/") for host in (
        "humanitiestennessee.org", "southarts.org", "zsr.org", "goldenleaf.org", "ndcf.net", "bushfoundation.org",
        "ottobremer.org", "utahcf.org"))
    # the counties that had neither a source nor a reason before this batch
    gaps = {"ND": set("Adams Cavalier Dunn Grant Griggs Logan McHenry McIntosh Mercer Oliver Sheridan Towner".split()),
            "UT": {"Beaver", "Piute", "San Juan"}, "VT": {"Essex"}}
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    for st, counties in gaps.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        named = {c for e in entries for c in e["counties"]}
        noted = {n["county"] for n in notes if n["state"] == st}
        assert counties - named == noted, st


def test_batch_ten_county_pass_entries_load_and_virginia_cities_are_not_called_counties():
    new = {"IA": ["adams-community-foundation", "osceola-community-foundation"],
           "KS": ["wkcf-community-grant", "harper-ccf-grants", "western-coop-sharing-success"],
           "MN": ["llec-operation-round-up", "ifound-grants"],
           "MT": ["wibaux-endowment-foundation", "roosevelt-county-community-foundation",
                  "treasured-community-foundation", "mcf-anceney-gallatin-valley"],
           "WA": ["innovia-community-grant", "health-care-foundation-grants"], "CT": ["pct-1772-matching"]}
    for st, slugs in new.items():
        ids = {r["id"] for r in local.load(state=st)}
        assert {local.record_id(s, st) for s in slugs} <= ids, st
        assert {local.record_id(s, st) for s in slugs} <= set(local.site_targets()), st
    va = {r["id"]: r["area"] for r in local.load(state="VA")}
    for slug in ("cfwva-community-wellness", "vee-community-conservation"):
        words = va[local.record_id(slug, "VA")]
        assert "Salem counties" not in words and words.endswith("Roanoke and Salem") and "cities of" in words, slug


def test_false_501c3_only_where_the_page_says_no_status_is_needed():
    """False means the page says no status is needed, or individuals or unincorporated groups may apply. A fiscal
    sponsor, another 501(c) type or a government is null. Add an id here only after reading its page. Entries
    checked before November 25, 2026 predate the null value and are not covered."""
    stated = {"sumter-emc-foundation-grants",  # "Tax-exempt status is not required"
              "amh-community-regrants",  # unincorporated groups and individuals may apply
              "cfwabash-good-deeds-grants"}  # "non-501(c)(3) organizations with charitable causes" are welcomed
    false = {e["slug"] for st in local.states()
             for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
             if e["requires_501c3"] is False and e["checked"] >= "2026-11-25"}
    assert false == stated


def test_local_depth_batch_one_counts_and_each_call_is_open_or_says_when_it_next_opens():
    """Batch 1 of the local depth work (November 30, 2026): community foundation calls in CA, TX, NY, PA, IL, OH, GA and
    NC. Every entry has a working https address, a funder, who may apply, and a closing date, a rolling note or the
    words that say no date is posted. A closing date before the day it was checked would be a call already shut."""
    import re

    from grantmatch import cycles

    added = {"CA": 2, "TX": 2, "NY": 1, "PA": 2, "IL": 2, "OH": 4, "GA": 3, "NC": 1}
    # CA +2 and OH +5 are entries of the noncommercial release (checked the same day, not part of batch 1)
    total = {"CA": 9, "TX": 13, "NY": 7, "PA": 6, "IL": 14, "OH": 10, "GA": 10, "NC": 3}
    release = {"cfmco-impact-grants", "cfmco-small-grants", "cflc-health-human-services-cycle", "cflc-education-youth-cycle",
               "cflc-arts-culture-strengthening-cycle", "cflc-mini-grants", "cleveland-foundation-standard-grant"}
    assert sum(added.values()) == 17
    for st, n in added.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        new = [e for e in entries if e["checked"] == "2026-11-30" and e["slug"] not in release]
        assert len(new) == n and len(entries) == COUNTS["local_entries"][st], st
        assert len(local.load(state=st)) == COUNTS["local_entries"][st]
        for e in new:
            assert e["url"].startswith("https://") and e["agency"] and e["who"] and e["application"], e["slug"]
            assert e["closes"] or e.get("rolling") or e.get("deadlines"), e["slug"]
            assert not e["closes"] or e["closes"] >= "2026-11-30", e["slug"]
            assert not e.get("rolling") or not e["closes"], e["slug"]
            assert not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", json.dumps(e)), e["slug"]  # no email address of anyone
            assert not (cycles.blocked_by_terms(e["url"]) or cycles.blocked_by_terms(e.get("web") or e["url"])), e["slug"]
            assert len(f"fl:local-{st.lower()}-{e['slug']}") <= 63
    ids = set(local.site_targets())
    assert {f"local-{st.lower()}-{e['slug']}" for st in added
            for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
            if e["checked"] == "2026-11-30"} <= ids
    # a rolling call stays; a call whose window has passed has no later closing date
    il = {r["id"]: r for r in local.load(state="IL")}
    oh = {r["id"]: r for r in local.load(state="OH")}
    assert il["local-il-cfci-emergency-grants"]["rolling"] is True
    assert oh["local-oh-salem-cf-grants"]["closes"] == "2026-12-01"
    assert not [r for r in oh if "youngstown" in r]  # its privacy page asks permission first: held, entries dropped


def hand_released():
    """Hosts released by reading their policy pages (docs/hand-read-evidence.csv)."""
    import csv

    with (local.LOCAL.parent / "docs" / "hand-read-evidence.csv").open(encoding="utf-8", newline="") as f:
        return {r["host"] for r in csv.DictReader(f) if r["verdict"] == "RELEASE"}


def test_local_depth_batch_two_counts_csv_and_each_call_is_open_or_says_when_it_next_opens():
    """Batch 2 of the local depth work (November 30, 2026): MI, NJ, VA, WA, AZ, MA, TN and IN. Same checks as batch 1,
    and the sources CSV agrees with the entries and holds nothing the hold lists name as added."""
    import csv
    import re
    from urllib.parse import urlparse

    from grantmatch import cycles

    added = {"MI": 4, "NJ": 3, "VA": 3, "WA": 4, "AZ": 1, "MA": 4, "TN": 1, "IN": 2}
    # MI: 11 and the two Erb Family Foundation entries of the noncommercial release (checked the same day, not batch 2)
    total = {"MI": 13, "NJ": 6, "VA": 9, "WA": 8, "AZ": 6, "MA": 15, "TN": 6, "IN": 3}
    release = {"erbff-arts-culture", "erbff-great-lakes"}
    assert sum(added.values()) == 22
    hosts = set()
    for st, n in added.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        new = [e for e in entries if e["checked"] == "2026-11-30" and e["slug"] not in release]
        assert len(new) == n and len(entries) == COUNTS["local_entries"][st], st
        assert len(local.load(state=st)) == COUNTS["local_entries"][st]
        for e in new:
            assert e["url"].startswith("https://") and e["agency"] and e["who"] and e["application"], e["slug"]
            assert e["closes"] or e.get("rolling") or e.get("deadlines"), e["slug"]
            assert not e["closes"] or e["closes"] >= "2026-11-30", e["slug"]
            assert not e.get("rolling") or not e["closes"], e["slug"]
            assert not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", json.dumps(e)), e["slug"]  # no email address of anyone
            assert not (cycles.blocked_by_terms(e["url"]) or cycles.blocked_by_terms(e.get("web") or e["url"])), e["slug"]
            assert len(f"fl:local-{st.lower()}-{e['slug']}") <= 63
            hosts.add((urlparse(e["url"]).hostname or "").removeprefix("www."))
    ids = set(local.site_targets())
    assert {f"local-{st.lower()}-{e['slug']}" for st in added
            for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
            if e["checked"] == "2026-11-30" and e["slug"] not in release} <= ids
    # the two hosts that ask for 10 seconds between requests keep their Crawl-delay, www twin included
    for host in ("loudoun.gov", "thunderbirdscharities.org"):
        assert cycles.CRAWL_DELAYS[host] == cycles.CRAWL_DELAYS["www." + host] == 10.0
    with (local.LOCAL.parent / "docs" / "local-depth-b2-sources.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    by = {}
    for r in rows:
        by.setdefault(r["decision"], []).append(r["host"])
    assert {h for h in by["added"]} == hosts
    for host in by["held, awaiting Ren"]:
        assert cycles.blocked_by_terms(f"https://www.{host}/") or host in hand_released(), host  # held until a hand reading
    # a host skipped for its terms is held in code, so no scan or watcher can read it; the rest were skipped for robots
    # or an unreadable robots.txt, or sit under a held host
    for host in by["skipped, held awaiting Ren"]:
        assert cycles.blocked_by_terms(f"https://www.{host}/") and host in cycles.HELD_HOSTS, host
    assert {"oneazcu.com", "phoenix.gov", "unitedwaysem.org"} == set(by["skipped, held awaiting Ren"])
    for host in by["skipped"]:
        assert host in {"cfgc.org", "gilbertaz.gov", "tn.gov", "bainbridgecommunityfoundation.org", "cfgreaterftwayne.org",
                        "submittable.com"}, host
    assert cycles.blocked_by_terms("https://www.submittable.com/")
    assert not [h for h in by["skipped"] + by["skipped, held awaiting Ren"] + by["held, awaiting Ren"] if h in hosts]
    assert not [e for e in json.loads(local.file_for("AZ").read_text(encoding="utf-8"))["programs"]
                if "oneazcu.com" in e["url"]]
    # a Massachusetts, Washington and Tennessee call that is rolling or open-ended still names its dates
    ma = {r["id"]: r for r in local.load(state="MA")}
    assert ma["local-ma-boston-age-strong-rolling-grants"]["closes"] == "2027-03-23"
    assert "January 26, 2027" in ma["local-ma-boston-age-strong-rolling-grants"]["deadlines"]
    # a program that lets a fiscal sponsor or a government apply is not "501(c)(3) only"
    assert ma["local-ma-cambridgecf-community-fund"]["requires_501c3"] is None
    assert {r["id"]: r["requires_501c3"] for r in local.load(state="MI")}["local-mi-bcuw-community-impact-fund-2027-28"] is None
    assert {r["id"] for r in local.load(state="NJ") if r["rolling"]} == {"local-nj-cfnj-quinns-corner-fund",
                                                                         "local-nj-cfnj-pi-chubb-field-trip-nj"}


def test_local_depth_batch_three_counts_csv_and_each_call_is_open_or_says_when_it_next_opens():
    """Batch 3 of the local depth work (November 30, 2026): MD, MN, MO, WI, CO, SC, KY and OR. Missouri got no entry:
    its candidate hosts were held, unreadable or did not say who may apply (docs/local-depth-b3-sources.csv)."""
    import csv
    import re
    from urllib.parse import urlparse

    from grantmatch import cycles

    added = {"MN": 2, "CO": 1, "SC": 1, "KY": 2, "OR": 2}
    total = {"MN": 4, "CO": 4, "SC": 4, "KY": 7, "OR": 4}
    assert sum(added.values()) == 8 and not local.file_for("MO").exists()
    hosts = set()
    for st, n in added.items():
        entries = json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
        new = [e for e in entries if e["checked"] == "2026-11-30"]
        assert len(new) == n and len(entries) == COUNTS["local_entries"][st], st
        assert len(local.load(state=st)) == COUNTS["local_entries"][st]
        for e in new:
            assert e["url"].startswith("https://") and e["agency"] and e["who"] and e["application"], e["slug"]
            assert e["closes"] or e.get("rolling") or e.get("deadlines"), e["slug"]
            assert e["closes"] >= "2026-11-30", e["slug"]  # no past round: the next future one is entered
            assert not re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", json.dumps(e)), e["slug"]  # no email address of anyone
            assert not (cycles.blocked_by_terms(e["url"]) or cycles.blocked_by_terms(e.get("web") or e["url"])), e["slug"]
            assert len(f"fl:local-{st.lower()}-{e['slug']}") <= 63
            hosts.add((urlparse(e["url"]).hostname or "").removeprefix("www."))
    ids = set(local.site_targets())
    assert {f"local-{st.lower()}-{e['slug']}" for st in added
            for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]
            if e["checked"] == "2026-11-30"} <= ids
    with (local.LOCAL.parent / "docs" / "local-depth-b3-sources.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    by = {}
    for r in rows:
        by.setdefault(r["decision"], []).append(r["host"])
    assert set(by["added"]) == hosts
    for host in by["held, awaiting Ren"]:
        # held until a hand reading (dhs.wisconsin.gov went with the November 30 release of wisconsin.gov)
        assert cycles.blocked_by_terms(f"https://www.{host}/") or host in hand_released(), host
    # every host skipped for a bar, a robots.txt or an error is held in code, so no scan or watcher can read it
    assert set(by["skipped, held awaiting Ren"]) == {
        "hocoarts.org", "stmaryscountymd.gov", "bcyfund.org", "cfcmo.org", "cfboulder.org", "ccfgives.org", "charlestoncounty.gov",
        "historycolorado.org", "montgomerycountymd.gov", "louisvilleky.gov", "madisoncommunityfoundation.org",
        "weldcommunityfoundation.org", "impact100mke.org"}
    for host in by["skipped, held awaiting Ren"]:
        assert cycles.blocked_by_terms(f"https://www.{host}/") and host in cycles.HELD_HOSTS, host
    assert by["skipped"] == ["coastalcommunityfoundationsc.org"]  # a guessed name, not a real host
    assert "steamboateducationfund.org" not in hosts  # check by hand: possible compromised site
    by_hand = (local.LOCAL / "check-by-hand.json").read_text(encoding="utf-8")
    assert "steamboateducationfund.org" in by_hand and not cycles.blocked_by_terms("https://steamboateducationfund.org/")
    assert not [h for h in by["skipped"] + by["skipped, held awaiting Ren"] + by["held, awaiting Ren"] + by["read, not added"]
                if h in hosts and h != "oregon.gov"]
    # a program that lets a fiscal sponsor or a government apply is not "501(c)(3) only"
    co = {r["id"]: r for r in local.load(state="CO")}
    assert co["local-co-caring-for-colorado-pueblo-children-youth-families"]["requires_501c3"] is None
    assert {r["id"]: r["requires_501c3"] for r in local.load(state="MN")}["local-mn-mnhs-historical-cultural-heritage-small-grants"] is None
    assert {r["id"]: r["requires_501c3"] for r in local.load(state="OR")}["local-or-ocf-douglas-community-fund"] is True


def test_the_top_line_counts_only_what_the_page_counts():
    """Open to nonprofits and not an earmark: the rule scoreFlorida and the Florida tab use (web/src/score.ts)."""
    import gzip as gz

    from grantmatch import export_web

    recs = [{"nonprofit_eligible": True, "earmark": False}, {"nonprofit_eligible": True, "earmark": True},
            {"nonprofit_eligible": False, "earmark": False}, {"nonprofit_eligible": True}, {}]
    assert export_web.counted(recs) == 2
    path = Path(__file__).resolve().parent.parent / "data" / "florida.json.gz"
    if path.exists():  # the committed snapshot: far fewer than all of its programs are counted
        programs = [export_web.tidy_program(r) for r in json.loads(gz.decompress(path.read_bytes()))["programs"]]
        assert 0 < export_web.counted(programs) < len(programs)
