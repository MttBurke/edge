# EDGE — Personal Investment Intelligence Platform

A private, cloud-hosted investment research and portfolio workstation for one
user. Decision-support software, not an automated trading system. See
`EDGE_PROJECT_STARTER_PROMPT.md` for the full product brief.

## Stack

- Frontend: Next.js (App Router), TypeScript, Tailwind CSS
- Database: Cloudflare D1 (SQLite) via Drizzle ORM
- Deployment: Cloudflare Pages + Workers
- Analysis: Python 3.13 (`analysis/`) — market-data ingestion, calculations, scans (later milestones)
- Charts: none custom — instrument pages link out to TradingView
- Market data: Alpha Vantage (free tier) for prices; SEC EDGAR (free, no key) for fundamentals — see `analysis/docs/market-data-providers.md`

## Local development

1. Install dependencies:

```bash
cd apps/web
npm install
```

2. Copy the environment example and fill in values (secrets never committed):

```bash
cp ../.env.example .env.local
```

3. Set up the local D1-compatible database (SQLite) and apply migrations:

```bash
npx drizzle-kit generate   # create a new migration
npx drizzle-kit migrate    # apply migrations locally
```

4. Run the dev server:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Market-data ingestion (Milestone 2)

Data flows: **Alpha Vantage → Python jobs (`analysis/`) → authenticated HTTP
endpoint → D1/SQLite**. Python never touches the database directly; the web app
owns the only write path (`POST /api/ingest/prices`, bearer-token protected by
`INGESTION_API_TOKEN`).

One-time Python setup:

```bash
cd analysis
py -m venv .venv            # or: python -m venv .venv
.venv/Scripts/pip install -r requirements.txt   # Windows
```

Then, with the dev server running and `ALPHA_VANTAGE_API_KEY`,
`INGESTION_API_TOKEN`, and `INGESTION_API_URL` set (see `.env.example`):

```bash
cd analysis
# Find a symbol:
.venv/Scripts/python -m edge.data.cli --lookup vodafone
# Ingest daily prices for a watchlist:
.venv/Scripts/python -m edge.data.cli VOD AAPL MSFT
# Ingest SEC EDGAR fundamentals (EDGE_SEC_USER_AGENT also required):
.venv/Scripts/python -m edge.data.cli --fundamentals AAPL MSFT
```

Notes:

- The Alpha Vantage free tier allows **25 requests/day**; the CLI tracks and
  enforces this locally, caches responses, and never fabricates data on failure.
- Prices are stored raw/**unadjusted** (free-tier limitation) with full
  provenance (provider, retrieval timestamp, adjustment).
- SEC EDGAR fundamentals come from XBRL company facts (`data.sec.gov`); the SEC
  requires a descriptive `User-Agent`, set via `EDGE_SEC_USER_AGENT` (e.g.
  `"EDGE Research (mailto:you@example.com)"`). Values are extracted from the
  latest 10-K (falling back to 10-Q) and stored as decimal strings.
- Both price and fundamentals ingestion are idempotent: re-running upserts on
  the natural key and does not duplicate rows.
- Tests: `.venv/Scripts/python -m pytest` (from `analysis/`).

## Deployment

Deploy to Cloudflare Pages + Workers:

1. Push this repository to GitHub.
2. Connect the repo to Cloudflare Pages.
3. Add environment variables/secrets (D1 database ID, API token, etc.) in the Pages dashboard or via `wrangler secret`.
4. Create a D1 database and bind it to the Pages function.
5. Run D1 migrations against the production database.
6. Deploy.

Access is protected at the hosting layer by Cloudflare Access (configured outside the app).

## Migrations

Drizzle migrations are the source of truth for the D1 schema, stored under
`apps/web/drizzle/migrations/`.

## Backups

Export/backup instructions for D1 to be added once data exists. Never store
write credentials in browser code, GitHub source, logs, or committed files.

## Known limitations

- No application login or multi-user management (single-user personal phase).
- Alpha Vantage free tier: 25 requests/day, ~100 bars of raw/unadjusted daily
  history per symbol (`compact`); no real-time quotes. See
  `analysis/docs/market-data-providers.md`.
- Python analysis jobs beyond ingestion (scans, scoring, backtesting) are later
  milestones.
- Cloudflare Access must be configured outside the application.

## License

Private use.
