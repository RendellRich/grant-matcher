"""Which local grant sources the product already holds for every county, and the coverage report made from it.

Reads only data the project already has (nothing is crawled): the hand-kept lists (data/local-<ST>.json), the
local funder directory (data/funders.json.gz), the foundation files and the state lists, plus two notes kept by hand:
data/check-by-hand.json (pages a person has to open) and data/county-notes.json (why a county has no source). Neither
is a source, so neither changes a count. Writes
data/county-sources.json.gz and docs/coverage-50-states.md. Run it again after each batch of new sources.

A foundation or United Way counts only when it is based in the county's state, does not say it funds only
preselected charities, and its latest return shows more than half of its grants going to that state (so a national
funder is not "local"). It counts for a county when it is based there, or one of the grants kept in the file (its
largest, up to 40) went to a place there. A place counts only when its name is in exactly one county of the state.

Run (reads the data-latest release, as grantmatch/export_web.py does):
  python -m grantmatch.county_sources
or from a folder grantmatch.export_web already wrote:
  python -m grantmatch.county_sources --export <folder>
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
from collections import Counter
from datetime import date
from pathlib import Path

from . import cycles, export_web, funders, local
from .display import STATE_NAMES
from .states import STATES

OUT = local.LOCAL / "county-sources.json.gz"
DOC = local.LOCAL.parent / "docs" / "coverage-50-states.md"
FEW = 3  # ids kept per county and type; "n" has the full count
TYPES = ("programs", "hud", "community", "public", "private")
# County equivalents data/counties.json.gz (built from the Census places file) doesn't list on their own.
NOT_LISTED = {"HI": ["Kalawao County"], "RI": ["Bristol County"], "VA": ["James City County"]}
SHARED = {"MD": ["Baltimore"], "MO": ["St. Louis"], "VA": ["Fairfax", "Franklin", "Richmond", "Roanoke"]}

# Mailing names the Census places file words differently ("Nashville-Davidson") or not at all, each in one county.
MAILING = {"GA": {"Athens": "Clarke", "Augusta": "Richmond", "Cusseta": "Chattahoochee", "Georgetown": "Quitman",
                  "Macon": "Bibb"}, "HI": {"Honolulu": "Honolulu"},
           "ID": {"Boise": "Ada"}, "KY": {"Lexington": "Fayette"}, "MT": {"Anaconda": "Deer Lodge", "Butte": "Silver Bow"},
           "NY": {"Bronx": "Bronx", "Brooklyn": "Kings", "Staten Island": "Richmond"},
           "TN": {"Hartsville": "Trousdale", "Lynchburg": "Moore", "Nashville": "Davidson"}}
# Words in section (d) for a status in grantmatch/states.py.
STATUS_WORDS = {"blocked": "blocked", "decide": "left out by decision", "html": "web pages only, no list built",
                "none": "no current list found", "next": "not built yet", "unchecked": "not checked"}
# Why a county has no source. Section (c) lists each county under the reasons that apply to it.
NOTHING = "Nothing in these files points here."
AMBIGUOUS = ("A foundation or United Way uses a place name found in this county and at least one other, so it was "
             "counted for neither.")
LEFT_OUT = ("A funder the rules leave out names a place here: it is based in another state, is not shown to give more "
            "than half in the state (including returns with no recipient addresses), or is marked preselected only.")


def kind_of(rec: dict) -> str:
    kind = rec.get("kind") or "Private foundation"
    return {"Private foundation": "private", "Community foundation": "community"}.get(kind, "public")


def counts_as_local(rec: dict, state: str) -> bool:
    here = (rec.get("recipient_states") or {}).get(state, 0)
    return rec.get("state") == state and not rec.get("preselected_only") and here * 2 > (rec.get("grant_count") or 0)


def counties_of(state: str, city: str, places: funders.Places) -> set[str]:
    found = set(places.holding(state, city))
    if not found:  # returns often say "Mt Vernon" or "Ft Myers" where the Census file spells the word out
        full = re.sub(r"^(mt|ft)\b\.?", lambda m: {"mt": "Mount", "ft": "Fort"}[m[1].lower()], city.strip(), flags=re.I)
        found = set(places.holding(state, full))
    if not found:
        found = {c for name, c in MAILING.get(state, {}).items() if funders.key(name) == funders.key(city)}
    return found


def place_funders(records: list[dict], state: str, places: funders.Places):
    """(county: type: EINs, best first; county: why a funder pointing there wasn't counted; how many funders of each
    type pass the state rules, placed in a county or not; the counties placed only by one kept grant from one funder
    based elsewhere)."""
    ranked: dict[str, dict[str, list]] = {}
    notes: dict[str, set[str]] = {}
    passing: Counter = Counter()
    for rec in {str(r.get("ein")): r for r in records}.values():  # a repeated EIN: the later file wins, as in export
        ok, kind = counts_as_local(rec, state), kind_of(rec)
        passing[kind] += ok
        cities = [(rec.get("city"), True)] if rec.get("state") == state else []
        cities += [(g.get("city"), False) for g in rec.get("sample_grants") or [] if g.get("state") == state]
        hits: dict[str, list] = {}  # county: [based there, grants there]
        for city, based in cities:
            found = counties_of(state, str(city or ""), places)
            if len(found) == 1:
                county = found.pop()
                if ok:
                    hit = hits.setdefault(county, [False, 0])
                    hit[0], hit[1] = hit[0] or based, hit[1] + (not based)
                else:
                    notes.setdefault(county, set()).add(LEFT_OUT)
            elif ok:
                for county in found:
                    notes.setdefault(county, set()).add(AMBIGUOUS)
        for county, (based, grants) in hits.items():
            ranked.setdefault(county, {}).setdefault(kind, []).append((not based, -grants, str(rec.get("ein"))))
    placed = {c: {k: [e for *_, e in sorted(v)] for k, v in kinds.items()} for c, kinds in ranked.items()}
    one_grant = {c for c, kinds in ranked.items()  # one hit in all: not based there, a single grant
                 if [hit[:2] for v in kinds.values() for hit in v] == [(True, -1)]}
    return placed, notes, passing, one_grant


def foundation_records(state: str, export: Path | None) -> tuple[list[dict], set[str]]:
    """A state's private and community foundation records, and the files' dates. Stops when either set is missing."""
    names = [f"foundations-{state}.json.gz"] if export else [f"{p}-{state}.json.gz" for p in ("foundations", "community")]
    records, days = [], set()
    for name in names:
        # With no `local` name, fetch() can't fall back to an old snapshot in data/: it is the release or nothing.
        raw = ((export / name).read_bytes() if (export / name).exists() else None) if export else export_web.fetch(name)
        if not raw:
            raise SystemExit(f"{name} is missing; nothing was written")
        payload = json.loads(gzip.decompress(raw))
        found = payload["records" if export else "foundations"]
        records += found
        days.add(str(payload.get("fetched_at", ""))[:10])
    kinds = {kind_of(r) for r in records}
    if "private" not in kinds or kinds == {"private"}:
        raise SystemExit(f"{state}: private or community foundation records are missing; nothing was written")
    return records, days


def catalog_count(state: str, export: Path | None) -> int:
    """How many calls a built state's own list holds, or for Florida's catalog how many programs nonprofits can apply
    to, leaving out legislative earmarks. Hand-kept ones are not counted."""
    file = STATES[state]["file"]
    if STATES[state].get("held"):
        return 0  # a held catalog is not exported or counted (grantmatch/states.py)
    if export:
        path = export / ("florida.json.gz" if state == "FL" else f"programs-{state}.json.gz")
        raw = path.read_bytes() if path.exists() else None
    else:
        raw = export_web.fetch(f"{file}.json.gz")
    if not raw:
        raise SystemExit(f"{state}: the state list is missing; nothing was written")
    records = json.loads(gzip.decompress(raw))["records" if export else "programs"]
    if state != "FL":
        records = export_web.still_open(records, date.today())[0]
    else:
        if not export:  # an export already has the review decisions applied
            export_web.apply_reviews(records, "florida", export_web.load_decisions(None))
        records = [r for r in records if r.get("nonprofit_eligible") and not r.get("earmark")]
    return sum(not str(r.get("id", "")).startswith("local-") for r in records)


def hand_entries(state: str) -> list[dict]:
    path = local.file_for(state)
    return json.loads(path.read_text(encoding="utf-8"))["programs"] if path.exists() else []


def county_row(found: dict[str, list[str]]) -> dict:
    return {t: {"n": len(found[t]), "ids": found[t][:FEW]} for t in TYPES if found.get(t)}


def state_sources(state: str, counties: list[str], entries: list[dict], hud: list[dict], placed: dict) -> dict:
    """{county: its row} for every county of one state. Statewide entries name no county, so they aren't local."""
    found = {c: dict(placed.get(c, {})) for c in counties}
    for e in entries:
        for c in e["counties"]:
            if c != local.STATEWIDE:
                found[c].setdefault("programs", []).append(local.record_id(e["slug"], state))
    for f in hud:
        for c in f["counties"]:
            found[c].setdefault("hud", []).append(f["id"])
    return {c: county_row(v) for c, v in found.items()}


def hand_notes(counties: dict[str, dict]) -> tuple[list[dict], list[dict]]:
    """The check-by-hand links and the county notes. A row that names an unknown state or county, or leaves out a
    field, stops the run."""
    links = json.loads((local.LOCAL / "check-by-hand.json").read_text(encoding="utf-8"))["links"]
    notes = json.loads((local.LOCAL / "county-notes.json").read_text(encoding="utf-8"))["notes"]
    for row, needed in [(r, ("name", "url", "why")) for r in links] + [(r, ("county", "reason", "checked")) for r in notes]:
        county = row.get("county")
        if (row.get("state") not in counties or (county is not None and county not in counties[row["state"]])
                or not all(row.get(k) for k in needed) or not str(row.get("url", "https://")).startswith("https://")):
            raise SystemExit(f"bad hand note: {row}")
    return links, notes


def held_line() -> str:
    return (f"The terms-only check of foundation websites holds {len(cycles.HELD_HOSTS):,} more hosts from automated "
            "reading (data/held-hosts.json, [policy-scan.md](policy-scan.md)). They are counted here, not listed.")


def state_cell(state: str, listed: int | None, by_hand: int, check: bool = False) -> str:
    parts = []
    if STATES[state].get("held") and not listed:
        parts.append(f"state catalog ({STATES[state]['catalog']}) held pending written permission")
    if listed:
        paused = ", reading paused" if STATES[state].get("paused") else ""
        what = "programs nonprofits can apply to" if state == "FL" else "listed"
        parts.append(f"{listed:,} {what} ({STATES[state]['catalog']}{paused})")
    if by_hand:
        parts.append(f"{by_hand} by hand")
    if parts:
        return "present: " + ", ".join(parts)
    if check:  # a statewide page a person has to open (data/check-by-hand.json): still not held
        return "check by hand"
    return "blocked" if STATES[state]["status"] == "blocked" else "missing"


def cell(*counted: tuple[str, int]) -> str:
    parts = [f"{what} {n:,}" for what, n in counted if n]
    return "present: " + "; ".join(parts) if parts else "missing"


def table(head: list[str], rows: list[list]) -> list[str]:
    return ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)] + \
           ["| " + " | ".join(f"{v:,}" if isinstance(v, int) else v for v in r) + " |" for r in rows]


def tally(rows: dict[str, dict], one_grant: set[str] = frozenset()) -> list[int]:
    """[counties, with any source, with a hand-kept program, funders to ask only, of those private foundations
    only, of those one past grant only, with none]."""
    some = [r for r in rows.values() if r]
    asked = [r for r in some if "programs" not in r]
    return [len(rows), len(some), len(some) - len(asked), len(asked), sum(set(r) == {"private"} for r in asked),
            sum(not {"hud", "programs"} & set(rows[c]) for c in one_grant), len(rows) - len(some)]


def open_today(entries: list[dict], today: date) -> set[str]:
    """The counties named by a hand-kept program that has opened and has a closing date still ahead."""
    day = today.isoformat()
    return {c for e in entries if e.get("opens") and e["opens"] <= day <= (e.get("closes") or "")
            for c in e["counties"] if c != local.STATEWIDE}


def report(states: dict[str, dict], days: set[str], today: date) -> str:
    """The Markdown report. `states` maps a code to {"counties", "notes", "passing", "one_grant",
    "entries", "hud", "listed"}, with "links" (check by hand) and "reasons" (county notes) when there are any."""
    names = {s: STATE_NAMES[s] for s in states}
    order = sorted(states, key=names.get)
    matrix, per_state, lacking, partial, absent = [], [], [], [], []
    empty: dict[str, list[str]] = {}  # reason: "State: counties" lines
    total, n_open, n_county, n_single = [0] * 7, 0, 0, 0
    looked, by_hand_lines = [], []  # counties with a written reason; check-by-hand links
    for s in order:
        d = states[s]
        # a program open statewide counts as statewide whoever runs it, a foundation included
        local_only = [e for e in d["entries"] if e["level"] != "State" and e["counties"] != [local.STATEWIDE]]
        level = Counter(e["level"] for e in local_only)
        by_hand = len(d["entries"]) - len(local_only)
        links, reasons = d.get("links", []), d.get("reasons", {})
        state_text = state_cell(s, d["listed"], by_hand, any(not r.get("county") for r in links))
        by_hand_lines += [f"- {names[s]}, {r['county'] + ' County' if r.get('county') else 'statewide or regional'}: "
                          f"[{r['name']}]({r['url']}). {r['why']}" for r in links]
        county_programs = {c for e in d["entries"] if e["level"] == "County" for c in e["counties"] if c != local.STATEWIDE}
        other_hand = len(local_only) - level["County"] - level["Community foundation"]
        matrix.append([names[s], state_text,
                       cell(("programs", level["County"]), ("counties", len(county_programs))),
                       cell(("foundations", d["passing"]["community"]), ("programs by hand", level["Community foundation"])),
                       cell(("HUD-funded governments", d["hud"]), ("public foundations and United Ways", d["passing"]["public"]),
                            ("private foundations", d["passing"]["private"]), ("other programs by hand", other_hand))])
        counts = tally(d["counties"], d["one_grant"])
        n_open += len(open_today(d["entries"], today))
        n_county += len(county_programs & set(d["counties"]))
        n_single += sum(sum(v["n"] for v in r.values()) == 1 for r in d["counties"].values() if r and "programs" not in r)
        total = [a + b for a, b in zip(total, counts)]
        per_state.append([names[s], *counts])
        source = STATES[s]["source"]
        if not state_text.startswith("present"):
            why = "its list is read but holds no open call" if STATES[s]["status"] == "built" else \
                  f"{STATUS_WORDS[STATES[s]['status']]}: {source}"
            lacking.append(f"- **{names[s]}**: {why}.")
        elif not d["listed"]:
            partial.append(f"{names[s]} ({by_hand} by hand)")
        elif "agenc" in STATES[s]["catalog"] or "short list" in STATES[s]["catalog"]:
            partial.append(f"{names[s]} ({STATES[s]['catalog'].split(', ', 1)[1]})")
        here: dict[str, list[str]] = {}
        for c, row in d["counties"].items():
            if not row and c in reasons:
                looked.append(f"- {names[s]}, {c} (checked {reasons[c]['checked']}): {reasons[c]['reason']}")
            elif not row:
                why = " ".join(w for w in (AMBIGUOUS, LEFT_OUT) if w in d["notes"].get(c, ())) or NOTHING
                here.setdefault(why, []).append(funders.readable(c))
        for why, cs in here.items():
            empty.setdefault(why, []).append(f"- {names[s]} ({len(cs)}): {', '.join(sorted(cs))}.")
        absent += [f"- {names[s]}: {c}." for c in NOT_LISTED.get(s, [])]
    none_lines = []
    for why in sorted(empty, key=lambda w: (w != NOTHING, len(w))):
        none_lines += [f"### {why}", "", *empty[why], ""]
    if looked:
        none_lines += ["### Looked for, and no source entered", "", *looked, ""]
    if absent:
        none_lines += ["### Not listed in data/counties.json.gz, so nothing can be matched to it.", "", *absent, ""]
    n_counties, n_some, n_program, n_asked, n_private, n_one, n_none = total
    shared = "; ".join(f"{', '.join(v)} ({names[s]})" for s, v in SHARED.items() if s in names)
    lines = [
        "# Coverage of the 50 states and DC", "",
        f"Made by `python -m grantmatch.county_sources` on {today.isoformat()}; do not edit by hand. Foundation files "
        f"dated {', '.join(sorted(d for d in days if d)) or 'unknown'}. County by county ids are in "
        "`data/county-sources.json.gz`.", "",
        f"**{n_some:,} of {n_counties:,} county entries have at least one local source; {n_none:,} have none.** "
        f"{3143 - n_counties:,} county equivalents of the 3,143 in the 2020 Census are not among the {n_counties:,} (sections "
        f"(c) and (e)). Only {n_program:,} have a grant program entered by hand: {n_county:,} with a county government "
        f"program and {n_program - n_county:,} with only city, United Way, community foundation or other entries; "
        f"{n_open:,} of the {n_program:,} have a call that has opened and has a closing date ahead. The other "
        f"{n_asked:,} counties with a source have only funders to ask ({n_private:,} of them private foundations only): "
        f"that is not an open call. {n_single:,} of those {n_asked:,} rest on a single funder of any kind, some of them "
        f"scholarship or education-only foundations. {n_one:,} are \"thin\": one kept grant from one funder based "
        "elsewhere, with no HUD-funded government. Thin counties are still counted.", "",
        "## (a) States and kinds of source", "",
        "present means at least one is held, not that the kind is complete. A statewide grant program may be a state "
        "agency's or another statewide funder's, such as a humanities nonprofit. blocked means grantmatch/states.py records "
        "that the state's pages may not or cannot be read. Foundation counts are those that pass the rules in section "
        "(e), whether or not a county could be told. HUD-funded governments are funders to ask, not open calls.", "",
        *table(["State", "Statewide grant programs", "County government programs", "Community foundations",
                "Other local funders"], matrix), "",
        "## (b) Counties with a local source", "",
        *table(["State", "Counties", "With any source", "Hand-kept program", "Funders to ask only",
                "Of those, private foundations only", "Of those, one past grant only", "None"],
               per_state + [["**All**", *total]]), "",
        "## (c) Counties with no local source", "",
        f"{n_none:,} county entries, plus the county equivalents the county list doesn't hold on its own. Each is "
        "listed under what is true of it in these files. None of these counties' government sites was checked for this "
        "report.", "",
        *none_lines,
        f"Each of these shares one entry with a city or county of the same name, so the two can't be told apart "
        f"here and what is counted may belong to only one of them: {shared}.", "",
        "## (d) States without state-level coverage", "",
        *([f"{len(lacking)} of {len(states)} hold no statewide grant program. Reasons are from grantmatch/states.py:",
           "", *lacking, ""] if lacking else [f"All {len(states)} hold at least one statewide grant program.", ""]),
        f"Counted as present but partial, not a statewide list ({len(partial)}): {', '.join(partial)}. Other lists "
        "may be incomplete too; see [state-coverage.md](state-coverage.md).", "",
        "## (e) Method and limits", "",
        "- Nothing new was crawled. This counts what the project already holds.",
        "- Hand-kept program: an entry in data/local-<ST>.json that names the county. Statewide entries are not local. "
        "A city program counts for its county although it serves only the city. Entries between rounds count.",
        "- HUD-funded local government: from data/funders.json.gz. It is a funder to ask, not an open call, and a city "
        "counts only for the one county the Census file puts it in.",
        "- Foundation or United Way: based in the county's state, not marked preselected only, and shown to give more "
        "than half of all grants on its latest return in that state. One not shown to is left out, including a return "
        "with no recipient addresses: a grant with no state recorded is not counted as in the state. A funder that "
        "passes counts for a county when it is based there or one of "
        "its kept grants (the largest, up to 40) went to a place there. Smaller grants are not seen. A funder that "
        "serves a region across state lines can be left out of both states.",
        "- A grant in the past does not mean the funder takes applications or serves the whole county.",
        f"- Choice: thin counties ({n_one:,}). **Recommended:** keep them counted but show them as a separate "
        "\"thin\" tier everywhere (this report, \"thin\": true in data/county-sources.json.gz, any future screen), "
        "because they are real in-state grants but not evidence that the funder takes applications. The other choice "
        "is to drop them from the with-a-source total.",
        "- Choice: the more-than-half-in-state rule. **Recommended:** keep it, because it stops national funders "
        "counting as local, although it also drops some regional funders that give across a state line.",
        "- Choice: a city program counts for its county. **Recommended:** keep it, because the entry names the city "
        "it serves.",
        "- A place counts only when its name is in exactly one county of the state, by the Census places file. Cities "
        "that cross county lines (New York City, Houston, Chicago and Atlanta among them) therefore place no "
        "foundation, and mailing names that are not Census places, or are abbreviated differently, are missed (a leading Mt or Ft, "
        "and a few consolidated city and county names, are read).",
        f"- The county list has {n_counties:,} entries against 3,143 county equivalents in the 2020 Census: "
        f"{sum(map(len, SHARED.values()))} pairs share one entry and {sum(map(len, NOT_LISTED.values()))} are absent "
        "(section (c)). Connecticut is listed by its 8 former counties, not the planning regions.",
        "- The county government sites themselves have not been surveyed in this batch. Earlier checks of large "
        "counties are in [county-coverage.md](county-coverage.md).",
        "- A check-by-hand link and a written reason are not sources: they change no count.", "",
        "## (f) Check by hand", "",
        "Pages this project may not or could not read automatically (data/check-by-hand.json). A person opens them in a "
        "browser; nothing here comes from them.", "",
        held_line(), "",
        *(by_hand_lines or ["None listed."]), ""]
    return "\n".join(lines)


def build(export: Path | None) -> tuple[dict[str, dict], set[str]]:
    counties = json.loads(gzip.decompress((local.LOCAL / "counties.json.gz").read_bytes()))
    directory = funders.load()
    if not directory:
        raise SystemExit("data/funders.json.gz is missing; nothing was written")
    places = funders.Places(counties)
    links, county_notes = hand_notes(counties)
    states, days = {}, set()
    for s in sorted(STATES):
        records, dated = foundation_records(s, export)
        days |= dated
        placed, notes, passing, one_grant = place_funders(records, s, places)
        entries = hand_entries(s)
        hud = [f for f in directory["funders"] if f["state"] == s]
        states[s] = {"counties": state_sources(s, list(counties[s]), entries, hud, placed), "notes": notes,
                     "passing": passing, "one_grant": one_grant, "entries": entries, "hud": len(hud),
                     "listed": catalog_count(s, export) if STATES[s]["status"] == "built" else None,
                     "links": [r for r in links if r["state"] == s],
                     "reasons": {r["county"]: r for r in county_notes if r["state"] == s}}
        print(f"{s}: {sum(map(bool, states[s]['counties'].values()))} of {len(counties[s])} counties", flush=True)
    return states, days


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--export", type=Path, help="read a folder grantmatch.export_web wrote instead of the release")
    args = ap.parse_args()
    states, days = build(args.export)
    text = report(states, days, date.today())
    payload = {"made": date.today().isoformat(), "types": list(TYPES),
               "counties": {s: {c: {**row, "thin": True} if c in d["one_grant"] and not {"hud", "programs"} & set(row)
                                else row for c, row in d["counties"].items()} for s, d in states.items()}}
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    OUT.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
    DOC.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {OUT} ({OUT.stat().st_size / 1e3:.0f} kB) and {DOC}")


if __name__ == "__main__":
    main()
