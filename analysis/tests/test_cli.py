"""Tests for the ingestion CLI: symbol handling, watchlist file, failure tally."""

from __future__ import annotations

import json

import pytest

from conftest import FakeTransport, make_settings
from edge.data import cli
from edge.data.alpha_vantage import AlphaVantageProvider
from edge.data.ingestion import IngestionClient
from edge.data.rate_limit import RateLimiter
from edge.data.cache import ResponseCache

SAMPLE_TS = {
    "Time Series (Daily)": {
        "2024-01-03": {"1. open": "1", "2. high": "2", "3. low": "0.5",
                       "4. close": "1.5", "6. volume": "10"},
    }
}


def test_watchlist_file_dedupes_and_uppercases(tmp_path, monkeypatch):
    wl = tmp_path / "wl.json"
    wl.write_text(json.dumps({"symbols": ["vod", "VOD", "aapl "]}))

    calls = {"n": 0}

    def fake_build():
        settings = make_settings()
        # VOD and AAPL are distinct symbols, so two fetches are needed.
        transport = FakeTransport([(200, SAMPLE_TS), (200, SAMPLE_TS)])
        provider = AlphaVantageProvider(
            settings=settings, transport=transport,
            cache=ResponseCache(settings.cache_dir),
            limiter=RateLimiter(settings.rate_limit_path, max_per_day=25),
            sleep=lambda _s: None,
        )
        # A push transport that always succeeds.
        push = lambda url, headers, body: (200, {"ingested": len(body["bars"])})
        client = IngestionClient(settings, transport=push)
        return settings, provider, client

    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["--watchlist-file", str(wl)])
    assert rc == 0


def test_lookup_mode(tmp_path, monkeypatch, capsys):
    def fake_build():
        settings = make_settings()
        transport = FakeTransport([(200, {"bestMatches": [
            {"1. symbol": "VOD", "2. name": "Vodafone", "3. type": "Equity",
             "4. region": "UK", "8. currency": "GBP", "9. matchType": "0"}]})])
        provider = AlphaVantageProvider(
            settings=settings, transport=transport,
            cache=ResponseCache(settings.cache_dir),
            limiter=RateLimiter(settings.rate_limit_path, max_per_day=25),
            sleep=lambda _s: None,
        )
        return settings, provider, IngestionClient(settings, transport=lambda *a: (200, {}))

    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["--lookup", "vodafone"])
    assert rc == 0
    assert "VOD" in capsys.readouterr().out


def test_provider_failure_tallied(monkeypatch):
    def fake_build():
        settings = make_settings()
        # Empty time series -> InvalidResponseError for the one symbol.
        transport = FakeTransport([(200, {"Error Message": "Invalid symbol."})])
        provider = AlphaVantageProvider(
            settings=settings, transport=transport,
            cache=ResponseCache(settings.cache_dir),
            limiter=RateLimiter(settings.rate_limit_path, max_per_day=25),
            sleep=lambda _s: None,
        )
        return settings, provider, IngestionClient(settings, transport=lambda *a: (200, {}))

    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["BOGUS"])
    assert rc == 1
