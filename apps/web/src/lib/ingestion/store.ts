import crypto from "node:crypto";
import { getSqlite } from "@/lib/db/client";
import type { PricePayload } from "./validate";
import type { FundamentalPayload } from "./validate-fundamentals";

/**
 * Idempotent persistence of an ingested price series.
 *
 * Guarantees:
 * - Re-running an ingestion for the same symbol/date/adjustment does NOT create
 *   duplicate rows: price rows use a deterministic id (instrument+date+
 *   adjustment) and are INSERT ... ON CONFLICT DO UPDATE.
 * - Every run is recorded in data_ingestion_runs for provenance/freshness.
 * - Prices are stored as decimal strings exactly as validated; no float math.
 * - Nothing is fabricated: only the bars supplied are written.
 */

export interface IngestResult {
  instrumentId: string;
  created: boolean;
  barsWritten: number;
  runId: string;
}

function priceRowId(instrumentId: string, date: string, adjustment: string): string {
  // Deterministic, collision-resistant id for the natural key.
  const h = crypto
    .createHash("sha256")
    .update(`${instrumentId}|${date}|${adjustment}`)
    .digest("hex")
    .slice(0, 32);
  return `mp_${h}`;
}

export function ingestPriceSeries(payload: PricePayload): IngestResult {
  const db = getSqlite();

  const runId = `run_${crypto.randomUUID()}`;
  const nowSec = Math.floor(Date.now() / 1000);

  const run = db.transaction(() => {
    // 1. Resolve or create the instrument by symbol.
    let instrument = db
      .prepare(`SELECT id, symbol FROM instruments WHERE symbol = ? COLLATE NOCASE`)
      .get(payload.symbol) as { id: string; symbol: string } | undefined;

    let created = false;
    if (!instrument) {
      const id = `inst_${crypto.randomUUID()}`;
      db.prepare(
        `INSERT INTO instruments (id, symbol, name, asset_type, currency, provider, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        payload.symbol,
        payload.symbol, // name defaults to symbol until enriched via lookup
        "stock",
        "USD",
        payload.provider,
        nowSec,
        nowSec
      );
      instrument = { id, symbol: payload.symbol };
      created = true;
    }

    // 2. Upsert each bar. Prices stored verbatim as decimal strings.
    const upsert = db.prepare(
      `INSERT INTO market_prices
         (id, instrument_id, date, open, high, low, close, volume, adjustment, provider, retrieved_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         open = excluded.open,
         high = excluded.high,
         low = excluded.low,
         close = excluded.close,
         volume = excluded.volume,
         provider = excluded.provider,
         retrieved_at = excluded.retrieved_at`
    );
    for (const bar of payload.bars) {
      upsert.run(
        priceRowId(instrument.id, bar.date, bar.adjustment),
        instrument.id,
        bar.date,
        bar.open,
        bar.high,
        bar.low,
        bar.close,
        bar.volume,
        bar.adjustment,
        payload.provider,
        payload.retrievedAt,
        nowSec
      );
    }

    // 3. Record the ingestion run for provenance and freshness.
    db.prepare(
      `INSERT INTO data_ingestion_runs
         (id, provider, status, records_processed, outputsize, note, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      runId,
      payload.provider,
      "completed",
      payload.bars.length,
      payload.outputsize,
      payload.note,
      nowSec,
      nowSec
    );

    return { instrumentId: instrument.id, created, barsWritten: payload.bars.length, runId };
  });

  return run();
}

export interface IngestFundamentalsResult {
  instrumentId: string;
  created: boolean;
  runId: string;
}

function fundamentalsRowId(
  instrumentId: string,
  reportDate: string,
  periodType: string
): string {
  // Deterministic, collision-resistant id for the natural key.
  const h = crypto
    .createHash("sha256")
    .update(`${instrumentId}|${reportDate}|${periodType}`)
    .digest("hex")
    .slice(0, 32);
  return `fn_${h}`;
}

export function ingestFundamentals(payload: FundamentalPayload): IngestFundamentalsResult {
  const db = getSqlite();

  const runId = `run_${crypto.randomUUID()}`;
  const nowSec = Math.floor(Date.now() / 1000);

  return db.transaction(() => {
    // 1. Resolve or create the instrument by symbol.
    let instrument = db
      .prepare(`SELECT id, symbol FROM instruments WHERE symbol = ? COLLATE NOCASE`)
      .get(payload.symbol) as { id: string; symbol: string } | undefined;

    let created = false;
    if (!instrument) {
      const id = `inst_${crypto.randomUUID()}`;
      db.prepare(
        `INSERT INTO instruments (id, symbol, name, asset_type, currency, provider, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        payload.symbol,
        payload.symbol,
        "stock",
        "USD",
        payload.provider,
        nowSec,
        nowSec
      );
      instrument = { id, symbol: payload.symbol };
      created = true;
    }

    // 2. Upsert the fundamentals row. Natural key is (instrument, report_date, period_type).
    const upsert = db.prepare(
      `INSERT INTO fundamentals
         (id, instrument_id, report_date, period_type, fiscal_year, fiscal_period,
          provider, retrieved_at, source_url, revenue, net_income, total_assets,
          total_liabilities, shareholders_equity, operating_cash_flow,
          shares_outstanding, earnings_per_share_basic, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(instrument_id, report_date, period_type) DO UPDATE SET
         id = excluded.id,
         fiscal_year = excluded.fiscal_year,
         fiscal_period = excluded.fiscal_period,
         provider = excluded.provider,
         retrieved_at = excluded.retrieved_at,
         source_url = excluded.source_url,
         revenue = excluded.revenue,
         net_income = excluded.net_income,
         total_assets = excluded.total_assets,
         total_liabilities = excluded.total_liabilities,
         shareholders_equity = excluded.shareholders_equity,
         operating_cash_flow = excluded.operating_cash_flow,
         shares_outstanding = excluded.shares_outstanding,
         earnings_per_share_basic = excluded.earnings_per_share_basic`
    );
    upsert.run(
      fundamentalsRowId(instrument.id, payload.reportDate, payload.periodType),
      instrument.id,
      payload.reportDate,
      payload.periodType,
      payload.fiscalYear,
      payload.fiscalPeriod,
      payload.provider,
      payload.retrievedAt,
      payload.sourceUrl,
      payload.revenue,
      payload.netIncome,
      payload.totalAssets,
      payload.totalLiabilities,
      payload.shareholdersEquity,
      payload.operatingCashFlow,
      payload.sharesOutstanding,
      payload.earningsPerShareBasic,
      nowSec
    );

    // 3. Record the ingestion run for provenance and freshness.
    db.prepare(
      `INSERT INTO data_ingestion_runs
         (id, provider, status, records_processed, outputsize, note, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      runId,
      payload.provider,
      "completed",
      1,
      payload.periodType,
      null,
      nowSec,
      nowSec
    );

    return { instrumentId: instrument.id, created, runId };
  })();
}
