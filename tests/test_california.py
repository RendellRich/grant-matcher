"""California Grants Portal rows into state program records (grantmatch/california.py)."""
import gzip
import json

import pytest

from grantmatch import california
from grantmatch.match import Profile
from grantmatch.rank_more import florida_doc, score_florida


def row(**over):
    base = {
        "PortalID": "101", "Status": "active", "LastUpdated": "2026-11-01 09:00:00", "AgencyDept": "State  Library",
        "Title": "Reading &amp; Literacy Grants", "Type": "Grant", "LOI": "Yes", "Categories": "Education; Libraries and Arts",
        "Purpose": "Help children read.", "Description": "Funds tutoring\xa0programs.",
        "ApplicantType": "Nonprofit; Public Agency", "ApplicantTypeNotes": "Must serve California residents.",
        "Geography": "Statewide", "MatchingFunds": "25%", "MatchingFundsNotes": "Cash or in kind.",
        "EstAvailFunds": "$1,000,000.00", "EstAwards": "Dependant on number of submissions received, application process, etc.",
        "EstAmounts": "Between $10,000.00 and $50,000.00", "FundingMethod": "Reimbursement(s)", "FundingMethodNotes": "",
        "OpenDate": "2026-10-01 07:00:00", "ApplicationDeadline": "2027-01-15 17:00:00", "AwardPeriod": "12 months",
        "ExpAwardDate": "March 2027", "ElecSubmission": "url: https://apply.example.ca.gov/;",
        "GrantURL": "https://example.ca.gov/grant", "AgencyURL": "https://example.ca.gov/",
        "ContactInfo": "name: Pat Lee; email: pat@example.ca.gov; tel: 1-916-555-0100;",
    }
    return {**base, **over}


def test_normalize_maps_the_portal_fields_onto_a_program_record():
    r = california.normalize(row())
    assert r["id"] == "ca-101" and r["state"] == "CA" and r["number"] == "101"
    assert r["title"] == "Reading & Literacy Grants" and r["agency"] == "State Library"
    assert r["objectives"] == "Help children read. Funds tutoring programs."
    assert r["applicant_types"] == "Nonprofit; Public Agency. Must serve California residents."
    assert r["nonprofit_eligible"] is True and r["earmark"] is False
    assert r["application"] == "A letter of intent is required. Apply online at https://apply.example.ca.gov/"
    assert r["award"] == ("Total available: $1,000,000.00. Award size: Between $10,000.00 and $50,000.00. "
                          "Paid by: Reimbursement(s). Award period: 12 months. Expected award date: March 2027.")
    assert r["restrictions"] == "Statewide Cash or in kind."
    assert r["contact"] == "Pat Lee, pat@example.ca.gov, 1-916-555-0100"
    assert (r["opens"], r["closes"], r["deadlines"]) == ("2026-10-01", "2027-01-15", "2027-01-15")
    assert (r["match"], r["loan"], r["loi"], r["funding_method"]) == ("25%", False, True, "Reimbursement(s)")
    assert r["url"] == "https://example.ca.gov/grant" and r["web"] == "https://example.ca.gov/"


def test_ongoing_deadlines_loans_and_missing_links():
    r = california.normalize(row(ApplicationDeadline="Ongoing", Type="Loan", MatchingFunds="Not Required", LOI="No",
                                 ElecSubmission="email: grants@example.ca.gov;", GrantURL="see website", AgencyURL=""))
    assert r["closes"] is None and r["deadlines"] == "Ongoing"
    assert r["loan"] is True and r["match"] == "" and r["loi"] is False
    assert r["application"] == "Apply by email to grants@example.ca.gov"
    assert r["url"] == california.PORTAL and r["web"] == ""
    assert california.normalize(row(Type="Grant; Loan"))["loan"] is False


def test_only_nonprofit_as_its_own_applicant_type_counts():
    assert california.normalize(row(ApplicantType="Public Agency; Tribal Government"))["nonprofit_eligible"] is False
    assert california.normalize(row(ApplicantType="Business; Nonprofit"))["nonprofit_eligible"] is True


def test_build_records_keeps_open_calls_once_and_drops_past_deadlines():
    rows = [row(), row(), row(PortalID="102", Status="closed"), row(PortalID="103", Status="forecasted"),
            row(PortalID="104", ApplicationDeadline="2026-11-01 17:00:00"), row(PortalID="105", Title=" "), row(PortalID="")]
    assert [r["id"] for r in california.build_records(rows, today="2026-11-19")] == ["ca-101", "ca-103"]


def test_build_refuses_a_file_with_too_few_open_calls(tmp_path):
    src = tmp_path / "ca.csv"
    src.write_text("PortalID,Status,Title\n1,active,Only one\n", encoding="utf-8")
    with pytest.raises(RuntimeError):
        california.build(tmp_path / "out.json.gz", src)
    assert not (tmp_path / "out.json.gz").exists()


def test_the_snapshot_scores_with_the_state_program_scorer():
    with gzip.open("data/california.json.gz", "rt", encoding="utf-8") as fh:
        payload = json.load(fh)
    recs = payload["programs"]
    assert payload["state"] == "CA" and len(recs) == payload["count"] >= california.MIN_ROWS
    assert len({r["id"] for r in recs}) == len(recs) and all(florida_doc(r) for r in recs)
    scored = score_florida(recs, Profile(mission="Reading help for children", keywords=["children", "education"]))
    assert len(scored) == sum(r["nonprofit_eligible"] for r in recs)
    assert scored.iloc[0]["score"] >= scored.iloc[-1]["score"]


def test_open_calls_lose_points_for_a_match_and_for_loans_and_flag_reimbursement():
    def one(profile=None, **over):
        rec = california.normalize(row(**{"MatchingFunds": "Not Required", "FundingMethod": "Advance(s)", **over}))
        return score_florida([rec], profile or Profile(mission="Reading help", keywords=["literacy"])).iloc[0]

    plain = one()
    assert plain["cautions"] == [] and plain["score"] > 30  # room to lose points before the floor at zero
    matched = one(MatchingFunds="25%")
    assert matched["cautions"] == ["Requires matching funds (25%)"] and abs(plain["score"] - matched["score"] - 20) <= 1  # each score is rounded on its own
    can = one(Profile(mission="Reading help", keywords=["literacy"], can_cost_share=True), MatchingFunds="25%")
    assert can["cautions"] == [] and can["score"] == plain["score"]
    loan = one(Type="Loan")
    assert loan["cautions"] == ["A loan, not a grant"] and abs(plain["score"] - loan["score"] - 25) <= 1
    paid_back = one(FundingMethod="Reimbursement(s)")
    assert paid_back["cautions"] == ["Pays by reimbursement: you spend first and are paid back"]
    assert paid_back["score"] == plain["score"]
    assert one(FundingMethod="Advances & Reimbursement(s)")["cautions"] == []


def test_agency_notes_that_name_nonprofits_override_the_category_list():
    r = california.normalize(row(ApplicantType="Public Agency",
                                 ApplicantTypeNotes="Cities, counties and non-profit corporations (as deemed eligible)."))
    assert r["nonprofit_eligible"] is True and r["applicant_types"].startswith("Nonprofits aren't among")
    assert california.normalize(row(ApplicantType="Individual; Public Agency",
                                    ApplicantTypeNotes="Open to all public and private entities."))["nonprofit_eligible"] is True
    assert california.normalize(row(ApplicantType="Public Agency",
                                    ApplicantTypeNotes="Nonprofits are not eligible."))["nonprofit_eligible"] is False
    assert california.normalize(row(ApplicantType="Public Agency", ApplicantTypeNotes="Local public agencies"))["nonprofit_eligible"] is False


# ---- the daily job stays out of /api/: data.ca.gov and publish.data.ca.gov both say "Disallow: /api/" in robots.txt ----

DATA_CA_GOV_ROBOTS = ["User-agent: *", "Disallow: /search?", "Disallow: /api/", "Disallow: /datastore/", "Disallow: /user/", "Allow: /"]


class _Reply:
    def __init__(self, status=200, text="PortalID,GrantID,Status\n101,1,active\n"):
        self.status_code, self.content = status, text.encode("utf-8-sig")

    def raise_for_status(self):
        if self.status_code >= 400:
            raise california.requests.HTTPError(str(self.status_code))


def test_the_csv_is_read_from_its_pinned_address_and_no_api_address_is_asked_for(monkeypatch):
    from urllib.parse import urlparse

    from grantmatch import cycles
    asked = []
    monkeypatch.setattr(california.session, "get", lambda url, **kw: asked.append(url) or _Reply())
    rows = california.fetch_rows()
    assert rows == [{"PortalID": "101", "GrantID": "1", "Status": "active"}]
    assert asked == [california.CSV]
    for url in asked:
        path = urlparse(url).path
        assert "/api/" not in url and not cycles.robots_disallows(DATA_CA_GOV_ROBOTS, cycles.TOKEN, path)
    # the address this replaced is the one robots.txt keeps out
    assert cycles.robots_disallows(DATA_CA_GOV_ROBOTS, cycles.TOKEN, "/api/3/action/package_show?id=california-grants-portal")
    assert not hasattr(california, "DATASET") and not hasattr(california, "csv_url")
    import re
    assert not re.findall(r"https?://[^\s\"']*/api/", open(california.__file__, encoding="utf-8").read())  # no API address is written in the adapter


def test_a_moved_or_wrong_csv_stops_the_run_with_the_last_file_kept(monkeypatch):
    monkeypatch.setattr(california.session, "get", lambda url, **kw: _Reply(404))
    with pytest.raises(RuntimeError, match="moved"):
        california.fetch_rows()
    monkeypatch.setattr(california.session, "get", lambda url, **kw: _Reply(200, "<html>not the file</html>"))
    with pytest.raises(RuntimeError, match="not the portal's file"):
        california.fetch_rows()
