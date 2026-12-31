"""Alpha Vantage market-data provider.

Design notes (see docs/market-data-providers.md for the user-facing version):

- Uses TIME_SERIES_DAILY (raw/unadjusted OHLCV) and SYMBOL_SEARCH.
- The transport is injected: `transport(url, params) -> (status_code, body_dict)`.
  In production this wraps `requests`; in tests it is a fake, so no HTTP and no
  network mocking library is required.
- Every request checks the daily rate budget *before* spending it, caches the
  response, and retries transient failures (network, 5xx, 429) with backoff.
- Alpha Vantage's free tier returns raw prices, so adjustment is recorded as
  "unadjusted". We never assume full history or adjusted prices are available.
- On any failure we raise; we never substitute fabricated data.
"""

from __future__ import annotations

import time
from typing import Callable, Optional

from .cache import ResponseCache, make_cache_key
from .config import Settings
from .errors import (
    ConfigurationError,
    InvalidResponseError,
    RateLimitExceeded,
    TransientProviderError,
)
from .models import (
    ADJUSTMENT_UNADJUSTED,
    OHLCVBar,
    PriceSeries,
    SymbolMatch,
)
from .rate_limit import RateLimiter

# A transport takes (url, params) and returns (status_code, parsed_json_dict).
Transport = Callable[[str, dict], "tuple[int, dict]"]


def _requests_transport(url: str, params: dict) -> "tuple[int, dict]":
    """Default transport using requests. Imported lazily so tests need no HTTP."""
    import requests  # imported here to keep the module import-light

    resp = requests.get(url, params=params, timeout=30)
    try:
        body = resp.json()
    except ValueError as exc:
        raise InvalidResponseError(f"Non-JSON response from provider: {exc}") from exc
    return resp.status_code, body


class AlphaVantageProvider:
    """Alpha Vantage implementation of the MarketDataProvider interface."""

    name = "alpha_vantage"

    def __init__(
        self,
        settings: Settings,
        transport: Optional[Transport] = None,
        cache: Optional[ResponseCache] = None,
        limiter: Optional[RateLimiter] = None,
        max_retries: int = 3,
        backoff_base: float = 2.0,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._settings = settings
        self._transport = transport or _requests_transport
        self._cache = cache or ResponseCache(settings.cache_dir)
        self._limiter = limiter or RateLimiter(
            settings.rate_limit_path, max_per_day=settings.max_requests_per_day
        )
        self._max_retries = max_retries
        self._backoff_base = backoff_base
        self._sleep = sleep

    # -- internal request machinery ---------------------------------------

    def _request(self, params: dict) -> dict:
        """Make a single cached, rate-limited, retried GET. Returns the body."""
        url = self._settings.alpha_vantage_base_url
        cache_key = make_cache_key(url, params, self._settings.alpha_vantage_api_key)

        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        # Spend-budget check happens once, before we hit the network.
        self._limiter.check()

        full_params = dict(params)
        full_params["apikey"] = self._settings.alpha_vantage_api_key

        last_error: Optional[Exception] = None
        for attempt in range(self._max_retries):
            try:
                status, body = self._transport(url, full_params)
            except TransientProviderError as exc:
                last_error = exc
                self._sleep(self._backoff_base ** attempt)
                continue
            except Exception as exc:  # network-layer errors are transient
                last_error = TransientProviderError(f"Transport error: {exc}")
                self._sleep(self._backoff_base ** attempt)
                continue

            if status == 429 or status >= 500:
                last_error = TransientProviderError(f"Provider returned HTTP {status}")
                self._limiter.record()
                self._sleep(self._backoff_base ** attempt)
                continue

            if status != 200:
                # 4xx other than 429 is a permanent failure (bad key, bad symbol).
                self._limiter.record()
                raise InvalidResponseError(
                    f"Provider returned HTTP {status}: {body!r}"[:300]
                )

            # Success (or an API-level error we detect below).
            self._limiter.record()
            self._guard_api_error(body)
            self._cache.set(cache_key, body)
            return body

        raise last_error or TransientProviderError("Provider request failed")

    @staticmethod
    def _guard_api_error(body: dict) -> None:
        """Raise if the body is one of Alpha Vantage's error/note shapes."""
        if not isinstance(body, dict):
            raise InvalidResponseError(f"Expected JSON object, got {type(body).__name__}")
        # Rate-limit notice embedded in an otherwise-200 response.
        note = body.get("Note") or body.get("Information")
        if note and ("premium" in str(note).lower() or "api call volume" in str(note).lower()
                     or "25" in str(note)):
            raise RateLimitExceeded(f"Alpha Vantage: {note}")
        if "Error Message" in body:
            raise InvalidResponseError(f"Alpha Vantage error: {body['Error Message']}")
        if "Invalid API call" in body.get("Note", "") or "Invalid API call" in str(body):
            raise InvalidResponseError(f"Alpha Vantage: {body}")

    # -- public interface -------------------------------------------------

    def lookup_symbol(self, query: str) -> list[SymbolMatch]:
        if not query or not query.strip():
            return []
        body = self._request(
            {"function": "SYMBOL_SEARCH", "keywords": query.strip()}
        )
        return self._parse_symbol_search(body)

    def fetch_daily_ohlcv(self, symbol: str, outputsize: str = "compact") -> PriceSeries:
        if not symbol or not symbol.strip():
            raise InvalidResponseError("Symbol must be non-empty")
        if outputsize not in ("compact", "full"):
            raise InvalidResponseError(f"Invalid outputsize: {outputsize!r}")

        body = self._request(
            {
                "function": "TIME_SERIES_DAILY",
                "symbol": symbol.strip().upper(),
                "outputsize": outputsize,
            }
        )
        return self._parse_time_series(body, symbol.strip().upper(), outputsize)

    # -- parsers ----------------------------------------------------------

    def _parse_symbol_search(self, body: dict) -> list[SymbolMatch]:
        matches = body.get("bestMatches")
        if matches is None:
            # Empty/absent bestMatches is a valid "no results", not an error.
            return []
        results: list[SymbolMatch] = []
        for m in matches:
            results.append(
                SymbolMatch(
                    symbol=m.get("1. symbol", ""),
                    name=m.get("2. name", ""),
                    type=m.get("3. type", ""),
                    region=m.get("4. region", ""),
                    currency=m.get("8. currency") or None,
                    exchange=m.get("9. matchType") or None,
                )
            )
        return results

    def _parse_time_series(
        self, body: dict, symbol: str, outputsize: str
    ) -> PriceSeries:
        series = body.get("Time Series (Daily)")
        if not series or not isinstance(series, dict):
            # No data for this symbol/outputsize. Raise rather than return empty.
            raise InvalidResponseError(
                f"No daily time series in provider response for {symbol!r} "
                f"(available keys: {sorted(body.keys())})"
            )

        bars: list[OHLCVBar] = []
        for date_str, row in series.items():
            volume_raw = row.get("6. volume")
            volume: Optional[int] = None
            if volume_raw not in (None, "", "null", "NaN"):
                try:
                    volume = int(volume_raw)
                except (TypeError, ValueError):
                    volume = None
            bars.append(
                OHLCVBar(
                    date=date_str,
                    open=str(row["1. open"]),
                    high=str(row["2. high"]),
                    low=str(row["3. low"]),
                    close=str(row["4. close"]),
                    volume=volume,
                    adjustment=ADJUSTMENT_UNADJUSTED,
                )
            )
        # Newest first, as the provider returns.
        bars.sort(key=lambda b: b.date, reverse=True)

        note = (
            "Free tier: raw/unadjusted daily prices only; full history and "
            "adjusted prices may be unavailable."
        )
        return PriceSeries(
            symbol=symbol,
            provider=self.name,
            retrieved_at=int(time.time()),
            adjustment=ADJUSTMENT_UNADJUSTED,
            bars=bars,
            outputsize=outputsize,
            note=note,
        )
