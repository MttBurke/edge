"""Command-line ingestion runner.

Fetches data from configured providers and pushes it to the authenticated
ingestion endpoint (which owns the DB write).

Usage:
    python -m edge.data.cli VOD AAPL MSFT                  # prices (Alpha Vantage)
    python -m edge.data.cli --fundamentals AAPL MSFT        # fundamentals (SEC EDGAR)
    python -m edge.data.cli --watchlist-file watchlist.json
    python -m edge.data.cli --lookup vodafone               # symbol search
    python -m edge.data.cli --no-push VOD                   # fetch only, don't push

The provider cache prevents re-downloading data already fetched this session,
and the endpoint upserts on the natural key, so re-running is idempotent.
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Callable

from .alpha_vantage import AlphaVantageProvider
from .config import load_settings
from .errors import IngestionClientError, ProviderError
from .fundamental_provider import FundamentalDataProvider
from .ingestion import IngestionClient
from .models import FundamentalFact, PriceSeries
from .sec_edgar import SecEdgarProvider


def _build():
    settings = load_settings()
    price_provider = AlphaVantageProvider(settings)
    fundamental_provider = SecEdgarProvider(settings)
    return settings, price_provider, fundamental_provider, IngestionClient(settings)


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
    parser.add_argument(
        "--provider",
        choices=["alpha_vantage", "sec_edgar"],
        default="alpha_vantage",
        help="Data provider to use (default: alpha_vantage for prices, sec_edgar for fundamentals)",
    )
    parser.add_argument(
        "--fundamentals",
        action="store_true",
        help="Ingest fundamental data (SEC EDGAR) instead of daily prices",
    )
    parser.add_argument("--outputsize", default="compact", choices=["compact", "full"])
    parser.add_argument("--no-push", action="store_true",
                        help="Fetch and validate but do not push to the endpoint")
    args = parser.parse_args(argv)

    settings, price_provider, fundamental_provider, client = _build()

    if args.lookup:
        provider: FundamentalDataProvider | AlphaVantageProvider
        if args.provider == "sec_edgar":
            provider = fundamental_provider
        else:
            provider = price_provider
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
        if args.fundamentals:
            try:
                fact = fundamental_provider.fetch_fundamentals(symbol)
            except ProviderError as exc:
                print(f"[FAIL] {symbol}: {exc}", file=sys.stderr)
                failures += 1
                continue
            if args.no_push:
                print(f"[OK]   {symbol}: fundamentals for {fact.report_date} "
                      f"({fact.period_type}) (not pushed)")
                continue
            if not client.configured:
                print(f"[SKIP] {symbol}: fetched fundamentals, "
                      "but ingestion endpoint is not configured", file=sys.stderr)
                failures += 1
                continue
            try:
                result = client.push_fundamentals(fact)
                print(f"[OK]   {symbol}: pushed fundamentals for {fact.report_date} "
                      f"({fact.period_type}) -> {result}")
            except (ProviderError, IngestionClientError) as exc:
                print(f"[FAIL] {symbol}: push failed: {exc}", file=sys.stderr)
                failures += 1
        else:
            try:
                series = price_provider.fetch_daily_ohlcv(
                    symbol, outputsize=args.outputsize
                )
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
