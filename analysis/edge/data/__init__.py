"""EDGE data layer: provider-independent market data ingestion.

Public surface:
- MarketDataProvider: the interface the analysis engine depends on.
- AlphaVantageProvider: the first concrete provider.
- PriceSeries / OHLCVBar / SymbolMatch: decimal-string, provenance-carrying models.
- Settings / load_settings: environment configuration.
- IngestionClient: pushes validated data to the authenticated app endpoint.
"""

from .alpha_vantage import AlphaVantageProvider
from .cache import ResponseCache, make_cache_key
from .config import Settings, load_settings
from .errors import (
    ConfigurationError,
    IngestionClientError,
    InvalidResponseError,
    ProviderError,
    RateLimitExceeded,
    TransientProviderError,
)
from .ingestion import IngestionClient
from .models import (
    ADJUSTMENT_DIVIDEND,
    ADJUSTMENT_SPLIT,
    ADJUSTMENT_UNADJUSTED,
    ADJUSTMENT_UNKNOWN,
    OHLCVBar,
    PriceSeries,
    SymbolMatch,
)
from .provider import MarketDataProvider
from .rate_limit import RateLimiter

__all__ = [
    "AlphaVantageProvider",
    "ConfigurationError",
    "IngestionClient",
    "IngestionClientError",
    "InvalidResponseError",
    "MarketDataProvider",
    "OHLCVBar",
    "PriceSeries",
    "ProviderError",
    "RateLimiter",
    "RateLimitExceeded",
    "ResponseCache",
    "Settings",
    "SymbolMatch",
    "TransientProviderError",
    "load_settings",
    "make_cache_key",
    "ADJUSTMENT_UNADJUSTED",
    "ADJUSTMENT_SPLIT",
    "ADJUSTMENT_DIVIDEND",
    "ADJUSTMENT_UNKNOWN",
]
