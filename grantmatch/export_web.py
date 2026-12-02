"""Write the data the static site reads: records as JSON and embeddings as raw float16 rows.

The site in web/ scores in the browser, so it needs the same records and vectors the Streamlit app
loads. Sources are the data-latest release assets, falling back to the snapshot in data/.

Run:
  python -m grantmatch.export_web web/public/data
"""
from __future__ import annotations

import gzip
import io
import json
import argparse
import re
import zlib
from collections import Counter
from datetime import date
from pathlib import Path

import numpy as np
import requests

from . import dedup, embed
from . import corporate
from . import funders, noncommercial, peerorgs
from .privacy import (EMAIL_IN_TEXT, HONORIFIC, MAILING, PHONE_IN_TEXT, REACH, STREET, _holds_contact, _place,
                      long_text, looks_like_person, org_name, return_text, scrub, scrub_grant, without_care_of)
from .coverage import bmf_rows
from . import local as local_programs
from .states import STATE_PROGRAMS, STATES, catalogs, held
from .skipped import load_decisions
from .display import (assistance_label, bracket_caps, format_address, present, shouting, tidy_name, tidy_text,
                      record_website_problem)

RELEASE = "https://github.com/RendellRich/grant-matcher/releases/download/data-latest/"
AGENT = "grant-matcher (github.com/RendellRich/grant-matcher)"
LOCAL = Path(__file__).resolve().parent.parent / "data"

# The examples on the page are scored before any model download, from vectors made here with the same
# model and text the browser would use (mission, a space, then the key words). The dropdown shows them grouped
# by "group", in this order; "chip" marks the few that also show as buttons before a profile is started. Only
# made-up, generic details: no real organization or person. docs/example-profiles-survey.md says how each was
# chosen and checked against the data. has_501c3, fiscal_sponsor, year_founded and budget_band are optional
# and fill the "who you are" answers; an example without them takes the page's usual answers.
EXAMPLES = {
    "literacy": {
        "label": "Youth reading program", "org_type": "education", "group": "Children, youth and schools", "chip": True,
        "mission": "We run a free after-school reading program that pairs elementary students who are behind in reading "
                   "with trained volunteer tutors, and we send home books and activities families can use together.",
        "keywords": "literacy, reading, tutoring, elementary, children, students, after school, volunteers, families, "
                    "low-income",
        "categories": ["ED", "HU", "ISS"], "state": "FL", "cities": "",
    },
    "mentoring": {
        "label": "Youth mentoring", "org_type": "youth", "group": "Children, youth and schools",
        "mission": "We match middle and high school students with trained adult mentors and run weekly leadership and "
                   "life skills workshops for teens in neighborhoods with few safe after-school options.",
        "keywords": "mentoring, mentors, youth development, at-risk youth, youth leadership, teen programs, life skills, "
                    "middle school, high school, after school",
        "categories": ["ISS", "ED", "CD"], "state": "FL", "cities": "",
    },
    "stem": {
        "label": "STEM and robotics clubs", "org_type": "education", "group": "Children, youth and schools",
        "mission": "We run after-school and summer robotics, coding and science clubs for middle school students, with "
                   "free kits and volunteer engineers as coaches.",
        "keywords": "STEM, robotics, coding, science education, math, engineering, middle school, after school, summer "
                    "camp, students",
        "categories": ["ST", "ED"], "state": "FL", "cities": "",
    },
    "girls": {
        "label": "Girls and young women", "org_type": "youth", "group": "Children, youth and schools",
        "mission": "We run leadership, mentoring and career programs for girls and young women, with a focus on "
                   "confidence, health and finishing school.",
        "keywords": "girls, young women, women, leadership, mentoring, empowerment, career readiness, confidence, high "
                    "school, scholarships",
        "categories": ["ISS", "ED", "ELT"], "state": "FL", "cities": "",
    },
    "clinic": {
        "label": "Free community health clinic", "org_type": "health", "group": "Health and wellbeing",
        "mission": "We run a volunteer-staffed clinic that gives free checkups, prescriptions, dental screenings and "
                   "chronic disease care to adults without health insurance.",
        "keywords": "health care, free clinic, uninsured, primary care, dental, medical, prescriptions, wellness, chronic "
                    "disease, low-income",
        "categories": ["HL", "ISS"], "state": "FL", "cities": "",
    },
    "mental": {
        "label": "Mental health counseling", "org_type": "health", "group": "Health and wellbeing",
        "mission": "We provide low-cost counseling, peer support groups and a youth crisis text line for people coping "
                   "with anxiety, depression and trauma.",
        "keywords": "mental health, counseling, behavioral health, trauma, peer support, suicide prevention, crisis, "
                    "youth, coping skills, resilience",
        "categories": ["HL", "ISS"], "state": "FL", "cities": "",
    },
    "recovery": {
        "label": "Addiction recovery support", "org_type": "health", "group": "Health and wellbeing",
        "mission": "We run peer-led recovery meetings, help people find treatment and sober housing, and teach families "
                   "how to support a loved one recovering from substance use.",
        "keywords": "substance use, addiction, recovery, opioid, peer support, harm reduction, sobriety, treatment, "
                    "families",
        "categories": ["HL", "ISS"], "state": "FL", "cities": "",
    },
    "disability": {
        "label": "Disability and special needs", "org_type": "human_services", "group": "Health and wellbeing",
        "mission": "We help children and adults with disabilities and special needs through therapy, life skills "
                   "classes, supported employment and assistive technology.",
        "keywords": "people with disabilities, special needs, developmental disabilities, intellectual disabilities, "
                    "autism, independent living, assistive technology, accessibility, supported employment, therapy",
        "categories": ["HL", "ISS", "ELT"], "state": "FL", "cities": "",
    },
    "food": {
        "label": "Community food pantry", "org_type": "human_services", "group": "Basic needs and housing", "chip": True,
        "mission": "We run a volunteer food pantry and weekend meal program for families facing food insecurity in our "
                   "county.",
        "keywords": "food insecurity, food bank, pantry, nutrition, hunger, meals, families, low-income, community",
        "categories": ["FN", "ISS", "CD"], "state": "FL", "cities": "",
    },
    "housing": {
        "label": "Homeless shelter and housing", "org_type": "housing_community", "group": "Basic needs and housing",
        "mission": "We run an emergency shelter, a rapid rehousing program and case management for families and single "
                   "adults experiencing homelessness.",
        "keywords": "homeless, shelter, affordable housing, rapid rehousing, case management, housing, eviction "
                    "prevention, families",
        "categories": ["HO", "ISS", "CD"], "state": "FL", "cities": "",
    },
    "seniors": {
        "label": "Senior services", "org_type": "seniors", "group": "Basic needs and housing",
        "mission": "We deliver meals, give rides to medical appointments and run social activities that help older "
                   "adults stay independent in their own homes.",
        "keywords": "seniors, older adults, aging, elderly, aging in place, meals, transportation, caregivers, isolation, "
                    "independent living",
        "categories": ["ISS", "HL", "FN"], "state": "FL", "cities": "",
    },
    "veterans": {
        "label": "Veteran support", "org_type": "veterans", "group": "Basic needs and housing",
        "mission": "We help veterans and military families with job placement, housing help, peer support groups and "
                   "benefits claims.",
        "keywords": "veterans, military families, PTSD, transitioning service members, peer support, employment, housing, "
                    "benefits",
        "categories": ["ISS", "ELT", "HO"], "state": "FL", "cities": "",
    },
    "disaster": {
        "label": "Disaster relief and recovery", "org_type": "disaster", "group": "Basic needs and housing",
        "mission": "We help neighbors prepare for hurricanes and rebuild afterward, with emergency supplies, volunteer "
                   "repair crews and a long-term recovery fund.",
        "keywords": "disaster relief, disaster recovery, emergency preparedness, hurricane, resilience, emergency "
                    "response, volunteers, rebuilding",
        "categories": ["DPR", "CD", "HO"], "state": "FL", "cities": "",
    },
    "immigrants": {
        "label": "Immigrants and refugees", "org_type": "human_services", "group": "Basic needs and housing",
        "mission": "We help refugee and immigrant families settle in our community with English classes, job help, "
                   "school enrollment and community events.",
        "keywords": "immigrants, refugees, resettlement, newcomers, English language learners, families, job placement, "
                    "interpretation, community, low-income",
        "categories": ["ISS", "ED", "ELT"], "state": "FL", "cities": "",
    },
    "dv": {
        "label": "Domestic violence survivors", "org_type": "justice", "group": "Safety and justice",
        "mission": "We run a confidential shelter, a 24-hour hotline and counseling for survivors of domestic violence "
                   "and their children.",
        "keywords": "domestic violence, survivors, victim services, sexual assault, human trafficking, shelter, hotline, "
                    "counseling, children, women",
        "categories": ["ISS", "LJL", "HL"], "state": "FL", "cities": "",
    },
    "legal": {
        "label": "Legal aid and reentry", "org_type": "justice", "group": "Safety and justice",
        "mission": "We give free legal help to low-income people with eviction, benefits and family law problems and run "
                   "a reentry program for people coming home from jail or prison.",
        "keywords": "legal aid, legal services, reentry, criminal justice, eviction, low-income, formerly incarcerated, "
                    "housing",
        "categories": ["LJL", "ISS", "ELT"], "state": "FL", "cities": "",
    },
    "safety": {
        "label": "Neighborhood safety", "org_type": "justice", "group": "Safety and justice",
        "mission": "We work with residents, police and schools to prevent youth violence, with street outreach, conflict "
                   "mediation and safe after-school places.",
        "keywords": "violence prevention, community safety, crime prevention, juvenile justice, youth, outreach, conflict "
                    "resolution, public safety, neighborhood",
        "categories": ["LJL", "CD", "ISS"], "state": "FL", "cities": "",
    },
    "workforce": {
        "label": "Job training", "org_type": "human_services", "group": "Community and economy",
        "mission": "We help low-income adults and young people find work through job training, resume help, interview "
                   "practice and a job placement program that works with local employers.",
        "keywords": "workforce, job training, employment, career readiness, job placement, young adults, adults, "
                    "low-income, families, volunteers",
        "categories": ["ELT", "ISS", "ED"], "state": "FL", "cities": "",
    },
    "rural": {
        "label": "Rural community development", "org_type": "housing_community", "group": "Community and economy",
        "mission": "We help small rural towns with broadband access, volunteer-run health outreach, youth programs and "
                   "main street projects.",
        "keywords": "rural, rural communities, small towns, broadband, economic development, community development, "
                    "agriculture, health outreach, youth",
        "categories": ["RD", "CD", "AG"], "state": "FL", "cities": "",
    },
    "tribal": {
        "label": "Native American community", "org_type": "human_services", "group": "Community and economy",
        "mission": "We support Native American children and families with language and culture classes, elder services "
                   "and a food and wellness program run by tribal members.",
        "keywords": "Native American, American Indian, tribal, indigenous, culture, language, elders, families, youth, "
                    "wellness",
        "categories": ["ISS", "HU", "ED"], "state": "FL", "cities": "",
    },
    "civic": {
        "label": "Civic engagement", "org_type": "civic", "group": "Community and economy",
        "mission": "We train residents to lead neighborhood projects, hold voter education events and run a volunteer "
                   "program that connects people with local needs.",
        "keywords": "civic engagement, voter education, leadership development, volunteerism, community organizing, "
                    "neighborhood, residents, training",
        "categories": ["CD", "HU"], "state": "FL", "cities": "",
    },
    "tech": {
        "label": "Digital skills and access", "org_type": "civic", "group": "Community and economy",
        "mission": "We run a free computer lab and digital skills classes, lend laptops and hotspots, and help families "
                   "and older adults get online.",
        "keywords": "digital literacy, technology, computer classes, computers, broadband, internet access, digital "
                    "divide, technology training, adults, families",
        "categories": ["IS", "ED", "ST"], "state": "FL", "cities": "",
    },
    "arts": {
        "label": "Youth arts program", "org_type": "arts", "group": "Arts, culture and recreation", "chip": True,
        "mission": "We offer free after-school music and visual arts classes for middle and high school students in "
                   "under-served neighborhoods.",
        "keywords": "arts, music, art education, youth, students, after school, creative, under-served",
        "categories": ["AR", "ED", "HU"], "state": "FL", "cities": "",
    },
    "library": {
        "label": "Library programs", "org_type": "arts", "group": "Arts, culture and recreation",
        "mission": "We support our public library with story times, a summer reading program, free computer classes and "
                   "a books-for-kids program.",
        "keywords": "library, literacy, summer reading, story time, computer classes, books, children, digital skills, "
                    "lifelong learning",
        "categories": ["HU", "ED", "IS"], "state": "FL", "cities": "",
    },
    "historic": {
        "label": "Historic preservation", "org_type": "arts", "group": "Arts, culture and recreation",
        "mission": "We restore a historic downtown theater, run a small local history museum and train volunteers to "
                   "lead tours and teach residents about local heritage.",
        "keywords": "historic preservation, history, heritage, museum, restoration, historic buildings, cultural "
                    "heritage, tourism, exhibits, volunteers",
        "categories": ["HU", "AR", "RT"], "state": "FL", "cities": "",
    },
    "sports": {
        "label": "Youth sports and recreation", "org_type": "sports", "group": "Arts, culture and recreation",
        "mission": "We offer low-cost youth soccer, swim lessons and open gym nights so children in our town have safe "
                   "ways to be active.",
        "keywords": "youth sports, recreation, athletics, physical activity, fitness, swimming, coaching, parks, children",
        "categories": ["RT", "HL", "ISS"], "state": "FL", "cities": "",
    },
    "environment": {
        "label": "Land and water conservation", "org_type": "environment", "group": "Environment and animals",
        "mission": "We restore wetlands and shorelines, run community clean-ups and teach students about clean water and "
                   "wildlife habitat.",
        "keywords": "conservation, environment, habitat restoration, clean water, watershed, wildlife, climate, "
                    "recycling, environmental education",
        "categories": ["ENV", "NR"], "state": "FL", "cities": "",
    },
    "animals": {
        "label": "Animal shelter and rescue", "org_type": "animals", "group": "Environment and animals",
        "mission": "We rescue and rehome stray cats and dogs, run low-cost spay and neuter clinics and teach children "
                   "how to care for pets.",
        "keywords": "animal welfare, animal rescue, animal shelter, spay, neuter, pet adoption, veterinary, humane, "
                    "volunteers",
        "categories": ["ENV", "NR", "AG"], "state": "FL", "cities": "",
    },
    "pta": {
        "label": "School parent-teacher group", "org_type": "education", "group": "Who you are",
        "mission": "Our parent-teacher association raises money for classroom supplies, field trips, teacher mini-grants "
                   "and family nights at our public elementary school.",
        "keywords": "school, PTA, parent-teacher, classroom supplies, field trips, teachers, elementary, family "
                    "engagement, enrichment, students",
        "categories": ["ED"], "state": "FL", "cities": "",
    },
    "church": {
        "label": "Church community outreach", "org_type": "faith", "group": "Who you are",
        "mission": "Our church runs a food pantry, a weekly after-school tutoring program and a ministry that helps "
                   "families with rent and utility bills, open to everyone in our community.",
        "keywords": "church, ministry, faith-based, food pantry, tutoring, families, rent assistance, utilities, "
                    "volunteers, low-income",
        "categories": ["ISS", "FN", "CD"], "state": "FL", "cities": "",
    },
    "newnp": {
        "label": "Brand-new nonprofit", "org_type": "human_services", "group": "Who you are",
        "mission": "We are a new community group that gives families in our neighborhood food, school supplies and "
                   "referrals to local services. Our application for 501(c)(3) status is with the IRS.",
        "keywords": "families, low-income, food, school supplies, children, community, volunteers, case management, "
                    "referrals, start-up",
        "categories": ["ISS", "FN", "CD"], "state": "FL", "cities": "",
        "has_501c3": "Pending", "year_founded": "2026", "budget_band": "Under $10k",
    },
    "sponsored": {
        "label": "Fiscal sponsor project", "org_type": "arts", "group": "Who you are",
        "mission": "We run a grassroots community arts project with free music and art classes and a youth mural "
                   "program. A fiscal sponsor holds our funds because we do not have our own 501(c)(3) status.",
        "keywords": "arts, music, art education, murals, youth, students, after school, grassroots, fiscal sponsor, "
                    "neighborhood",
        "categories": ["AR", "ED", "HU"], "state": "FL", "cities": "",
        "has_501c3": "No", "fiscal_sponsor": True, "year_founded": "2024", "budget_band": "Under $10k",
    },
}


LOCAL_ONLY = False
STUBS: dict[str, list[dict]] = {}  # non-commercial sources' facts-only listings, by state


def fetch(name: str, local: str | None = None) -> bytes | None:
    if LOCAL_ONLY:
        path = LOCAL / (local or name)
        return path.read_bytes() if path.exists() else None
    try:
        r = requests.get(RELEASE + name, timeout=60, headers={"User-Agent": AGENT})
        if r.ok:
            return r.content
    except requests.RequestException:
        pass
    path = LOCAL / (local or name)
    return path.read_bytes() if path.exists() else None


def foundation_states() -> list[str]:
    """The states with foundation files: the release's list when there is one, else the snapshot in data/."""
    local = {p.name.split(".")[0] for d in ("foundations", "community") for p in (LOCAL / d).glob("*.json.gz")}
    raw = None if LOCAL_ONLY else fetch("states.json")
    try:
        listed = set(json.loads(raw)) if raw else set()
    except ValueError:
        listed = set()
    return sorted(listed | local)


def website_sites() -> dict:
    """The weekly funder website check's file (grantmatch/cycles.py): {"checked_at", "sites": {EIN or entry id: result}}.
    Empty when there is none. Read once a run: main() keeps it in SITES."""
    if SITES:
        return SITES[0]
    raw = None if LOCAL_ONLY else fetch("cycles.json.gz")
    try:
        payload = json.loads(gzip.decompress(raw)) if raw else {}
    except (OSError, ValueError):
        payload = {}
    return payload if isinstance(payload, dict) else {}


SITES: list[dict] = []  # one read of the file for the whole run, set by main()


def website_cycles() -> dict[str, dict]:
    """What each foundation's website said at the last weekly check (grantmatch.cycles), by EIN, with the
    check's date as "at". Display only: scores never read it. Sites that said nothing or couldn't be
    reached are left out."""
    payload = website_sites()
    at = str(payload.get("checked_at", ""))[:10]
    return {ein: {**{k: v for k, v in r.items() if k != "h"}, "at": at} for ein, r in (payload.get("sites") or {}).items()
            if isinstance(r, dict) and r.get("s") in ("open", "deadline", "closed", "apply")}


def website_failures() -> dict[str, int]:
    """The funder websites that didn't answer at the last weekly check, with the HTTP status (0: nothing answered): a page
    that is gone (404, 410), a server error or no answer. 401, 403, 429 and the like are a site turning the check away, not
    a broken link, so they are left out, as the freshness check counts them (docs/freshness.md)."""
    return {ein: r["h"] for ein, r in (website_sites().get("sites") or {}).items()
            if isinstance(r, dict) and isinstance(r.get("h"), int) and (r["h"] in (404, 410) or r["h"] == 0 or r["h"] >= 500)}


def website_http() -> dict:
    """How the funder websites answered at the last weekly check, as counts by class ("2xx", "4xx", "5xx"; "none": nothing
    answered), with the check's date. For meta.json and changes.json; empty when the file has no statuses yet."""
    payload = website_sites()
    seen = Counter()
    for r in (payload.get("sites") or {}).values():
        if isinstance(r, dict) and isinstance(r.get("h"), int):
            seen["none" if r["h"] == 0 else f"{r['h'] // 100}xx"] += 1
    return {"checked_at": str(payload.get("checked_at", ""))[:10], **dict(sorted(seen.items()))} if seen else {}


def link_checks() -> dict[str, dict]:
    """The weekly freshness check's results for the links it checked (grantmatch/freshness.py), from the page
    watch's published state file. Empty until a check has been published."""
    raw = fetch("watch-state.json.gz")
    if not raw:
        return {}
    try:
        links = (json.loads(gzip.decompress(raw)).get("_freshness") or {}).get("links")
    except (OSError, ValueError, EOFError, AttributeError, zlib.error):
        return {}
    return links if isinstance(links, dict) else {}


def stamp(records: list[dict], read_at: str, links: dict[str, dict] | None = None) -> list[dict]:
    """Display only, scores never read it: "_checked" is when the record's source was read (a hand-kept entry's
    own checked date, else the data file's fetched_at), and "_link"/"_link_at" are its link's last check, when
    the freshness check could tell whether it opens."""
    for r in records:
        at = r.get("checked") or read_at
        if at:
            r["_checked"] = at
        got = (links or {}).get(r.get("url") or "")
        if isinstance(got, dict) and got.get("s") in ("ok", "dead"):
            r["_link"], r["_link_at"] = got["s"], got.get("d", "")
    return records


def stamp_company_links(records: list[dict], links: dict[str, dict]) -> None:
    """Marks a company program whose page didn't open at the last check (data/corporate.json)."""
    for r in records:
        program = (r.get("_corp") or {}).get("program")
        if program and (links.get(program.get("url") or "") or {}).get("s") == "dead":
            program["link"] = "dead"


def national_programs(corp: dict[str, dict], cycles: dict[str, dict]) -> dict[str, tuple[dict, np.ndarray]]:
    """The record and vector of each company foundation with a national program (grantmatch/corporate.py),
    read from its home state's files, so it can be shown in every state the program serves."""
    out: dict[str, tuple[dict, np.ndarray]] = {}
    for home in sorted({e["home"] for e in corp.values() if e.get("serves")}):
        for prefix in ("foundations", "community"):
            raw = fetch(f"{prefix}-{home}.json.gz", f"{prefix}/{home}.json.gz")
            if not raw:
                continue
            wanted = {ein for ein, e in corp.items() if e.get("serves") and e["home"] == home}
            payload = json.loads(gzip.decompress(raw))
            found = [r for r in payload["foundations"] if str(r.get("ein")) in wanted]
            if not found:
                continue
            stamp(found, payload.get("fetched_at", ""))
            ids, vecs = vectors(fetch(f"{prefix}-{home}.npz", f"{prefix}/{home}.npz"))
            row = {e: i for i, e in enumerate(ids)}
            for rec in found:
                ein = str(rec["ein"])
                if ein not in row:
                    continue
                rec.setdefault("kind", "Private foundation" if prefix == "foundations" else rec.get("kind"))
                tidy_foundation(rec)
                if cycles.get(ein):
                    rec["_cycle"] = cycles[ein]
                rec["_corp"] = corporate.overlay(corp[ein])
                out[ein] = (rec, vecs[row[ein]])
    return out


def vectors(raw: bytes | None) -> tuple[list[str], np.ndarray]:
    if not raw:
        return [], np.zeros((0, 384), dtype=np.float16)
    data = np.load(io.BytesIO(raw), allow_pickle=False)
    return [str(i) for i in data["ids"].tolist()], data["vecs"].astype(np.float16)


def tidy_foundation(rec: dict) -> dict:
    """Display copies of the raw IRS text, made by grantmatch.display so the site and the app agree.
    Fields starting with _ are for display only; scoring reads the raw fields."""
    apply = rec.get("apply") if isinstance(rec.get("apply"), dict) else {}
    rec["_name"] = tidy_name(rec.get("name"))
    rec["_city"] = tidy_name(rec.get("city"), "city")
    rec["_city_title"] = str(rec.get("city")).title()  # the scorer's own wording ("Based in Tampa")
    rec["_mission"] = tidy_text(rec.get("mission"))
    rec["_apply"] = {
        "contact": tidy_name(apply.get("contact")), "phone": present(apply.get("phone") or rec.get("phone")),
        "email": present(apply.get("email")).lower(), "address": format_address(apply.get("address"), rec.get("city", "")),
        "materials": tidy_text(apply.get("materials")), "deadlines": tidy_text(apply.get("deadlines")),
        "restrictions": tidy_text(apply.get("restrictions")),
        **{k: apply[k] for k in ("listed", "dropped") if apply.get(k)},  # set already when the source file was scrubbed
    }
    for g in rec.get("sample_grants") or []:
        if isinstance(g, dict):
            g["_to"], g["_city"] = tidy_name(g.get("to")), tidy_name(g.get("city"), "city")
            g["_city_title"] = str(g.get("city", "")).title()
            g["_purpose"] = tidy_text(g.get("purpose"))
    if record_website_problem(rec):  # not published at all: it may be a person's email address
        rec["website"] = ""
    site = present(rec.get("website"))
    rec["_site"] = (site.lower() if shouting(site) else site) if site and " " not in site.strip() and "." in site else ""
    return rec


BROKEN_APOSTROPHE = re.compile(r"(?<=\w)[\ufffd\u00bf](?=s\b)")


def fix_title(text: str) -> str:
    """Display only: some source titles carry U+FFFD or an inverted question mark where an apostrophe was."""
    return BROKEN_APOSTROPHE.sub("\u2019", text or "")


def tidy_program(rec: dict) -> dict:
    rec["_title"] = fix_title(bracket_caps(rec.get("title")))
    rec["_assist"] = assistance_label(rec.get("assistance"))
    return rec


def apply_reviews(records: list[dict], source: str, decisions: dict) -> int:
    """Review decisions in data/skip-review.csv for state programs. `show` puts back a program the filter hid
    as not open to nonprofits, with the reviewer's note at the front of who can apply; `hide` takes off one
    the state lists as open to nonprofits that they can't really use; `confirmed` replaces a guess on a shown
    program ("read the notice") with what a reviewer found in the notice. Returns how many changed."""
    changed = 0
    for r in records:
        d = decisions.get((source, r.get("id", "")))
        decision = (d or {}).get("decision", "").strip().lower()
        if decision == "show" and r.get("nonprofit_eligible") is False:
            r["nonprofit_eligible"] = True
            note = (d.get("note") or "").strip()
            r["applicant_types"] = f"Shown after review: {note} " + (r.get("applicant_types") or "")
            changed += 1
        elif decision == "hide" and r.get("nonprofit_eligible") is not False:
            r["nonprofit_eligible"] = False
            changed += 1
        elif decision == "confirmed" and r.get("nonprofit_eligible") is not False and (d.get("note") or "").strip():
            r["applicant_types"] = f"Checked against the notice: {d['note'].strip()}"
            changed += 1
    return changed


def program_vectors(records: list[dict], raw: bytes | None) -> tuple[list[str], np.ndarray]:
    """Vectors for every record, in record order. The published vectors are used where they exist; a record
    without one (the vectors file is missing, or older than the records) is embedded here."""
    from .rank_more import florida_doc
    have: dict[str, np.ndarray] = {}
    if raw:
        ids, vecs = vectors(raw)
        have = dict(zip(ids, vecs))
    missing = [r for r in records if r["id"] not in have]
    if missing:
        new = embed.embed_texts([florida_doc(r)[:2000] for r in missing]).astype(np.float16)
        have.update(zip((r["id"] for r in missing), new))
    ids = [r["id"] for r in records]
    stacked = np.stack([have[i] for i in ids]).astype(np.float16) if ids else np.zeros((0, 384), dtype=np.float16)
    return ids, stacked


def suppressed(path: Path | None = None) -> tuple[set[str], set[str]]:
    """data/suppressed.json: EINs whose peer names and how-to-apply text aren't shipped, and record ids not shipped at
    all. It holds no names."""
    path = path or LOCAL / "suppressed.json"
    got = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {str(e) for e in got.get("eins", [])}, {str(k) for k in got.get("rows", [])}


def suppress_funder(rec: dict) -> None:
    rec["apply"], rec["_apply"], rec["top_recipients"] = {}, {}, []
    for g in rec.get("sample_grants") or []:
        if isinstance(g, dict):
            g.pop("o", None)
            for k in ("to", "_to"):
                if k in g:
                    g[k] = ""


# Filled by main() from the IRS master file; empty means no recipient name is shipped.
BMF_NAMES: set[str] = set()
FILE_VERSION = 2  # 2: personal data is taken out before the files are written


def prepare(name: str, payload: dict, ids: list[str], vecs: np.ndarray) -> tuple[dict, list[str], np.ndarray]:
    """One file's records as they may be shipped: personal data taken out, non-commercial listings split off."""
    # Every record file goes through here, so none is shipped without the scrub or the non-commercial split.
    eins, rows = suppressed()
    records = [r for r in payload.get("records", []) if str(r.get("id", "")) not in rows]
    for r in records:
        if str(r.get("ein", "")) in eins:
            suppress_funder(r)
        scrub(r, BMF_NAMES)
    state = payload.get("state") or ("FL" if name == "florida" else "")
    records, stubs = noncommercial.split(records, state)
    if stubs:
        STUBS.setdefault(state, []).extend(stubs)
    gone = {str(s["id"]) for s in stubs} | rows
    if gone and len(ids):
        keep = [i for i, v in enumerate(ids) if v not in gone]
        ids, vecs = [ids[i] for i in keep], vecs[keep]
    for r in records:
        r["_old_after"] = old_after(name, r)
    return {**payload, "records": records, "v": FILE_VERSION}, ids, vecs


def old_after(name: str, rec: dict) -> int:
    """Days after which the record's source counts as old, the limits docs/freshness.md lists (freshness.MAX_DAYS): a hand-kept
    entry 90, a funder 45 (monthly IRS files), Grants.gov 3, and a state's list by how often its refresh runs (a state with
    no refresh job, 14). Display and the email guard read it; no score does."""
    from .freshness import MAX_DAYS
    if str(rec.get("id", "")).startswith("local-"):
        return MAX_DAYS["by hand"]
    if "ein" in rec:
        return MAX_DAYS["monthly"]
    if name == "federal":
        return MAX_DAYS["twice a day"]
    state = "FL" if name == "florida" else name.removeprefix("programs-")
    return MAX_DAYS[(STATES.get(state, {}).get("refresh")) or "no job yet"]


def emit(out: Path, name: str, payload: dict, ids: list[str], vecs: np.ndarray) -> None:
    payload = {**payload, "vec_ids": ids, "dim": int(vecs.shape[1]) if len(ids) else 384}
    # Stored gzipped: with every state's foundations the plain JSON would pass GitHub Pages' 1 GB limit.
    # The browser unpacks it (data.ts); mtime=0 keeps the bytes the same when the data hasn't changed.
    text = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    (out / f"{name}.json.gz").write_bytes(gzip.compress(text, compresslevel=9, mtime=0))
    (out / f"{name}.f16").write_bytes(np.ascontiguousarray(vecs, dtype="<f2").tobytes())
    FILES[f"{name}.json.gz"] = len(payload.get("records", []))
    print(f"{name}: {len(payload.get('records', []))} records, {len(ids)} vectors")


def write(out: Path, name: str, payload: dict, ids: list[str], vecs: np.ndarray) -> None:
    payload, ids, vecs = prepare(name, payload, ids, vecs)
    for r in payload["records"]:
        r.setdefault("cluster", dedup.fallback(r))  # every record carries its cluster key, even through a direct write
    emit(out, name, payload, ids, vecs)


# The files that share a profile's results beside the funders (Grants.gov and the programs files) wait here until every
# one has been read, so the one dedup pass (grantmatch/dedup.py) sees them together. Foundations are merged by EIN as each
# state's file is built, and nothing about a funder depends on another file.
QUEUE: list[dict] = []
DEDUPED: dict[str, Counter] = {"rule": Counter(), "file": Counter()}
REMOVED: list[str] = []


def queue(name: str, kind: str, payload: dict, ids: list[str], vecs: np.ndarray, label: str = "", fix=None) -> None:
    payload, ids, vecs = prepare(name, payload, ids, vecs)
    QUEUE.append({"name": name, "kind": kind, "payload": payload, "ids": ids, "vecs": vecs, "label": label, "fix": fix})


def drop(name: str, merged: list[tuple[str, dict, dict]], prefix: str) -> set[str]:
    """Counts the merges for the log and returns the removed records' ids."""
    for rule, removed, _ in merged:
        DEDUPED["rule"][rule] += 1
        DEDUPED["file"][name] += 1
        REMOVED.append(f"{prefix}:" + (removed["cluster"].removeprefix("ein:") if prefix == "fdn" else str(removed["id"])))
    return {str(r["id"]) for _, r, _ in merged if "id" in r}


def flush(out: Path) -> None:
    """The one dedup pass over the queued files, then every file written. A fix runs on the records that are left, so
    the counts in meta.json are those of what ships."""
    for q in QUEUE:
        payload, ids, vecs = q["payload"], q["ids"], q["vecs"]
        records = payload["records"]
        prefix = "fed" if q["kind"] == "federal" else "fl" if q["name"] == "florida" else "st"  # changes.json's keys
        merged = dedup.federal(records) if prefix == "fed" else dedup.programs(records, q["label"], prefix)
        gone = drop(q["name"], merged, prefix)
        if gone:
            payload["records"] = records = [r for r in records if str(r["id"]) not in gone]
            keep = [i for i, v in enumerate(ids) if v not in gone]
            ids, vecs = [ids[i] for i in keep], vecs[keep]
        if q["fix"]:
            q["fix"](records)
        emit(out, q["name"], payload, ids, vecs)
    QUEUE.clear()


FOUNDATION_STATES: dict[str, set[str]] = {}  # EIN -> the states of the foundations-<ST> files it ships in
FILES: dict[str, int] = {}  # each data file written -> its record count, for meta.json "files"


def write_foundation_states(out: Path) -> int:
    """foundation-states.json: EIN to the files it ships in, {"591234567": ["FL", "GA"]}: the state codes of the
    foundations-<ST>.json.gz files that hold a record for it, sorted. It is the file's state, not the funder's own: a Georgia
    foundation that gives in Florida is in Florida's file. Only a nine-digit EIN and two-letter codes are kept, so no name,
    contact or address can be in it (the email guard, M2, looks a funder up by EIN)."""
    pairs = {e: sorted(s) for e, s in sorted(FOUNDATION_STATES.items())
             if re.fullmatch(r"\d{9}", e) and s and all(re.fullmatch(r"[A-Z]{2}", x) for x in s)}
    (out / "foundation-states.json").write_text(json.dumps(pairs, separators=(",", ":")), encoding="utf-8")
    return len(pairs)


def dedup_summary() -> dict:
    """What the pass removed, for meta.json and changes.json: counts and record keys only."""
    return {"removed": sum(DEDUPED["rule"].values()), "by_rule": dict(sorted(DEDUPED["rule"].items())),
            "by_file": dict(sorted(DEDUPED["file"].items())), "keys": sorted(REMOVED)[:KEYS_LOGGED]}


KEYS_LOGGED = 200


def still_open(records: list[dict], today: date) -> tuple[list[dict], int]:
    """An adapter's open calls without those whose closing date is before today, and how many were left out.
    Only for the open-call states: Florida's catalog lists programs, not calls, and the hand-kept lists
    (grantmatch/local.py) keep a past window on purpose, scored as "Between rounds" until the next one opens."""
    day = today.isoformat()
    kept = [r for r in records if not (isinstance(r.get("closes"), str) and r["closes"] and r["closes"] < day)]
    return kept, len(records) - len(kept)


def hand_kept(state: str) -> list[dict]:
    """A state's programs entered by hand (data/local-<ST>.json), ready for the site."""
    extra = local_programs.load(state=state)
    if extra:
        sites = website_cycles()
        for r in extra:
            tidy_program(r)
            if sites.get(r["id"]):
                r["_cycle"] = sites[r["id"]]
    return extra


def has_local(records: list[dict]) -> bool:
    """Whether any of the programs is a county, city or other local one, not a state call kept by hand."""
    return any(r.get("level") not in (None, "State") for r in records)


def is_mixed(records: list[dict]) -> bool:
    """Whether a hand-kept list holds more than county and city programs (statewide calls, community foundations,
    regional funders), so the site mustn't call it a county and city list."""
    return has_local(records) and any(r.get("level") not in ("County", "City", "Children's services council")
                                      for r in records)


def local_only_states() -> list[str]:
    """States with a hand-kept list and no state catalog of their own: no adapter, and not Florida."""
    return [s for s in local_programs.states() if s != "FL" and s not in STATE_PROGRAMS]


def state_label(state: str) -> str:
    from .match import STATE_NAMES
    return f"{STATE_NAMES.get(state, state)} programs"


def count_fix(entry: dict, key: str = "count"):
    """Sets a meta.json count from the records that are left after the dedup pass."""
    def fix(records: list[dict]) -> None:
        entry[key] = counted(records)
    return fix


def write_local_only(out: Path, meta: dict, links: dict[str, dict] | None = None) -> None:
    """A programs file for each state with hand-kept programs but no state catalog, marked local_only so the
    site says that is all it holds; "local" tells county and city programs from state ones."""
    for state in local_only_states():
        records = hand_kept(state)
        if not records:
            continue
        newest = f"{max(r['checked'] for r in records)}T12:00+00:00"  # noon, so no US time zone shows the day before
        stamp(records, "", links)
        ids, vecs = program_vectors(records, None)
        meta.setdefault("programs", {})[state] = {"file": f"programs-{state}", "updated": newest, "local_only": True, "count": counted(records),
                                                  "local": has_local(records), "mixed": is_mixed(records),
                                                  "source": ("programs" if is_mixed(records) else
                                                             f"{'county and city' if has_local(records) else 'state'} programs")
                                                            + " entered by hand"}
        queue(f"programs-{state}", "programs", {"fetched_at": newest, "state": state, "records": records}, ids, vecs,
              state_label(state), count_fix(meta["programs"][state]))


FUNDER_FIELDS = ("id", "name", "level", "kind", "counties", "area", "programs", "home_consortium", "website")


def write_funders(out: Path, meta: dict, path: Path | None = None) -> None:
    """The local funder directory (grantmatch/funders.py), one small public file per state, only the fields the page
    shows. It is not grant data: no vectors, no scores, and no scorer or ranking reads it."""
    data = funders.load(path or LOCAL / "funders.json.gz")
    if not data:
        return
    states: dict[str, list[dict]] = {}
    for f in data["funders"]:
        states.setdefault(f["state"], []).append({k: f[k] for k in FUNDER_FIELDS if k in f})
    for state, rows in states.items():
        (out / f"funders-{state}.json").write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False),
                                                   encoding="utf-8")
        FILES[f"funders-{state}.json"] = len(rows)
    hud, census = data["sources"]
    meta["funders"] = {"states": sorted(states), "fiscal_year": data["fiscal_year"], "census_year": data["census_year"],
                       "hud_page": hud["page"], "hud_as_of": hud["as_of"],
                       "census_page": census["page"], "census_as_of": census["as_of"]}
    size = sum((out / f"funders-{s}.json").stat().st_size for s in states)
    print(f"funders: {len(data['funders'])} in {len(states)} states, {size / 1e3:.0f} kB")


def counted(records: list[dict]) -> int:
    """How many programs the top line counts: open to nonprofits, not set aside by the Legislature for a named
    organization, and saying who may apply. A list that never says who may apply (NJ, DC, parts of NC) is not counted as
    "open to nonprofits". The same rule is web/src/coveragegen.ts programPool; tests/fixtures/program-pool.json pins both."""
    from .rank_more import ELIGIBILITY_UNSTATED
    return sum(1 for r in records if r.get("nonprofit_eligible") and not r.get("earmark")
               and not ELIGIBILITY_UNSTATED.search(str(r.get("applicant_types") or "")))


def florida_records(payload: dict) -> tuple[list[dict], list[dict]]:
    """Florida's records for the site: the catalog's programs with review decisions applied, then the county and
    city programs entered by hand (grantmatch/local.py). Returns (all records, the hand-kept ones), so the caller
    can embed the hand-kept ones; the catalog's vectors come with the release."""
    records = [tidy_program(r) for r in payload["programs"]]
    apply_reviews(records, "florida", load_decisions(None))
    if held("FL") and records:
        raise SystemExit("Florida's catalog is held (grantmatch/states.py): its records must not reach the export")
    extra = local_programs.load(fiscal_year=payload.get("fiscal_year", ""))
    if extra:
        sites = website_cycles()
        for r in extra:
            tidy_program(r)
            if sites.get(r["id"]):
                r["_cycle"] = sites[r["id"]]
        records += extra
    return records, extra


def main() -> None:
    global LOCAL_ONLY
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("out", type=Path)
    ap.add_argument("--local", action="store_true", help="read only the snapshot in data/, not the release")
    ap.add_argument("--golden", type=Path, help="also write Python's scores for the parity test to this file")
    ap.add_argument("--bmf", type=Path, help="a folder holding the IRS eo1.csv to eo4.csv (default: download them)")
    args = ap.parse_args()
    LOCAL_ONLY = args.local
    STUBS.clear()
    QUEUE.clear()
    SITES.clear()
    SITES.append(website_sites())  # the weekly website check's file, read once for the run
    DEDUPED["rule"].clear()
    DEDUPED["file"].clear()
    REMOVED.clear()
    FOUNDATION_STATES.clear()
    FILES.clear()
    noncommercial.check_register(noncommercial.load())
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    # Every state's catalog status (grantmatch/states.py), so the site can say when a state has none.
    meta: dict = {"states": [], "catalogs": catalogs()}
    links = link_checks()

    raw = fetch("opportunities.json.gz")
    if raw:
        payload = json.loads(gzip.decompress(raw))
        ids, vecs = vectors(fetch("embeddings.npz"))
        records = [{**r, "_title": fix_title(r.get("title"))} for r in payload["opportunities"]]
        stamp(records, payload.get("fetched_at", ""))
        queue("federal", "federal", {"fetched_at": payload.get("fetched_at", ""), "records": records}, ids, vecs)
        meta["federal"] = payload.get("fetched_at", "")
        if payload.get("api_status"):  # what Grants.gov's API answered at the last refresh (grantmatch/fetch.py)
            meta.setdefault("http", {})["federal"] = payload["api_status"]

    # While Florida's catalog is held (grantmatch/states.py; off since 2026-12-01) it is not even downloaded, nothing from it is written, and the
    # file keeps its name but holds only the hand-entered programs (data/local-FL.json), so the page, the search
    # function and the weekly scorer need no other change. No florida.npz is read.
    hold = held("FL")
    raw = None if hold else fetch("florida.json.gz")
    if not hold and not raw:
        raise SystemExit("florida.json.gz is on neither the data-latest release nor in data/; nothing was written. Restore it, or hold the catalog (grantmatch/states.py).")
    if hold or raw:
        payload = {"fetched_at": "", "fiscal_year": "", "programs": []} if hold else json.loads(gzip.decompress(raw))
        ids, vecs = ([], np.zeros((0, 384), dtype=np.float16)) if hold else vectors(fetch("florida.npz"))
        records, extra = florida_records(payload)
        if extra:
            from .rank_more import florida_doc
            ids = ids + [r["id"] for r in extra]
            vecs = np.concatenate([vecs, embed.embed_texts([florida_doc(r) for r in extra]).astype(np.float16)])
        fetched = payload.get("fetched_at", "")
        if hold and records:
            fetched = f"{max(r['checked'] for r in records)}T12:00+00:00"  # noon, so no US time zone shows the day before
        stamp(records, fetched, links)
        meta["florida"] = payload.get("fiscal_year", "") or "held"
        meta["florida_count"] = counted(records)  # the top line's "N programs" (web/src/coveragegen.ts)
        queue("florida", "programs", {"fetched_at": fetched, "fiscal_year": payload.get("fiscal_year", ""),
                                      "records": records}, ids, vecs, state_label("FL"), count_fix(meta, "florida_count"))
        if payload.get("http"):  # what the catalog answered at the last refresh (grantmatch/florida.py)
            meta.setdefault("http", {})["florida"] = payload["http"]
        meta["florida_updated"] = fetched  # and the date those were read
        if hold:
            meta["florida_held"] = {"why": hold["why"], "since": hold["since"]}
        elif STATES["FL"].get("paused"):
            meta["florida_paused"] = STATES["FL"]["paused"]["why"]

    # Other states' programs (STATE_PROGRAMS in grantmatch/states.py), one file each; the site's state tab follows
    # the profile's state. A state not yet refreshed into the release ships from its snapshot in data/.
    for state, spec in STATE_PROGRAMS.items():
        raw = fetch(f"{spec['file']}.json.gz")
        if not raw:
            continue
        payload = json.loads(gzip.decompress(raw))
        # A call whose deadline passed since the adapter ran is history. This matters most for a state that ships
        # from a snapshot in data/ until its refresh job first runs, where calls would otherwise linger after they close.
        records, closed = still_open(payload["programs"], date.today())
        if closed:
            print(f"programs-{state}: left out {closed} calls whose deadline has passed since {payload.get('fetched_at', '')[:10]}")
        records = [tidy_program(r) for r in records]
        apply_reviews(records, spec["file"], load_decisions(None))
        for r in records:
            r["_catalog"] = f"{spec['catalog']} {r.get('number', '')}".strip()
            r["_assist"] = (r.get("assistance") or "").replace("; ", " or ")
        # State calls the adapter can't see, and county and city programs, entered by hand (data/local-<ST>.json,
        # grantmatch/local.py)
        extra = hand_kept(state)
        records += extra
        stamp(records, payload.get("fetched_at", ""), links)
        ids, vecs = program_vectors(records, fetch(f"{spec['file']}.npz"))
        meta.setdefault("programs", {})[state] = {"file": f"programs-{state}", "source": spec["source"],
                                                  "updated": payload.get("fetched_at", ""), "count": counted(records),
                                                  # a list that never says who may apply (grantmatch/states.py)
                                                  **({"who_listed": False} if spec.get("who_listed") is False else {}),
                                                  # reads paused (grantmatch/states.py): the tab says so, with the date
                                                  **({"paused": STATES[state]["paused"]["why"]} if STATES[state].get("paused") else {}),
                                                  **({"local": True} if has_local(extra) else {})}
        queue(f"programs-{state}", "programs", {"fetched_at": payload.get("fetched_at", ""), "state": state, "records": records},
              ids, vecs, state_label(state), count_fix(meta["programs"][state]))

    write_local_only(out, meta, links)
    flush(out)  # the one dedup pass over Grants.gov and every programs file, then they are written

    # Foundations: private (990-PF) and community/public (Schedule I), one file per state.
    states = foundation_states()
    cycles = website_cycles()
    failed = website_failures()
    if website_http():
        meta.setdefault("http", {})["websites"] = website_http()
    corp = corporate.load()
    extra = national_programs(corp, cycles)
    # Which recipients may be shown as peer organizations needs every state's grant lists (grantmatch/peerorgs.py), so read them all first.
    raws: dict[tuple[str, str], bytes] = {}
    peer_orgs = peerorgs.PeerOrgs()
    for state in states:
        for prefix in ("foundations", "community"):
            raw = fetch(f"{prefix}-{state}.json.gz", f"{prefix}/{state}.json.gz")
            if raw:
                raws[(prefix, state)] = raw
                for rec in json.loads(gzip.decompress(raw))["foundations"]:
                    peer_orgs.add(rec.get("ein"), rec.get("sample_grants"))
    peer_orgs.freeze()
    BMF_NAMES.clear()
    if args.bmf or not LOCAL_ONLY:
        # A recipient is named only when an organization with an EIN bears the name. The build fails without the IRS file.
        wanted = {peerorgs.org_key(n) for n in peer_orgs.funders}
        BMF_NAMES.update(k for row in bmf_rows(args.bmf) if (k := peerorgs.org_key(row.get("NAME"))) in wanted)
        print(f"IRS master file: {len(BMF_NAMES):,} of {len(wanted):,} recipient names are organizations with an EIN")
    else:
        print("No IRS master file (--local without --bmf): no recipient names are shipped")
    for state in states:
        records, all_ids, all_vecs, fetched = [], [], [], ""
        for prefix in ("foundations", "community"):
            raw = raws.get((prefix, state))
            if not raw:
                continue
            payload = json.loads(gzip.decompress(raw))
            for rec in payload["foundations"]:
                rec.setdefault("kind", "Private foundation")
                tidy_foundation(rec)
                peer_orgs.mark(rec)
                found = cycles.get(str(rec.get("ein")))
                if found:
                    rec["_cycle"] = found
                if str(rec.get("ein")) in failed:
                    rec["_site_http"] = failed[str(rec.get("ein"))]  # its website didn't open at the last check
                if str(rec.get("ein")) in corp:
                    rec["_corp"] = corporate.overlay(corp[str(rec.get("ein"))], state)
            records += stamp(payload["foundations"], payload.get("fetched_at", ""))
            fetched = fetched or payload.get("fetched_at", "")
            ids, vecs = vectors(fetch(f"{prefix}-{state}.npz", f"{prefix}/{state}.npz"))
            all_ids += ids
            all_vecs.append(vecs)
        if records and extra:
            corporate.add_national(state, records, all_ids, all_vecs, extra, corp)
        stamp_company_links(records, links)
        if records:
            same = dedup.funders(records)
            gone = {id(r) for _, r, _ in same}
            drop(f"foundations-{state}", same, "fdn")
            records = [r for r in records if id(r) not in gone]
            for r in records:
                if dedup.ein_of(r):
                    FOUNDATION_STATES.setdefault(dedup.ein_of(r), set()).add(state)
            # Later files win for a repeated EIN, as dict.update does in the Streamlit app.
            index = {e: i for i, e in enumerate(all_ids)}
            stacked = np.concatenate(all_vecs) if all_vecs else np.zeros((0, 384), dtype=np.float16)
            keep = sorted(index.values())
            write(out, f"foundations-{state}", {"fetched_at": fetched, "state": state, "records": records},
                  [all_ids[i] for i in keep], stacked[keep])
            meta["states"].append(state)

    # How much of each state's registered foundations the files hold (grantmatch/coverage.py).
    raw = fetch("coverage.json")
    if raw:
        (out / "coverage.json").write_bytes(raw)
        meta["coverage"] = True

    examples = {}
    for key, ex in EXAMPLES.items():
        vec = embed.embed_query(ex["mission"] + " " + ex["keywords"])
        examples[key] = {**ex, "vector": [round(float(x), 6) for x in vec]}
    (out / "examples.json").write_text(json.dumps(examples, separators=(",", ":")), encoding="utf-8")
    # Each state's counties and their places, so "Manatee" also finds Bradenton (grantmatch/counties.py).
    counties_file = LOCAL / "counties.json.gz"
    if counties_file.exists():
        for state, counties in json.loads(gzip.decompress(counties_file.read_bytes())).items():
            (out / f"counties-{state}.json").write_text(json.dumps(counties, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    # Each state's county outlines for the map on the Foundations tab (grantmatch/countymap.py).
    maps_file = LOCAL / "county-maps.json.gz"
    if maps_file.exists():
        for state, shape in json.loads(gzip.decompress(maps_file.read_bytes())).items():
            (out / f"countymap-{state}.json").write_text(json.dumps(shape, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    write_funders(out, meta)
    for state, stubs in STUBS.items():
        (out / f"nc-{state}.json").write_text(json.dumps(stubs, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
        FILES[f"nc-{state}.json"] = len(stubs)
    if STUBS:
        meta["nc"] = {state: len(stubs) for state, stubs in sorted(STUBS.items())}
    SITES.clear()
    # What this export wrote and how many records are in each file, so a reader can tell a whole export from a partly published one.
    meta["files"] = {name: {"records": n} for name, n in sorted(FILES.items())}
    print(f"foundation-states: {write_foundation_states(out)} funders")
    meta["dedup"] = dedup_summary()
    print(f"dedup: removed {meta['dedup']['removed']} duplicate records {meta['dedup']['by_rule']}")
    (out / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    total = sum(p.stat().st_size for p in out.iterdir() if p.is_file())
    print(f"data folder: {total / 1e6:.0f} MB")
    print("meta:", meta)
    if args.golden:
        golden(out, examples, args.golden)


# Profiles the parity test runs through both scorers: each example as it is, then the same missions
# with the other eligibility answers and filters, so every branch of the rules is reached.
VARIANTS = [
    {},
    {"has_501c3": "No", "budget_band": "Under $10k"},
    {"has_501c3": "Pending", "can_cost_share": True, "budget_band": "Over $1M", "include_forecasted": False,
     "min_days_left": 30, "show_preselected": True, "show_earmarks": True, "categories": []},
    {"budget_band": "Under $50k"},  # a band name from before the split, read as $10k to $50k
    # The expanded profile: checkbox groups turned into key words, a fiscal sponsor, online nationwide, a new group.
    {"has_501c3": "Pending", "fiscal_sponsor": True, "delivery": "online_national", "year_founded": 2026,
     "budget_band": "Under $10k", "focus_areas": ["literacy", "dyslexia", "speech", "tutoring", "adhd_autism", "social_emotional", "special_ed"],
     "ages": ["k5", "g6_8", "g9_12", "families"], "populations": ["low_income", "disabilities"]},
    {"has_501c3": "No", "fiscal_sponsor": True, "delivery": "online_state", "year_founded": 2024, "categories": []},
]
VARIANT_EXAMPLES = ("literacy", "food", "arts")
GOLDEN_DAY = date(2026, 11, 14)


def golden(out: Path, examples: dict, path: Path) -> None:
    import pandas as pd

    from .match import Profile, load_frame, score
    from .rank_more import score_florida, score_foundations
    from .terms import expand_keywords, minor_keywords

    def load(name):
        payload = json.loads(gzip.decompress((out / f"{name}.json.gz").read_bytes()))
        vecs = np.frombuffer((out / f"{name}.f16").read_bytes(), dtype="<f2").reshape(-1, payload["dim"]).astype(np.float32)
        return payload["records"], payload["vec_ids"], vecs

    def sims(ids, vecs, q):
        return dict(zip(ids, (vecs @ q).tolist()))

    def rows(df, key):
        if df is None or len(df) == 0:
            return []
        return [{"id": str(r[key]), "score": int(r["score"]), "tier": r["tier"], "reasons": list(r["reasons"]),
                 "cautions": list(r["cautions"])} for _, r in df.iterrows()]

    fed, fed_ids, fed_v = load("federal")
    fl, fl_ids, fl_v = load("florida")
    fdn, fdn_ids, fdn_v = load("foundations-FL")
    frame = load_frame(fed)
    ca = load("programs-CA") if (out / "programs-CA.json.gz").exists() else None
    # Every other state with a programs file, through the same scorer, so a new adapter's records are checked too.
    others = {st: load(f"programs-{st}") for st in sorted(set(STATE_PROGRAMS) | set(local_only_states()))
              if st != "CA" and (out / f"programs-{st}.json.gz").exists()}
    cases = []
    for key, ex in examples.items():
        q = np.array(ex["vector"], dtype=np.float32)
        # Every example runs as the page runs it; only the first three run through all the variants (the files would
        # otherwise be several times larger for the same branches).
        for n, v in enumerate(VARIANTS if key in VARIANT_EXAMPLES else VARIANTS[:1]):
            spec = {"has_501c3": ex.get("has_501c3", "Yes"), "budget_band": ex.get("budget_band", "$50k to $250k"),
                    "can_cost_share": False,
                    "include_forecasted": True, "min_days_left": 14, "show_preselected": False, "show_earmarks": False,
                    "categories": ex["categories"], "keywords": ex["keywords"], "mission": ex["mission"],
                    "cities": ex["cities"], "state": ex["state"], "fiscal_sponsor": ex.get("fiscal_sponsor", False),
                    "delivery": "in_person", "year_founded": int(ex["year_founded"]) if ex.get("year_founded") else None,
                    "focus_areas": [], "ages": [], "populations": [], **v}
            typed = [k.strip() for k in spec["keywords"].split(",") if k.strip()]
            spec["expanded_keywords"] = expand_keywords(typed, spec["focus_areas"], spec["ages"], spec["populations"])
            spec["minor_keywords"] = minor_keywords(typed, spec["focus_areas"], spec["ages"], spec["populations"])
            p = Profile(mission=spec["mission"], keywords=spec["expanded_keywords"],
                        has_501c3=spec["has_501c3"], budget_band=spec["budget_band"], can_cost_share=spec["can_cost_share"],
                        categories=spec["categories"], include_forecasted=spec["include_forecasted"],
                        min_days_left=spec["min_days_left"], today=GOLDEN_DAY, fiscal_sponsor=spec["fiscal_sponsor"],
                        delivery=spec["delivery"], year_founded=spec["year_founded"], minor_keywords=spec["minor_keywords"],
                        state=spec["state"])
            cities = [c for c in spec["cities"].split(",") if c.strip()]
            cases.append({
                "name": f"{key}-{n}", "example": key, "spec": spec,
                "federal": rows(score(frame, p, semantic=sims(fed_ids, fed_v, q)), "id"),
                "foundations": rows(score_foundations(fdn, p, "FL", cities, sims(fdn_ids, fdn_v, q),
                                                      spec["show_preselected"]), "ein"),
                "florida": rows(score_florida(fl, p, sims(fl_ids, fl_v, q), spec["show_earmarks"], cities), "id"),
                # Another state's open calls through the same scorer: matching funds, loans and reimbursement.
                "california": rows(score_florida(ca[0], p, sims(ca[1], ca[2], q), False, cities), "id") if ca else [],
                "states": {st: rows(score_florida(o[0], p, sims(o[1], o[2], q), False, cities), "id") for st, o in others.items()},
            })
    path.write_text(json.dumps({"today": GOLDEN_DAY.isoformat(), "cases": cases}), encoding="utf-8")
    print(f"golden: {len(cases)} cases to {path}")


if __name__ == "__main__":
    main()
