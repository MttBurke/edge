"""Tests for the response cache: keys exclude the API key, TTL expiry works."""

from __future__ import annotations

import time

from edge.data.cache import ResponseCache, make_cache_key


def test_key_excludes_api_key():
    k1 = make_cache_key("https://x/query", {"function": "A", "symbol": "VOD"}, api_key="K1")
    k2 = make_cache_key("https://x/query", {"function": "A", "symbol": "VOD"}, api_key="K2")
    assert k1 == k2  # different keys, same cache entry -> no secret in the key


def test_key_order_independent():
    k1 = make_cache_key("https://x/query", {"a": "1", "b": "2"})
    k2 = make_cache_key("https://x/query", {"b": "2", "a": "1"})
    assert k1 == k2


def test_set_and_get_roundtrip(tmp_path):
    cache = ResponseCache(str(tmp_path / "c"), ttl_seconds=3600)
    cache.set("k", {"hello": "world"})
    assert cache.get("k") == {"hello": "world"}


def test_missing_key_returns_none(tmp_path):
    cache = ResponseCache(str(tmp_path / "c"))
    assert cache.get("nope") is None


def test_ttl_expiry(tmp_path):
    cache = ResponseCache(str(tmp_path / "c"), ttl_seconds=-1)  # already expired
    cache.set("k", {"x": 1})
    assert cache.get("k") is None
