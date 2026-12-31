"""Tests for the daily rate limiter, including the UTC date rollover reset."""

from __future__ import annotations

from datetime import datetime, timezone

import pytest

from conftest import make_settings
from edge.data.errors import RateLimitExceeded
from edge.data.rate_limit import RateLimiter


class Clock:
    def __init__(self, dt):
        self.dt = dt

    def __call__(self):
        return self.dt


def make_limiter(tmp_path, max_per_day=25, start="2024-01-01T00:00:00+00:00"):
    clock = Clock(datetime.fromisoformat(start))
    return RateLimiter(
        str(tmp_path / "rate.json"), max_per_day=max_per_day, now=clock
    ), clock


def test_starts_at_full_budget(tmp_path):
    limiter, _ = make_limiter(tmp_path, max_per_day=25)
    assert limiter.remaining() == 25


def test_record_decrements_budget(tmp_path):
    limiter, _ = make_limiter(tmp_path)
    limiter.record(3)
    assert limiter.remaining() == 22


def test_exhaustion_raises(tmp_path):
    limiter, _ = make_limiter(tmp_path, max_per_day=2)
    limiter.record(2)
    with pytest.raises(RateLimitExceeded):
        limiter.check()


def test_resets_on_new_utc_day(tmp_path):
    limiter, clock = make_limiter(tmp_path, max_per_day=2)
    limiter.record(2)
    with pytest.raises(RateLimitExceeded):
        limiter.check()
    # Advance to the next UTC day -> budget resets.
    clock.dt = datetime.fromisoformat("2024-01-02T00:00:01+00:00")
    limiter.check()  # does not raise
    assert limiter.remaining() == 2


def test_persists_across_instances(tmp_path):
    limiter, _ = make_limiter(tmp_path, max_per_day=5)
    limiter.record(2)
    # A new limiter reading the same path sees the persisted count.
    limiter2, _ = make_limiter(tmp_path, max_per_day=5)
    assert limiter2.remaining() == 3
