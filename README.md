# EDGE — Personal Investment Intelligence Platform

A private, cloud-hosted investment research and portfolio workstation for one
user. Decision-support software, not an automated trading system. See
`EDGE_PROJECT_STARTER_PROMPT.md` for the full product brief.

## Stack

- Frontend: Next.js (App Router), TypeScript, Tailwind CSS
- Database: Cloudflare D1 (SQLite) via Drizzle ORM
- Deployment: Cloudflare Pages + Workers
- Analysis: Python (data ingestion, calculations, scans, backtesting — later milestones)
- Charts: TradingView Lightweight Charts (later milestones)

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
- Python analysis jobs not yet implemented.
- Cloudflare Access must be configured outside the application.

## License

Private use.
