# Market data providers

EDGE ingests market data through a **provider-independent interface**
(`edge.data.provider.MarketDataProvider`). The investment analysis engine
depends only on that interface, so a provider can be swapped without touching
the engine.

## Current provider: Alpha Vantage

- **Endpoints used:** `TIME_SERIES_DAILY` (daily OHLCV) and `SYMBOL_SEARCH`
  (symbol lookup).
- **Configuration:** `ALPHA_VANTAGE_API_KEY` environment variable (free key from
  <https://www.alphavantage.co/support/#api-key>). Never committed.
- **Rate budget:** the free tier allows **25 requests per day**. A persistent
  `RateLimiter` tracks usage per UTC day and refuses to spend a request once the
  budget is exhausted, so we never hammer the API into a hard block.
- **Caching:** identical requests within a session are served from a file cache
  (`ResponseCache`), so historical data is not re-downloaded needlessly. Cache
  keys are hashes of the URL + params with the API key stripped out, so no
  secret is ever written to disk.

### Free-tier limitations (important)

The Alpha Vantage free tier **does not** guarantee:

- **Full history.** `outputsize=compact` returns only the most recent ~100
  trading days. `full` returns ~20 years but counts against the same 25/day
  budget and may be unavailable for some symbols.
- **Adjusted prices.** `TIME_SERIES_DAILY` returns **raw, unadjusted** prices.
  Every ingested bar is therefore recorded with `adjustment = "unadjusted"`.
  Do not treat these as split- or dividend-adjusted.
- **Reliability / freshness.** The free tier has no SLA. Intraday data,
  real-time quotes, and some symbols are not available.

Because of these limits, EDGE targets a **small personal watchlist**, not a
full-market scanner, and always labels the adjustment methodology and provider
on every dataset.

## Provenance

Every `PriceSeries` carries `provider`, `retrieved_at` (UTC Unix seconds), and
`adjustment`. These are stored with the prices so the UI can show source and
freshness, and so adjusted and unadjusted series are never silently mixed.

## Failure behaviour

A provider that fails **raises** (`TransientProviderError`,
`RateLimitExceeded`, or `InvalidResponseError`). EDGE **never** substitutes
fabricated or placeholder prices when a provider fails. Transient failures
(network errors, HTTP 5xx, HTTP 429) are retried with exponential backoff;
permanent failures (bad key, invalid symbol, 4xx) are not retried.

## Swapping the provider

To add a second provider (e.g. a paid vendor or another free source):

1. Create a class implementing `MarketDataProvider` (`name`,
   `lookup_symbol`, `fetch_daily_ohlcv`).
2. Parse its responses into the same `PriceSeries` / `OHLCVBar` / `SymbolMatch`
   models, marking the correct `adjustment`.
3. Select it via configuration where the engine builds its provider.

Nothing in the ingestion CLI, the ingestion endpoint, or the analysis engine
needs to change — they depend only on the interface and the shared models.
