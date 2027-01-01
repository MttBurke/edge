-- Add fundamentals table for SEC EDGAR XBRL company facts ingestion.
-- Idempotent upsert keyed on (instrument_id, report_date, period_type).

CREATE TABLE IF NOT EXISTS fundamentals (
  id TEXT PRIMARY KEY,
  instrument_id TEXT NOT NULL REFERENCES instruments(id),
  report_date TEXT NOT NULL,
  period_type TEXT NOT NULL, -- '10-K' | '10-Q'
  fiscal_year INTEGER,
  fiscal_period TEXT,
  provider TEXT NOT NULL DEFAULT 'sec_edgar',
  retrieved_at INTEGER NOT NULL DEFAULT (unixepoch()),
  source_url TEXT,
  revenue TEXT, -- decimal string
  net_income TEXT, -- decimal string
  total_assets TEXT, -- decimal string
  total_liabilities TEXT, -- decimal string
  shareholders_equity TEXT, -- decimal string
  operating_cash_flow TEXT, -- decimal string
  shares_outstanding TEXT, -- decimal string
  earnings_per_share_basic TEXT, -- decimal string
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_fundamentals_instrument_id ON fundamentals(instrument_id);
CREATE INDEX IF NOT EXISTS idx_fundamentals_report_date ON fundamentals(report_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fundamentals_unique_period
  ON fundamentals(instrument_id, report_date, period_type);
