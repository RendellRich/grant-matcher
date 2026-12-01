"""SAM.gov Assistance Listings (grantmatch/assistance.py): who is kept, what a card may hold, and the link to Grants.gov."""
import gzip
import json
import re
from pathlib import Path

from grantmatch import assistance as a

COLUMNS = ["Program Title", "Program Number", "Popular Name (020)", "Federal Agency (030)", "Objectives (050)",
           "Types of Assistance (060)", "Applicant Eligibility (081)", "Obligations (122)",
           "Range and Average of Financial Assistance (123)", "Formula and Matching Requirements (101)",
           "Regional or Local Office (151)", "Headquarters Office (152)", "Website Address (153)", "Published Date", "URL"]


def row(**kw):
    base = {c: "" for c in COLUMNS}
    base.update({
        "Program Title": "Literacy Grants", "Program Number": "84.001", "Federal Agency (030)": "EDUCATION, DEPARTMENT OF",
        "Objectives (050)": "To fund reading tutoring. " * 40, "Types of Assistance (060)": "PROJECT GRANTS",
        "Applicant Eligibility (081)": "Private nonprofit organizations and 501(c)(3) groups.",
        "Obligations (122)": "(Grant) FY 24$1,000.00; FY 25$2,000.00; FY 26 est $3,000.00; -",
        "Range and Average of Financial Assistance (123)": "$15,000 to $1.5M. Average $200,000",
        "Formula and Matching Requirements (101)": "Matching requirements are not applicable to this assistance listing.",
        "Regional or Local Office (151)": "Pat Jones, 12 Main St, Email: pat@ed.gov Phone: 202-555-0147",
        "Headquarters Office (152)": "Sam Lee Email:< a href='mailto:sam.lee@ed.gov'>sam.lee@ed.gov</a>Phone: (202) 555-0100;",
        "Website Address (153)": "https://www.ed.gov/literacy", "Published Date": "Jan 01,1965", "URL": "https://sam.gov/fal/abc/view"})
    base.update(kw)
    return base


def test_keeps_only_grants_and_agreements_that_name_nonprofits_with_recent_money():
    rows = [
        row(),
        row(**{"Program Number": "1", "Types of Assistance (060)": "DIRECT PAYMENTS FOR SPECIFIED USE"}),
        row(**{"Program Number": "2", "Types of Assistance (060)": "GUARANTEED/INSURED LOANS"}),
        row(**{"Program Number": "3", "Applicant Eligibility (081)": "States and local governments only."}),
        row(**{"Program Number": "4", "Applicant Eligibility (081)": "Individuals. Nonprofit organizations cannot apply."}),
        row(**{"Program Number": "5", "Obligations (122)": "(Grant) FY 24$0.00; FY 25$0.00; FY 26 est $0.00; -"}),
        row(**{"Program Number": "6", "Obligations (122)": "Not applicable", "Types of Assistance (060)": "COOPERATIVE AGREEMENTS"}),
    ]
    kept, counts = a.build_records(rows)
    assert [r["id"] for r in kept] == ["84.001", "6"]
    assert counts == {"total": 7, "grants_or_agreements": 5, "nonprofit_eligible": 3, "no_recent_money": 1, "no_figures_kept": 1, "kept": 2}


def test_card_fields_are_short_and_shaped_for_the_federal_scorer():
    r = a.build_records([row()])[0][0]
    assert len(r["objectives"]) <= a.OBJECTIVE_CHARS + 3
    assert r["agency"] == "Education, Department of" or r["agency"].endswith("Department of Education")
    assert (r["award_floor"], r["award_ceiling"]) == (15_000.0, 1_500_000.0)
    assert r["applicant_types"] == ["12"]  # names 501(c)(3)
    assert r["cost_sharing"] is False
    assert r["status"] == "posted" and r["close_date"] is None
    assert r["url"].startswith("https://sam.gov/")
    assert r["agency_site"] == "https://www.ed.gov/literacy"


def test_no_individual_contact_gets_through():
    r = a.build_records([row()])[0][0]
    text = json.dumps(r)
    assert not a.EMAIL.search(text) and not a.PHONE.search(text)
    for name in ("Pat Jones", "Sam Lee", "555"):
        assert name not in text
    # contact words inside prose fields are scrubbed too
    r = a.normalize(row(**{"Objectives (050)": "Call Pat at 202-555-0147 or write pat@ed.gov to learn more.",
                           "Applicant Eligibility (081)": "Nonprofits. Contact sam.lee@ed.gov."}))
    assert not a.EMAIL.search(json.dumps(r)) and not a.PHONE.search(json.dumps(r))
    # the website field only keeps a web address
    assert a.website("Pat Jones pat@ed.gov") == ""
    assert a.website("mailto:pat@ed.gov") == ""
    assert a.website("https://www.ed.gov/x extra words") == "https://www.ed.gov/x"


def test_contact_columns_are_never_read():
    assert set(a.CONTACT_FIELDS) == {"Regional or Local Office (151)", "Headquarters Office (152)"}
    src = Path(a.__file__).read_text(encoding="utf-8")
    body = src[src.index("def normalize"):src.index("def build_records")]
    assert "(151)" not in body and "(152)" not in body


def test_snapshot_has_no_contact_details():
    snap = Path(__file__).resolve().parent.parent / "data" / "assistance.json.gz"
    if not snap.exists():
        return
    payload = json.loads(gzip.decompress(snap.read_bytes()))
    assert payload["programs"]
    for r in payload["programs"]:
        for k, v in r.items():
            assert not a.EMAIL.search(str(v)) and not a.PHONE.search(str(v)), (r["id"], k)
        assert "—" not in json.dumps(r, ensure_ascii=False)


def test_award_ranges_and_obligations():
    assert a.award_range("$15,000 to $1.5M.  Average $200,000") == (15_000.0, 1_500_000.0)
    assert a.award_range("Up to $2M per year") == (None, 2_000_000.0)
    assert a.award_range("varies") == (None, None)
    assert a.obligations("(Grant) FY 25$10.00; FY 26 est $5.00; - (Cooperative Agreement) FY 25$1.00;") == {"FY 25": 11.0, "FY 26": 5.0}
    assert a.funded_recently("FY 24$0.00; FY 25$0.00; FY 26 est $0.00;") is False
    assert a.funded_recently("") is None


def test_links_to_grants_gov_by_assistance_listing_number():
    programs = [{"number": "84.001"}, {"number": "10.5"}]
    opps = [
        {"id": "2", "number": "B", "title": "Later", "status": "posted", "close_date": "2027-03-01", "url": "u2", "aln": ["84.001"]},
        {"id": "1", "number": "A", "title": "Sooner", "status": "posted", "close_date": "2027-01-01", "url": "u1", "aln": ["84.001", "99.9"]},
        {"id": "3", "number": "C", "title": "Forecast", "status": "forecasted", "close_date": None, "url": "u3", "aln": ["84.001"]},
    ]
    assert a.link_open(programs, opps) == 1
    assert [c["id"] for c in programs[0]["open_calls"]] == ["1", "2", "3"]  # open first, soonest first, forecasts last
    assert "open_calls" not in programs[1]
    assert a.link_open(programs, []) == 0 and "open_calls" not in programs[0]  # a call that closed is dropped on re-export


def test_no_em_dashes_in_user_facing_text():
    assert a.scrub("a — b – c") == "a - b - c"
    assert not re.search("—", a.normalize(row(**{"Program Title": "Research — Projects"}))["title"])


def test_critic_findings_stay_fixed():
    assert a.award_range("$500,000 - $1,250,000 based on the number of awards") == (500_000.0, 1_250_000.0)
    assert a.cost_sharing("Federal funds must be matched at a 1:1 ratio.MOE requirements are not applicable.") == (True, False)
    assert a.cost_sharing("Matching requirements are not applicable to this assistance listing.") == (False, False)
    # one named organization, or a government "nonprofit agency", is not an open call for nonprofits
    assert not a.nonprofit_eligible("There is only 1 eligible entity, the Air Force Academy Athletic Corporation, a nonprofit.")
    assert not a.nonprofit_eligible("Awards are made noncompetitively to the Civil Air Patrol, a nonprofit.")
    assert not a.nonprofit_eligible("Any other nonprofit agency with authority under State law to levy taxes.")
    # loose words alone do not make a nonprofit applicant; "not limited to" does not bar one
    assert not a.nonprofit_eligible("Community-based and faith-based clinics.")
    assert a.nonprofit_eligible("Eligible applicants include, but are not limited to, non-profit organizations.")
    assert a.nonprofit_eligible("Public and private nonprofit institutions; this is not considered to be a nonprofit for-profit hospital.")
    # money must be in FY25 or later, not just the last years the listing lists
    assert a.funded_recently("(Grant) FY 23$5.00; FY 24$9.00; FY 25$0.00; FY 26 est $0.00;") is False
    assert a.funded_recently("(Grant) FY 25$0.00; FY 26$0.00; FY 27 est $1,500,000.00;") is True
    # agency names say each part once
    assert a.agency_name("ENERGY, DEPARTMENT OF") == "Department of Energy"
    assert a.agency_name("ENERGY, DEPARTMENT OF, ENERGY, DEPARTMENT OF") == "Department of Energy"
    assert a.agency_name("DEPARTMENT OF VETERANS AFFAIRS, VETERANS AFFAIRS, DEPARTMENT OF") == "Department of Veterans Affairs"
    assert a.agency_name("DEPT OF THE ARMY, DEPT OF DEFENSE") == "Department of the Army, Department of Defense"
    assert a.agency_name("DEFENSE HEALTH AGENCY (DHA), DEPT OF DEFENSE") == "Defense Health Agency (DHA), Department of Defense"
    # an abbreviation is not a sentence end, and no dangling semicolon
    assert a.clip("Serving the front door to U.S. industry; " + "more words " * 40, 60) == "Serving the front door to U.S. industry"
    kept, _ = a.build_records([row(**{"Types of Assistance (060)": "PROJECT GRANTS (TO CAPITALIZE LOAN FUNDS)"}),
                               row(**{"Program Title": "NINDS Training, Individual"})])
    assert kept == []


def test_calls_that_have_closed_are_not_linked():
    programs = [{"number": "84.001"}]
    opps = [{"id": "1", "number": "A", "title": "Old forecast", "status": "forecasted", "close_date": "2025-06-01", "url": "u", "aln": ["84.001"]}]
    assert a.link_open(programs, opps, today="2026-12-01") == 0


def test_second_round_findings_stay_fixed():
    assert a.award_range("No applicant can receive more than $1.5 million.") == (None, 1_500_000.0)
    assert a.award_range("Not to exceed $300K per award") == (None, 300_000.0)
    assert a.cost_sharing("Match ratio 1:1 of non-federal giftsMOE requirements are not applicable.") == (True, False)
    assert a.cost_sharing("The Federal share shall not exceed 80 percent of the project cost.") == (True, False)
    assert a.cost_sharing("Matching requirements are not applicable to this assistance listing. MOE requirements are not applicable.") == (False, False)
    # nonprofits named only as subrecipients, a named awardee, an explicit bar, and formula money to states
    assert not a.nonprofit_eligible("Designated recipients are governments. Nonprofit organizations may be subrecipients.")
    assert not a.nonprofit_eligible("Applicants.", "This grant is awarded to the Christopher Reeve Foundation each year.")
    assert not a.nonprofit_eligible("Not available for individuals or non-governmental organizations.")
    assert a.nonprofit_eligible("Nonprofit organizations may apply. States may subgrant.")
    rows = [row(**{"Types of Assistance (060)": "FORMULA GRANTS", "Applicant Eligibility (081)": "States. Nonprofit organizations in each State."}),
            row(**{"Program Number": "2", "Types of Assistance (060)": "FORMULA GRANTS", "Applicant Eligibility (081)": "Nonprofit organizations may apply."})]
    assert [r["id"] for r in a.build_records(rows)[0]] == ["2"]
    # a formula program's range is what states get, so no award range is shown
    r = a.normalize(row(**{"Types of Assistance (060)": "FORMULA GRANTS"}))
    assert (r["award_floor"], r["award_ceiling"]) == (None, None)
    # card text loses a leading "Title:" or bullet
    assert a.normalize(row(**{"Program Title": "Title: Multiple Approaches", "Objectives (050)": "• To help."}))["title"] == "Multiple Approaches"
    assert a.normalize(row(**{"Objectives (050)": "• To help."}))["objectives"] == "To help."
    assert a.agency_name("OFFICE OF CAREER, TECHNICAL, AND ADULT EDUCATION, EDUCATION, DEPARTMENT OF") == "Office of Career, Technical, and Adult Education, Department of Education"


def test_audit_findings_stay_fixed():
    # one eligible applicant, a single-source award, and one administering nonprofit (93.097, 93.341, 12.551, 12.552)
    assert not a.nonprofit_eligible("The only eligible applicant for this award is the Public Health Accreditation Board (PHAB), a nonprofit with 501(c)3 status.")
    assert not a.nonprofit_eligible("Eligibility is limited to the National Indian Health Board, a nonprofit, and this single source award was approved.")
    assert not a.nonprofit_eligible("The contract for oversight is made to a nonprofit organization that administers this assistance program on behalf of DoD.")
    assert not a.nonprofit_eligible("The award for this program is made to a nonprofit organization that administers this assistance program on behalf of DoD.")
    # a nonprofit that may take part only as a partner of a government, and nonprofit colleges (15.514, 10.246)
    assert not a.nonprofit_eligible("States, tribes and water districts, as well as Nonprofit conservation organizations if they are acting in partnership with and with the agreement of an entity described above.")
    assert not a.nonprofit_eligible("Land-Grant Universities. All public or non-profit 2-year and 4-year accredited institutions of higher education may apply.")
    assert a.nonprofit_eligible("Nonprofit organizations and institutions of higher education may apply.")
    # a program whose only obligations are loans (10.415, 10.870) is out; one with a grant kind stays
    assert a.only_loans("(Direct Loan) FY 24$1.00; FY 25$2.00; -")
    assert a.only_loans("(Direct Loan) FY 25$1.00; - (Guaranteed Loan) FY 25$1.00;")
    assert not a.only_loans("(Direct Loan) FY 25$1.00; - (Grant) FY 25$2.00;")
    assert not a.only_loans("")
    kept, _ = a.build_records([row(**{"Types of Assistance (060)": "PROJECT GRANTS;DIRECT LOANS", "Obligations (122)": "(Direct Loan) FY 25$1,000.00; FY 26$1,000.00;"})])
    assert kept == []
    # a Grants.gov search page is not the agency's page
    assert a.website("https://www.grants.gov/search-results-detail/123") == ""
    assert a.website("https://simpler.grants.gov/opportunity/1") == ""
    assert a.website("https://www.ed.gov/x") == "https://www.ed.gov/x"


def test_links_skip_notices_that_are_not_calls_and_mark_general_announcements():
    programs = [{"number": "93.142"}, {"number": "93.866"}]
    many = [f"93.{i}" for i in range(100, 130)] + ["93.866"]
    opps = [
        {"id": "1", "number": "A", "title": "Change of Recipient Organization (Type 7)", "status": "posted", "close_date": "2027-01-01", "url": "u1", "aln": ["93.142"]},
        {"id": "2", "number": "B", "title": "Emergency Competitive Revision", "status": "posted", "close_date": "2027-01-01", "url": "u2", "aln": ["93.142"]},
        {"id": "3", "number": "C", "title": "Administrative Supplements", "status": "posted", "close_date": "2027-01-01", "url": "u3", "aln": ["93.142"]},
        {"id": "7", "number": "G", "title": "Successor-in-Interest (Type 6 Parent Clinical Trial Optional)", "status": "posted", "close_date": "2027-07-17", "url": "u7", "aln": ["93.142"]},
        {"id": "4", "number": "D", "title": "Parent R01", "status": "posted", "close_date": "2099-01-01", "url": "u4", "aln": ["93.142"]},
        {"id": "5", "number": "E", "title": "NIH Parent Announcement", "status": "posted", "close_date": "2027-05-05", "url": "u5", "aln": many},
        {"id": "6", "number": "F", "title": "Its own call", "status": "posted", "close_date": "2027-06-06", "url": "u6", "aln": ["93.866", "93.867"]},
    ]
    assert a.link_open(programs, opps, today="2026-12-01") == 1
    assert programs[0].get("open_calls") is None  # revisions, supplements, change of recipient and a 2099 placeholder: no call
    assert [(c["id"], c.get("general", False)) for c in programs[1]["open_calls"]] == [("6", False), ("5", True)]  # its own call first


def test_third_round_findings_stay_fixed():
    # clip never ends at a citation, an abbreviation or a list number
    assert not a.clip("Grants under the Act (Pub. L. 111-5) support work. " + "More words here. " * 30, 40).rstrip(".").endswith(("Pub", "Pub. L", "L"))
    assert not a.clip("Improve care coordination; 2. Build capacity. " + "x " * 60, 44).endswith("2.")
    assert not a.clip("Authority is in Sec. 5 of the law. " + "x " * 60, 12).endswith("Sec.")
    # control characters and junk before the first word
    assert a.scrub("transforma\x02tional stake\x02holder") == "transformational stakeholder"
    assert a.scrub("?? The program") == "The program"
    # websites: no trailing dot, a real host, never SAM.gov or Grants.gov
    assert a.website("http://www.ed.gov/about/index.html.") == "http://www.ed.gov/about/index.html"
    assert a.website("https://sam.gov") == ""
    assert a.website("https://www.energy/oe.gov") == ""
    assert a.website("www.dgm.ihs") == ""
    assert a.website("http://www.neh.gov.") == "http://www.neh.gov"
    # small-business-only, limited basis, village consortia, national AI/AN constituency, tribal definition
    assert not a.nonprofit_eligible("Nonprofit organizations may be eligible on a limited/situational basis.")
    assert not a.nonprofit_eligible("Non-profit village consortia and Alaska Native corporations.")
    assert not a.nonprofit_eligible("A 501(c)(3) with a national AI/AN constituency that represents tribal governments.")
    assert not a.nonprofit_eligible("Tribes and nonprofit organizations that fit the definition of an urban Indian organization.")
    # "cannot use funds for lobbying" is not a bar on nonprofits applying
    assert a.nonprofit_eligible("National nonprofit fire service organizations. Nonprofit organizations cannot use Federal funds for lobbying.")
    assert not a.nonprofit_eligible("Nonprofit organizations cannot apply.")
    kept, _ = a.build_records([row(**{"Program Title": "NHLBI Small Business Innovation Research"})])
    assert kept == []
    # calls: individual awards, notices of intent, continuations, far-off dates, NIH announcements shared by 4 institutes
    programs = [{"number": "93.866"}]
    base = {"status": "posted", "close_date": "2027-06-06", "url": "u", "aln": ["93.866"]}
    opps = [{**base, "id": "1", "number": "X", "title": "Pathway to Independence Career Development (K99)"},
            {**base, "id": "2", "number": "X", "title": "NSTGRO Graduate Student Fellowship"},
            {**base, "id": "3", "number": "X", "title": "Notice of Intent to Issue NOFO"},
            {**base, "id": "4", "number": "X", "title": "Competing Continuation (Year 6)"},
            {**base, "id": "5", "number": "X", "title": "Far call", "close_date": "2043-05-10"},
            {**base, "id": "6", "number": "PAR-27-1", "title": "Shared NIH call", "aln": ["93.866", "93.1", "93.2", "93.3"]},
            {**base, "id": "7", "number": "DE-1", "title": "A real call"}]
    assert a.link_open(programs, opps, today="2026-12-01") == 1
    assert [(c["id"], c.get("general", False)) for c in programs[0]["open_calls"]] == [("7", False), ("6", True)]


def test_fourth_round_findings_stay_fixed():
    for i in ("20.219", "10.758", "10.854", "93.AG4", "10.228", "66.456"):
        assert i in a.EXCLUDED
        kept, _ = a.build_records([row(**{"Program Number": i})])
        assert kept == [], i
    assert a.award_range("$2,500 – $600,000 per award") == (2_500.0, 600_000.0)
    assert a.award_range("The cumulative value between $51,000 and $150,000; initial awards will not exceed $50,000") == (None, None)
    assert a.cost_sharing("Cost sharing of 1:1 is encouraged.") == (False, False)
    assert a.cost_sharing("Most awards have no matching requirement.") == (False, False)
    assert a.cost_sharing("Matching is voluntary.") == (False, False)
    assert a.cost_sharing("A 25 percent match is required.") == (True, False)
    assert not a.clip("The Act (42 U.S.C. 1234) and more words follow here. " * 10, 24).endswith("U.S.C.")
    assert a.clip("Support work in the community and " + "x" * 50, 40) == "Support work in the community..."
    # a listing of eligible applicants is not a single named one; a nonprofit college phrase does not hide other nonprofits
    assert a.nonprofit_eligible("The only eligible applicants are institutions of higher education and nonprofit entities.")
    assert a.nonprofit_eligible("Public or other nonprofit agencies engaged in research, and nonprofit institutions of higher learning.")
    # calls: single source, limited competition, supplemental, scholar and investigator awards, old undated calls
    programs = [{"number": "93.866"}]
    base = {"status": "posted", "close_date": "2027-06-06", "url": "u", "aln": ["93.866"], "number": "X"}
    opps = [{**base, "id": "1", "title": "Single Source: Continued Development of the Kids First"},
            {**base, "id": "2", "title": "Limited Competition: Renewal of Existing Awards"},
            {**base, "id": "3", "title": "Part D Supplemental Funding"},
            {**base, "id": "4", "title": "Lasker Clinical Research Scholar's Program"},
            {**base, "id": "5", "title": "Outstanding Investigator Award (R35)"},
            {**base, "id": "6", "title": "FY 2021 - FY 2023 call", "close_date": None, "open_date": "2021-03-01"},
            {**base, "id": "7", "title": "A real call"},
            {**base, "id": "8", "title": "A recent undated call", "close_date": None, "open_date": "2026-09-01"}]
    assert a.link_open(programs, opps, today="2026-12-01") == 1
    assert [c["id"] for c in programs[0]["open_calls"]] == ["7", "8"]


def test_only_programs_backed_by_grants_gov_eligibility_codes_are_verified():
    opp = {"id": "1", "number": "A", "title": "Literacy Grants", "status": "posted", "open_date": "2026-09-01", "aln": ["84.001"], "applicant_types": ["06", "12"]}
    programs = [{"number": "84.001"}, {"number": "10.5"}, {"number": "93.9"}, {"number": "15.1"}, {"number": "19.1"}, {"number": "20.1"}]
    opps = [opp,
            {**opp, "id": "2", "aln": ["10.5"], "applicant_types": ["06", "25"]},                      # "others" is not a nonprofit code
            {**opp, "id": "3", "aln": ["93.9"], "open_date": "2023-01-01"},                          # older than 24 months
            {**opp, "id": "4", "aln": ["15.1"], "title": "Administrative Supplements"},               # a notice, not evidence
            {**opp, "id": "5", "aln": ["19.1"], "status": "forecasted", "open_date": "2026-10-01", "applicant_types": ["13"]},  # a recent forecast counts
            {**opp, "id": "6", "aln": ["20.1"], "applicant_types": ["99"]}]                          # unrestricted counts
    kept = a.verify(programs, opps, today="2026-12-01")
    assert [p["number"] for p in kept] == ["84.001", "19.1", "20.1"]
    assert kept[0]["applicant_types"] == ["12"] and kept[0]["basis"]["calls"] == 1  # the codes come from Grants.gov, not the prose
    assert kept[1]["applicant_types"] == ["13"] and kept[2]["applicant_types"] == ["99"]
    old_forecast = [{**opp, "id": "7", "aln": ["64.024"], "status": "forecasted", "open_date": "2024-10-03", "applicant_types": ["12"]}]
    assert a.verify([{"number": "64.024"}], old_forecast, today="2026-12-01") == []  # a 26-month-old forecast is not recent
    assert a.BASIS == "Recent Grants.gov calls for this program were open to nonprofits."
