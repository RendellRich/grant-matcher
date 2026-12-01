"""Words nonprofits use for the same thing (dyslexia, literacy, reading), for the key word match.

The groups live in web/src/synonyms.json so the browser and Python read the same words and score alike.
A key word the text lacks still earns SYNONYM_WEIGHT of its credit when the text has one of its group's words.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

SYNONYMS = Path(__file__).resolve().parent.parent / "web" / "src" / "synonyms.json"
# A related word counts this much of an exact one, so a synonym can help a match but never swamp it.
SYNONYM_WEIGHT = 0.5


def stem(word: str) -> str:
    """The word as the matcher looks for it: lower case, a plural s taken off a long word (same as _keyword_hits)."""
    k = word.strip().lower()
    return k[:-1] if k.endswith("s") and len(k) > 4 else k


@lru_cache(maxsize=1)
def _index() -> dict[str, tuple[str, ...]]:
    """Each term's stem mapped to the other terms in its groups."""
    groups = json.loads(SYNONYMS.read_text(encoding="utf-8"))["groups"]
    out: dict[str, list[str]] = {}
    for g in groups:
        terms = [t.strip().lower() for t in g["terms"] if t.strip()]
        for t in terms:
            bucket = out.setdefault(stem(t), [])
            for other in terms:
                if stem(other) != stem(t) and other not in bucket:
                    bucket.append(other)
    return {k: tuple(v) for k, v in out.items()}


def synonyms_of(keyword: str) -> tuple[str, ...]:
    """The other words that mean what the key word means, or none."""
    return _index().get(stem(keyword), ())
