"""Terms-only check of foundation websites that have no policy record (docs/policy-scan.md).

Per site: robots.txt, the home page and the policies it links, through discover.py's terms-first gate. No grant page is
ever asked for. Verdicts: PASS, PASS-NONE, FAIL-BAR, UNREAD, TRANSPORT (no HTTP answer, so nobody said no) and
SKIPPED (held or under a site this run turned down: not asked).

Run:
  python -m grantmatch.termscheck list --export web/public/data      # writes docs/terms-check-hosts.csv
  python -m grantmatch.termscheck run --cache DIR --sample 200       # resumable; DIR is outside the repository
  python -m grantmatch.termscheck log --cache DIR                    # appends the requests sent to the request log
Neither list nor log asks any site anything. `run --offline` judges the cached answers again, whatever their age.
After every host, `run` asks again, once each, the requests that got no answer.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import random
import re
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

from . import cycles, discover, local
from .display import GLUED, HOSTNAME, MAILBOX, glued, record_website_problem

DOCS = local.LOCAL.parent / "docs"
LIST = DOCS / "terms-check-hosts.csv"
LOG = DOCS / "policy-scan-log.jsonl"
SEED = 20261129
# Read with no policy bar or link in the first discovery pilot (docs/discover.md), before the request log was kept.
PILOT_RECORDS = {"4ccf.org", "barrycf.org"}
# Reference sites that returns give as a website. Left out of the check, subdomains included.
REFERENCE = ("irs.gov", "candid.org", "propublica.org", "guidestar.org", "guidestar.com")
# Real top-level domains that begin like "com", "org" or "net", or run past 13 letters.
LONG_OR_ALIKE = {"community", "company", "computer", "compare", "comcast", "commbank", "comsec", "organic", "network",
                 "netbank", "netflix", "americanexpress", "americanfamily", "bananarepublic", "cancerresearch",
                 "cookingchannel", "kerrylogistics", "kerryproperties", "northwesternmutual", "sandvikcoromant",
                 "travelersinsurance", "weatherchannel", "afamilycompany"}


def junk(site: str) -> bool:
    """Whether the last label is no top-level domain: words run onto "com", "org" or "net" ("sample.orgdonate"), a
    file's ending, or longer than words used as one. For the list only: such a value is typed text, not a host."""
    last = site.rsplit(".", 1)[-1]
    if last in LONG_OR_ALIKE or last.startswith("xn--"):
        return False
    return last in ("htm", "html") or len(last) > 13 or len(last) > 3 and last.startswith(("com", "org", "net"))


def recorded() -> set[str]:
    """Every host (www. dropped) with a policy record: named in the policy scan or in its request log."""
    named = re.findall(r"(?<![a-z0-9@_-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?![a-z0-9-])",
                       (DOCS / "policy-scan.md").read_text(encoding="utf-8").lower())
    asked = [json.loads(line)["host"].lower() for line in LOG.read_text(encoding="utf-8").splitlines()]
    return {h.removeprefix("www.") for h in named + asked} | PILOT_RECORDS


def websites(export: Path) -> dict[str, list[dict]]:
    """Website host (www. dropped) to the foundations that list it, from a local web export's foundation files."""
    out: dict[str, list[dict]] = defaultdict(list)
    for path in sorted(export.glob("foundations-*.json.gz")):
        for rec in json.loads(gzip.decompress(path.read_bytes()))["records"]:
            if url := cycles.site_url(rec.get("website")):
                out[discover.site_of(url)].append({**rec, "url": url})
    return out


def build_list(export: Path) -> tuple[list[tuple[str, str]], Counter]:
    """([(host as most often listed, its states)], how many were taken off and why)."""
    sites, by_hand, seen = websites(export), discover.check_by_hand(), recorded()
    rows, counts = [], Counter(foundations=len({r["ein"] for recs in sites.values() for r in recs}), hosts=len(sites))
    for site, recs in sorted(sites.items()):
        why = discover.skip_reason(f"https://{site}/", by_hand)
        if why:
            counts["file or platform" if why.startswith("a file") else
                   "refused-hosts.json" if why.startswith("in data/refused") else
                   "check-by-hand.json" if why.startswith("listed in") else
                   "paused" if why.startswith("reading ") else "blocked or partly read"] += 1
        elif (not HOSTNAME.match(site) or junk(site) or site in GLUED or MAILBOX.search(site)
              or all(glued(r["website"]) for r in recs)
              or any(record_website_problem(r) == "email address" for r in recs)):  # a lost "@": never asked
            counts["not a host name"] += 1
        elif any(site == r or site.endswith("." + r) for r in REFERENCE):
            counts["reference site"] += 1
        elif site in seen:
            counts["policy record"] += 1
        else:
            listed = Counter(urlparse(r["url"]).netloc.lower() for r in recs)
            netloc = min((n for n in listed if n.removeprefix("www.") == site), key=lambda n: (-listed[n], n),
                         default=site)
            rows.append((netloc, " ".join(sorted({r["state"] for r in recs}))))
    counts["no record"] = len(rows)
    return rows, counts


def check(netloc: str, cache: Path, budget: discover.Budget | None = None, retry: bool = False,
          keep: bool = False) -> dict:
    """The verdict on one site. Only robots.txt, the home page and its policies are asked for."""
    site = discover.site_of(f"https://{netloc}/")
    host = discover.Host(site, cache, budget=budget, agent=cycles.AGENT, keep=keep, retry=retry)
    reason, policies, started = "", [], time.monotonic()
    try:
        policies = discover.policies(host, f"https://{netloc}/")[2]
        verdict = "PASS" if policies else "PASS-NONE"
    except discover.Stop as e:
        verdict, reason = "FAIL-BAR" if e.verdict == "BAR" else "UNREAD", e.reason
    except discover.OutOfRequests:
        raise
    except Exception as e:  # one odd page never stops the run; what wasn't judged counts as unread
        verdict, reason = "UNREAD", f"program error {type(e).__name__}: {e}"
    if verdict == "UNREAD" and host.events and host.events[-1]["error"]:
        verdict = "TRANSPORT"  # the last request got no HTTP answer, or only part of one
    return {"site": site, "netloc": netloc, "verdict": verdict, "reason": reason, "policies": policies,
            "delay": host.delay, "seconds": round(time.monotonic() - started, 1),
            "events": [{k: e[k] for k in ("at", "kind", "url", "status", "error")} for e in host.events]}


def retriable(result: dict, cache: Path) -> bool:
    """Whether the request that left this site unanswered has not been asked again yet."""
    if result["verdict"] != "TRANSPORT":
        return False
    return not (cache / (hashlib.sha256(result["events"][-1]["url"].encode()).hexdigest() + ".first.json")).exists()


def run(netlocs: list[str], cache: Path, workers: int = 16, offline: bool = False) -> list[dict]:
    """Checks every host not yet in the cache's results.jsonl, then asks once more each request that got no answer.
    Hosts sharing their last two labels run one after another in one thread, so a site turned down is never followed
    by a request to a name under it."""
    cache.mkdir(parents=True, exist_ok=True)
    results = cache / "results.jsonl"
    done = {r["site"]: r for r in map(json.loads, results.read_text(encoding="utf-8").splitlines())} \
        if results.exists() and not offline else {}
    by_hand, lock, asked = discover.check_by_hand(), threading.Lock(), []
    groups: dict[str, list[str]] = defaultdict(list)
    for netloc in sorted(netlocs, key=lambda n: (n.removeprefix("www.").count("."), n)):  # a parent before its names
        groups[".".join(netloc.split(".")[-2:])].append(netloc)

    def group(members: list[str], again: bool) -> None:
        down: set[str] = set()
        for netloc in members:
            site = netloc.removeprefix("www.")
            result = done.get(site)
            if result is None or (again and retriable(result, cache)):
                above = [d for d in down if site.endswith("." + d)]
                why = f"under {above[0]}, turned down in this run" if above else \
                    discover.skip_reason(f"https://{netloc}/", by_hand)
                if why and result:  # held since it went unanswered: not asked again
                    continue
                if why:
                    result = {"site": site, "netloc": netloc, "verdict": "SKIPPED", "reason": why, "events": []}
                else:
                    try:
                        result = check(netloc, cache, discover.Budget(0) if offline else None, retry=again,
                                       keep=offline)
                    except discover.OutOfRequests:  # offline, and an answer isn't cached: not judged
                        result = {"site": site, "netloc": netloc, "verdict": "NOT-CACHED", "reason": "", "events": []}
                done[site] = result
                with lock:
                    asked.append(site)
                    if not offline:
                        with results.open("a", encoding="utf-8") as f:
                            f.write(json.dumps({**result, "retried": again}) + "\n")
                    print(f"{'retry ' if again else ''}{site}: {result['verdict']} {result['reason'][:160]}"
                          .encode("ascii", "replace").decode(), flush=True)
            if result["verdict"] in ("FAIL-BAR", "UNREAD"):
                down.add(site)

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(lambda members: group(members, False), groups.values()))
        for _ in range(discover.CAP + 2):  # a retry that succeeds may meet a first error further on
            asked.clear()
            if not offline:
                list(pool.map(lambda members: group(members, True), groups.values()))
            if not asked:
                break
    return sorted((done[n.removeprefix("www.")] for n in netlocs if n.removeprefix("www.") in done),
                  key=lambda r: r["site"])


def log_rows(cache: Path) -> list[dict]:
    """One row for every request sent, from the cached answers: no query strings."""
    rows = []
    for path in cache.glob("*.json"):
        try:
            got = json.loads(path.read_text(encoding="utf-8"))
        except OSError as e:  # a saved page a virus scanner has locked, say: its row is added from results.jsonl
            print(f"NOT IN THE ROWS, add by hand: {path.name} can't be read ({e.strerror})")
            continue
        p = urlparse(got["url"])
        rows.append({"host": p.netloc, "time": got["at"][:19], "status": got["status"] or got.get("error"),
                     "path": p.path or "/"})
    return sorted(rows, key=lambda r: (r["time"], r["host"], r["path"]))


def sample(netlocs: list[str], size: int, seed: int = SEED) -> list[str]:
    return random.Random(seed).sample(netlocs, size) if size else netlocs


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("list", "run", "log"))
    ap.add_argument("--export", type=Path, help="list: a folder holding foundations-<ST>.json.gz")
    ap.add_argument("--cache", type=Path, help="run, log: a folder outside the repository")
    ap.add_argument("--sample", type=int, help="run: this many sites, picked with --seed (0: every site)")
    ap.add_argument("--seed", type=int, default=SEED)
    ap.add_argument("--workers", type=int, default=16)
    ap.add_argument("--offline", action="store_true", help="run: judge cached answers only, asking nothing")
    args = ap.parse_args(argv)
    if args.what == "list":
        if not args.export:
            ap.error("list needs --export")
        rows, counts = build_list(args.export)
        with LIST.open("w", encoding="utf-8", newline="") as f:
            csv.writer(f, lineterminator="\n").writerows([("host", "state"), *rows])
        print(dict(counts))
        return
    if not args.cache or args.cache.resolve().is_relative_to(local.LOCAL.parent):
        ap.error("--cache must be a folder outside the repository")
    if args.what == "log":
        rows = log_rows(args.cache)
        have = set(LOG.read_text(encoding="utf-8").splitlines())
        new = [line for line in map(json.dumps, rows) if line not in have]
        with LOG.open("a", encoding="utf-8", newline="\n") as f:
            f.writelines(line + "\n" for line in new)
        print(f"{len(new)} requests added to {LOG}")
        return
    if args.sample is None:  # never the whole list by leaving a flag out
        ap.error("run needs --sample N (0 for every site)")
    with LIST.open(encoding="utf-8", newline="") as f:
        netlocs = [r["host"] for r in csv.DictReader(f)]
    started = time.monotonic()
    out = run(sample(netlocs, args.sample, args.seed), args.cache, args.workers, args.offline)
    print(dict(Counter(r["verdict"] for r in out)), f"{time.monotonic() - started:.0f}s")


if __name__ == "__main__":
    main()
