import { getSqlite } from "./client";

export interface CashBalance {
  currency: string;
  minor: number; // integer minor units, can be negative
}

export interface Holding {
  instrumentId: string;
  symbol: string;
  name: string;
  currency: string;
  // Net quantity as a decimal string (buy positive, sell negative).
  quantity: string;
}

export interface Price {
  instrumentId: string;
  close: string; // decimal string
  date: string;
}

/** Cash balance by currency from deposit/withdrawal transactions. */
export function getCashByCurrency(): CashBalance[] {
  const db = getSqlite();
  const rows = db
    .prepare(
      `SELECT currency, COALESCE(SUM(amount_minor), 0) AS total
       FROM transactions
       WHERE type IN ('deposit', 'withdrawal')
       GROUP BY currency`
    )
    .all() as { currency: string; total: number }[];
  return rows.map((r) => ({ currency: r.currency, minor: r.total }));
}

/** Net holdings per instrument from buy/sell transactions. */
export function getHoldings(): Holding[] {
  const db = getSqlite();
  const txs = db
    .prepare(
      `SELECT instrument_id, type, quantity FROM transactions
       WHERE type IN ('buy', 'sell')`
    )
    .all() as {
      instrument_id: string;
      type: string;
      quantity: string;
    }[];

  const net = new Map<string, number>();
  for (const t of txs) {
    const sign = t.type === "buy" ? 1 : t.type === "sell" ? -1 : 0;
    net.set(
      t.instrument_id,
      (net.get(t.instrument_id) ?? 0) + sign * parseFloat(t.quantity)
    );
  }

  const instrumentIds = Array.from(net.keys());
  if (instrumentIds.length === 0) return [];

  const instruments = db
    .prepare(
      `SELECT id, symbol, name, currency FROM instruments
       WHERE id IN (${instrumentIds.map(() => "?").join(",")})`
    )
    .all(instrumentIds) as {
      id: string;
      symbol: string;
      name: string;
      currency: string;
    }[];

  return instruments
    .map((i) => {
      const qty = net.get(i.id) ?? 0;
      return qty === 0
        ? null
        : {
            instrumentId: i.id,
            symbol: i.symbol,
            name: i.name,
            currency: i.currency,
            quantity: qty.toFixed(2),
          };
    })
    .filter((h): h is Holding => h !== null);
}

/** Latest close price per instrument. */
export function getLatestPrices(): Map<string, Price> {
  const db = getSqlite();
  const rows = db
    .prepare(
      `SELECT mp.instrument_id, mp.close, mp.date
       FROM market_prices mp
       INNER JOIN (
         SELECT instrument_id, MAX(date) AS max_date
         FROM market_prices GROUP BY instrument_id
       ) m ON m.instrument_id = mp.instrument_id AND m.max_date = mp.date`
    )
    .all() as {
      instrument_id: string;
      close: string;
      date: string;
    }[];
  const map = new Map<string, Price>();
  for (const r of rows) {
    map.set(r.instrument_id, {
      instrumentId: r.instrument_id,
      close: r.close,
      date: r.date,
    });
  }
  return map;
}

/** Watchlist items with instrument details. */
export function getWatchlistItems(watchlistId: string) {
  const db = getSqlite();
  return db
    .prepare(
      `SELECT wi.id, wi.note, i.symbol, i.name, i.currency
       FROM watchlist_items wi
       JOIN instruments i ON i.id = wi.instrument_id
       WHERE wi.watchlist_id = ?
       ORDER BY wi.created_at`
    )
    .all(watchlistId) as {
      id: string;
      note: string | null;
      symbol: string;
      name: string;
      currency: string;
    }[];
}

export interface CatalogueRow {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
  currency: string;
  provider: string | null;
  latestClose: string | null;
  latestDate: string | null;
  priceCount: number;
  adjustment: string | null;
}

/** All instruments with their latest close and price coverage. */
export function getInstrumentCatalogue(): CatalogueRow[] {
  const db = getSqlite();
  // Correlated subqueries pick the most recent bar per instrument correctly,
  // independent of how many instruments or bars exist.
  const rows = db
    .prepare(
      `SELECT i.id, i.symbol, i.name, i.asset_type, i.currency, i.provider,
              (SELECT close FROM market_prices p
                WHERE p.instrument_id = i.id ORDER BY p.date DESC LIMIT 1) AS latest_close,
              (SELECT date FROM market_prices p
                WHERE p.instrument_id = i.id ORDER BY p.date DESC LIMIT 1) AS latest_date,
              (SELECT adjustment FROM market_prices p
                WHERE p.instrument_id = i.id ORDER BY p.date DESC LIMIT 1) AS adjustment,
              (SELECT COUNT(*) FROM market_prices p WHERE p.instrument_id = i.id) AS price_count
       FROM instruments i
       ORDER BY i.symbol`
    )
    .all() as {
      id: string;
      symbol: string;
      name: string;
      asset_type: string;
      currency: string;
      provider: string | null;
      latest_close: string | null;
      latest_date: string | null;
      adjustment: string | null;
      price_count: number;
    }[];
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    assetType: r.asset_type,
    currency: r.currency,
    provider: r.provider,
    latestClose: r.latest_close,
    latestDate: r.latest_date,
    priceCount: r.price_count,
    adjustment: r.adjustment,
  }));
}

export interface PriceBar {
  date: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: number | null;
  adjustment: string | null;
  provider: string | null;
}

/** Recent daily bars for one instrument, oldest first, for charting. */
export function getInstrumentPriceHistory(
  instrumentId: string,
  limit: number = 250
): PriceBar[] {
  const db = getSqlite();
  const rows = db
    .prepare(
      `SELECT date, open, high, low, close, volume, adjustment, provider
       FROM market_prices
       WHERE instrument_id = ?
       ORDER BY date DESC
       LIMIT ?`
    )
    .all(instrumentId, limit) as {
      date: string;
      open: string;
      high: string;
      low: string;
      close: string;
      volume: number | null;
      adjustment: string | null;
      provider: string | null;
    }[];
  // Seed rows use hardcoded ids while ingested rows use hash-based ids, so the
  // same (instrument, date) can exist twice. Dedupe by date, keeping the first
  // occurrence in DESC order (a given date's most recent write), then return
  // oldest-first for chart rendering.
  const seen = new Set<string>();
  const deduped = rows.filter((r) => {
    if (seen.has(r.date)) return false;
    seen.add(r.date);
    return true;
  });
  return deduped.reverse().map((r) => ({
    date: r.date,
    open: r.open,
    high: r.high,
    low: r.low,
    close: r.close,
    volume: r.volume,
    adjustment: r.adjustment,
    provider: r.provider,
  }));
}

export interface InstrumentDetail {
  id: string;
  symbol: string;
  name: string;
  assetType: string;
  exchange: string | null;
  currency: string;
  provider: string | null;
}

/** Single instrument by id, or null if not found. */
export function getInstrumentById(instrumentId: string): InstrumentDetail | null {
  const db = getSqlite();
  const row = db
    .prepare(
      `SELECT id, symbol, name, asset_type, exchange, currency, provider
       FROM instruments WHERE id = ?`
    )
    .get(instrumentId) as
      | {
          id: string;
          symbol: string;
          name: string;
          asset_type: string;
          exchange: string | null;
          currency: string;
          provider: string | null;
        }
      | undefined;
  if (!row) return null;
  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    assetType: row.asset_type,
    exchange: row.exchange,
    currency: row.currency,
    provider: row.provider,
  };
}

/** Data freshness: most recent price retrieval and ingestion run. */
export function getDataFreshness() {
  const db = getSqlite();
  const latestPrice = db
    .prepare(
      `SELECT provider, MAX(retrieved_at) AS retrieved_at FROM market_prices GROUP BY provider`
    )
    .all() as { provider: string; retrieved_at: number }[];
  const lastRun = db
    .prepare(
      `SELECT provider, status, finished_at FROM data_ingestion_runs
       ORDER BY started_at DESC LIMIT 1`
    )
    .get() as
      | { provider: string; status: string; finished_at: number | null }
      | undefined;
  return { latestPrice, lastRun };
}

export interface FundamentalRow {
  id: string;
  reportDate: string;
  periodType: string;
  fiscalYear: number | null;
  fiscalPeriod: string | null;
  provider: string;
  retrievedAt: number;
  sourceUrl: string | null;
  revenue: string | null;
  netIncome: string | null;
  totalAssets: string | null;
  totalLiabilities: string | null;
  shareholdersEquity: string | null;
  operatingCashFlow: string | null;
  sharesOutstanding: string | null;
  earningsPerShareBasic: string | null;
}

/** All fundamentals for one instrument, newest report_date first. */
export function getFundamentals(instrumentId: string): FundamentalRow[] {
  const db = getSqlite();
  const rows = db
    .prepare(
      `SELECT id, report_date, period_type, fiscal_year, fiscal_period, provider,
              retrieved_at, source_url, revenue, net_income, total_assets,
              total_liabilities, shareholders_equity, operating_cash_flow,
              shares_outstanding, earnings_per_share_basic
       FROM fundamentals
       WHERE instrument_id = ?
       ORDER BY report_date DESC, period_type DESC`
    )
    .all(instrumentId) as {
      id: string;
      report_date: string;
      period_type: string;
      fiscal_year: number | null;
      fiscal_period: string | null;
      provider: string;
      retrieved_at: number;
      source_url: string | null;
      revenue: string | null;
      net_income: string | null;
      total_assets: string | null;
      total_liabilities: string | null;
      shareholders_equity: string | null;
      operating_cash_flow: string | null;
      shares_outstanding: string | null;
      earnings_per_share_basic: string | null;
    }[];
  return rows.map((r) => ({
    id: r.id,
    reportDate: r.report_date,
    periodType: r.period_type,
    fiscalYear: r.fiscal_year,
    fiscalPeriod: r.fiscal_period,
    provider: r.provider,
    retrievedAt: r.retrieved_at,
    sourceUrl: r.source_url,
    revenue: r.revenue,
    netIncome: r.net_income,
    totalAssets: r.total_assets,
    totalLiabilities: r.total_liabilities,
    shareholdersEquity: r.shareholders_equity,
    operatingCashFlow: r.operating_cash_flow,
    sharesOutstanding: r.shares_outstanding,
    earningsPerShareBasic: r.earnings_per_share_basic,
  }));
}

/** Latest fundamentals for one instrument, or null if none. */
export function getLatestFundamentals(
  instrumentId: string
): FundamentalRow | null {
  const rows = getFundamentals(instrumentId);
  return rows.length > 0 ? rows[0] : null;
}
