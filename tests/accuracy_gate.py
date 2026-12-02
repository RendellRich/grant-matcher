"""M8 accuracy gate: hand-labelled top-10 judgments for ETO and three synthetic profiles, run through the scorers.

Run it locally (no network, no model, no CI job):

    python tests/accuracy_gate.py            # per-profile, per-case table; exit 0 only when the gate is cleared
    python -m pytest tests/test_accuracy_gate.py -v -s

The gate scores each profile's labelled pool with the real Python scorers (grantmatch.match.score,
rank_more.score_foundations, rank_more.score_florida), merges the three lists by score, and takes the first 10
Strong entries. Each judgment says an item must be in that Strong top 10 ("strong"), must not be ("not_strong"),
or may be in it only once with its duplicates ("dedup"). The bar is 9 of 10 correct per profile.

The labeller sets each item's "fit" (the meaning match the embedding model would give, 0 to 1), so the gate is
the same on every machine. Federal and foundation records are synthetic; program records are real entries from
data/local-FL.json (frozen in fixtures/accuracy/real-programs.json) or small synthetic entries.
"""
from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from grantmatch import local  # noqa: E402
from grantmatch.match import Profile, load_frame, score  # noqa: E402
from grantmatch.rank_more import score_florida, score_foundations  # noqa: E402

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "accuracy"
BAR = 0.9  # at least 9 of 10 correct per profile
TOP = 10


def m1_hook(dedup):
    """The gate's dedup hook, built on M1's module (grantmatch/dedup.py): federal(records), funders(records) and
    programs(records, label) set "cluster" on every record, add "_also" to the one kept, and return a (rule, removed,
    kept) tuple for each merge. The export drops the removed records; so does this."""
    def hook(source: str, records: list[dict]) -> list[dict]:
        if source == "federal":
            merged = dedup.federal(records)
        elif source == "foundation":
            merged = dedup.funders(records)
        else:
            merged = dedup.programs(records, "Hand-kept programs")
        gone = {id(removed) for _, removed, _ in merged}
        return [r for r in records if id(r) not in gone]
    return hook


# None until grantmatch/dedup.py (M1) is in this branch; then the real pass runs and the duplicate cases are plain tests.
try:
    from grantmatch import dedup as _m1
except ImportError:
    DEDUP_HOOK = None
else:
    DEDUP_HOOK = m1_hook(_m1)


@dataclass
class Row:
    id: str
    source: str
    score: int
    tier: str
    sim: float
    cautions: list[str]
    cluster: str


class Ranked(list):
    """The ranked rows, and which labelled items the dedup hook merged away: {removed item: the item it was merged into}."""
    merged: dict[str, str]

    def __init__(self, rows=(), merged=None):
        super().__init__(rows)
        self.merged = merged or {}


@dataclass
class Verdict:
    profile: str
    item: dict
    ok: bool
    got: str
    why: str = ""

    @property
    def waits_on_m1(self) -> bool:
        return not self.ok and self.item["expect"] == "dedup"


@dataclass
class Result:
    profile: dict
    ranked: Ranked = field(default_factory=Ranked)
    strong: list[Row] = field(default_factory=list)
    verdicts: list[Verdict] = field(default_factory=list)

    @property
    def correct(self) -> int:
        return sum(v.ok for v in self.verdicts)

    @property
    def passed(self) -> bool:
        return self.correct >= BAR * len(self.verdicts)

    @property
    def pending(self) -> list[Verdict]:
        return [v for v in self.verdicts if v.waits_on_m1]


def fixtures() -> dict:
    return json.loads((FIXTURES / "profiles.json").read_text(encoding="utf-8"))


def real_programs() -> dict[str, dict]:
    return json.loads((FIXTURES / "real-programs.json").read_text(encoding="utf-8"))["programs"]


# ---------------- records ----------------

def clean_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


def cluster_key(source: str, rec: dict) -> str:
    """The duplicate key M1 describes: funders by EIN, federal pairs by agency, ALN and cleaned title, the rest by
    link plus title. The gate uses its own copy so it can say whether the scorer's lists carry duplicates; a record
    that M1 has already keyed brings its own "cluster"."""
    if rec.get("cluster"):
        return rec["cluster"]
    if source == "foundation":
        return "ein:" + str(rec["ein"])
    if source == "federal":
        return f"fed:{rec['agency_code']}|{','.join(sorted(rec.get('aln') or []))}|{clean_title(rec['title'])}"
    return f"link:{rec.get('url', '')}|{clean_title(rec['title'])}|{clean_title(rec.get('agency', ''))}"


def federal_record(item: dict) -> dict:
    r = {"id": item["id"], "number": "", "agency_code": "ED", "agency": "Example federal agency", "status": "posted",
         "close_date": "2027-03-01", "award_ceiling": 150_000, "award_floor": 0, "cost_sharing": False,
         "applicant_types": ["12"], "categories": [], "category_labels": [], "eligibility_text": "",
         "url": f"https://example.org/gate/{item['id']}", **item["record"]}
    return r


def foundation_record(item: dict) -> dict:
    r = {"ein": item["id"], "name": "", "city": "Miami", "state": "FL", "tax_year": "2025", "kind": "Private foundation",
         "website": None, "preselected_only": False, "apply": {}, "grant_count": 40, "grant_median": 10_000,
         "grants_total": 400_000, "recipient_states": {"FL": 36, "GA": 4}, "top_purposes": [], "top_recipients": [],
         "sample_grants": [], "url": f"https://example.org/gate/{item['id']}", **item["record"]}
    r["sample_grants"] = [{"state": "FL", **g} for g in r["sample_grants"]]
    return r


def program_record(item: dict, counties: dict) -> dict:
    if "real" in item:
        entry = dict(real_programs()[item["real"]])
    else:
        slug = item["entry"]["slug"]
        entry = {"agency": "Example County", "level": "County", "who": "501(c)(3) nonprofits serving the county.",
                 "application": "Apply online.", "award": "Up to $25,000.", "url": f"https://example.org/gate/{slug}",
                 "requires_501c3": True, "checked": "2026-11-28", **item["entry"]}
        problems = local.check(entry, counties)
        assert not problems, f"{slug}: {problems}"
    if item.get("checked"):
        entry["checked"] = item["checked"]
    rec = local.to_record(entry, counties)
    rec["_checked"] = entry["checked"]  # what export_web.stamp does
    return rec


def build(profile: dict) -> dict[str, list[tuple[dict, float]]]:
    """The profile's records by source, each with the fit the labeller set."""
    counties = local.county_places("FL")
    pool: dict[str, list[tuple[dict, float]]] = {"federal": [], "foundation": [], "program": []}
    for item in profile["items"]:
        if item["source"] == "federal":
            rec = federal_record(item)
        elif item["source"] == "foundation":
            rec = foundation_record(item)
        else:
            rec = program_record(item, counties)
        rec["_item"] = item["id"]  # which judgment this record belongs to (the scorers keep unknown fields)
        pool[item["source"]].append((rec, item["fit"]))
    return pool


def semantic(records: list[tuple[dict, float]], key: str) -> dict[str, float]:
    """Embedding-like similarities: the median is 0.5 (padding), and fit 1 sits one SEMANTIC_SPREAD above it."""
    sims = {rec[key]: 0.5 + 0.14 * fit for rec, fit in records}
    sims.update({f"pad-{i}": 0.5 for i in range(2 * len(records) + 1)})
    return sims


# ---------------- scoring ----------------

def rows(source: str, frame, key: str, sims: dict[str, float], by_item: dict[str, dict]) -> list[Row]:
    out = []
    for _, r in frame.iterrows():
        rec = by_item[r["_item"]]
        out.append(Row(r["_item"], source, int(r["score"]), r["tier"], sims[rec[key]], list(r["cautions"]),
                       cluster_key(source, rec)))
    return out


def rank(profile: dict) -> Ranked:
    """The merged, ranked list. An item with "boost" is scored alone against only those key words (all in its own
    text), so the worst case for a rule is real: without the rule it would reach 60 or more."""
    plain = [i for i in profile["items"] if "boost" not in i]
    ranked, merged = _rank_pool({**profile, "items": plain})
    for item in profile["items"]:
        if "boost" in item:
            ranked += _rank_pool({**profile, "form": {**profile["form"], "keywords": item["boost"]}, "items": [item]})[0]
    return Ranked(sorted(ranked, key=lambda x: (-x.score, -x.sim)), merged)


def _rank_pool(profile: dict) -> tuple[list[Row], dict[str, str]]:
    form, today = profile["form"], date.fromisoformat(fixtures()["today"])
    p = Profile(mission=form["mission"], keywords=form["keywords"], has_501c3=form["has_501c3"],
                budget_band=form["budget_band"], today=today, state=form["state"])
    pool = build(profile)
    ranked: list[Row] = []
    merged: dict[str, str] = {}
    for source, key in (("federal", "id"), ("foundation", "ein"), ("program", "id")):
        records = [r for r, _ in pool[source]]
        if DEDUP_HOOK:
            kept = DEDUP_HOOK(source, records)
            by_cluster = {cluster_key(source, r): r["_item"] for r in kept}
            kept_ids = {id(r) for r in kept}
            merged |= {r["_item"]: by_cluster[cluster_key(source, r)] for r in records if id(r) not in kept_ids}
            records = kept
        if not records:
            continue
        by_item = {r["_item"]: r for r in records}
        sims = semantic([(r, f) for r, f in pool[source] if r["_item"] in by_item], key)
        if source == "federal":
            frame = score(load_frame(records), p, sims)
        elif source == "foundation":
            frame = score_foundations(records, p, form["state"], form["cities"], sims)
        else:
            frame = score_florida(records, p, sims, False, form["cities"])
        ranked += rows(source, frame, key, sims, by_item) if len(frame) else []
    return ranked, merged


def judge(profile: dict, ranked: Ranked) -> list[Verdict]:
    strong = [r for r in ranked if r.tier == "Strong"][:TOP]
    in_top = {r.id: r for r in strong}
    by_id = {r.id: r for r in ranked}
    out = []
    for item in profile["items"]:
        row = by_id.get(item["id"])
        if row is None and item["id"] in ranked.merged:  # the dedup pass kept its twin instead: judge by the twin
            twin = ranked.merged[item["id"]]
            ok = item["expect"] != "strong" or twin in in_top
            out.append(Verdict(profile["id"], item, ok, f"merged into {twin}", "" if ok else "its kept twin is not in the Strong top 10"))
            continue
        got = f"{row.tier} {row.score}" + (" (top 10)" if item["id"] in in_top else "") if row else "left out"
        if item["expect"] == "strong":
            ok, why = item["id"] in in_top, "" if item["id"] in in_top else "not in the Strong top 10"
        elif item["expect"] == "not_strong":
            ok = row is None or row.tier != "Strong"  # not Strong at all, which also keeps it out of the top 10
            why = "" if ok else "shown as Strong"
        else:  # dedup: no other Strong top 10 entry shares its cluster
            twins = [r.id for r in strong if row and r.cluster == row.cluster]
            ok = len(twins) <= 1
            why = "" if ok else "Strong top 10 lists the same item as " + ", ".join(t for t in twins if t != item["id"])
        if ok and item.get("caution") and not (row and item["caution"] in row.cautions):
            ok, why = False, f"caution {item['caution']!r} missing"
        out.append(Verdict(profile["id"], item, ok, got, why))
    return out


def run() -> list[Result]:
    results = []
    for profile in fixtures()["profiles"]:
        ranked = rank(profile)
        results.append(Result(profile, ranked, [r for r in ranked if r.tier == "Strong"][:TOP], judge(profile, ranked)))
    return results


# ---------------- report ----------------

def report(results: list[Result]) -> str:
    lines = []
    for res in results:
        p = res.profile
        lines.append(f"\n{p['label']}: {res.correct} of {len(res.verdicts)} correct, "
                     f"{'PASS' if res.passed else 'FAIL'} (bar {BAR:.0%}), Strong top 10 holds {len(res.strong)}")
        lines.append(f"  {'case':<18}{'item':<42}{'wants':<11}{'got':<22}result")
        for v in res.verdicts:
            name = v.item["id"].replace("local-", "")[:40]
            mark = "ok" if v.ok else ("DUPLICATE" if v.waits_on_m1 else "WRONG")
            lines.append(f"  {v.item['case']:<18}{name:<42}{v.item['expect']:<11}{v.got:<22}{mark}"
                         + (f"  ({v.why})" if v.why else ""))
    pending = sum(len(r.pending) for r in results)
    failed = [r for r in results if not r.passed]
    lines.append("")
    lines.append("Profiles at or above the bar: " + ", ".join(f"{r.profile['id']} {r.correct}/{len(r.verdicts)}" for r in results))
    if failed:
        lines.append("GATE FAILS: " + ", ".join(r.profile["id"] for r in failed) + " is below 9 of 10.")
    elif pending:
        lines.append(f"GATE NOT CLEARED: the accuracy bar is met, but {pending} duplicate case(s) fail (M1's cross-source dedup is missing or does not merge them).")
    else:
        lines.append("GATE PASSES: every profile meets the bar and every required case holds.")
    return "\n".join(lines)


def main() -> int:
    results = run()
    print(report(results))
    if any(not r.passed for r in results):
        return 1
    return 2 if any(r.pending for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
