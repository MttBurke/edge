"""Ingestion client: pushes provider data to the authenticated app endpoint.

The Python process never touches D1 directly (per the deployment constraint).
Instead it POSTs validated PriceSeries to the Next.js ingestion API, which
owns the DB write and holds the write secret server-side. The shared secret
(INGESTION_API_TOKEN) is sent as a bearer token and lives only in env vars.

Coverage checking (query what dates we already have) avoids re-downloading
historical data, conserving the daily request budget.
"""

from __future__ import annotations

from typing import Callable, Optional

from .config import Settings
from .errors import ConfigurationError, IngestionClientError
from .models import PriceSeries


class IngestionClient:
    """Pushes a PriceSeries to the ingestion endpoint over HTTP."""

    def __init__(
        self,
        settings: Settings,
        transport: Optional[Callable] = None,
    ) -> None:
        # transport(url, headers, json_body) -> (status_code, response_dict)
        self._settings = settings
        self._transport = transport or _requests_post_transport

    @property
    def configured(self) -> bool:
        return bool(self._settings.ingestion_api_url and self._settings.ingestion_api_token)

    def push(self, series: PriceSeries) -> dict:
        """POST the series. Returns the endpoint's response body."""
        if not self.configured:
            raise ConfigurationError(
                "INGESTION_API_URL and INGESTION_API_TOKEN must be set to ingest."
            )
        headers = {
            "Authorization": f"Bearer {self._settings.ingestion_api_token}",
            "Content-Type": "application/json",
        }
        payload = _series_to_payload(series)
        status, body = self._transport(self._settings.ingestion_api_url, headers, payload)
        if status < 200 or status >= 300:
            raise IngestionClientError(
                f"Ingestion endpoint returned HTTP {status}: {body!r}"[:300]
            )
        return body


def _series_to_payload(series: PriceSeries) -> dict:
    """Convert a PriceSeries into the JSON contract of the ingestion endpoint."""
    return {
        "symbol": series.symbol,
        "provider": series.provider,
        "retrievedAt": series.retrieved_at,
        "adjustment": series.adjustment,
        "outputsize": series.outputsize,
        "note": series.note,
        "bars": [
            {
                "date": b.date,
                "open": b.open,
                "high": b.high,
                "low": b.low,
                "close": b.close,
                "volume": b.volume,
                "adjustment": b.adjustment,
            }
            for b in series.bars
        ],
    }


def _requests_post_transport(url: str, headers: dict, body: dict) -> "tuple[int, dict]":
    import requests

    resp = requests.post(url, json=body, headers=headers, timeout=30)
    try:
        return resp.status_code, resp.json()
    except ValueError:
        return resp.status_code, {"raw": resp.text[:200]}
