"""Command-line ingestion runner.

Fetches daily OHLCV for a set of symbols from the configured provider and
pushes them to the authenticated ingestion endpoint (which owns the DB write).

Usage:
    python -m edge.data.cli VOD AAPL MSFT
    python -m edge.data.cli --watchlist-file watchlist.json
    python -m edge.data.cli --lookup vodafone      # symbol search, no ingestion

The provider cache prevents re-downloading data already fetched this session,
and the endpoint upserts on (instrument, date), so re-running is idempotent.
"""

from __future__ import annotations

import argparse
import json
import sys

from .alpha_vantage import AlphaVantageProvider
from .config import load_settings
from .errors import IngestionClientError, ProviderError
from .ingestion import IngestionClient
from .models import PriceSeries


def _build():
    settings = load_settings()
    provider = AlphaVantageProvider(settings)
    return settings, provider, IngestionClient(settings)


def _load_watchlist_file(path: str) -> list[str]:
    with open(path, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    if isinstance(data, dict):
        data = data.get("symbols") or data.get("watchlist") or []
    return [str(s).strip().upper() for s in data if str(s).strip()]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="edge-ingest", description=__doc__)
    parser.add_argument("symbols", nargs="*", help="Ticker symbols to ingest")
    parser.add_argument("--watchlist-file", help="JSON file with a symbols list")
    parser.add_argument("--lookup", help="Search symbols instead of ingesting")
    parser.add_argument("--outputsize", default="compact", choices=["compact", "full"])
    parser.add_argument("--no-push", action="store_true",
                        help="Fetch and validate but do not push to the endpoint")
    args = parser.parse_args(argv)

    settings, provider, client = _build()

    if args.lookup:
        for m in provider.lookup_symbol(args.lookup):
            print(f"{m.symbol:<10} {m.type:<12} {m.region:<20} {m.currency or '-'}")
        return 0

    symbols = [s.upper() for s in args.symbols if s.strip()]
    if args.watchlist_file:
        symbols.extend(_load_watchlist_file(args.watchlist_file))
    # De-duplicate, preserve order.
    symbols = list(dict.fromkeys(symbols))
    if not symbols:
        parser.error("no symbols given (pass tickers or --watchlist-file)")

    failures = 0
    for symbol in symbols:
        try:
            series = provider.fetch_daily_ohlcv(symbol, outputsize=args.outputsize)
        except ProviderError as exc:
            print(f"[FAIL] {symbol}: {exc}", file=sys.stderr)
            failures += 1
            continue
        if args.no_push:
            print(f"[OK]   {symbol}: {len(series.bars)} bars (not pushed)")
            continue
        if not client.configured:
            print(f"[SKIP] {symbol}: fetched {len(series.bars)} bars, "
                  "but ingestion endpoint is not configured", file=sys.stderr)
            failures += 1
            continue
        try:
            result = client.push(series)
            print(f"[OK]   {symbol}: pushed {len(series.bars)} bars -> {result}")
        except (ProviderError, IngestionClientError) as exc:
            print(f"[FAIL] {symbol}: push failed: {exc}", file=sys.stderr)
            failures += 1

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
