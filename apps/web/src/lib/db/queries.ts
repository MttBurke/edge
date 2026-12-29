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
