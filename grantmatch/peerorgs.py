"""Which recipients of a foundation's listed grants may be shown as "organizations like yours it funded".

A 990-PF's grant list mixes organizations with people, and a name alone can't always tell them apart ("Rita Welsh Adult Learning
Center", "Camp Ben Franken"). So a recipient is shown only when the whole data set vouches for it:
  1. at least MIN_FUNDERS different foundations list a grant to that name ("Salvation Army", "Mayo Clinic"), or
  2. every word of the name is a common word of recipient names: it appears in at least MIN_WORD_NAMES different recipient names
     (a surname or a given name used by one family's foundation is not).
Do NOT widen this to "ends in an organization word": that is how a person's namesake center got through.

export_web.py counts across every state's file, then marks each listed grant with "o": 1 when it passes. The site (web/src/prospectproof.ts)
shows a grant only when it carries "o": 1 and also passes its own name rules, so records without the mark show no peers.
"""
from __future__ import annotations

import re
from collections import defaultdict

MIN_FUNDERS = 3
MIN_WORD_NAMES = 50


def norm(name) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(name or "").lower()).strip()


def org_key(name) -> str:
    """A name as it is compared with the IRS master file: "&" as "and", no leading "the", no company ending."""
    n = re.sub(r"^the ", "", norm(str(name or "").replace("&", " and ")))
    return re.sub(r"(?: (?:inc|incorporated|corp|corporation|co|ltd|llc))+$", "", n)


def recipient(grant: dict) -> str:
    return norm(grant.get("to") or grant.get("_to"))


class PeerOrgs:
    def __init__(self) -> None:
        self.funders: dict[str, set[str]] = defaultdict(set)
        self.words: set[str] | None = None

    def add(self, ein, grants) -> None:
        for g in grants or []:
            if isinstance(g, dict) and (n := recipient(g)):
                self.funders[n].add(str(ein))

    def freeze(self) -> "PeerOrgs":
        count: dict[str, int] = defaultdict(int)
        for n in self.funders:
            for w in set(n.split()):
                count[w] += 1
        self.words = {w for w, c in count.items() if c >= MIN_WORD_NAMES}
        return self

    def ok(self, name) -> bool:
        if self.words is None:
            raise RuntimeError("freeze() first")
        n = norm(name)
        if not n:
            return False
        if len(self.funders.get(n, ())) >= MIN_FUNDERS:
            return True
        return all(w in self.words for w in n.split())

    def mark(self, rec: dict) -> int:
        """Set "o": 1 on each listed grant that passes (and clear it on one that doesn't). Returns how many pass."""
        n = 0
        for g in rec.get("sample_grants") or []:
            if not isinstance(g, dict):
                continue
            if self.ok(recipient(g)):
                g["o"] = 1
                n += 1
            else:
                g.pop("o", None)
        return n
