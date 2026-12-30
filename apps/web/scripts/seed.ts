import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * Seed script for local development.
 *
 * Recreates a local SQLite file (dev.db) from scratch, applies every Drizzle
 * migration in order, and inserts a small, clearly labelled sample dataset.
 * All seed data is demo data — not real market data — and is flagged as such
 * (provider = "demo") so it is never mistaken for live prices or holdings.
 *
 * Run:  npx tsx scripts/seed.ts   (from apps/web)
 *
 * Re-running is safe: the database is rebuilt each time, so the result is
 * always reproducible.
 */

const DB_PATH = path.join(__dirname, "..", "dev.db");
const MIGRATIONS_DIR = path.join(__dirname, "..", "drizzle", "migrations");

// 0. Remove any existing dev database (and WAL/SHM sidecars) for a clean seed.
for (const f of [DB_PATH, `${DB_PATH}-wal`, `${DB_PATH}-shm`]) {
  if (fs.existsSync(f)) fs.rmSync(f);
}

const db = new Database(DB_PATH);

// 1. Apply all Drizzle migrations in filename order.
const migrationFiles = fs
  .readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const file of migrationFiles) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
  db.exec(sql);
}
console.log(`Applied ${migrationFiles.length} migration(s):`, migrationFiles.join(", "));

const now = Math.floor(Date.now() / 1000);
const day = 86400;

// ---- instruments (sample/demo) ----
const instruments = db.prepare(
  `INSERT OR IGNORE INTO instruments (id, symbol, name, asset_type, exchange, currency, provider, provider_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

const instrumentRows = [
  ["inst_vod", "VOD", "Vodafone Group Plc", "stock", "LSE", "GBP", "demo", "demo-vod", now, now],
  ["inst_aapl", "AAPL", "Apple Inc", "stock", "NASDAQ", "USD", "demo", "demo-aapl", now, now],
  ["inst_msft", "MSFT", "Microsoft Corp", "stock", "NASDAQ", "USD", "demo", "demo-msft", now, now],
  ["inst_vwrp", "VWRP", "Vanguard FTSE All-World UCITS ETF", "etf", "LSE", "GBP", "demo", "demo-vwrp", now, now],
  ["inst_brkb", "BRK.B", "Berkshire Hathaway Inc Class B", "stock", "NYSE", "USD", "demo", "demo-brkb", now, now],
  ["inst_gs", "GS", "Goldman Sachs Group Inc", "stock", "NYSE", "USD", "demo", "demo-gs", now, now],
];

for (const row of instrumentRows) instruments.run(row);

// ---- market prices (sample/demo, decimal strings, unadjusted) ----
// adjustment = "unadjusted": demo rows are not split/dividend adjusted, and
// real Alpha Vantage TIME_SERIES_DAILY data is likewise recorded as unadjusted.
const prices = db.prepare(
  `INSERT OR IGNORE INTO market_prices (id, instrument_id, date, open, high, low, close, volume, adjusted_close, adjustment, provider, retrieved_at, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

const priceRows = [
  ["px_vod_1", "inst_vod", "2026-12-28", "78.40", "79.10", "78.00", "78.90", 12000000, "78.90", "unadjusted", "demo", now, now],
  ["px_aapl_1", "inst_aapl", "2026-12-28", "220.10", "222.50", "219.80", "221.30", 45000000, "221.30", "unadjusted", "demo", now, now],
  ["px_msft_1", "inst_msft", "2026-12-28", "415.20", "418.90", "414.50", "417.60", 28000000, "417.60", "unadjusted", "demo", now, now],
  ["px_vwrp_1", "inst_vwrp", "2026-12-28", "102.30", "102.80", "102.00", "102.55", 8000000, "102.55", "unadjusted", "demo", now, now],
  ["px_brkb_1", "inst_brkb", "2026-12-28", "445.00", "447.50", "444.10", "446.20", 3500000, "446.20", "unadjusted", "demo", now, now],
  ["px_gs_1", "inst_gs", "2026-12-28", "410.50", "413.00", "409.20", "411.80", 2100000, "411.80", "unadjusted", "demo", now, now],
];
for (const row of priceRows) prices.run(row);

// ---- watchlist ----
db.prepare(`INSERT OR IGNORE INTO watchlists (id, name, created_at) VALUES (?, ?, ?)`).run(
  "wl_main", "Main Watchlist", now
);

const watchlistItems = db.prepare(
  `INSERT OR IGNORE INTO watchlist_items (id, watchlist_id, instrument_id, note, created_at) VALUES (?, ?, ?, ?, ?)`
);
const watchlistItemRows = [
  ["wli_1", "wl_main", "inst_aapl", "Core holding candidate", now],
  ["wli_2", "wl_main", "inst_vwrp", "Diversified equity core", now],
  ["wli_3", "wl_main", "inst_gs", "Watch for entry on dip", now],
];
for (const row of watchlistItemRows) watchlistItems.run(row);

// ---- portfolio ----
db.prepare(`INSERT OR IGNORE INTO portfolios (id, name, base_currency, created_at) VALUES (?, ?, ?, ?)`).run(
  "pf_main", "Main Portfolio", "GBP", now
);

// ---- transactions (integer minor units, sample/demo) ----
const transactions = db.prepare(
  `INSERT OR IGNORE INTO transactions (id, portfolio_id, instrument_id, type, amount_minor, currency, price_minor, quantity, fee_minor, date, note, source_row, import_batch_id, created_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
);
const transactionRows = [
  ["tx_1", "pf_main", "inst_aapl", "buy", -110650, "USD", -22130, "5.00", 0, "2026-11-01", "Initial seed purchase", null, null, now - 60 * day],
  ["tx_2", "pf_main", "inst_vwrp", "buy", -51275, "GBP", -10255, "5.00", 0, "2026-11-05", "Initial seed purchase", null, null, now - 55 * day],
  ["tx_3", "pf_main", null, "deposit", 100000, "GBP", null, null, 0, "2026-10-25", "Seed cash deposit", null, null, now - 70 * day],
];
for (const row of transactionRows) transactions.run(row);

// ---- import batch (audit trail) ----
db.prepare(`INSERT OR IGNORE INTO import_batches (id, source, file_name, row_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
  "batch_seed", "seed", "seed-data.ts", 0, "completed", now
);

// ---- sample ingestion run (so the dashboard freshness card has something) ----
db.prepare(
  `INSERT OR IGNORE INTO data_ingestion_runs (id, provider, status, records_processed, requests_used, outputsize, note, started_at, finished_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
).run(
  "run_seed", "demo", "completed", priceRows.length, 0, "compact",
  "Sample/demo ingestion run — not a real provider fetch", now - day, now - day
);

console.log("Seed complete. Sample data written to", DB_PATH);
db.close();
