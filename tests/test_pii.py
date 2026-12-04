"""Nothing shipped names a person or gives a way to reach one (export_web.py's scrub). Every name, number and address
here is made up. A failure names the record, the field and the kind of leak, never the value."""
import copy
import gzip
import json
import re
from pathlib import Path

import numpy as np
import pytest

from grantmatch import export_web, local, privacy, server_data

ROOT = Path(__file__).resolve().parent.parent
FIXTURE = ROOT / "tests" / "fixtures" / "pii-scrubbed.json"  # web/test/pii.test.ts feeds it to every TypeScript builder
ORGS = {"salvation army"}
PLANTED = ["Jordan", "Q Sample", "Taylor", "Mrs. Example", "Mr. Example", "Morgan", "555-01", "5550147", "@gmail", "@example", "Oak Street",
           "PO Box", "P.O. Box", "c/o", "Attn"]

FOUNDATION = {
    "ein": "999999999", "name": "HARBOR FAMILY FOUNDATION C/O JORDAN SAMPLE", "city": "TAMPA", "state": "FL",
    "zip": "33601", "tax_year": "2025", "website": "", "preselected_only": False, "phone": "8135550147",
    "mission": "To help readers. Contact Mr. Sample at 813-555-0147.", "kind": "Private foundation", "grant_count": 3,
    "grant_median": 5000, "grant_min": 1000, "grant_max": 9000, "grants_total": 15000, "assets": 100000,
    "recipient_states": {"FL": 3}, "top_purposes": ["reading", "gift to jordan sample, attn jordan"],
    "top_recipients": ["Salvation Army", "Taylor Example"], "url": "https://projects.propublica.org/nonprofits/organizations/999999999",
    "apply": {"contact": "JORDAN Q SAMPLE", "phone": "8135550147", "email": "JORDAN@GMAIL.COM",
              "address": "C/O JORDAN SAMPLE 12 OAK STREET TAMPA FL 33601",
              "materials": "SEND A LETTER TO JORDAN SAMPLE AT PO BOX 5", "deadlines": "CONTACT MRS. EXAMPLE 555-0188",
              "restrictions": "NO SCHOLARSHIPS. WRITE TO TAYLOR EXAMPLE, 12 OAK STREET"},
    "sample_grants": [
        {"to": "SALVATION ARMY", "city": "TAMPA", "state": "FL", "purpose": "FOOD", "amount": 5000},
        {"to": "TAYLOR EXAMPLE", "city": "PO BOX 7", "state": "FL", "purpose": "MEDICAL BILLS FOR MR. EXAMPLE", "amount": 9000},
    ],
    "hist": {"y": [2025], "n": [3], "pl": {"tampa": 2025, "attn jordan sample": 2025, "po box 7": 2025}},
    "_cycle": {"s": "open", "at": "2026-11-30", "q": "Email jordan@example.org to apply by January 5."},
}
PROGRAM = {
    "id": "xx-1", "title": "Community grants", "agency": "Department of Reading", "url": "https://example.gov/grant",
    "web": "mailto:morgan.example@example.org", "contact": "Morgan Example, 813-555-0100, morgan@example.org",
    "application": "Apply online. Contact Morgan Example at morgan@example.org or (813) 555-0100. Forms are on the page.",
    "objectives": "Reading help.\nMail to P.O. Box 12, Tallahassee.\nGrants up to $5,000.", "award": "Up to $5,000",
    "applicant_types": "Nonprofits", "deadlines": "Attn: Ms. Example by March 1.", "restrictions": "",
}
FEDERAL = {"id": "1", "title": "Reading research", "description": "Studies of reading. Questions: call Dr. Sample at 202-555-0101."}


def leaks(value, where="", out=None) -> list[str]:
    """Where an email, phone, mailing address, street or named contact is left: "field: kind"."""
    out = [] if out is None else out
    if isinstance(value, dict):
        for k, v in value.items():
            if where.endswith(".pl"):  # a city is the key here
                leaks(k, where, out)
            # an organization's, program's or city's own name can hold "Dr." or "Mrs."
            if k not in ("url", "u", "ein", "id", "v", "vec_ids", "name", "_name", "title", "_title", "_city_title"):
                leaks(v, f"{where}.{k}", out)
    elif isinstance(value, list):
        for v in value:
            leaks(v, where, out)
    elif isinstance(value, str):
        for kind, pattern in (("email", export_web.EMAIL_IN_TEXT), ("phone", export_web.PHONE_IN_TEXT),
                              ("mailing", export_web.MAILING), ("street", export_web.STREET),
                              ("titled name", export_web.HONORIFIC)):
            if pattern.search(value):
                out.append(f"{where}: {kind}")
    return out


def planted(text: str) -> list[str]:
    return [p for p in PLANTED if p.lower() in text.lower()]


@pytest.fixture
def shipped(tmp_path, monkeypatch):
    """The three kinds of record through the export's own writers, read back from the files."""
    monkeypatch.setattr(export_web, "BMF_NAMES", ORGS)
    monkeypatch.setattr(export_web, "STUBS", {})
    foundation = export_web.tidy_foundation(copy.deepcopy(FOUNDATION))
    foundation["sample_grants"][0]["o"] = foundation["sample_grants"][1]["o"] = 1
    vecs = np.zeros((1, 384), dtype=np.float16)
    export_web.write(tmp_path, "foundations-FL", {"state": "FL", "records": [foundation]}, ["999999999"], vecs)
    export_web.write(tmp_path, "programs-FL", {"state": "FL", "records": [copy.deepcopy(PROGRAM)]}, ["xx-1"], vecs)
    export_web.write(tmp_path, "federal", {"records": [copy.deepcopy(FEDERAL)]}, ["1"], vecs)
    server_data.write_slim(tmp_path)
    return {p.name.removesuffix(".json.gz"): json.loads(gzip.decompress(p.read_bytes())) for p in tmp_path.glob("*.json.gz")}


def test_no_written_file_names_a_person_or_gives_a_way_to_reach_one(shipped):
    assert set(shipped) == {"foundations-FL", "foundations-FL.slim", "programs-FL", "federal"}
    for name, payload in shipped.items():
        assert not leaks(payload["records"], name)
        assert not planted(json.dumps(payload["records"])), name


def test_the_scrub_keeps_what_is_not_personal(shipped):
    f = shipped["foundations-FL"]["records"][0]
    assert f["name"] == "HARBOR FAMILY FOUNDATION" and f["_name"] == "Harbor Family Foundation"
    assert not {"contact", "phone", "email", "address"} & (set(f["apply"]) | set(f["_apply"])) and "phone" not in f
    assert f["apply"]["listed"] == "1" and f["apply"]["dropped"] == "1"
    assert f["apply"]["restrictions"] == "scholarships"  # the scorers still read it as a scholarship fund
    kept, person = f["sample_grants"]
    assert kept["to"] == "SALVATION ARMY" and kept["o"] == 1
    assert person["to"] == "" and "o" not in person and person["p"] == 1 and person["city"] == "" and person["purpose"] == ""
    assert f["top_recipients"] == ["Salvation Army"] and f["top_purposes"] == ["reading"]
    assert f["hist"]["pl"] == {"tampa": 2025}
    p = shipped["programs-FL"]["records"][0]
    assert p["contact"] == "" and p["web"] == p["url"]
    assert p["application"] == "Apply online. Forms are on the page." and "Grants up to $5,000." in p["objectives"]
    assert shipped["federal"]["records"][0]["description"] == "Studies of reading."


@pytest.mark.parametrize("name", [
    "HARBOR FAMILY FOUNDATION CO JORDAN SAMPLE", "HARBOR FAMILY TRUST CO TAYLOR Q EXAMPLE", "HARBOR GIVING CO MORGAN SAMPLE",
    "Harbor Family Foundation c o Jordan Sample",
])
def test_care_of_written_without_the_slash_comes_off_a_name(name):
    assert export_web.without_care_of(name).upper() in ("HARBOR FAMILY FOUNDATION", "HARBOR FAMILY TRUST", "HARBOR GIVING")


@pytest.mark.parametrize("city", [
    "suite buford", "baker st", "bemble beach rd unit", "oak ave", "mill road", "sample blvd ste", "harbor drive", "elm lane",
    "ste 4 tampa", "po box 7", "blvd venice", "ave fresno", "drive tallahassee",
    "oak dr", "elm ct", "main rd", "ste atlanta",
])
def test_a_street_fragment_is_not_a_place(city):
    rec = export_web.scrub({"ein": "1", "name": "A", "hist": {"pl": {city: 2025, "tampa": 2025}}}, ORGS)
    assert rec["hist"]["pl"] == {"tampa": 2025}


def test_towns_that_look_like_a_street_word_stay():
    towns = ["st petersburg", "ste genevieve", "port st lucie", "st. louis", "mount st helens", "lane", "drive-in creek", "avenel",
             "ave maria", "east st louis", "bay st louis", "glen st mary", "hampton roads", "cross lanes",
             "sault ste marie", "dr. phillips"]
    rec = export_web.scrub({"ein": "1", "name": "A", "hist": {"pl": dict.fromkeys(towns, 2025)}}, ORGS)
    assert sorted(rec["hist"]["pl"]) == sorted(towns)


@pytest.mark.parametrize("site", [
    "1408 Palisades Lane", "8 River Ter Apt 14R", "12 SAMPLE ST TAMPA FL 33601", "Tampa FL 33601", "PO Box 12",
    "100 Sample Loop # 4",  # no street word the rule knows, and no web host either
])
def test_a_street_address_typed_as_the_website_goes(site):
    foundation = {"ein": "1", "name": "A", "website": site}
    community = {"ein": "2", "name": "B", "kind": "Community foundation", "website": site, "phone": "8135550147"}
    for rec in (foundation, community):
        assert export_web.scrub(rec, ORGS)["website"] == ""


def test_the_returns_own_email_typed_without_its_at_sign_goes():
    def rec():
        return {"ein": "1", "name": "A", "website": "JSAMPLEHARBORFUND.ORG", "apply": {"email": "JSAMPLE@HARBORFUND.ORG"}}
    # the upload path: a release file is scrubbed without the export's tidying, which would blank it first
    assert privacy.clean({"foundations": [rec()]}, ORGS)["foundations"][0]["website"] == ""
    shipped = export_web.scrub(export_web.tidy_foundation(rec()), ORGS)
    assert shipped["website"] == "" == shipped["_site"]
    other = export_web.scrub({"ein": "1", "name": "A", "website": "harborfund.org", "apply": {"email": "JSAMPLE@HARBORFUND.ORG"}}, ORGS)
    assert other["website"] == "harborfund.org"


def test_a_page_footer_address_leaves_listing_text_and_numbers_stay():
    assert export_web.long_text("Grants for reading. Visit us at Sample City, NV 89101.") == "Grants for reading."
    assert export_web.long_text("Awards of 10000 or 25000 are made.") == "Awards of 10000 or 25000 are made."
    out = export_web.long_text("Grants for reading. Come to 1408 Mt. Sample Avenue today. Apply online.")
    assert not export_web.STREET.search(out) and "Avenue" not in out and out.startswith("Grants for reading.")


def test_the_address_scan_reads_free_text_and_website_fields(tmp_path):
    rows = {"foundations": [{"ein": "1", "website": "8 River Ter Apt 14R", "mission": "Reading help in Tampa", "url": "https://x/1 Main St"}]}
    (tmp_path / "foundations-FL.json.gz").write_bytes(gzip.compress(json.dumps(rows).encode()))
    assert privacy.address_scan(tmp_path) == {"foundations-XX.json.gz: website": 1}


def test_a_company_name_keeps_its_co():
    assert export_web.without_care_of("HARBOR LUMBER CO FOUNDATION") == "HARBOR LUMBER CO FOUNDATION"


def test_a_name_repeated_in_a_purpose_goes_with_it():
    for to, purpose in (("TAYLOR EXAMPLE", "TUITION FOR TAYLOR EXAMPLE"), ("EXAMPLE TAYLOR", "scholarship, taylor example"),
                        ("STATE UNIVERSITY", "EXAMPLE, TAYLOR (STATE UNIVERSITY)")):
        g = {"to": to, "purpose": purpose, "city": "TAMPA"}
        export_web.scrub_grant(g, ORGS)
        assert g["purpose"] == "", purpose
    g = {"to": "SALVATION ARMY", "purpose": "SALVATION ARMY MEALS", "city": "TAMPA"}
    export_web.scrub_grant(g, ORGS)
    assert g["purpose"] == "SALVATION ARMY MEALS"


@pytest.mark.parametrize("sentence", [
    "Questions may be directed to Jordan Sample.", "For help, Jordan Q. Sample, Grants Management Specialist.",
    "Grants Officer: Jordan Sample.", "Reach out to Jordan Sample (jsample@example.org).", "Send questions to Dr. Jordan Sample.",
    "Jordan Sample at jsample@example.org.", "Program Coordinator, Jordan Sample.",
])
def test_a_named_person_to_reach_is_dropped_from_listing_text(sentence):
    out = export_web.long_text("Funds reading programs. " + sentence)
    assert "Sample" not in out and "()" not in out and out.startswith("Funds reading programs.")


def test_the_lowercase_copy_of_the_purposes_loses_what_the_grants_lost():
    rec = {"ein": "1", "name": "A Foundation", "top_purposes": ["taylor example's project", "tuition for taylor example", "meals"],
           "sample_grants": [{"to": "TAYLOR EXAMPLE", "purpose": "TUITION FOR TAYLOR EXAMPLE", "city": "TAMPA"},
                             {"to": "SALVATION ARMY", "purpose": "MEALS", "city": "TAMPA"}]}
    export_web.scrub(rec, ORGS)
    assert rec["top_purposes"] == ["meals"]


@pytest.mark.parametrize("text", [
    "Send questions to: Jordan McSample Grants Specialist Region 4, Email: Phone:",
    "Point of Contact (POC) Agreements Officer Jordan Sample Agreements Specialist Taylor Example",
    "For details on the award, please contact Jordan McSample.",
])
def test_contact_blocks_in_federal_text_are_dropped(text):
    out = export_web.long_text("Funds reading programs. " + text)
    assert "Sample" not in out and "Example" not in out and out.startswith("Funds reading programs.")


def test_a_phone_or_email_typed_as_the_website_goes():
    for site in ("813-555-0147 JORDAN", "jordan@example.org"):
        assert export_web.scrub({"ein": "1", "name": "A", "website": site}, ORGS)["website"] == ""
    assert export_web.scrub({"ein": "1", "name": "A", "website": "www.example.org"}, ORGS)["website"] == "www.example.org"


def test_an_already_scrubbed_source_file_comes_out_the_same():
    """The release files themselves are scrubbed too: reading one again must lose nothing, the flags included."""
    once = export_web.scrub(export_web.tidy_foundation(export_web.scrub(copy.deepcopy(FOUNDATION), ORGS)), ORGS)
    direct = export_web.scrub(export_web.tidy_foundation(copy.deepcopy(FOUNDATION)), ORGS)
    for key in ("apply", "_apply"):
        assert once[key]["listed"] == direct[key]["listed"] == "1" and once[key]["dropped"] == "1"
    assert once["sample_grants"][1]["p"] == 1 and once["sample_grants"][0]["to"] == "SALVATION ARMY"


@pytest.mark.parametrize("text, contact", [
    ("SEND A WRITTEN REQUEST TO JORDAN SAMPLE", ""), ("IN WRITING SENT TO JORDAN SAMPLE", ""), ("Apply to Jordan Sample", ""),
    ("Submit proposals to Jordan Sample, Executive Director", ""), ("Letters go to Jordan Sample, Executive Director.", ""),
    ("REVIEWED BY JORDAN SAMPLE", "JORDAN SAMPLE, TRUSTEE"), ("JORDAN Q SAMPLE DECIDES", "JORDAN SAMPLE FIRST NATIONAL BANK"),
])
def test_a_person_to_send_to_is_never_kept(text, contact):
    assert export_web.return_text(text, contact) == ""


@pytest.mark.parametrize("text", [
    "SEND A WRITTEN REQUEST TO THE FOUNDATION", "Apply to qualified local organizations", "Proposals to be submitted by March",
    "Grants are limited to applications to support youth programs",
])
def test_ordinary_instructions_are_kept(text):
    assert export_web.return_text(text) == text


def test_the_return_contacts_name_and_a_cut_off_email_never_pass():
    assert export_web.return_text("LETTERS REVIEWED BY SAMPLE AND JORDAN", "SAMPLE, JORDAN") == ""
    assert export_web.return_text("APPLY TO JSAMPLE@GMAIL") == "APPLY TO"
    assert export_web.return_text("CONTACT ORGANIZATION.") == "CONTACT ORGANIZATION."


def test_a_seeded_noncommercial_record_reaches_no_file_the_paid_paths_read(tmp_path, monkeypatch):
    """The search links, the preview, the digest, reminders, CSV, .ics, reports, Consultant views and every count read
    the record files, so a record that is in none of them reaches none of those."""
    stubs: dict = {}
    monkeypatch.setattr(export_web, "STUBS", stubs)
    seeded = {**PROGRAM, "id": "tx-seeded", "title": "Seeded listing", "noncommercial_only": True,
              "url": "https://resources.hhs.texas.gov/rfa/seeded", "closes": "2027-01-15"}
    vecs = np.ones((2, 384), dtype=np.float16)
    export_web.write(tmp_path, "programs-TX", {"state": "TX", "records": [seeded, {**PROGRAM, "id": "xx-2"}]},
                     ["tx-seeded", "xx-2"], vecs)
    server_data.write_slim(tmp_path)
    for path in tmp_path.iterdir():
        raw = path.read_bytes()
        assert b"seeded" not in (gzip.decompress(raw) if path.suffix == ".gz" else raw).lower(), path.name
    assert len((tmp_path / "programs-TX.f16").read_bytes()) == 384 * 2
    assert [s["id"] for s in stubs["TX"]] == ["tx-seeded"] and server_data.PUBLIC.match("nc-TX.json")


def test_a_recipient_without_an_ein_in_the_irs_file_is_never_named():
    assert export_web.org_name("Salvation Army Inc", ORGS) == "Salvation Army Inc"
    assert export_web.org_name("The Salvation Army", ORGS) == "The Salvation Army"
    assert export_web.org_name("Salvation Army", set()) == ""


def test_suppressed_funders_and_rows_are_left_out(tmp_path, monkeypatch):
    path = tmp_path / "suppressed.json"
    path.write_text(json.dumps({"eins": ["999999999"], "rows": ["xx-1"]}), encoding="utf-8")
    eins, rows = export_web.suppressed(path)
    monkeypatch.setattr(export_web, "BMF_NAMES", ORGS)
    monkeypatch.setattr(export_web, "suppressed", lambda: (eins, rows))
    vecs = np.zeros((1, 384), dtype=np.float16)
    export_web.write(tmp_path, "foundations-FL", {"state": "FL", "records": [copy.deepcopy(FOUNDATION)]}, ["999999999"], vecs)
    export_web.write(tmp_path, "programs-FL", {"state": "FL", "records": [dict(PROGRAM)]}, ["xx-1"], vecs)
    f = json.loads(gzip.decompress((tmp_path / "foundations-FL.json.gz").read_bytes()))["records"][0]
    assert f["apply"] == {} and all(not g["to"] for g in f["sample_grants"])
    p = json.loads(gzip.decompress((tmp_path / "programs-FL.json.gz").read_bytes()))
    assert p["records"] == [] and p["vec_ids"] == [] and (tmp_path / "programs-FL.f16").read_bytes() == b""
    real = json.loads((ROOT / "data" / "suppressed.json").read_text(encoding="utf-8"))
    assert set(real) == {"about", "eins", "rows"}
    assert all(re.fullmatch(r"\d{9}", e) for e in real["eins"]) and all(" " not in k for k in real["rows"])


def test_a_hidden_funder_ships_no_peer_mark_so_the_page_builds_no_proof(tmp_path, monkeypatch):
    """web/src/prospectproof.ts builds proof sentences and peers only from grants marked "o" (web/test/m6.test.ts)."""
    monkeypatch.setattr(export_web, "BMF_NAMES", ORGS)
    monkeypatch.setattr(export_web, "suppressed", lambda: ({"999999999"}, set()))
    rec = copy.deepcopy(FOUNDATION)
    for g in rec["sample_grants"]:
        g["o"] = 1
    rec["sample_grants"] = rec["sample_grants"] * 6  # longer than the slim copy keeps in full
    export_web.write(tmp_path, "foundations-FL", {"state": "FL", "records": [rec]}, ["999999999"], np.zeros((1, 384), dtype=np.float16))
    server_data.write_slim(tmp_path)
    for name in ("foundations-FL.json.gz", "foundations-FL.slim.json.gz"):
        got = json.loads(gzip.decompress((tmp_path / name).read_bytes()))["records"][0]
        assert got["top_recipients"] == []
        assert all("o" not in g and not g.get("to") and not g.get("_to") for g in got["sample_grants"]), name


def test_a_removed_foundation_is_named_by_its_ein_in_rows(tmp_path, monkeypatch):
    monkeypatch.setattr(export_web, "suppressed", lambda: (set(), {"999999999"}))
    export_web.write(tmp_path, "foundations-FL", {"state": "FL", "records": [copy.deepcopy(FOUNDATION)]}, ["999999999"], np.zeros((1, 384), dtype=np.float16))
    got = json.loads(gzip.decompress((tmp_path / "foundations-FL.json.gz").read_bytes()))
    assert got["records"] == [] and got["vec_ids"] == []


def test_the_slim_copy_keeps_what_a_sample_card_reads_of_later_grants():
    grant = {"city": "TAMPA", "state": "FL", "purpose": "reading", "_city_title": "Tampa", "to": "A CENTER", "_to": "A Center",
             "amount": 500, "_purpose": "Reading"}
    rows = [dict(grant, o=1)] * server_data.SHOWN + [dict(grant, o=1), dict(grant), dict(grant, to="", _to="", p=1)]
    slim = server_data.slim_record({"ein": "1", "sample_grants": rows})
    named, other, person = slim["sample_grants"][server_data.SHOWN:]
    assert named == {"city": "TAMPA", "state": "FL", "purpose": "reading", "_city_title": "Tampa", "to": "A CENTER", "_to": "A Center", "amount": 500, "o": 1}
    assert set(other) == {"city", "state", "purpose", "_city_title"}  # not vouched for, so no name
    assert person["p"] == 1 and "to" not in person


def test_the_slim_file_is_marked_so_the_search_function_knows_it_kept_those_names(tmp_path):
    (tmp_path / "foundations-FL.json.gz").write_bytes(gzip.compress(json.dumps({"records": [{"ein": "1"}]}).encode()))
    (made,) = server_data.write_slim(tmp_path)
    assert json.loads(gzip.decompress(made.read_bytes()))["proof"] == 1


def test_the_streamlit_app_and_the_export_apply_suppressed_json_alike(monkeypatch):
    monkeypatch.setattr(export_web, "suppressed", lambda: ({"999999999"}, {"888888888", "xx-1"}))
    got = export_web.apply_suppressed([copy.deepcopy(FOUNDATION), dict(copy.deepcopy(FOUNDATION), ein="888888888"), dict(PROGRAM, id="xx-1")])
    assert [r["ein"] for r in got] == ["999999999"]
    assert got[0]["apply"] == {} and got[0]["top_recipients"] == [] and all(not g["to"] and "o" not in g for g in got[0]["sample_grants"])
    app = (ROOT / "app.py").read_text(encoding="utf-8")
    body = app[app.index("def load_foundations"):app.index("def load_florida")]
    assert "return apply_suppressed(records), stamp, vecs" in body


def test_the_snapshots_and_hand_kept_files_come_out_clean():
    """The data/ snapshot through the scrub, and every hand-kept program as it is committed."""
    found = []
    for path in sorted((ROOT / "data").rglob("*.json.gz")):
        payload = json.loads(gzip.decompress(path.read_bytes()))
        if not isinstance(payload, dict):
            continue
        records = payload.get("foundations") or payload.get("programs") or payload.get("opportunities") or []
        for r in records if isinstance(records, list) else []:
            if "foundations" in payload:
                export_web.tidy_foundation(r)
            found += leaks(export_web.scrub(r, ORGS), path.name)
            assert r.get("title", "x") and r.get("name", "x"), f"{path.name}: a title or name was emptied"
    for path in sorted((ROOT / "data").glob("local-??.json")):
        for e in json.loads(path.read_text(encoding="utf-8"))["programs"]:
            found += leaks(e, f"{path.name}:{e['slug']}")
    assert not sorted(set(found))[:20], len(found)


def test_a_hand_kept_contact_is_an_office_and_a_public_page():
    count = 0
    for st in local.states():
        for e in json.loads(local.file_for(st).read_text(encoding="utf-8"))["programs"]:
            if e.get("contact"):
                count += 1
                assert e["contact"] == f"{e['agency']}: {e.get('web') or e['url']}", e["slug"]
    assert count == 35


def test_the_fixture_the_typescript_builders_read_is_what_the_scrub_writes(shipped):
    """Rebuild with: set UPDATE_FIXTURES=1, then run this test."""
    import os

    made = {name: shipped[name]["records"] for name in ("foundations-FL", "programs-FL", "federal")}
    if os.environ.get("UPDATE_FIXTURES"):
        FIXTURE.write_text(json.dumps(made, indent=1) + "\n", encoding="utf-8", newline="\n")
    assert json.loads(FIXTURE.read_text(encoding="utf-8")) == made


def test_the_incident_note_holds_no_name_email_or_phone():
    text = (ROOT / "docs" / "incidents" / "2026-12-contact-exposure.md").read_text(encoding="utf-8")
    assert not [k for k in leaks(text, "note") if not k.endswith("mailing")]  # it names the fields, "c/o" and "PO box"
    assert not planted(text.replace("c/o", "").replace("PO box", "").replace("attn", ""))
