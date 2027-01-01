"""Tests for the ingestion CLI: symbol handling, watchlist file, failure tally."""

from __future__ import annotations

import json
from typing import Optional

import pytest

from conftest import FakeTransport, make_settings
from edge.data import cli
from edge.data.alpha_vantage import AlphaVantageProvider
from edge.data.errors import IngestionClientError
from edge.data.ingestion import IngestionClient
from edge.data.models import FundamentalFact
from edge.data.rate_limit import RateLimiter
from edge.data.cache import ResponseCache


class _StubFundamentalProvider:
    """Stand-in for SecEdgarProvider in CLI tests that don't fetch fundamentals."""

    name = "sec_edgar"

    def __init__(self, fact: Optional[FundamentalFact] = None) -> None:
        self._fact = fact

    def lookup_symbol(self, query: str) -> list:
        return []

    def fetch_fundamentals(self, symbol: str) -> FundamentalFact:
        if self._fact is None:
            raise AssertionError("fetch_fundamentals not expected in this test")
        return self._fact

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
        return settings, provider, _StubFundamentalProvider(), client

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
        return settings, provider, _StubFundamentalProvider(), IngestionClient(settings, transport=lambda *a: (200, {}))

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
        return settings, provider, _StubFundamentalProvider(), IngestionClient(settings, transport=lambda *a: (200, {}))

    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["BOGUS"])
    assert rc == 1


SAMPLE_FACT = FundamentalFact(
    symbol="AAPL",
    provider="sec_edgar",
    retrieved_at=1_700_000_000,
    report_date="2024-09-28",
    period_type="10-K",
    fiscal_year=2024,
    fiscal_period="FY",
    source_url="https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0000320193",
    revenue="391035000000",
    net_income="93736000000",
    total_assets="352755000000",
    total_liabilities="302083000000",
    shareholders_equity="50672000000",
    operating_cash_flow="110543000000",
    shares_outstanding="15304284000",
    earnings_per_share_basic="5.93",
)


def test_fundamentals_push_sends_camel_case_payload(tmp_path, monkeypatch, capsys):
    sent = {}

    def fake_build():
        settings = make_settings()
        price_provider = _StubFundamentalProvider()  # unused in --fundamentals mode
        fundamental_provider = _StubFundamentalProvider(SAMPLE_FACT)
        push = lambda url, headers, body: sent.update(body) or (200, {"ok": True})
        client = IngestionClient(settings, transport=push)
        return settings, price_provider, fundamental_provider, client


    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["--fundamentals", "AAPL"])
    assert rc == 0
    assert sent["symbol"] == "AAPL"
    assert sent["provider"] == "sec_edgar"
    assert sent["retrievedAt"] == 1_700_000_000
    assert sent["reportDate"] == "2024-09-28"
    assert sent["periodType"] == "10-K"
    assert sent["revenue"] == "391035000000"
    assert "pushed fundamentals" in capsys.readouterr().out


def test_fundamentals_push_failure_tallied(monkeypatch):
    def fake_build():
        settings = make_settings()
        price_provider = _StubFundamentalProvider()  # unused in --fundamentals mode
        fundamental_provider = _StubFundamentalProvider(SAMPLE_FACT)
        push = lambda url, headers, body: (_ for _ in ()).throw(
            IngestionClientError("upstream rejected")
        )
        client = IngestionClient(settings, transport=push)
        return settings, price_provider, fundamental_provider, client


    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["--fundamentals", "AAPL"])
    assert rc == 1


def test_fundamentals_not_pushed_with_no_push(tmp_path, monkeypatch, capsys):
    fetched = {}

    def fake_build():
        settings = make_settings()
        price_provider = _StubFundamentalProvider()  # unused in --fundamentals mode
        fundamental_provider = _StubFundamentalProvider(SAMPLE_FACT)
        client = IngestionClient(settings)
        return settings, price_provider, fundamental_provider, client


    monkeypatch.setattr(cli, "_build", fake_build)
    rc = cli.main(["--fundamentals", "--no-push", "AAPL"])
    assert rc == 0
    out = capsys.readouterr().out
    assert "2024-09-28" in out
    assert "(not pushed)" in out
