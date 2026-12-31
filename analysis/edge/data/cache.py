"""File-based response cache.

Caching prevents us re-downloading historical data we already have, which both
saves the scarce daily request budget and keeps ingestion idempotent. Keys are
a SHA-256 of the fully-qualified URL (endpoint + sorted params, minus the API
key), so a cached entry never leaks the secret. Entries expire after a TTL.
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from typing import Optional

from .models import OHLCVBar, PriceSeries, SymbolMatch


def make_cache_key(url: str, params: dict, api_key: Optional[str] = None) -> str:
    """Stable cache key from URL + params, excluding the API key."""
    filtered = {k: v for k, v in sorted(params.items()) if k != "apikey"}
    canonical = url + "?" + json.dumps(filtered, sort_keys=True)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class ResponseCache:
    """A simple TTL cache that stores raw JSON bodies on disk."""

    def __init__(self, cache_dir: str, ttl_seconds: int = 60 * 60 * 6) -> None:
        # Default 6 hours: enough to avoid intra-session re-downloads without
        # serving stale daily data for long.
        self._dir = cache_dir
        self._ttl = ttl_seconds

    def _path(self, key: str) -> str:
        return os.path.join(self._dir, key + ".json")

    def get(self, key: str):
        """Return cached payload dict, or None if missing/expired."""
        path = self._path(key)
        if not os.path.exists(path):
            return None
        try:
            with open(path, "r", encoding="utf-8") as fh:
                envelope = json.load(fh)
        except (json.JSONDecodeError, OSError):
            return None
        if time.time() - float(envelope.get("stored_at", 0)) > self._ttl:
            return None
        return envelope.get("payload")

    def set(self, key: str, payload: dict) -> None:
        os.makedirs(self._dir, exist_ok=True)
        envelope = {"stored_at": time.time(), "payload": payload}
        with open(self._path(key), "w", encoding="utf-8") as fh:
            json.dump(envelope, fh)
