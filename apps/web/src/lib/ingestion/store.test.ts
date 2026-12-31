import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { setSqliteForTests } from "@/lib/db/client";
import { ingestPriceSeries } from "./store";
import type { PricePayload } from "./validate";

// Vitest runs with cwd = apps/web (where vitest.config.ts lives).
const MIGRATIONS_DIR = path.resolve(process.cwd(), "drizzle/migrations");

let db: Database.Database;

function makePayload(over: Partial<PricePayload> = {}): PricePayload {
  return {
    symbol: "VOD",
    provider: "alpha_vantage",
    retrievedAt: 1704067200,
    adjustment: "unadjusted",
    outputsize: "compact",
    note: "free tier",
    bars: [
      { date: "2024-01-03", open: "100.0", high: "105.0", low: "99.0", close: "104.0", volume: 1000, adjustment: "unadjusted" },
      { date: "2024-01-02", open: "98.0", high: "101.0", low: "97.0", close: "100.0", volume: 800, adjustment: "unadjusted" },
    ],
    ...over,
  };
}

beforeEach(() => {
  db = new Database(":memory:");
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files) {
    db.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
  }
  setSqliteForTests(db);
});

afterEach(() => {
  setSqliteForTests(null);
  db.close();
});

describe("ingestPriceSeries", () => {
  it("creates the instrument and writes bars", () => {
    const result = ingestPriceSeries(makePayload());
    expect(result.created).toBe(true);
    expect(result.barsWritten).toBe(2);

    const inst = db.prepare(`SELECT * FROM instruments WHERE symbol = ?`).get("VOD");
    expect(inst).toBeTruthy();
    const prices = db
      .prepare(`SELECT close FROM market_prices WHERE instrument_id = ?`)
      .all(result.instrumentId) as { close: string }[];
    expect(prices).toHaveLength(2);
    // Prices stored verbatim as decimal strings.
    const closes = prices.map((p) => p.close).sort();
    expect(closes).toEqual(["100.0", "104.0"]);
  });

  it("is idempotent: re-ingesting the same data does not duplicate rows", () => {
    const first = ingestPriceSeries(makePayload());
    const second = ingestPriceSeries(makePayload());

    // Same instrument resolved (not recreated).
    expect(second.created).toBe(false);
    expect(second.instrumentId).toBe(first.instrumentId);

    const count = db
      .prepare(`SELECT COUNT(*) AS n FROM market_prices WHERE instrument_id = ?`)
      .get(first.instrumentId) as { n: number };
    expect(count.n).toBe(2); // still 2, not 4
  });

  it("updates an existing bar on re-ingest (upsert, not insert)", () => {
    ingestPriceSeries(makePayload());
    // Re-ingest the same date with a corrected close.
    ingestPriceSeries(
      makePayload({
        bars: [
          { date: "2024-01-03", open: "100.0", high: "105.0", low: "99.0", close: "106.0", volume: 1000, adjustment: "unadjusted" },
          { date: "2024-01-02", open: "98.0", high: "101.0", low: "97.0", close: "100.0", volume: 800, adjustment: "unadjusted" },
        ],
      })
    );
    const row = db
      .prepare(`SELECT close FROM market_prices WHERE date = ?`)
      .get("2024-01-03") as { close: string };
    expect(row.close).toBe("106.0"); // updated in place
  });

  it("records an ingestion run for provenance", () => {
    const result = ingestPriceSeries(makePayload());
    const run = db
      .prepare(`SELECT records_processed, status FROM data_ingestion_runs WHERE id = ?`)
      .get(result.runId) as { records_processed: number; status: string };
    expect(run).toBeTruthy();
    expect(run.records_processed).toBe(2);
    expect(run.status).toBe("completed");
  });

  it("never fabricates: only supplied bars are written", () => {
    ingestPriceSeries(makePayload({ bars: [makePayload().bars[0]] }));
    const result = ingestPriceSeries(makePayload());
    // Two distinct dates across calls, but each upserted by natural key.
    const count = db
      .prepare(`SELECT COUNT(*) AS n FROM market_prices WHERE instrument_id = ?`)
      .get(result.instrumentId) as { n: number };
    expect(count.n).toBe(2);
  });
});
