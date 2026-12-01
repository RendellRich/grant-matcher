"""Words nonprofits use for the same thing (dyslexia, literacy, reading), for the key word match.

The groups live in web/src/synonyms.json so the browser and Python read the same words and score alike.
A group the text speaks of in other words than the key words earns SYNONYM_WEIGHT of its best key word's credit, once.
Group words are matched as whole words (with an optional plural s), so a short term never matches inside a longer word.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from pathlib import Path

SYNONYMS = Path(__file__).resolve().parent.parent / "web" / "src" / "synonyms.json"
# A related group counts this much of an exact hit on its best key word, so synonyms help but never swamp a match.
SYNONYM_WEIGHT = 0.5


def stem(word: str) -> str:
    """The word as the matcher looks for it: lower case, a plural s taken off a long word (same as _keyword_hits)."""
    k = word.strip().lower()
    return k[:-1] if k.endswith("s") and len(k) > 4 else k


@lru_cache(maxsize=1)
def _groups() -> tuple[tuple[str, ...], ...]:
    groups = json.loads(SYNONYMS.read_text(encoding="utf-8"))["groups"]
    return tuple(tuple(t.strip().lower() for t in g["terms"] if t.strip()) for g in groups)


@lru_cache(maxsize=1)
def _index() -> dict[str, int]:
    """Each term's stem mapped to its group's number (a term is in one group only)."""
    out: dict[str, int] = {}
    for n, terms in enumerate(_groups()):
        for t in terms:
            out.setdefault(stem(t), n)
    return out


def group_of(keyword: str) -> int | None:
    """The number of the group a key word belongs to, or None."""
    return _index().get(stem(keyword))


@lru_cache(maxsize=None)
def _pattern(term: str) -> re.Pattern:
    return re.compile(r"\b" + re.escape(stem(term)) + r"s?\b")


def group_hit(group: int, text_lower: str) -> bool:
    """Whether the (lower case) text has any word of the group, as a whole word."""
    return any(_pattern(t).search(text_lower) for t in _groups()[group])


def synonyms_of(keyword: str) -> tuple[str, ...]:
    """The other words in the key word's group, or none."""
    g = group_of(keyword)
    return () if g is None else tuple(t for t in _groups()[g] if stem(t) != stem(keyword))
