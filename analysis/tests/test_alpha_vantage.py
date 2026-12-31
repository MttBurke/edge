"""Tests for the Alpha Vantage provider using a mocked transport.

Covers: parsing, adjustment labelling, caching (no redundant downloads),
rate-limit tracking and exhaustion, transient retry/backoff, and the
never-fabricate-on-failure rule.
"""

from __future__ import annotations

import time

import pytest

from conftest import FakeTransport, make_settings
from edge.data.alpha_vantage import AlphaVantageProvider
from edge.data.cache import ResponseCache
from edge.data.errors import (
    ConfigurationError,
    InvalidResponseError,
    RateLimitExceeded,
    TransientProviderError,
)
from edge.data.models import ADJUSTMENT_UNADJUSTED
from edge.data.rate_limit import RateLimiter

NO_SLEEP = lambda _s: None  # noqa: E731 - test no-op for backoff sleeps

SAMPLE_TS = {
    "Meta Data": {"1. Information": "Daily Prices (open, high, low, close)"},
    "Time Series (Daily)": {
        "2024-01-03": {"1. open": "100.0", "2. high": "105.0", "3. low": "99.0",
                       "4. close": "104.0", "5. adjusted close": "104.0", "6. volume": "1000"},
        "2024-01-02": {"1. open": "98.0", "2. high": "101.0", "3. low": "97.0",
                       "4. close": "100.0", "5. adjusted close": "100.0", "6. volume": "800"},
    },
}

SAMPLE_SEARCH = {
    "bestMatches": [
        {"1. symbol": "VOD", "2. name": "Vodafone Group Plc", "3. type": "Equity",
         "4. region": "United Kingdom", "7. currency": None,
         "8. currency": "GBP", "9. matchType": "0.0000"},
    ]
}


def build_provider(settings, transport, max_per_day=25, limiter=None):
    return AlphaVantageProvider(
        settings=settings,
        transport=transport,
        cache=ResponseCache(settings.cache_dir),
        limiter=limiter or RateLimiter(settings.rate_limit_path, max_per_day=max_per_day),
        max_retries=3,
        backoff_base=1.0,
        sleep=NO_SLEEP,
    )


# -- parsing --------------------------------------------------------------


def test_fetch_daily_ohlcv_parses_bars(settings):
    t = FakeTransport([(200, SAMPLE_TS)])
    p = build_provider(settings, t)
    series = p.fetch_daily_ohlcv("vod", outputsize="compact")

    assert series.symbol == "VOD"  # normalised to upper
    assert series.provider == "alpha_vantage"
    assert series.adjustment == ADJUSTMENT_UNADJUSTED
    assert len(series.bars) == 2
    # Prices stay decimal strings, not floats.
    assert isinstance(series.bars[0].close, str)
    assert series.bars[0].close == "104.0"
    assert series.bars[0].volume == 1000
    assert series.bars[0].adjustment == ADJUSTMENT_UNADJUSTED
    # Newest first.
    assert series.bars[0].date == "2024-01-03"
    assert series.bars[1].date == "2024-01-02"
    # The request used the right function + outputsize.
    assert t.calls[0][1]["function"] == "TIME_SERIES_DAILY"
    assert t.calls[0][1]["symbol"] == "VOD"
    assert t.calls[0][1]["outputsize"] == "compact"


def test_lookup_symbol_parses_matches(settings):
    t = FakeTransport([(200, SAMPLE_SEARCH)])
    p = build_provider(settings, t)
    matches = p.lookup_symbol("vodafone")
    assert len(matches) == 1
    assert matches[0].symbol == "VOD"
    assert matches[0].currency == "GBP"
    assert t.calls[0][1]["function"] == "SYMBOL_SEARCH"


def test_lookup_empty_query_makes_no_request(settings):
    t = FakeTransport([])
    p = build_provider(settings, t)
    assert p.lookup_symbol("   ") == []
    assert t.calls == []


# -- never fabricate on failure -------------------------------------------


def test_missing_time_series_raises(settings):
    t = FakeTransport([(200, {"Error Message": "Invalid symbol."})])
    p = build_provider(settings, t)
    with pytest.raises(InvalidResponseError):
        p.fetch_daily_ohlcv("BOGUS")


def test_no_time_series_key_raises(settings):
    # A 200 body with no usable series must not return empty-as-success.
    t = FakeTransport([(200, {"Meta Data": {}})])
    p = build_provider(settings, t)
    with pytest.raises(InvalidResponseError):
        p.fetch_daily_ohlcv("VOD")


def test_invalid_outputsize_raises(settings):
    t = FakeTransport([])
    p = build_provider(settings, t)
    with pytest.raises(InvalidResponseError):
        p.fetch_daily_ohlcv("VOD", outputsize="huge")


def test_premium_note_raises_rate_limit(settings):
    body = {"Note": "Thank you for using Alpha Vantage! Our standard API "
                    "call frequency is 25 requests per day..."}
    t = FakeTransport([(200, body)])
    p = build_provider(settings, t)
    with pytest.raises(RateLimitExceeded):
        p.fetch_daily_ohlcv("VOD")


# -- caching (no redundant downloads) -------------------------------------


def test_identical_request_is_cached(settings):
    # Two calls with the same params hit the transport only once.
    t = FakeTransport([(200, SAMPLE_TS), (200, SAMPLE_TS)])
    p = build_provider(settings, t)
    p.fetch_daily_ohlcv("VOD")
    p.fetch_daily_ohlcv("VOD")
    assert len(t.calls) == 1


def test_different_symbol_is_not_cached(settings):
    t = FakeTransport([(200, SAMPLE_TS), (200, SAMPLE_TS)])
    p = build_provider(settings, t)
    p.fetch_daily_ohlcv("VOD")
    p.fetch_daily_ohlcv("MSFT")
    assert len(t.calls) == 2
    assert t.calls[0][1]["symbol"] == "VOD"
    assert t.calls[1][1]["symbol"] == "MSFT"


# -- rate limiting ---------------------------------------------------------


def test_rate_limit_records_each_request(settings):
    t = FakeTransport([(200, SAMPLE_TS)])
    limiter = RateLimiter(settings.rate_limit_path, max_per_day=25)
    p = build_provider(settings, t, limiter=limiter)
    p.fetch_daily_ohlcv("VOD")
    assert limiter.remaining() == 24


def test_rate_limit_exhaustion_blocks_before_request(settings):
    # Pre-fill the budget, then the next call must raise without calling transport.
    limiter = RateLimiter(settings.rate_limit_path, max_per_day=2)
    limiter.record(2)
    t = FakeTransport([])  # any call would blow up
    p = build_provider(settings, t, limiter=limiter)
    with pytest.raises(RateLimitExceeded):
        p.fetch_daily_ohlcv("VOD")
    assert t.calls == []


def test_retry_then_success(settings):
    # First call 503 (transient), second succeeds.
    t = FakeTransport([(503, {}), (200, SAMPLE_TS)])
    p = build_provider(settings, t)
    series = p.fetch_daily_ohlcv("VOD")
    assert len(series.bars) == 2
    assert len(t.calls) == 2


def test_429_is_retried_as_transient(settings):
    t = FakeTransport([(429, {}), (200, SAMPLE_TS)])
    p = build_provider(settings, t)
    series = p.fetch_daily_ohlcv("VOD")
    assert len(t.calls) == 2


def test_persistent_transient_failure_raises(settings):
    t = FakeTransport([(500, {})] * 3)
    p = build_provider(settings, t)
    with pytest.raises(TransientProviderError):
        p.fetch_daily_ohlcv("VOD")
    assert len(t.calls) == 3  # exhausted retries


def test_4xx_permanent_failure_does_not_retry(settings):
    t = FakeTransport([(401, {"Error Message": "bad key"})])
    p = build_provider(settings, t)
    with pytest.raises(InvalidResponseError):
        p.fetch_daily_ohlcv("VOD")
    assert len(t.calls) == 1  # no retry on 401


# -- backoff sleeps --------------------------------------------------------


def test_backoff_sleeps_between_retries(settings):
    slept = []
    t = FakeTransport([(500, {}), (500, {}), (200, SAMPLE_TS)])
    p = AlphaVantageProvider(
        settings=settings,
        transport=t,
        cache=ResponseCache(settings.cache_dir),
        limiter=RateLimiter(settings.rate_limit_path, max_per_day=25),
        max_retries=3,
        backoff_base=2.0,
        sleep=slept.append,
    )
    p.fetch_daily_ohlcv("VOD")
    # Exponential: 2^0 then 2^1 between the three attempts.
    assert slept == [1.0, 2.0]


# -- config ----------------------------------------------------------------


def test_missing_api_key_raises():
    from edge.data.config import load_settings

    with pytest.raises(ConfigurationError):
        load_settings(env={})
