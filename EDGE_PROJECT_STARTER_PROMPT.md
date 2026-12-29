# EDGE --- Personal Investment Intelligence Platform

## Instructions for the coding agent

You are the lead engineer building **EDGE**, a personal-use investment
research and portfolio platform. Work directly in the repository,
inspect the existing code before changing anything, and build
incrementally. Do not merely produce plans or pseudocode: implement, run
checks, and report what changed.

The owner is comfortable with full-stack development. Prioritise a
working, understandable product over enterprise architecture.

## 1. Product objective

Build a private, cloud-hosted investment workstation for one user
initially. It should help the owner:

-   Track long-term investments and portfolio performance.
-   Discover and research potential investment opportunities.
-   Analyse swing-trading setups.
-   Maintain investment theses and monitor whether evidence changes.
-   Paper trade strategies.
-   Eventually learn and simulate the options Wheel strategy.

EDGE is decision-support software, not an automated trading system. It
must explain its reasoning, show evidence and counterarguments, and
never promise returns or imply that a score predicts future performance.

## 2. Explicitly out of scope for the first version

Do not build these yet:

-   Application login, registration, user profiles or multi-tenant user
    management.
-   Payments, subscriptions, billing or commercial SaaS functionality.
-   Live broker execution or automated trading.
-   Complex multi-leg options execution.
-   Social features, public trade signals or mobile apps.
-   Always-on workers or paid infrastructure unless specifically
    approved.

Protect the private deployment at the hosting layer using Cloudflare
Access. Do not expose the application or database write credentials
publicly.

Keep the design extensible so authentication, multiple users and
PostgreSQL can be added later, but do not implement those features now.

## 3. Preferred technology and hosting

Use the following stack unless the repository already has a sound
equivalent:

-   **Frontend:** Next.js, TypeScript, App Router.
-   **Hosting:** Cloudflare Pages / Workers using the currently
    supported Next.js deployment approach (verify compatibility before
    choosing adapters).
-   **Database:** Cloudflare D1 (SQLite).
-   **ORM and migrations:** Drizzle ORM with the SQLite/D1 dialect.
-   **Charts:** TradingView Lightweight Charts.
-   **UI:** Tailwind CSS; use a consistent, restrained
    financial-workstation design.
-   **Analysis:** Python for data ingestion, financial calculations,
    scans and backtesting.
-   **Scheduled jobs:** GitHub Actions for scheduled Python jobs where
    practical.
-   **Source control:** GitHub.
-   **Access protection:** Cloudflare Access, configured outside the
    application.
-   **AI:** Optional OpenAI API integration, disabled unless an API key
    is configured.

Target a £0/month hosting and data-infrastructure baseline within
free-tier limits. Clearly identify any feature that would incur costs.
Do not assume AI API usage, market data or domains are free.

### D1/Python integration constraint

D1 is not a conventional PostgreSQL server and Python should not assume
it can open a normal database connection to D1. Keep the integration
explicit and secure. Prefer a small authenticated ingestion/API endpoint
on the Cloudflare application for scheduled Python jobs, or another
supported Cloudflare mechanism. Never put a database write secret in
browser code, GitHub source, logs or committed files.

Use a single documented integration approach; do not build multiple
alternatives prematurely.

## 4. Architecture principles

-   Build a **modular monolith**, not microservices.
-   Separate UI, application services, database access, market-data
    providers and financial calculations.
-   Keep investment strategy logic independent of the database and
    hosting provider.
-   Use Drizzle migrations as the source of truth for D1 schema.
-   Keep SQL and database-specific operations inside the persistence
    layer.
-   Avoid SQLite-specific features where a portable alternative is
    practical.
-   Use decimal-safe arithmetic for money, prices, quantities and
    returns. Do not use JavaScript floating-point arithmetic for
    financial calculations without an explicit precision strategy. Store
    monetary values as integer minor units where appropriate or as
    validated decimal strings / scaled integers.
-   Use UTC timestamps and explicit currency codes.
-   Make imports idempotent; repeated imports must not duplicate
    transactions.
-   Validate all external data and all user-entered values.
-   Keep secrets in environment variables and provide `.env.example`
    with placeholders only.
-   Add tests for financial calculations, imports, scoring and database
    operations.
-   Prefer simple, documented code over premature abstractions.

### Database portability

Design the schema and repository interfaces so a future PostgreSQL
migration is feasible. Do not claim that migration will be automatic.
Avoid scattering raw D1 SQL throughout business logic. Document known
SQLite/D1-specific decisions and maintain export/backup instructions.

## 5. Product modules and delivery priority

### P0 --- first usable personal release

1.  **Dashboard**
    -   Portfolio value and cash, where data is available.
    -   Daily/weekly change with clear calculation basis.
    -   Watchlist highlights.
    -   Recent research and open paper trades.
    -   Data freshness and ingestion status.
2.  **Instrument catalogue**
    -   Searchable securities catalogue.
    -   Symbol, name, asset type, exchange, currency and provider
        identifiers.
    -   Avoid assuming ticker symbols are globally unique.
3.  **Market data**
    -   Daily historical OHLCV data initially.
    -   Provider abstraction so data vendors can be replaced.
    -   Track source and retrieval time.
    -   Handle missing, delayed and adjusted data transparently.
4.  **EDGE Radar**
    -   Screen a defined universe of instruments.
    -   Filter by fundamentals and technical conditions.
    -   Explain why an instrument appears.
    -   Show risks, missing information and reasons to reject.
    -   Store scan timestamp and evidence snapshot.
5.  **Research**
    -   Instrument overview and fundamental metrics.
    -   Technical context.
    -   Catalysts and relevant news where reliable data is available.
    -   Bull case, bear case, risks, valuation considerations and open
        questions.
    -   AI-generated content must be grounded in retrieved data and
        labelled as analysis, not fact.
    -   Preserve report history rather than overwriting previous
        reports.
6.  **Watchlists**
    -   Create, edit and remove personal watchlists and items.
    -   Add notes and thesis links.
7.  **Paper trading**
    -   Record hypothetical entries, exits, costs and rationale.
    -   Track open and closed positions.
    -   No live orders.
8.  **Portfolio import**
    -   Start with CSV import and a preview/reconciliation step.
    -   Support a documented initial CSV format; add broker-specific
        formats incrementally.
    -   Do not invent missing transaction data.
    -   Keep imported source rows and import history for auditability.

### P1 --- after P0 is reliable

-   Investment thesis tracking and thesis-change history.
-   Long-term investment analysis.
-   Swing-trading setup analysis and paper trading.
-   Portfolio performance and benchmark comparisons.
-   Alerts and scheduled monitoring.

### P2 --- only after earlier modules work

-   Wheel strategy learning and paper simulator.
-   Options contract data and complete cash-secured-put / covered-call
    lifecycle.
-   Historical backtesting and walk-forward validation.
-   Broker read-only API integrations where supported.

Do not start P1/P2 work while P0 is incomplete unless the owner
explicitly changes priorities.

## 6. Initial conviction framework

Treat this as a configurable hypothesis, not a validated predictive
model.

Initial candidate dimensions:

-   Business fundamentals: 25%
-   Valuation: 15%
-   Technical structure: 20%
-   Catalysts: 15%
-   Market environment: 10%
-   Sentiment/positioning: 5%
-   Risk-adjusted opportunity: 10%

Display three distinct concepts:

1.  **Opportunity quality** --- how attractive the setup appears.
2.  **Evidence confidence** --- how complete, current and reliable the
    evidence is.
3.  **Portfolio suitability** --- whether it fits the portfolio's risk,
    concentration and objectives.

Do not let a high aggregate score hide a severe risk or missing critical
evidence. Show component scores, evidence, counterarguments, data
freshness and missing fields. Never manufacture confidence where data is
absent.

Possible labels: Exceptional, High conviction, Developing, Watchlist,
Rejected. These labels must be explained and configurable.

## 7. Strategy requirements

### Long-term investing

Focus on business quality, financial health, valuation, earnings, cash
flow, competitive position and thesis validity. Exit reasoning should
consider thesis invalidation, deteriorating fundamentals, excessive
valuation and opportunity cost---not arbitrary holding periods.

### Swing trading

Analyse trend, relative strength, momentum, volume, support/resistance,
catalysts and market conditions. A setup should include a proposed entry
zone, invalidation/stop logic, target scenarios, risk/reward and review
horizon. Clearly distinguish historical observations from forecasts.

### Options / Wheel (later)

Learning and paper simulation only initially. Model cash-secured puts,
covered calls, assignment, collateral, breakeven, premiums, fees,
bid/ask spread, implied volatility, delta, theta and the complete
lifecycle. Compare outcomes against buy-and-hold and cash alternatives.
Do not enable live execution.

## 8. Data-source strategy

Prefer official, free sources where legally and technically suitable:

-   SEC EDGAR submissions and XBRL company facts for US company filings
    and fundamentals.
-   FRED for macroeconomic series.
-   Free market-data tiers only after checking current quotas, coverage,
    reliability and commercial/licensing restrictions.
-   `yfinance` may be used for development experiments only; it is an
    unofficial interface and must not be treated as a guaranteed
    production feed.
-   UK company fundamentals require separate coverage; SEC data does not
    provide comprehensive UK coverage.

Implement provider adapters. Record provider, retrieval time, currency,
units and adjustment methodology. Never silently mix adjusted and
unadjusted prices. Do not scrape sites in breach of their terms. Before
any commercial launch, review redistribution and commercial data
licences.

## 9. Financial correctness and safety

This is a high-priority requirement.

-   Use decimal-safe calculations for money and returns.
-   Distinguish realised and unrealised P&L.
-   Account for fees, dividends, splits, deposits, withdrawals and
    transfers when supported.
-   Track transaction currency and portfolio base currency separately.
-   Do not describe simple price change as total return.
-   State whether performance is time-weighted or money-weighted.
-   Show benchmark and date range for comparative performance.
-   Flag incomplete transaction history and unreliable cost basis.
-   Never fabricate prices, fundamentals, news, analyst estimates or
    options data.
-   Show data timestamps and stale-data warnings.
-   Never claim that EDGE selections will outperform the market.

Backtesting, when implemented, must guard against look-ahead bias,
survivorship bias and unrealistic fills. Include fees, spreads, slippage
and corporate actions where data permits. Compare against sensible
passive baselines.

## 10. Suggested repository structure

Adapt to the existing repository rather than blindly recreating it.

``` text
edge/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── dashboard/
│       │   ├── radar/
│       │   ├── research/
│       │   ├── portfolio/
│       │   ├── watchlists/
│       │   ├── paper-trading/
│       │   └── api/
│       ├── components/
│       └── lib/
│           ├── db/
│           ├── services/
│           └── providers/
├── packages/
│   └── shared/
├── analysis/
│   ├── edge/
│   │   ├── data/
│   │   ├── fundamentals/
│   │   ├── technicals/
│   │   ├── discovery/
│   │   ├── research/
│   │   ├── portfolio/
│   │   └── backtesting/
│   └── tests/
├── database/
│   ├── migrations/
│   └── seed/
├── scripts/
├── .github/workflows/
├── docs/
├── .env.example
└── README.md
```

## 11. Initial database entities

Design the first migration around the minimum entities needed for P0.
Likely entities:

-   instruments
-   market_prices
-   fundamentals
-   opportunities
-   research_reports
-   watchlists
-   watchlist_items
-   portfolios
-   positions (derived or reconciled from transactions; document the
    source of truth)
-   transactions
-   import_batches
-   paper_trades
-   paper_trade_events
-   data_ingestion_runs

Add thesis history, alerts, strategy definitions, options
contracts/cycles, backtest runs and performance snapshots only when
their corresponding features are being implemented.

Do not create `users`, `profiles`, billing or subscription tables in
this personal-only phase. Do not put secrets or credentials in the
database unless there is a clearly justified secure design.

## 12. User interface direction

Build a polished, restrained investment workstation:

-   Dark theme as a considered default, with accessible contrast.
-   Dense but readable information hierarchy.
-   Consistent spacing, typography and number formatting.
-   Clear positive/negative/neutral states; never rely on colour alone.
-   Charts with sensible time ranges and visible data dates.
-   Tables with sorting, filtering and empty/loading/error states.
-   Responsive layout, but prioritise desktop productivity.
-   Avoid decorative dashboard widgets that do not support a decision.

The dashboard should feel like a serious research terminal, not a
generic admin template.

## 13. Development workflow

Work in small, reviewable milestones.

### Milestone 0 --- inspect and establish the project

1.  Inspect the repository and existing tooling.
2.  Report the current state and any conflicts with this brief.
3.  Confirm the supported Cloudflare deployment route for the chosen
    Next.js version.
4.  Create or update architecture notes and `.env.example`.
5.  Do not overwrite existing work without explaining why.

### Milestone 1 --- application foundation

1.  Set up Next.js, TypeScript, linting and formatting.
2.  Configure Drizzle and D1.
3.  Add the first migration and a small seed dataset.
4.  Build the app shell and navigation.
5.  Create a useful dashboard using clearly labelled sample data.
6.  Add local development and deployment instructions.
7.  Run lint, type checks, tests and build.

### Milestone 2 --- real instrument and price data

1.  Add instrument search and catalogue.
2.  Implement one data provider adapter.
3.  Ingest daily historical prices.
4.  Track data provenance and freshness.
5.  Add charts and instrument detail pages.
6.  Test missing data, duplicate imports and provider failures.

### Milestone 3 --- Radar and research

1.  Add initial screening metrics.
2.  Implement transparent scoring and component explanations.
3.  Persist scan results and evidence.
4.  Add research reports with bull/bear cases and citations/links to
    source records.
5.  Add optional AI summarisation only after reliable data retrieval
    exists.

### Milestone 4 --- personal portfolio

1.  Implement CSV import preview and validation.
2.  Add transaction ledger and import idempotency.
3.  Build holdings and cash views.
4.  Add performance calculations with explicit assumptions.
5.  Add watchlists and paper trading.

Do not skip tests or mark a milestone complete if its acceptance
criteria fail.

## 14. Acceptance criteria for the first usable release

The first release is not complete until:

-   The app deploys to the chosen Cloudflare setup.
-   The owner can access it privately through Cloudflare Access.
-   D1 migrations can be applied reproducibly.
-   Instrument search works against persisted data.
-   At least one real data provider can populate historical daily
    prices.
-   The instrument page shows a price chart and data freshness.
-   Radar can run a basic screen and explain why each result appeared.
-   Research reports preserve their source data and generation
    timestamp.
-   CSV import validates rows and prevents duplicate transactions.
-   Financial calculations have automated tests.
-   No API keys or secrets are committed or exposed to the browser.
-   README explains local development, deployment, migrations, backups
    and known limitations.

## 15. How the coding agent should communicate

At the start:

1.  Inspect the repository.
2.  Summarise the existing state.
3.  Identify decisions that genuinely block implementation.
4.  Propose the smallest first milestone.

While working:

-   Implement real files, not just illustrative snippets.
-   Run relevant checks after each meaningful change.
-   Fix failures rather than hiding or bypassing them.
-   Explain assumptions and trade-offs.
-   Ask a question only when a decision is genuinely blocking.
-   Do not add unrelated features or infrastructure.
-   Keep a concise `docs/decision-log.md` for material architecture
    decisions.

At the end of each milestone, report:

-   What was implemented.
-   Files created or changed.
-   Commands and tests run, with results.
-   Any manual setup the owner must complete.
-   Known limitations and the next smallest useful task.

**Start with Milestone 0, then implement Milestone 1. Do not attempt to
build the entire platform in one pass.**
