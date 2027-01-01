"""Shared fixtures and a fake transport for provider tests."""

from __future__ import annotations

import pytest

from edge.data.config import Settings


def make_settings(**overrides) -> Settings:
    base = dict(
        alpha_vantage_api_key="TESTKEY",
        alpha_vantage_base_url="https://www.alphavantage.co/query",
        max_requests_per_day=25,
        cache_dir=".cache/test",
        rate_limit_path=".cache/test/rate.json",
        ingestion_api_url="https://example.test/ingest/prices",
        ingestion_api_fundamentals_url="https://example.test/ingest/fundamentals",
        ingestion_api_token="SHARED_SECRET",
        sec_user_agent="test-agent@example.com",
    )
    base.update(overrides)
    return Settings(**base)


class FakeTransport:
    """Records calls and returns programmed responses.

    Program a list of (status, body) tuples; each call pops the next one.
    A callable can be supplied instead for dynamic behaviour.
    """

    def __init__(self, responses=None):
        self._responses = list(responses or [])
        self.calls = []  # list of (url, params)

    def __call__(self, url, params):
        self.calls.append((url, dict(params)))
        if self._responses:
            item = self._responses.pop(0)
        else:
            raise AssertionError("FakeTransport: no more programmed responses")
        if callable(item):
            return item(url, params)
        return item


@pytest.fixture
def settings(tmp_path):
    return make_settings(
        cache_dir=str(tmp_path / "cache"),
        rate_limit_path=str(tmp_path / "rate.json"),
    )
