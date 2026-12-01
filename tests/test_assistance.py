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
