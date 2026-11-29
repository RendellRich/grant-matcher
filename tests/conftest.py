import time
from types import SimpleNamespace

import pytest

from grantmatch import cycles


@pytest.fixture(autouse=True)
def cycles_clock(monkeypatch):
    """No test waits out the real gap between requests (cycles.wait_turn): cycles gets a clock that jumps instead."""
    now = [1000.0]
    monkeypatch.setattr(cycles, "time", SimpleNamespace(
        time=time.time, monotonic=lambda: now[0], sleep=lambda s: now.__setitem__(0, now[0] + s)))
    monkeypatch.setattr(cycles, "_last_turn", {})
