"""Tests for the ingestion client: auth header, payload shape, error handling."""

from __future__ import annotations

import pytest

from conftest import make_settings
from edge.data.errors import ConfigurationError, IngestionClientError
from edge.data.ingestion import IngestionClient
from edge.data.models import ADJUSTMENT_UNADJUSTED, OHLCVBar, PriceSeries


class FakeHTTP:
    def __init__(self, status=200, body=None):
        self.status = status
        self.body = body if body is not None else {"ok": True}
        self.calls = []

    def __call__(self, url, headers, json_body):
        self.calls.append((url, headers, json_body))
        return self.status, self.body


def make_series():
    return PriceSeries(
        symbol="VOD",
        provider="alpha_vantage",
        retrieved_at=1704067200,
        adjustment=ADJUSTMENT_UNADJUSTED,
        bars=[
            OHLCVBar("2024-01-03", "100.0", "105.0", "99.0", "104.0", 1000,
                     ADJUSTMENT_UNADJUSTED),
        ],
        outputsize="compact",
        note="free tier",
    )


def test_push_sends_bearer_and_payload():
    http = FakeHTTP(200, {"ingested": 1})
    client = IngestionClient(make_settings(), transport=http)
    result = client.push(make_series())
    assert result == {"ingested": 1}

    url, headers, body = http.calls[0]
    assert headers["Authorization"] == "Bearer SHARED_SECRET"
    assert body["symbol"] == "VOD"
    assert body["adjustment"] == "unadjusted"
    assert body["bars"][0]["close"] == "104.0"  # decimal string preserved
    assert body["bars"][0]["adjustment"] == "unadjusted"


def test_push_rejects_non_2xx():
    http = FakeHTTP(401, {"error": "unauthorized"})
    client = IngestionClient(make_settings(), transport=http)
    with pytest.raises(IngestionClientError):
        client.push(make_series())


def test_push_requires_configuration():
    settings = make_settings(ingestion_api_url="", ingestion_api_token="")
    client = IngestionClient(settings, transport=FakeHTTP())
    assert not client.configured
    with pytest.raises(ConfigurationError):
        client.push(make_series())
