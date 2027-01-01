"""EDGE data layer: provider-independent market data ingestion.

Public surface:
- MarketDataProvider: the interface for price data providers.
- AlphaVantageProvider: the first price-data provider.
- FundamentalDataProvider: the interface for fundamental data providers.
- SecEdgarProvider: the SEC EDGAR fundamental-data provider.
- PriceSeries / OHLCVBar / SymbolMatch / FundamentalFact: decimal-string,
  provenance-carrying models.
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
from .fundamental_provider import FundamentalDataProvider
from .ingestion import IngestionClient
from .models import (
    ADJUSTMENT_DIVIDEND,
    ADJUSTMENT_SPLIT,
    ADJUSTMENT_UNADJUSTED,
    ADJUSTMENT_UNKNOWN,
    FundamentalFact,
    OHLCVBar,
    PriceSeries,
    SymbolMatch,
)
from .provider import MarketDataProvider
from .rate_limit import RateLimiter
from .sec_edgar import SecEdgarProvider

__all__ = [
    "AlphaVantageProvider",
    "ConfigurationError",
    "FundamentalDataProvider",
    "FundamentalFact",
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
    "SecEdgarProvider",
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
