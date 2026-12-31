"""Provider and ingestion error types.

These exist so that failures are never silently swallowed and never replaced
with fabricated data. A provider that fails raises; callers record the failure.
"""

from __future__ import annotations


class ProviderError(Exception):
    """Base class for all provider errors."""


class ConfigurationError(ProviderError):
    """A required configuration value (e.g. API key) is missing."""


class TransientProviderError(ProviderError):
    """A retryable failure: network error, 5xx, or HTTP 429."""


class RateLimitExceeded(ProviderError):
    """The provider's daily request budget is exhausted. Not retryable."""


class InvalidResponseError(ProviderError):
    """The provider returned a body we cannot parse, or an explicit error.

    Raised rather than fabricating data, per the "never silently substitute
    fabricated data when the provider fails" requirement.
    """


class IngestionClientError(Exception):
    """The ingestion API endpoint rejected a request (auth, validation)."""
