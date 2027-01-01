import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const now = sql`(unixepoch())`;

/**
 * P0 minimum entities (EDGE_PROJECT_STARTER_PROMPT.md §11).
 * Monetary values stored as integer minor units (cents) where appropriate.
 * Timestamps stored as Unix seconds (UTC). Currency codes explicit.
 */

export const instruments = sqliteTable("instruments", {
  id: text("id").primaryKey(),
  symbol: text("symbol").notNull(),
  name: text("name").notNull(),
  assetType: text("asset_type").notNull(), // stock | etf | crypto | fund
  exchange: text("exchange"),
  currency: text("currency").notNull().default("USD"),
  provider: text("provider"),
  providerId: text("provider_id"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
  updatedAt: integer("updated_at", { mode: "timestamp" }).default(now),
});

export const marketPrices = sqliteTable("market_prices", {
  id: text("id").primaryKey(),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  // Trade date (UTC) as ISO date string.
  date: text("date").notNull(),
  open: text("open"), // decimal string
  high: text("high"),
  low: text("low"),
  close: text("close"),
  volume: integer("volume"),
  adjustedClose: text("adjusted_close"),
  // Adjustment methodology for this row. One of:
  // 'unadjusted' | 'split_adjusted' | 'dividend_adjusted' | 'unknown'.
  // Alpha Vantage TIME_SERIES_DAILY returns raw/unadjusted prices, so these
  // rows are recorded as 'unadjusted' and never mixed silently with adjusted data.
  adjustment: text("adjustment"),
  provider: text("provider"),
  retrievedAt: integer("retrieved_at", { mode: "timestamp" }).default(now),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const watchlists = sqliteTable("watchlists", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const watchlistItems = sqliteTable("watchlist_items", {
  id: text("id").primaryKey(),
  watchlistId: text("watchlist_id")
    .notNull()
    .references(() => watchlists.id),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  note: text("note"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const portfolios = sqliteTable("portfolios", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default("Main"),
  baseCurrency: text("base_currency").notNull().default("GBP"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const transactions = sqliteTable("transactions", {
  id: text("id").primaryKey(),
  portfolioId: text("portfolio_id")
    .notNull()
    .references(() => portfolios.id),
  instrumentId: text("instrument_id").references(() => instruments.id),
  // buy | sell | dividend | deposit | withdrawal | transfer
  type: text("type").notNull(),
  // Integer minor units (cents) in the transaction currency.
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull(),
  priceMinor: integer("price_minor"), // price per share in minor units
  quantity: text("quantity"), // decimal string
  feeMinor: integer("fee_minor").default(0),
  // Trade date (UTC) as ISO date string.
  date: text("date").notNull(),
  note: text("note"),
  sourceRow: text("source_row"), // raw imported row for audit
  importBatchId: text("import_batch_id").references(() => importBatches.id),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const importBatches = sqliteTable("import_batches", {
  id: text("id").primaryKey(),
  source: text("source").notNull(), // csv | broker | manual
  fileName: text("file_name"),
  rowCount: integer("row_count").default(0),
  status: text("status").notNull().default("pending"), // pending | completed | failed
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const paperTrades = sqliteTable("paper_trades", {
  id: text("id").primaryKey(),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  // open | closed
  status: text("status").notNull().default("open"),
  entryPriceMinor: integer("entry_price_minor"),
  exitPriceMinor: integer("exit_price_minor"),
  quantity: text("quantity"),
  currency: text("currency").notNull(),
  openedAt: integer("opened_at", { mode: "timestamp" }).default(now),
  closedAt: integer("closed_at", { mode: "timestamp" }),
});

export const paperTradeEvents = sqliteTable("paper_trade_events", {
  id: text("id").primaryKey(),
  paperTradeId: text("paper_trade_id")
    .notNull()
    .references(() => paperTrades.id),
  type: text("type").notNull(), // entry | exit | adjustment
  priceMinor: integer("price_minor"),
  quantity: text("quantity"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const dataIngestionRuns = sqliteTable("data_ingestion_runs", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  status: text("status").notNull(), // started | completed | failed
  recordsProcessed: integer("records_processed").default(0),
  // Provider API requests consumed by this run (Alpha Vantage free tier: 25/day).
  requestsUsed: integer("requests_used").default(0),
  // History depth requested/returned (e.g. 'compact' | 'full'), or null if unknown.
  outputsize: text("outputsize"),
  note: text("note"),
  error: text("error"),
  startedAt: integer("started_at", { mode: "timestamp" }).default(now),
  finishedAt: integer("finished_at", { mode: "timestamp" }),
});

export const fundamentals = sqliteTable("fundamentals", {
  id: text("id").primaryKey(),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  // Period end date (UTC) as ISO date string.
  reportDate: text("report_date").notNull(),
  // "10-K" | "10-Q".
  periodType: text("period_type").notNull(),
  fiscalYear: integer("fiscal_year"),
  fiscalPeriod: text("fiscal_period"),
  provider: text("provider").notNull().default("sec_edgar"),
  retrievedAt: integer("retrieved_at", { mode: "timestamp" }).default(now),
  sourceUrl: text("source_url"),
  // Key metrics as decimal strings (None when not reported).
  revenue: text("revenue"),
  netIncome: text("net_income"),
  totalAssets: text("total_assets"),
  totalLiabilities: text("total_liabilities"),
  shareholdersEquity: text("shareholders_equity"),
  operatingCashFlow: text("operating_cash_flow"),
  sharesOutstanding: text("shares_outstanding"),
  earningsPerShareBasic: text("earnings_per_share_basic"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const opportunities = sqliteTable("opportunities", {
  id: text("id").primaryKey(),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  scanId: text("scan_id"),
  score: integer("score"), // 0-100
  label: text("label"), // Exceptional | High conviction | Developing | Watchlist | Rejected
  rationale: text("rationale"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(now),
});

export const researchReports = sqliteTable("research_reports", {
  id: text("id").primaryKey(),
  instrumentId: text("instrument_id")
    .notNull()
    .references(() => instruments.id),
  title: text("title").notNull(),
  content: text("content").notNull(),
  aiGenerated: integer("ai_generated").default(0),
  sourceData: text("source_data"), // JSON snapshot of evidence
  generatedAt: integer("generated_at", { mode: "timestamp" }).default(now),
});
