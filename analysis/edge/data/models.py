"""Data models for market data.

Monetary/price values are carried as decimal *strings* (never floats) so no
floating-point arithmetic touches money or prices anywhere in the pipeline.
Timestamps are UTC Unix seconds. Adjustment methodology is explicit.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

# Adjustment methodology values. Alpha Vantage TIME_SERIES_DAILY returns raw
# (unadjusted) daily prices, so ingested rows are recorded as "unadjusted".
ADJUSTMENT_UNADJUSTED = "unadjusted"
ADJUSTMENT_SPLIT = "split_adjusted"
ADJUSTMENT_DIVIDEND = "dividend_adjusted"
ADJUSTMENT_UNKNOWN = "unknown"

VALID_ADJUSTMENTS = frozenset(
    {
        ADJUSTMENT_UNADJUSTED,
        ADJUSTMENT_SPLIT,
        ADJUSTMENT_DIVIDEND,
        ADJUSTMENT_UNKNOWN,
    }
)


@dataclass(frozen=True)
class OHLCVBar:
    """A single daily candle. Prices are decimal strings; volume is an int."""

    date: str  # ISO date, YYYY-MM-DD (UTC)
    open: str
    high: str
    low: str
    close: str
    volume: Optional[int]
    adjustment: str  # one of VALID_ADJUSTMENTS


@dataclass(frozen=True)
class SymbolMatch:
    """A symbol-search result from a provider."""

    symbol: str
    name: str
    type: str  # e.g. "Equity", "ETF"
    region: str
    currency: Optional[str]
    exchange: Optional[str]


@dataclass(frozen=True)
class PriceSeries:
    """A daily OHLCV series with full provenance.

    `provider`, `retrieved_at`, and `adjustment` are recorded with every
    dataset so downstream consumers can show source and freshness, and never
    silently mix adjusted and unadjusted prices.
    """

    symbol: str
    provider: str
    retrieved_at: int  # UTC Unix seconds
    adjustment: str  # one of VALID_ADJUSTMENTS
    bars: list[OHLCVBar] = field(default_factory=list)
    outputsize: Optional[str] = None  # "compact" | "full" | None
    note: Optional[str] = None  # e.g. free-tier history limitation
