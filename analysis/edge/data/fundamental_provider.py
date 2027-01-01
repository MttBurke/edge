"""The provider-independent fundamental-data interface.

The research engine depends only on this interface, so a fundamental-data
provider can be replaced without touching the engine. Implementations are
plain classes; this Protocol is structural.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from .models import FundamentalFact, SymbolMatch


@runtime_checkable
class FundamentalDataProvider(Protocol):
    """Minimum contract every fundamental-data provider must satisfy."""

    @property
    def name(self) -> str:
        """Stable provider identifier stored with every dataset (e.g. 'sec_edgar')."""
        ...

    def lookup_symbol(self, query: str) -> list[SymbolMatch]:
        """Resolve a user query to candidate symbols. Never fabricates results."""
        ...

    def fetch_fundamentals(self, symbol: str) -> FundamentalFact:
        """Fetch the latest fundamental facts for a symbol with provenance.
        Raises on failure; never fabricates data.
        """
        ...
