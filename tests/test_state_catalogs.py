"""The state catalogs added on November 30, 2026 (Ren's policy: a source whose terms bar only commercial use is allowed,
flagged noncommercial_only): North Carolina, Washington, Wisconsin, Michigan and Texas. No network: pages are fixtures."""
import gzip
import json
import re

import pytest

from grantmatch import cycles, michigan, noncommercial, northcarolina, states, texas, webpages, wisconsin

EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
TODAY = "2026-11-30"


# ------------------------------------------------------------------ the policy: released hosts are flagged and quoted

@pytest.mark.parametrize("host, url", [
    ("nc.gov", "https://www.nc.gov/your-government/all-nc-state-services/grant-opportunities"),
    ("wisconsin.gov", "https://www.dhs.wisconsin.gov/business/solicitations-list.htm"),
    ("fundhub.wa.gov", "https://fundhub.wa.gov/wp-json/wp/v2/funding"),
    ("hhs.texas.gov", "https://resources.hhs.texas.gov/rfa"),
])
def test_a_released_source_is_no_longer_held_and_is_flagged_with_its_clause_quoted(host, url):
    assert cycles.blocked_by_terms(url) is None
    kept = noncommercial.load()[host]
    assert kept["noncommercial_only"] is True and kept["page"].startswith("https://") and kept["read"] == "2026-11-30"
    assert "commercial" in kept["clause"].lower()


def test_the_other_new_hosts_are_not_held_and_the_old_api_address_is_still_refused(monkeypatch):
    for url in (michigan.LIST, michigan.PAGE.format(11871), texas.REGISTER, texas.issue_url("November202026")):
        assert cycles.blocked_by_terms(url) is None, url
    lines = ["User-agent: *", "Disallow: /*?", "Allow: /funding-opportunities/?grant=*", "Allow: /find-funding/?_page=*"]
    assert not cycles.robots_disallows(lines, cycles.TOKEN, "/funding-opportunities/?grant=11871")
    assert cycles.robots_disallows(lines, cycles.TOKEN, "/find-funding/?categories=1")  # the list's own queries stay unasked
    assert cycles.robots_disallows(lines, cycles.TOKEN, "/wp-json/wp/v2/grants?per_page=100")


def test_the_registry_has_the_five_states_as_built_with_their_refresh_and_pages():
    for code, file in (("NC", "northcarolina"), ("WI", "wisconsin"), ("TX", "texas"), ("MI", "michigan"), ("WA", "washington")):
        s = states.STATES[code]
        assert s["status"] == "built" and s["file"] == file and s["pages"], code
    assert states.STATES["WA"]["refresh"] == "daily"
    assert [states.STATES[c]["refresh"] for c in ("NC", "WI", "TX", "MI")] == ["weekly"] * 4
    assert states.check() == []


# ------------------------------------------------------------------ North Carolina

def nc_page(rows):
    head = "".join(f"<th>{h}</th>" for h in ("Category, sorted ascending.", "Grant Program, activate to sort.", "Agency, activate", "Description, x"))
    body = "".join(f'<tr><td>{c}</td><td><a href="{u}">{t}</a></td><td>{a}</td><td>{d}</td></tr>' for c, t, u, a, d in rows)
    return f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


NC_ROWS = [
    ("Art &amp; Culture", "NC Arts Council Grants", "https://www.ncarts.org/grants", "DNCR", "The NC Arts Council provides grants to artists and organizations across the state."),
    ("Public Safety", "NC Arts Council Grants", "https://www.ncarts.org/grants", "DNCR", "The NC Arts Council provides grants to artists and organizations across the state."),
    ("Environment", "Beach and Waterfront Access Grants", "https://www.deq.nc.gov/beach", "DEQ", "This program provides matching grants to local governments for projects to improve access."),
    ("Health and Human Services", "Public Health Grant Opportunities", "https://www.dph.ncdhhs.gov/grants", "DHHS", "Grant programs of the Division of Public Health."),
]


def test_nc_one_record_per_program_page_with_its_categories_and_no_claimed_date():
    rows = northcarolina.parse(nc_page(NC_ROWS * 11))
    skips = []
    recs = northcarolina.build_records(rows, read="2026-11-30", today=TODAY, skips=skips)
    assert sorted(r["title"] for r in recs) == ["NC Arts Council Grants", "Public Health Grant Opportunities"]
    arts = next(r for r in recs if r["title"] == "NC Arts Council Grants")
    assert arts["subjects"] == "Art & Culture; Public Safety" and arts["agency"] == "NC Department of Natural and Cultural Resources"
    assert arts["closes"] is None and arts["deadlines"].startswith("Not dated on the NC.gov table")
    assert arts["nonprofit_eligible"] is True and arts["noncommercial_only"] is True
    assert "non-commercial use" in arts["source_note"] and northcarolina.LIST in arts["source_note"]
    assert arts["objectives"] == "The NC Arts Council provides grants to artists and organizations across the state."
    umbrella = next(r for r in recs if r["title"].startswith("Public Health"))
    assert umbrella["nonprofit_eligible"] is True and "read the program page" in umbrella["applicant_types"]


def test_nc_a_program_for_governments_only_is_left_out_and_says_why():
    skips = []
    recs = northcarolina.build_records(northcarolina.parse(nc_page(NC_ROWS * 11)), today=TODAY, skips=skips)
    assert "Beach and Waterfront Access Grants" not in [r["title"] for r in recs]
    assert [(s["name"], s["reason"]) for s in skips] == [("Beach and Waterfront Access Grants", "state_not_nonprofit")]


def test_nc_a_page_that_changed_shape_stops_the_run():
    with pytest.raises(RuntimeError, match="keeping the previous data file"):
        northcarolina.parse("<html>no table</html>")
    with pytest.raises(RuntimeError, match="Only 4 rows"):
        northcarolina.parse(nc_page(NC_ROWS))


# ------------------------------------------------------------------ Wisconsin

WI_LIST = """<table class="cols-3"><thead><tr><th><a href="?order=x">Submit by</a></th><th><a href="?order=title">Title</a></th><th>Type</th></tr></thead><tbody>
<tr><td><time datetime="2026-01-01T06:00:00Z">January 1, 2026, 12:00 am</time></td><td><a href="/contracts/old.htm">Old Epilepsy Grant</a></td><td>Request for Application</td></tr>
<tr><td><time>December 16, 2026, 11:59 pm</time></td><td><a href="/contracts/cocaine.htm">Milwaukee Cocaine Prevention</a></td><td>Request for Application</td></tr>
<tr><td><time>December 18, 2026, 4:00 pm</time></td><td><a href="/contracts/bids.htm">Office Supplies</a></td><td>Request for Bid</td></tr></tbody></table>"""
WI_DETAIL = """<html><main><nav>Doing Business: Home</nav><h1>Milwaukee Cocaine Prevention</h1><h2>Overview</h2>
<p>The Division is seeking applications to build a prevention team. Questions to program.staff@dhs.wi.gov.</p>
<h2>Eligible applicants</h2><ul><li>Nonprofit organization providing services in Wisconsin</li><li>Public agency in Wisconsin</li></ul>
<h2>Application deadline</h2><p>December 16, 2026</p></main></html>"""


def test_wi_only_requests_for_applications_with_a_future_date_are_kept_and_no_email_survives():
    items = wisconsin.parse(WI_LIST)
    assert [i["title"] for i in items] == ["Old Epilepsy Grant", "Milwaukee Cocaine Prevention", "Office Supplies"]
    skips = []
    pages = {i["url"]: WI_DETAIL for i in items}
    recs = wisconsin.build_records(items, pages, today=TODAY, skips=skips)
    assert [r["title"] for r in recs] == ["Milwaukee Cocaine Prevention"]
    r = recs[0]
    assert r["closes"] == "2026-12-16" and r["nonprofit_eligible"] is True and r["noncommercial_only"] is True
    assert r["applicant_types"].startswith("Nonprofit organization providing services in Wisconsin")
    assert r["url"] == "https://www.dhs.wisconsin.gov/contracts/cocaine.htm" and "noncommercial use" in r["source_note"]
    assert not [k for k, v in r.items() if isinstance(v, str) and EMAIL.search(v)]
    assert sorted((s["name"], s["reason"]) for s in skips) == [("Office Supplies", "not_a_grant"), ("Old Epilepsy Grant", "deadline_passed")]


def test_wi_a_table_with_other_columns_stops_the_run():
    with pytest.raises(RuntimeError, match="columns changed"):
        wisconsin.parse("<table><thead><tr><th>Name</th><th>Due</th></tr></thead><tbody></tbody></table>")


# ------------------------------------------------------------------ Texas

TX_HHS = """<h3>Open Grant Opportunties (RFA)</h3><table><thead><tr><th>Procurement Number</th><th>Agency</th>
<th>Program Name/Procurement Name</th><th>Release Date</th><th>Submission Deadline</th></tr></thead><tbody>
<tr><td><a href="/rfa/hhs0017255">HHS0017255</a></td><td>DFPS</td><td>Community Group Grant<br /><em>Community Group Grant</em></td><td>11/4/2026</td><td>12/8/2026</td></tr>
<tr><td><a href="/rfa/hhs0017436">HHS0017436</a></td><td>DSHS</td><td>Zoonosis Control<br /><em>Animal Friendly Grant Program</em></td><td>10/19/2026</td><td>1/20/2027</td></tr>
</tbody></table><h3>Awarded Grant Opportunities</h3><table><thead><tr><th>Procurement Number</th><th>Agency</th>
<th>Program Name/Procurement Name</th><th>Release Date</th><th>Submission Deadline</th></tr></thead><tbody>
<tr><td><a href="/rfa/hhs0016644">HHS0016644</a></td><td>DFPS</td><td>PAL Services</td><td>4/30/2026</td><td>5/22/2026</td></tr></tbody></table>"""
TX_DETAIL = {
    "https://resources.hhs.texas.gov/rfa/hhs0017255": "<main>Open Enrollment: HHS0017255 Executive Summary This funding opportunity invites Applications from Texas Councils of Child Welfare Boards to expand activities. Documents HHS0017255 Request</main>",
    "https://resources.hhs.texas.gov/rfa/hhs0017436": "<main>Executive Summary The program funds spay and neuter services across Texas. Documents x</main>",
}


def test_tx_hhs_open_table_only_with_the_hhsc_conditions_in_every_note():
    rows = texas.parse_hhs(TX_HHS)
    assert [r["number"] for r in rows] == ["HHS0017255", "HHS0017436"]  # the awarded table is not read
    skips = []
    recs = texas.build_records(rows, TX_DETAIL, today=TODAY, skips=skips)
    assert [r["id"] for r in recs] == ["tx-hhs-hhs0017255", "tx-hhs-hhs0017436"]
    board, spay = recs
    assert board["nonprofit_eligible"] is False and spay["nonprofit_eligible"] is True
    assert (spay["opens"], spay["closes"], spay["agency"]) == ("2026-10-19", "2027-01-20", "Texas Department of State Health Services")
    for r in recs:
        assert r["noncommercial_only"] is True and r["number"].startswith("HHS")
        assert "endorsed by the State of Texas or any state agency" in r["source_note"] and texas.LIST in r["source_note"]


REGISTER = """<html><body><h1>IN ADDITION</h1><main>
<h2><a name="1">Texas Department of Housing and Community Affairs</a></h2>
<h3><a name="2">Notice of Funding Availability (NOFA) Release for Reentry Activities</a></h3>
<p>The Department announces $400,000. Interested applicants must submit a complete application by 5:00 p.m., Central Time on December 4, 2026. Questions are due November 20, 2026.</p>
<p>See https://www.tdhca.texas.gov/notices-funding-availability-nofas. Contact a.person@tdhca.texas.gov.</p><p>TRD-202604704</p>
<h2><a name="3">Public Utility Commission of Texas</a></h2>
<h3><a name="4">Notice of Application to Amend Designations as an Eligible Telecommunications Carrier</a></h3><p>Written comments by December 9, 2026.</p>
<h2><a name="5">Texas Department of Transportation</a></h2>
<h3><a name="6">Request for Proposals - Traffic Safety Program</a></h3>
<p>TxDOT requests project proposals for its traffic safety grant program. Proposals must be submitted no later than Friday, January 15, 2027, at 5:00 p.m. CST.</p><p>TRD-202604553</p>
<h3><a name="7">Request for Proposals for Website Design</a></h3><p>A contract for a website. Proposals due December 20, 2026.</p>
<h3><a name="8">Notice of Funding Availability Reopened</a></h3><p>Funds are available. No date is given.</p><p>TRD-202604999</p>
</main></body></html>"""


def test_tx_register_keeps_grant_notices_with_a_future_deadline_and_leaves_the_rest():
    found = [("November202026", n) for n in texas.notices(REGISTER)]
    assert [n["title"] for _, n in found][:2] == ["Notice of Funding Availability (NOFA) Release for Reentry Activities",
                                                  "Notice of Application to Amend Designations as an Eligible Telecommunications Carrier"]
    skips = []
    recs = texas.register_records(found, "2026-11-30", TODAY, skips)
    assert [r["id"] for r in recs] == ["tx-reg-trd-202604553", "tx-reg-trd-202604704"]
    nofa = recs[1]
    assert nofa["closes"] == "2026-12-04"  # the application date, not the earlier date for questions
    assert nofa["web"] == "https://www.tdhca.texas.gov/notices-funding-availability-nofas"
    assert nofa["url"].startswith("https://www.sos.texas.gov/texreg/archive/November202026/In%20Addition/In%20Addition.html#")
    assert not [k for r in recs for k, v in r.items() if isinstance(v, str) and EMAIL.search(v)]
    assert recs[0]["closes"] == "2027-01-15" and "noncommercial_only" not in recs[0]
    assert [s["reason"] for s in skips] == ["no_deadline"]  # the dateless notice is left out and listed; the website RFP is not a grant


def test_tx_the_archive_names_the_newest_issues_first_and_a_changed_page_stops_the_run():
    page = "".join(f'<a href="/texreg/archive/{n}/index.html">x</a>' for n in ("November202026", "November132026", "November62026"))
    assert texas.issues(page, 2) == ["November202026", "November132026"]
    with pytest.raises(RuntimeError, match="keeping the previous data file"):
        texas.issues("<html></html>")
    with pytest.raises(RuntimeError, match="No open-grants table"):
        texas.parse_hhs("<html></html>")


# ------------------------------------------------------------------ Michigan

def mi_page(title="Community Arts Grant", source="Michigan", status="Open", due="January 15, 2027", who=None, web="https://egrams-mi.com/x"):
    who = who if who is not None else ["Nonprofits having a 501(c)(3) status with the IRS", "City or township governments"]
    li = "".join(f"<li>{w}</li>" for w in who)
    return f"""<main class="mfh-single-grant"><section><h1>{title}</h1></section>
<section class="mfh-single-grant__key-information"><p><strong>Due Date:</strong> <span>{due}</span></p><hr>
<p><strong>Agency:</strong> <span>Michigan Arts Council</span></p><hr><p><strong>Source:</strong> <span> {source} </span></p><hr>
<p><strong>Website:</strong> <span><a href="{web}" target="_blank">View Website</a></span></p><hr>
<p><strong>Funding Amount:</strong> <span>$50,000</span></p><hr><p><strong>Match Required:</strong> <span>No</span></p>
<p><strong>Status:</strong> <span> {status} </span></p><hr>
<div><strong>Contact Info:</strong> <span><a href='mailto:jane.doe@michigan.gov'>jane.doe@michigan.gov</a><small>Jane Doe 517-555-0100</small></span></div></section>
<section><div class="mfh-single-grant__overview-dates__overview">Funds arts programs.</p></div>
<p><strong>Application Due Date:</strong> <span>{due}</span></p><hr>
<div class="mfh-single-grant__eligible-applicants"><ul>{li}</ul></div></section></main>"""


SITEMAP = "<urlset>" + "".join(
    f"<url><loc>https://mifundinghub.org/funding-opportunities/?grant={g}</loc><lastmod>{d}</lastmod></url>"
    for g, d in [(str(100 + i), "2025-01-01") for i in range(michigan.MIN_URLS)] + [("9001", "2026-11-25"), ("9002", "2026-11-24")]
) + "</urlset>"


def test_mi_a_state_open_nonprofit_page_is_kept_without_the_contact_lines():
    info = michigan.parse(mi_page())
    verdict, rec = michigan.judge("9001", info, TODAY)
    assert verdict == "kept" and rec["id"] == "mi-9001" and rec["state"] == "MI" and rec["closes"] == "2027-01-15"
    assert rec["url"] == "https://mifundinghub.org/funding-opportunities/?grant=9001" and rec["web"] == "https://egrams-mi.com/x"
    assert rec["nonprofit_eligible"] is True and rec["match_none"] is True and "Funding amount: $50,000" in rec["award"]
    assert not [k for k, v in rec.items() if isinstance(v, str) and (EMAIL.search(v) or "Jane Doe" in v)]


@pytest.mark.parametrize("page, verdict", [
    (mi_page(source="Federal"), "federal"),                                         # a copy of a Grants.gov notice
    (mi_page(web="https://www.grants.gov/search-results-detail/1"), "federal"),
    (mi_page(status="Closed"), "closed"),                                           # whatever its due date says
    (mi_page(status="Awarded"), "closed"),
    (mi_page(status="Under review"), "other_status"),
    (mi_page(who=["City or township governments", "County governments"]), "not_nonprofit"),
])
def test_mi_federal_closed_and_government_only_pages_are_not_kept(page, verdict):
    assert michigan.judge("1", michigan.parse(page), TODAY)[0] == verdict


def test_mi_forecasted_without_a_date_is_kept_as_forecasted_and_a_missing_page_is_not_a_grant():
    verdict, rec = michigan.judge("1", michigan.parse(mi_page(status="Forecasted", due="Not Specified")), TODAY)
    assert verdict == "kept" and rec["status"] == "forecasted" and rec["closes"] is None
    assert michigan.parse("<html><h1>Grant Not Found</h1></html>") is None


def test_mi_each_run_reads_only_what_changed_newest_first_up_to_the_cap():
    days = michigan.sitemap(SITEMAP)
    assert len(days) == michigan.MIN_URLS + 2
    assert michigan.plan(days, {}, 2) == ["9001", "9002"]
    seen = {g: {"lastmod": d, "verdict": "federal"} for g, d in days.items()}
    assert michigan.plan(days, seen, 150) == []                       # nothing changed: nothing is asked
    seen["9002"]["lastmod"] = "2026-11-01"
    assert michigan.plan(days, seen, 150) == ["9002"]
    del seen["100"]
    assert michigan.plan(days, seen, 150) == ["9002", "100"]
    with pytest.raises(RuntimeError, match="keeping the previous data file"):
        michigan.sitemap("<urlset></urlset>")


def test_mi_a_kept_call_whose_deadline_passes_is_dropped_without_a_request(monkeypatch):
    days = michigan.sitemap(SITEMAP)
    fetched = {"9001": mi_page(due="December 15, 2026"), "9002": mi_page(title="Federal copy", source="Federal"), "9003": None}
    days["9003"] = "2026-11-25"
    seen = michigan.build_crawl(days, {}, fetched, TODAY)
    assert seen["9001"]["verdict"] == "kept" and seen["9002"] == {"lastmod": days["9002"], "verdict": "federal"}
    assert "9003" not in seen  # a failed read is tried again next run
    assert [r["id"] for r in michigan.build_records(seen, TODAY)] == ["mi-9001"]
    skips = []
    assert michigan.build_records(seen, "2026-12-16", skips) == []
    assert [s["reason"] for s in skips] == ["deadline_passed"]
    # the next run carries the page forward unread; a page gone from the sitemap is dropped from the crawl
    del days["9001"]
    assert "9001" not in michigan.build_crawl(days, seen, {}, TODAY)


def test_mi_a_run_never_asks_for_a_query_address_other_than_a_grant_page(tmp_path, monkeypatch):
    asked = []

    def fake_get(url):
        asked.append(url)
        return SITEMAP if url == michigan.LIST else mi_page()

    monkeypatch.setattr(webpages, "get", fake_get)
    out = tmp_path / "michigan.json.gz"
    assert michigan.build(out, tmp_path / "s.json.gz", cap=2, prior=tmp_path / "none.json.gz") == 2
    assert asked[0] == michigan.LIST and sorted(asked[1:]) == [michigan.PAGE.format("9001"), michigan.PAGE.format("9002")]
    assert all("?" not in u or "?grant=" in u for u in asked)
    payload = json.loads(gzip.decompress(out.read_bytes()))
    assert payload["count"] == 2 and payload["crawl"]["read"] == 2 and payload["crawl"]["sitemap_pages"] == michigan.MIN_URLS + 2


# ------------------------------------------------------------------ the committed files

def test_the_new_snapshots_have_open_nonprofit_calls_no_emails_and_a_flag_where_the_source_has_a_commercial_bar():
    from tests.test_ohio import item
    from grantmatch import ohio
    root = cycles.local.LOCAL
    want = set(ohio.normalize(item()))
    for name, flagged in (("northcarolina", True), ("wisconsin", True), ("texas", None), ("washington", True)):
        payload = json.loads(gzip.decompress((root / f"{name}.json.gz").read_bytes()))
        assert payload["programs"] and payload["count"] == len(payload["programs"]), name
        assert len({r["id"] for r in payload["programs"]}) == len(payload["programs"]), name
        for rec in payload["programs"]:
            assert set(rec) - {"match_none", "noncommercial_only", "source_note", "eligibility_unknown"} == want - {"match_none"}, (name, rec["id"])
            assert not [k for k, v in rec.items() if isinstance(v, str) and EMAIL.search(v)], (name, rec["id"])
            if flagged or (flagged is None and rec["id"].startswith("tx-hhs-")):
                assert rec["noncommercial_only"] is True and rec["source_note"], (name, rec["id"])
            assert not rec["closes"] or rec["closes"] >= payload["fetched_at"][:10], (name, rec["id"])


def test_washington_waits_three_seconds_between_requests_including_the_taxonomy_reads(monkeypatch):
    from grantmatch import washington
    slept = []
    monkeypatch.setattr(washington.time, "sleep", slept.append)

    class Reply:
        def raise_for_status(self):
            pass

        def json(self):
            return []

    monkeypatch.setattr(washington.session, "get", lambda *a, **k: Reply())
    washington.terms("funding-audience")
    assert washington.PAUSE >= 3.0 and slept == [washington.PAUSE]


def test_the_other_wisconsin_agency_hosts_stay_held():
    for host in ("dnr.wisconsin.gov", "artsboard.wisconsin.gov", "dcf.wisconsin.gov"):
        assert cycles.blocked_by_terms(f"https://{host}/aid") and "only Ren can lift the hold" in cycles.blocked_by_terms(f"https://{host}/")


def test_mi_a_federal_program_filed_under_michigan_is_not_kept():
    page = mi_page().replace("Michigan Arts Council", "Michigan USDA-RD")
    assert michigan.judge("1", michigan.parse(page), TODAY)[0] == "federal"


# ---- the audit's fixes (2026-11-30) ----

def test_nc_unknown_eligibility_is_marked_and_plainly_governmental_programs_are_dropped():
    rows = [("Environment", "Clean Water State Revolving Fund", "https://x.nc.gov/a", "DEQ", "This fund supports wastewater treatment facilities."),
            ("Environment", "Boating Infrastructure Grant Program", "https://x.nc.gov/b", "DEQ", "Grants for boating infrastructure facilities for vessels."),
            ("Public Safety", "Fire and Rescue Grants", "https://x.nc.gov/c", "OSFM", "These programs support Volunteer Fire Departments and Rescue-EMS Services."),
            ("Art", "NC Arts Council Grants", "https://x.nc.gov/d", "DNCR", "Grants to artists and organizations across the state.")]
    recs = northcarolina.build_records(northcarolina.parse(nc_page(rows * 11)), today=TODAY, skips=[])
    by = {r["title"]: r for r in recs}
    # wastewater alone names an activity, not an applicant: that row is kept as unknown; boating infrastructure is dropped
    assert sorted(by) == ["Clean Water State Revolving Fund", "Fire and Rescue Grants", "NC Arts Council Grants"]
    assert by["Clean Water State Revolving Fund"]["eligibility_unknown"] is True
    assert by["Fire and Rescue Grants"]["eligibility_unknown"] is True and by["Fire and Rescue Grants"]["applicant_types"].startswith("Not stated on the NC.gov table (eligibility unknown)")
    assert "eligibility_unknown" not in by["NC Arts Council Grants"]  # "volunteer", "museum", "library" alone no longer count as naming a nonprofit


def test_wa_eligibility_text_naming_501c3_counts_but_an_ineligible_sentence_does_not():
    from grantmatch import washington
    from tests.test_washington import TAX, row
    listed = row(eligibility="<p>Who is eligible to apply?</p><li>Businesses</li><li>Non-profit 501(c)(3) organizations</li>")
    listed["funding-audience"] = [19, 20]  # no Nonprofits tag
    assert washington.normalize(listed, TAX)["nonprofit_eligible"] is True
    cdbg = row(eligibility="Special purpose districts, other non-profit organizations, and tribes are not eligible to apply directly.")
    cdbg["funding-audience"] = [20]
    assert washington.normalize(cdbg, TAX)["nonprofit_eligible"] is False


def test_tx_a_sentence_naming_networks_and_cooperatives_is_not_open_to_nonprofits():
    assert texas.open_to_nonprofits("HHSC seeks to award funds to eligible Clinically Integrated Networks (CINs), Accountable Care Organizations (ACOs) and cooperatives.") is False
    assert texas.open_to_nonprofits("Applications from nonprofit organizations that serve rural Texas.") is True
    assert texas.open_to_nonprofits("") is True


def test_mi_a_page_saying_recipients_were_selected_is_closed_even_with_status_open_and_no_date():
    page = mi_page(due="Not Specified").replace("Funds arts programs.", "Funds dam repair. Recipients for the 2024-2025 cycle have been selected.")
    assert michigan.judge("1", michigan.parse(page), TODAY)[0] == "closed"
    assert michigan.judge("1", michigan.parse(mi_page(due="Not Specified")), TODAY)[0] == "kept"


def test_wi_the_objective_is_a_short_summary():
    long = "The Division is seeking applications for funding. " * 20
    short = wisconsin.short(long)
    assert len(short) <= 300 and short.endswith(".") and wisconsin.short("Short.") == "Short."


def test_tx_and_wi_rows_that_name_no_applicant_are_marked_unknown_not_counted_as_eligible():
    rows = texas.parse_hhs(TX_HHS)
    recs = {r["id"]: r for r in texas.build_records(rows, TX_DETAIL, today=TODAY)}
    assert recs["tx-hhs-hhs0017436"]["eligibility_unknown"] is True
    assert "eligibility_unknown" not in recs["tx-hhs-hhs0017255"] and recs["tx-hhs-hhs0017255"]["nonprofit_eligible"] is False
    items = wisconsin.parse(WI_LIST)
    wi = wisconsin.build_records(items, {i["url"]: WI_DETAIL for i in items}, today=TODAY)[0]
    assert "eligibility_unknown" not in wi  # it names a nonprofit organization
    bare = WI_DETAIL.replace("Nonprofit organization providing services in Wisconsin", "Organizations located in Wisconsin")
    assert wisconsin.build_records(items, {i["url"]: bare for i in items}, today=TODAY)[0]["eligibility_unknown"] is True


# web/src/score.ts ELIGIBILITY_UNSTATED: what the site reads as "Eligibility not listed" and leaves out of the open-to-nonprofits count
ELIGIBILITY_UNSTATED = re.compile(r"^(?:Not stated|Who may apply isn't stated)\b|\bWhether nonprofits can apply isn't stated\b")


def test_every_eligibility_unknown_record_in_the_snapshots_reads_as_unstated_on_the_site_and_no_other_does():
    root = cycles.local.LOCAL
    source = (root.parent / "web" / "src" / "score.ts").read_text(encoding="utf-8")
    assert "export const ELIGIBILITY_UNSTATED = /^(?:Not stated|Who may apply isn't stated)" in source  # the pattern above is that one
    seen = 0
    for name in ("northcarolina", "wisconsin", "texas", "washington", "michigan"):
        for rec in json.loads(gzip.decompress((root / f"{name}.json.gz").read_bytes()))["programs"]:
            unknown = rec.get("eligibility_unknown") is True
            assert bool(ELIGIBILITY_UNSTATED.search(rec["applicant_types"])) == unknown, (name, rec["id"], rec["applicant_types"][:60])
            seen += unknown
    assert seen == 47


def test_wa_a_listing_counted_on_the_portals_tag_alone_carries_a_caveat():
    from grantmatch import washington
    from tests.test_washington import TAX, row
    rec = washington.normalize(row(), TAX)  # tagged Nonprofits; its eligibility text names none
    assert rec["nonprofit_eligible"] is True and "doesn't name them" in rec["applicant_types"]
    named = row(eligibility="Non-profit 501(c)(3) organizations")
    assert "doesn't name them" not in washington.normalize(named, TAX)["applicant_types"]
