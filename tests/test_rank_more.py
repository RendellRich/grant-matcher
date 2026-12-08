from grantmatch.florida import _title, normalize as fl_normalize, parse_detail
from grantmatch.foundations import parse_return, summarize
from grantmatch.match import Profile
from grantmatch.rank_more import score_florida, score_foundations

PROFILE = Profile(mission="Free literacy tutoring for children with dyslexia.",
                  keywords=["literacy", "dyslexia", "tutoring", "children"])


def fdn(**kw):
    base = {
        "ein": "1", "name": "Sunshine Fund", "city": "TAMPA", "state": "FL", "zip": "33602", "tax_year": "2024",
        "assets": 2_000_000.0, "grants_total": 100_000.0, "website": "", "preselected_only": False,
        "apply": {"contact": "Jane Doe", "materials": "Letter of inquiry", "restrictions": "", "deadlines": "March 1"},
        "grant_count": 10, "grant_median": 5000.0, "grant_min": 1000.0, "grant_max": 20000.0,
        "recipient_states": {"FL": 9, "GA": 1},
        "top_purposes": ["children's literacy program", "after school tutoring"],
        "sample_grants": [{"to": "Reading Club", "city": "BRADENTON", "state": "FL", "purpose": "literacy", "amount": 5000.0}],
        "url": "https://example.org",
    }
    base.update(kw)
    return base


def test_local_literacy_funder_ranks_above_out_of_state_one():
    out = score_foundations(
        [fdn(ein="1"), fdn(ein="2", name="Far Away Fund", state="WA", recipient_states={"WA": 10},
                           top_purposes=["salmon habitat"], sample_grants=[])],
        PROFILE, "FL", ["Bradenton"])
    assert list(out["ein"]) == ["1", "2"]
    top = out.iloc[0]
    assert any("9 of its 10 grants went to FL" in r for r in top["reasons"])
    assert any("Bradenton" in r for r in top["reasons"])
    assert any("No grants to FL" in c for c in out.iloc[1]["cautions"])


def test_no_unsolicited_and_preselected_rules():
    closed = fdn(ein="3", apply={"restrictions": "The foundation does not accept unsolicited requests."})
    out = score_foundations([fdn(ein="1"), closed], PROFILE, "FL", [])
    assert out.set_index("ein").loc["3", "score"] < out.set_index("ein").loc["1", "score"]
    pre = fdn(ein="4", preselected_only=True)
    assert "4" not in set(score_foundations([pre, fdn()], PROFILE, "FL", [])["ein"])
    assert "4" in set(score_foundations([pre, fdn()], PROFILE, "FL", [], show_preselected=True)["ein"])


def test_large_typical_grant_is_flagged():
    p = Profile(**{**PROFILE.__dict__, "budget_band": "Under $10k"})
    out = score_foundations([fdn(grant_median=250_000.0)], p, "FL", [])
    assert any("large next to your budget" in c for c in out.iloc[0]["cautions"])


def test_small_bands_split_at_ten_thousand():
    def flagged(band):
        p = Profile(**{**PROFILE.__dict__, "budget_band": band})
        out = score_foundations([fdn(grant_median=20_000.0)], p, "FL", [])
        return any("large next to your budget" in c for c in out.iloc[0]["cautions"])
    assert flagged("Under $10k")
    assert not flagged("$10k to $50k")
    assert not flagged("Under $50k")  # saved before the split, read as $10k to $50k


def prog(**kw):
    base = {"id": "fl-1", "csfa": "48.001", "title": "Reading Grants", "agency": "Department of Education",
            "objectives": "Literacy tutoring for struggling readers.", "assistance": "Grants",
            "applicant_types": "Nonprofit", "nonprofit_eligible": True, "earmark": False, "restrictions": "",
            "application": "Competitive request for applications.", "award": "", "deadlines": "", "contact": "",
            "web": "", "subjects": "Education", "fiscal_year": "2026-2027", "url": "https://example.org"}
    base.update(kw)
    return base


def test_florida_filters_earmarks_and_non_nonprofit_programs():
    rows = [prog(id="fl-1"), prog(id="fl-2", earmark=True), prog(id="fl-3", nonprofit_eligible=False)]
    out = score_florida(rows, PROFILE)
    assert list(out["id"]) == ["fl-1"]
    assert any("competitive" in r for r in out.iloc[0]["reasons"])
    assert set(score_florida(rows, PROFILE, show_earmarks=True)["id"]) == {"fl-1", "fl-2"}


def test_florida_detail_parsing_and_earmark_detection():
    page = """<td>CSFA Number:</td><td>64.030</td><td>State Project Title:</td><td>COMMUNITY HEALTH INITIATIVES</td>
    <td>Agency:</td><td>Department of Health</td><td>Objectives:</td><td>To provide funds.</td>
    <td>Types Of Assistance:</td><td>Grants</td><td>Applicant Type:</td><td>Local Government, Non-Profit.</td>
    <td>Award Procedures:</td><td>Direct allocation (Earmark) from FY 2021-22 General Appropriations Act.</td>
    <td>Return To Top</td>"""
    rec = fl_normalize("9", parse_detail(page), "2026-2027")
    assert rec["csfa"] == "64.030" and rec["nonprofit_eligible"] and rec["earmark"]
    assert rec["title"] == "Community Health Initiatives"
    assert _title("FRIENDS OF THE LIBRARY") == "Friends of the Library"


SAMPLE_990PF = b"""<?xml version="1.0" encoding="utf-8"?>
<Return xmlns="http://www.irs.gov/efile"><ReturnHeader><TaxYr>2024</TaxYr><Filer><EIN>123456789</EIN>
<BusinessName><BusinessNameLine1Txt>GULF COAST KIDS FUND</BusinessNameLine1Txt></BusinessName>
<USAddress><CityNm>SARASOTA</CityNm><StateAbbreviationCd>FL</StateAbbreviationCd><ZIPCd>34236</ZIPCd></USAddress></Filer></ReturnHeader>
<ReturnData><IRS990PF><FMVAssetsEOYAmt>500000</FMVAssetsEOYAmt><ContriPaidRevAndExpnssAmt>30000</ContriPaidRevAndExpnssAmt>
<SupplementaryInformationGrp><ApplicationSubmissionInfoGrp><RecipientPersonNm>A SMITH</RecipientPersonNm>
<FormAndInfoAndMaterialsTxt>ONE PAGE LETTER</FormAndInfoAndMaterialsTxt><SubmissionDeadlinesTxt>NONE</SubmissionDeadlinesTxt>
</ApplicationSubmissionInfoGrp>
<GrantOrContributionPdDurYrGrp><RecipientBusinessName><BusinessNameLine1Txt>READ TOGETHER INC</BusinessNameLine1Txt></RecipientBusinessName>
<RecipientUSAddress><CityNm>BRADENTON</CityNm><StateAbbreviationCd>FL</StateAbbreviationCd></RecipientUSAddress>
<GrantOrContributionPurposeTxt>CHILDREN'S LITERACY</GrantOrContributionPurposeTxt><Amt>20000</Amt></GrantOrContributionPdDurYrGrp>
<GrantOrContributionPdDurYrGrp><RecipientBusinessName><BusinessNameLine1Txt>CITY BALLET</BusinessNameLine1Txt></RecipientBusinessName>
<RecipientUSAddress><CityNm>ATLANTA</CityNm><StateAbbreviationCd>GA</StateAbbreviationCd></RecipientUSAddress>
<GrantOrContributionPurposeTxt>GENERAL SUPPORT</GrantOrContributionPurposeTxt><Amt>10000</Amt></GrantOrContributionPdDurYrGrp>
</SupplementaryInformationGrp></IRS990PF></ReturnData></Return>"""


def test_990pf_parsing():
    rec = summarize(parse_return(SAMPLE_990PF))
    assert rec["ein"] == "123456789" and rec["state"] == "FL" and rec["name"] == "GULF COAST KIDS FUND"
    assert rec["grant_count"] == 2 and rec["grant_median"] == 15000
    assert rec["recipient_states"] == {"FL": 1, "GA": 1}
    assert rec["apply"]["materials"] == "ONE PAGE LETTER"
    assert rec["sample_grants"][0]["to"] == "READ TOGETHER INC"
    assert not rec["preselected_only"]


def test_florida_named_recipients_and_scholarships():
    from grantmatch.florida import is_earmark
    assert is_earmark("Big Brothers Big Sisters", "To generate revenue for Big Brothers Big Sisters.", "Other", "N/A", "")
    assert is_earmark("Moffitt Cancer Center License Plates", "", "Other", "N/A", "")
    assert is_earmark("Pinellas Goodwill Pathways", "", "Grants", "Notice to enroll and complete Budget Proposal", "")
    assert not is_earmark("Mentoring / Student Assistance Initiatives", "Mentoring for at-risk students.", "Grants",
                          "Department awards grants after program application and budget review.", "")
    out = score_florida([prog(id="fl-1"), prog(id="fl-2", title="Minority Teacher Scholarship Program")], PROFILE)
    assert any("Student aid" in c for c in out.set_index("id").loc["fl-2", "cautions"])


def test_community_foundation_rules():
    local_cf = fdn(ein="10", name="Manatee Community Foundation", city="BRADENTON", kind="Community foundation",
                   apply=None, website="www.example.org", top_recipients=["reading club inc"])
    far_cf = fdn(ein="11", name="Spokane Community Foundation", city="SPOKANE", state="WA", kind="Community foundation",
                 apply=None, website="", recipient_states={"WA": 8, "FL": 1})
    out = score_foundations([local_cf, far_cf], PROFILE, "FL", ["Bradenton"]).set_index("ein")
    assert any("Based in Bradenton" in r for r in out.loc["10", "reasons"])
    assert any("website" in r for r in out.loc["10", "reasons"])
    assert not any("No grants to FL" in c for c in out.loc["10", "cautions"])
    assert any("outside FL" in c for c in out.loc["11", "cautions"])
    assert out.loc["10", "score"] > out.loc["11", "score"]


SAMPLE_990 = b"""<?xml version="1.0" encoding="utf-8"?>
<Return xmlns="http://www.irs.gov/efile"><ReturnHeader><TaxYr>2024</TaxYr><Filer><EIN>650833500</EIN>
<BusinessName><BusinessNameLine1Txt>MANATEE COMMUNITY FOUNDATION INC</BusinessNameLine1Txt></BusinessName><PhoneNum>9415550100</PhoneNum>
<USAddress><CityNm>BRADENTON</CityNm><StateAbbreviationCd>FL</StateAbbreviationCd><ZIPCd>34205</ZIPCd></USAddress></Filer></ReturnHeader>
<ReturnData><IRS990><WebsiteAddressTxt>WWW.EXAMPLE.ORG</WebsiteAddressTxt><ActivityOrMissionDesc>STRENGTHEN OUR COMMUNITY</ActivityOrMissionDesc></IRS990>
<IRS990ScheduleI><RecipientTable><RecipientBusinessName><BusinessNameLine1Txt>READING CLUB INC</BusinessNameLine1Txt></RecipientBusinessName>
<USAddress><CityNm>BRADENTON</CityNm><StateAbbreviationCd>FL</StateAbbreviationCd></USAddress><CashGrantAmt>12000</CashGrantAmt>
<PurposeOfGrantTxt>PROGRAM SUPPORT</PurposeOfGrantTxt></RecipientTable></IRS990ScheduleI></ReturnData></Return>"""


def test_990_schedule_i_parsing():
    from grantmatch.community import parse_return as parse_990, summarize as summarize_990
    rec = summarize_990(parse_990(SAMPLE_990), "Community foundation")
    assert rec["name"] == "MANATEE COMMUNITY FOUNDATION INC" and rec["phone"] == "9415550100"
    assert rec["website"] == "WWW.EXAMPLE.ORG" and rec["mission"] == "STRENGTHEN OUR COMMUNITY"
    assert rec["grant_count"] == 1 and rec["top_recipients"] == ["reading club inc"]
    assert rec["kind"] == "Community foundation"


def test_tier_follows_the_shown_score():
    from grantmatch.rank_more import _tier
    # the card shows round(points); a 34.6 shows "Score 35", so it must be a possible match, not a long shot
    assert _tier(round(34.6)) == "Possible" and _tier(round(59.6)) == "Strong" and _tier(round(34.4)) == "Long shot"


def _grants(*purposes):
    return [{"to": f"Recipient {i}", "city": "TAMPA", "state": "FL", "purpose": p, "amount": 2000.0}
            for i, p in enumerate(purposes)]


def test_scholarship_fund_is_flagged_and_drops_below_strong():
    # One purpose, every grant a scholarship to a student: the old three-purposes rule missed these.
    fund = fdn(ein="2", name="Student Scholarship Trust", top_purposes=["college scholarship"],
               sample_grants=_grants(*["college scholarship"] * 5))
    out = score_foundations([fdn(), fund], PROFILE, "FL", []).set_index("ein")
    assert "Mostly scholarships paid to students, not grants to organizations" in out.loc["2", "cautions"]
    assert out.loc["2", "tier"] != "Strong"
    assert not any("scholarships" in c for c in out.loc["1", "cautions"])


def test_some_scholarships_among_organization_grants_are_not_flagged():
    mixed = fdn(top_purposes=["scholarship", "organizational grants"],
                sample_grants=_grants("organizational grants", "organizational grants", "scholarship", "general support"))
    out = score_foundations([mixed], PROFILE, "FL", [])
    assert not any("scholarships" in c for c in out.iloc[0]["cautions"])


def test_asks_for_501c3_proof_is_flagged_unless_the_group_has_it():
    asks = fdn(apply={"contact": "Jane Doe", "materials": "Copy of IRS determination letter", "restrictions": "", "deadlines": ""})
    for status, flagged in (("Yes", False), ("Pending", True), ("No", True)):
        p = Profile(**{**PROFILE.__dict__, "has_501c3": status})
        plain = score_foundations([fdn()], p, "FL", []).iloc[0]
        out = score_foundations([asks], p, "FL", []).iloc[0]
        assert any("Asks for proof of 501(c)(3)" in c for c in out["cautions"]) == flagged
        assert plain["score"] - out["score"] == {"Yes": 0, "Pending": 10, "No": 20}[status]


def test_direct_appropriations_and_sole_source_awards_are_earmarks():
    from grantmatch.florida import is_earmark
    assert is_earmark("Transitional Services", "", "Grants", "Direct appropriation from the Legislature", "")
    assert is_earmark("Oyster Seeding", "", "Grants", "N/A - direct appropriation", "", "N/A - direct appropriation")
    assert is_earmark("Wing Patrol", "", "Grants", "Direct Line Appropriation in Chapter 2026-232", "")
    assert is_earmark("Database", "", "Grants", "Sole Source Award as directed in LOF 2022-218", "")
    assert not is_earmark("Arts Grants", "", "Grants", "Applications are scored by a panel.", "",
                          "Apply online; see the direct appropriation section of the guidelines.")


def test_company_foundation_limited_to_named_counties_ranks_like_a_county_program():
    corp = {"company": "Sample Power", "places": ["pinellas", "pinellas county", "st. petersburg"],
            "area": "the 1 counties Sample Power serves in Florida"}
    plain = score_foundations([fdn()], PROFILE, "FL", ["st. petersburg"]).iloc[0]["score"]
    inside = score_foundations([fdn(_corp=corp)], PROFILE, "FL", ["st. petersburg"]).iloc[0]
    outside = score_foundations([fdn(_corp=corp)], PROFILE, "FL", ["bradenton"]).iloc[0]
    assert inside["score"] == plain
    assert "Funds work in the 1 counties Sample Power serves in Florida, where you work" in inside["reasons"]
    plain_there = score_foundations([fdn()], PROFILE, "FL", ["bradenton"]).iloc[0]["score"]
    assert outside["score"] == max(0, plain_there - 40)
    assert "Only for work in the 1 counties Sample Power serves in Florida" in outside["cautions"]


def test_a_program_for_your_county_gains_points_only_for_a_key_word_or_related_word():
    # The state programs' median meaning is 0.9 (the yardstick is "fl-1" alone).
    def one(cities, counties, objectives="Grants for parks.", sim=0.1, **kw):
        county = prog(id="local-sample", title="Sample County Fund", objectives=objectives, subjects="",
                      places=["manatee", "manatee county", "bradenton", "university"], counties=["Manatee"],
                      area="Manatee County", rolling=True, requires_501c3=False, **kw)
        p = Profile(**{**PROFILE.__dict__, "counties": counties})
        return score_florida([prog(), county], p, {"fl-1": 0.9, "local-sample": sim}, cities=cities).set_index("id").loc["local-sample"]

    # Off topic: no key word, no related word, meaning below the median. No points and no floor: an honest long shot.
    off = one(["Bradenton"], ["Manatee"])
    assert (off["score"], off["tier"]) == (0, "Long shot")
    assert "Funds work in Manatee County, where you work" in off["reasons"]
    # A key word earns the 25; meaning above the median alone does not.
    words = "Grants for literacy tutoring."
    assert one(["Bradenton"], ["Manatee"], words)["score"] == one(["Bradenton"], [], words)["score"] + 25
    assert one(["Bradenton"], ["Manatee"], sim=0.95)["score"] == one(["Bradenton"], [], sim=0.95)["score"]
    # Eligibility penalties still count: nothing lifts an off-topic program that needs status the group lacks.
    p_no = {"has_501c3": "No"}
    county = prog(id="local-sample", title="Sample County Fund", objectives="Grants for parks.", subjects="",
                  places=["bradenton"], counties=["Manatee"], area="Manatee County", rolling=True, requires_501c3=True)
    got = score_florida([prog(), county], Profile(**{**PROFILE.__dict__, **p_no, "counties": ["Manatee"]}),
                        {"fl-1": 0.9, "local-sample": 0.1}, cities=["Bradenton"]).set_index("id").loc["local-sample"]
    assert got["score"] == 0 and "Requires 501(c)(3) status" in got["cautions"]
    # "University" is a place in two counties; an Orange County profile gets the old reason but no points.
    shared = one(["University"], ["Orange"], words)
    assert shared["score"] == one(["University"], [], words)["score"]
    assert "Funds work in Manatee County, where you work" in shared["reasons"]


def test_a_regional_united_way_in_your_state_is_capped_when_it_gives_elsewhere():
    uw = fdn(ein="20", name="United Way of Sample Bay", city="JACKSONVILLE", kind="United Way or federated fund",
             sample_grants=[{"to": "Food Hub", "city": "JACKSONVILLE", "state": "FL", "purpose": "literacy", "amount": 5000.0}])
    sims = {"20": 0.9, "21": 0.0}  # the best meaning match, so it would be Strong without the rule

    placed = Profile(**{**PROFILE.__dict__, "counties": ["Hillsborough"]})  # the page found Tampa's county

    def one(rec, cities):
        return score_foundations([rec, fdn(ein="21")], placed, "FL", cities, sims).set_index("ein").loc[rec["ein"]]

    far = one(uw, ["Tampa"])
    assert far["score"] <= 59 and far["tier"] == "Possible"
    assert "Gives in another part of Florida" in far["cautions"]
    assert one(uw, [])["tier"] == "Strong"  # no cities: untouched
    assert one(uw, ["Jacksonville"])["tier"] == "Strong"  # gave there
    assert one({**uw, "hist": {"y": [2023, 2024], "n": [5, 6], "pl": {"tampa": 2023}}}, ["Tampa"])["tier"] == "Strong"
    assert one({**uw, "kind": "Private foundation"}, ["Tampa"])["tier"] == "Strong"  # only regional funders
    # Cities the page didn't place in a county (no Profile.counties, as in the Streamlit app): untouched.
    plain = score_foundations([uw, fdn(ein="21")], PROFILE, "FL", ["Tampa"], sims).set_index("ein").loc["20"]
    assert plain["tier"] == "Strong" and "Gives in another part of Florida" not in plain["cautions"]


def test_a_funder_whose_website_says_closed_loses_30_and_stays_listed():
    sims = {"1": 0.9, "2": 0.0}
    closed = fdn(_cycle={"s": "closed", "at": "2026-12-03"})
    plain = score_foundations([fdn(), fdn(ein="2")], PROFILE, "FL", [], sims).set_index("ein").loc["1"]
    got = score_foundations([closed, fdn(ein="2")], PROFILE, "FL", [], sims).set_index("ein").loc["1"]
    assert plain["tier"] == "Strong"
    assert got["score"] == min(59, plain["score"] - 30) and got["tier"] == "Possible"
    assert got["cautions"] == plain["cautions"]  # the card quotes the website; the scorer adds no line
    for s in ("open", "deadline", "apply"):
        assert score_foundations([fdn(_cycle={"s": s, "at": "2026-12-03"}), fdn(ein="2")], PROFILE, "FL", [], sims) \
            .set_index("ein").loc["1", "score"] == plain["score"]


def test_closed_funders_fixture_matches_the_python_scorer():
    # web/test/caps.test.ts checks the TypeScript scorer against the same rows, so both give these exact scores.
    import json
    from datetime import date
    from pathlib import Path
    fx = json.loads((Path(__file__).parent / "fixtures" / "closed-funders.json").read_text(encoding="utf-8"))
    p = Profile(mission=fx["profile"]["mission"], keywords=fx["profile"]["keywords"],
                today=date.fromisoformat(fx["profile"]["today"]))
    out = score_foundations(fx["records"], p, fx["state"], fx["cities"], fx["semantic"])
    got = [{"id": r["ein"], "score": int(r["score"]), "tier": r["tier"], "reasons": list(r["reasons"]),
            "cautions": list(r["cautions"])} for _, r in out.iterrows()]
    assert got == fx["expected"]
    assert {e["id"]: e["tier"] for e in got}["2"] == "Possible"  # the closed twin of the Strong "1"


def test_regional_funders_fixture_matches_the_python_scorer():
    # web/test/caps.test.ts checks the TypeScript scorer against the same rows (plan item N11).
    import json
    from datetime import date
    from pathlib import Path
    fx = json.loads((Path(__file__).parent / "fixtures" / "scoring-rules.json").read_text(encoding="utf-8"))
    rg = fx["regional"]
    for run in rg["runs"]:
        p = Profile(mission=fx["mission"], keywords=rg["keywords"], today=date.fromisoformat(fx["today"]),
                    state=rg["state"], counties=run["counties"])
        out = score_foundations(rg["records"], p, rg["state"], rg["cities"], rg["semantic"])
        got = sorted(({"id": r["ein"], "score": int(r["score"]), "tier": r["tier"], "reasons": list(r["reasons"]),
                       "cautions": list(r["cautions"])} for _, r in out.iterrows()), key=lambda x: x["id"])
        assert got == run["expected"]
    placed = {e["id"]: e for e in rg["runs"][0]["expected"]}
    # Far away: capped with the caution. Exempt: funded Tampa (hist.pl or a sample grant), based there, or not regional.
    assert [placed[i]["tier"] for i in ("20", "23")] == ["Possible", "Possible"]
    assert all("Gives in another part of Florida" in placed[i]["cautions"] for i in ("20", "23"))
    assert all(placed[i]["tier"] == "Strong" for i in ("21", "22", "24", "25"))
    assert all(e["tier"] == "Strong" for e in rg["runs"][1]["expected"])  # no counties known: untouched
