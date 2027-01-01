"""SEC EDGAR fundamental-data provider.

Fetches company facts (XBRL) from https://data.sec.gov and ticker-to-CIK
mappings from https://www.sec.gov/files/company_tickers.json.

Design notes:

- The SEC requires a User-Agent header with contact information
  (https://www.sec.gov/os/accessing-edgar-data). Set EDGE_SEC_USER_AGENT
  to something like "EDGE Research (mailto:you@example.com)".
- No API key is required; SEC EDGAR is a free US government source.
- Rate limited to ~10 requests per second per the SEC's guidance.
- Values are stored as decimal strings; never floats.
- On any failure we raise; we never fabricate fundamentals.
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
    FundamentalFact,
    SymbolMatch,
)
from .rate_limit import RateLimiter

# A transport takes (url, headers) and returns (status_code, parsed_json_dict).
Transport = Callable[[str, dict], "tuple[int, dict]"]

# CIKs are 10 digits, zero-padded.
_CIK_WIDTH = 10

# US GAAP concepts EDGE extracts from XBRL company facts.
_GAAP_CONCEPTS = {
    "Revenues": "revenue",
    "NetIncomeLoss": "net_income",
    "Assets": "total_assets",
    "Liabilities": "total_liabilities",
    "StockholdersEquity": "shareholders_equity",
    "OperatingCashFlow": "operating_cash_flow",
    "CommonStockSharesOutstanding": "shares_outstanding",
    "EarningsPerShareBasic": "earnings_per_share_basic",
}


def _requests_transport(url: str, headers: dict) -> "tuple[int, dict]":
    """Default transport using requests. Imported lazily for testability."""
    import requests  # imported here to keep the module import-light

    resp = requests.get(url, headers=headers, timeout=30)
    try:
        body = resp.json()
    except ValueError as exc:
        raise InvalidResponseError(f"Non-JSON response from SEC EDGAR: {exc}") from exc
    return resp.status_code, body


def _cik_str(cik_int: int) -> str:
    """Format a CIK integer as a 10-digit zero-padded string."""
    return str(cik_int).zfill(_CIK_WIDTH)


class SecEdgarProvider:
    """SEC EDGAR implementation of the FundamentalDataProvider interface."""

    name = "sec_edgar"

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
            settings.rate_limit_path,
            max_per_day=settings.max_requests_per_day,
        )
        self._max_retries = max_retries
        self._backoff_base = backoff_base
        self._sleep = sleep
        self._ticker_to_cik: Optional[dict[str, int]] = None

    # -- headers ----------------------------------------------------------

    def _headers(self) -> dict:
        user_agent = self._settings.sec_user_agent
        if not user_agent:
            raise ConfigurationError(
                "EDGE_SEC_USER_AGENT is not set. SEC EDGAR requires a "
                "User-Agent with contact info, e.g. "
                '"EDGE Research (mailto:you@example.com)".'
            )
        return {"User-Agent": user_agent, "Accept-Encoding": "gzip, deflate"}

    # -- internal request machinery ---------------------------------------

    def _request(self, url: str) -> dict:
        """Make a single cached, rate-limited, retried GET. Returns the body."""
        cache_key = make_cache_key(url, {})
        cached = self._cache.get(cache_key)
        if cached is not None:
            return cached

        self._limiter.check()
        headers = self._headers()

        last_error: Optional[Exception] = None
        for attempt in range(self._max_retries):
            try:
                status, body = self._transport(url, headers)
            except TransientProviderError as exc:
                last_error = exc
                self._sleep(self._backoff_base ** attempt)
                continue
            except Exception as exc:  # network-layer errors are transient
                last_error = TransientProviderError(f"Transport error: {exc}")
                self._sleep(self._backoff_base ** attempt)
                continue

            if status == 429 or status >= 500:
                last_error = TransientProviderError(f"SEC EDGAR returned HTTP {status}")
                self._limiter.record()
                self._sleep(self._backoff_base ** attempt)
                continue

            if status != 200:
                self._limiter.record()
                raise InvalidResponseError(
                    f"SEC EDGAR returned HTTP {status}: {body!r}"[:300]
                )

            self._limiter.record()
            self._cache.set(cache_key, body)
            return body

        raise last_error or TransientProviderError("SEC EDGAR request failed")

    # -- ticker -> CIK ----------------------------------------------------

    def _load_ticker_map(self) -> dict[str, int]:
        """Load the SEC ticker-to-CIK mapping, cached per instance."""
        if self._ticker_to_cik is not None:
            return self._ticker_to_cik
        body = self._request("https://www.sec.gov/files/company_tickers.json")
        ticker_map: dict[str, int] = {}
        for entry in body.values():
            ticker = str(entry.get("ticker", "")).upper()
            cik = entry.get("cik_str")
            if ticker and cik is not None:
                ticker_map[ticker] = int(cik)
        self._ticker_to_cik = ticker_map
        return ticker_map

    def _symbol_to_cik(self, symbol: str) -> Optional[int]:
        return self._load_ticker_map().get(symbol.upper())

    # -- public interface -------------------------------------------------

    def lookup_symbol(self, query: str) -> list[SymbolMatch]:
        if not query or not query.strip():
            return []
        ticker_map = self._load_ticker_map()
        q = query.strip().upper()
        results: list[SymbolMatch] = []
        for ticker, cik in ticker_map.items():
            if q in ticker:
                results.append(
                    SymbolMatch(
                        symbol=ticker,
                        name=ticker,  # name filled in on fundamentals fetch
                        type="Equity",
                        region="US",
                        currency="USD",
                        exchange=None,
                    )
                )
                if len(results) >= 10:
                    break
        return results

    def fetch_fundamentals(self, symbol: str) -> FundamentalFact:
        if not symbol or not symbol.strip():
            raise InvalidResponseError("Symbol must be non-empty")

        symbol = symbol.strip().upper()
        cik = self._symbol_to_cik(symbol)
        if cik is None:
            raise InvalidResponseError(
                f"Symbol {symbol!r} not found in SEC EDGAR ticker list."
            )

        cik_padded = _cik_str(cik)
        url = (
            f"https://data.sec.gov/api/xbrl/companyfacts/"
            f"CIK{cik_padded}.json"
        )
        body = self._request(url)

        entity_name = body.get("entityName", symbol)
        facts = body.get("facts", {})
        us_gaap = facts.get("us-gaap", {})

        # Collect all (end_date, form) -> metric values across concepts.
        # We want the latest 10-K report date, then pull all metrics for it.
        report_dates: dict[str, set[str]] = {}  # form -> set of end dates
        metric_values: dict[str, dict[str, Optional[str]]] = {}  # concept -> {end_date: value}

        for concept, field_name in _GAAP_CONCEPTS.items():
            concept_data = us_gaap.get(concept)
            if not concept_data:
                continue
            units = concept_data.get("units", {})
            for unit, entries in units.items():
                if unit != "USD":
                    continue
                if not isinstance(entries, list):
                    continue
                for entry in entries:
                    end_date = entry.get("end")
                    form = entry.get("form")
                    val = entry.get("val")
                    if not end_date or not form:
                        continue
                    report_dates.setdefault(form, set()).add(end_date)
                    metric_values.setdefault(field_name, {})
                    metric_values[field_name][end_date] = str(val)

        # Determine the latest 10-K report date; fall back to latest 10-Q.
        latest_10k = sorted(report_dates.get("10-K", set()))
        latest_10q = sorted(report_dates.get("10-Q", set()))
        report_date = latest_10k[-1] if latest_10k else (latest_10q[-1] if latest_10q else None)
        if not report_date:
            raise InvalidResponseError(
                f"No usable financial reports found for {symbol!r} in SEC EDGAR."
            )

        period_type = "10-K" if latest_10k and report_date in report_dates.get("10-K", set()) else "10-Q"

        # Find fiscal year/period for this report date.
        fiscal_year: Optional[int] = None
        fiscal_period: Optional[str] = None
        for concept in _GAAP_CONCEPTS:
            concept_data = us_gaap.get(concept)
            if not concept_data:
                continue
            for unit, entries in concept_data.get("units", {}).items():
                if unit != "USD" or not isinstance(entries, list):
                    continue
                for entry in entries:
                    if entry.get("end") == report_date and entry.get("form") == period_type:
                        if entry.get("fy") is not None:
                            try:
                                fiscal_year = int(entry["fy"])
                            except (TypeError, ValueError):
                                pass
                        if entry.get("fp"):
                            fiscal_period = entry["fp"]
                        break
                if fiscal_year is not None or fiscal_period is not None:
                    break

        def metric(field_name: str) -> Optional[str]:
            values = metric_values.get(field_name, {})
            return values.get(report_date)

        source_url = (
            f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik_padded}"
        )

        return FundamentalFact(
            symbol=symbol,
            provider=self.name,
            retrieved_at=int(time.time()),
            report_date=report_date,
            period_type=period_type,
            fiscal_year=fiscal_year,
            fiscal_period=fiscal_period,
            source_url=source_url,
            revenue=metric("revenue"),
            net_income=metric("net_income"),
            total_assets=metric("total_assets"),
            total_liabilities=metric("total_liabilities"),
            shareholders_equity=metric("shareholders_equity"),
            operating_cash_flow=metric("operating_cash_flow"),
            shares_outstanding=metric("shares_outstanding"),
            earnings_per_share_basic=metric("earnings_per_share_basic"),
        )
