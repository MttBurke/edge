"""Tests for the SEC EDGAR provider: parsing, error shapes, retries."""

from __future__ import annotations

import pytest

from edge.data.config import Settings
from edge.data.errors import (
    ConfigurationError,
    InvalidResponseError,
    TransientProviderError,
)
from edge.data.sec_edgar import SecEdgarProvider, _GAAP_CONCEPTS


class _FakeCache:
    def __init__(self) -> None:
        self.store: dict = {}

    def get(self, key: str):
        return self.store.get(key)

    def set(self, key: str, payload: dict) -> None:
        self.store[key] = payload


class _FakeLimiter:
    def check(self) -> None:
        pass

    def record(self) -> None:
        pass


def _make_settings(**overrides) -> Settings:
    base = dict(
        alpha_vantage_api_key="KEY",
        alpha_vantage_base_url="https://www.alphavantage.co/query",
        max_requests_per_day=25,
        cache_dir=".cache/test",
        rate_limit_path=".cache/test/rate.json",
        ingestion_api_url="https://example.test/ingest/prices",
        ingestion_api_fundamentals_url="https://example.test/ingest/fundamentals",
        ingestion_api_token="TOKEN",
        sec_user_agent="EDGE Test (mailto:test@example.com)",
    )
    base.update(overrides)
    return Settings(**base)


class _Transport:
    """Programmed (url, headers) -> (status, body). Records every call."""

    def __init__(self, responses) -> None:
        self._responses = list(responses)
        self.calls: list = []

    def __call__(self, url: str, headers: dict):
        self.calls.append((url, dict(headers)))
        if not self._responses:
            raise AssertionError(f"Transport: no programmed response for {url}")
        item = self._responses.pop(0)
        if callable(item):
            return item(url, headers)
        return item


_TICKERS = {
    "AAPL": {"cik_str": 320193, "ticker": "AAPL", "title": "Apple Inc."},
    "MSFT": {"cik_str": 789019, "ticker": "MSFT", "title": "Microsoft Corp."},
}

_COMPANY_FACTS = {
    "entityName": "Apple Inc.",
    "facts": {
        "us-gaap": {
            "Revenues": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 391035000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                        {"end": "2024-06-29", "val": 90000000000, "form": "10-Q", "fy": 2024, "fp": "Q3"},
                    ]
                }
            },
            "NetIncomeLoss": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 93736000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "Assets": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 352755000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "Liabilities": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 302083000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "StockholdersEquity": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 50672000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "OperatingCashFlow": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 110543000000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "CommonStockSharesOutstanding": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 15304284000, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
            "EarningsPerShareBasic": {
                "units": {
                    "USD": [
                        {"end": "2024-09-28", "val": 5.93, "form": "10-K", "fy": 2024, "fp": "FY"},
                    ]
                }
            },
        }
    },
}


def _provider(settings=None, transport=None, max_retries=3):
    return SecEdgarProvider(
        settings or _make_settings(),
        transport=transport,
        cache=_FakeCache(),
        limiter=_FakeLimiter(),
        max_retries=max_retries,
        sleep=lambda _s: None,
    )


def test_fetch_fundamentals_parses_latest_10k(monkeypatch):
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"], "MSFT": _TICKERS["MSFT"]}),
        (200, _COMPANY_FACTS),
    ])
    fact = _provider(transport=transport).fetch_fundamentals("AAPL")

    assert fact.symbol == "AAPL"
    assert fact.provider == "sec_edgar"
    assert fact.report_date == "2024-09-28"
    assert fact.period_type == "10-K"
    assert fact.fiscal_year == 2024
    assert fact.fiscal_period == "FY"
    assert fact.revenue == "391035000000"
    assert fact.net_income == "93736000000"
    assert fact.total_assets == "352755000000"
    assert fact.total_liabilities == "302083000000"
    assert fact.shareholders_equity == "50672000000"
    assert fact.operating_cash_flow == "110543000000"
    assert fact.shares_outstanding == "15304284000"
    assert fact.earnings_per_share_basic == "5.93"
    assert "CIK=0000320193" in fact.source_url
    # Numeric SEC values are emitted as decimal strings, never floats.
    assert isinstance(fact.revenue, str)
    assert isinstance(fact.earnings_per_share_basic, str)
    # The transport was sent the configured User-Agent.
    assert all(h.get("User-Agent") == "EDGE Test (mailto:test@example.com)"
               for _, h in transport.calls)


def test_fetch_fundamentals_falls_back_to_latest_10q():
    facts_10q_only = {
        "entityName": "Apple Inc.",
        "facts": {
            "us-gaap": {
                concept: {"units": {"USD": [
                    {"end": "2024-06-29", "val": 90000000000, "form": "10-Q", "fy": 2024, "fp": "Q3"},
                ]}}
                for concept in _GAAP_CONCEPTS
            }
        },
    }
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"]}),
        (200, facts_10q_only),
    ])
    fact = _provider(transport=transport).fetch_fundamentals("AAPL")

    assert fact.report_date == "2024-06-29"
    assert fact.period_type == "10-Q"
    assert fact.fiscal_year == 2024
    assert fact.fiscal_period == "Q3"
    assert fact.revenue == "90000000000"


def test_fetch_fundamentals_unknown_symbol_raises():
    transport = _Transport([(200, {"MSFT": _TICKERS["MSFT"]})])
    with pytest.raises(InvalidResponseError, match="not found in SEC EDGAR"):
        _provider(transport=transport).fetch_fundamentals("ZZZZ")


def test_fetch_fundamentals_empty_symbol_raises():
    with pytest.raises(InvalidResponseError, match="Symbol must be non-empty"):
        _provider().fetch_fundamentals("   ")


def test_fetch_fundamentals_no_reports_raises():
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"]}),
        (200, {"entityName": "Apple Inc.", "facts": {}}),
    ])
    with pytest.raises(InvalidResponseError, match="No usable financial reports"):
        _provider(transport=transport).fetch_fundamentals("AAPL")


def test_missing_user_agent_raises_configuration_error():
    settings = _make_settings(sec_user_agent="")
    with pytest.raises(ConfigurationError, match="EDGE_SEC_USER_AGENT"):
        _provider(settings=settings)._headers()


def test_http_429_is_retried_then_transient_error():
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"]}),
        (429, {"error": "rate limited"}),
        (429, {"error": "rate limited"}),
        (429, {"error": "rate limited"}),
    ])
    with pytest.raises(TransientProviderError, match="HTTP 429"):
        _provider(transport=transport, max_retries=3).fetch_fundamentals("AAPL")
    # Initial ticker request + three 429 attempts.
    assert len(transport.calls) == 4


def test_http_500_is_retried_then_succeeds():
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"]}),
        (500, {"error": "broken"}),
        (200, _COMPANY_FACTS),
    ])
    fact = _provider(transport=transport, max_retries=3).fetch_fundamentals("AAPL")
    assert fact.report_date == "2024-09-28"


def test_non_200_non_429_raises_invalid_response_without_retry():
    transport = _Transport([
        (200, {"AAPL": _TICKERS["AAPL"]}),
        (404, {"error": "not found"}),
    ])
    with pytest.raises(InvalidResponseError, match="HTTP 404"):
        _provider(transport=transport, max_retries=3).fetch_fundamentals("AAPL")
    assert len(transport.calls) == 2  # no retries for 404


def test_lookup_symbol_substring_match_capped_at_ten():
    many = {f"TICK{i:02d}": {"cik_str": i, "ticker": f"TICK{i:02d}", "title": f"Co {i}"}
            for i in range(15)}
    transport = _Transport([(200, many)])
    results = _provider(transport=transport).lookup_symbol("TICK")

    symbols = [r.symbol for r in results]
    assert len(results) == 10
    assert all("TICK" in s for s in symbols)
    assert all(r.region == "US" and r.currency == "USD" for r in results)


def test_lookup_symbol_empty_query_returns_empty():
    assert _provider().lookup_symbol("") == []
    assert _provider().lookup_symbol("   ") == []
