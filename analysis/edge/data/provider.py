"""The provider-independent market-data interface.

The investment analysis engine depends only on this interface, so a provider
can be replaced (Alpha Vantage -> another vendor) without touching the engine.
Implementations are plain classes; this Protocol is structural.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from .models import PriceSeries, SymbolMatch


@runtime_checkable
class MarketDataProvider(Protocol):
    """Minimum contract every market-data provider must satisfy."""

    @property
    def name(self) -> str:
        """Stable provider identifier stored with every dataset (e.g. 'alpha_vantage')."""
        ...

    def lookup_symbol(self, query: str) -> list[SymbolMatch]:
        """Resolve a user query to candidate symbols. Never fabricates results."""
        ...

    def fetch_daily_ohlcv(self, symbol: str, outputsize: str = "compact") -> PriceSeries:
        """Fetch a daily OHLCV series with provenance. Raises on failure."""
        ...
