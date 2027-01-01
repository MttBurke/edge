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

Build a private, cloud-hosted investment research and options-premium
workstation for one user initially. EDGE has two equally important
strategy engines:

-   **High-conviction ownership:** identify excellent businesses,
    assess business quality and valuation, and propose patient share
    ownership when the price and thesis justify it.
-   **Options premium:** evaluate cash-secured puts and covered calls,
    including the complete Wheel lifecycle, as alternative ways to
    express a view or generate premium when the risk/reward is suitable.

The intended holding horizon ranges from days and weeks to months or
potentially years. EDGE is not a day-trading or charting platform. Its
central philosophy is: find attractive opportunities, understand why
they are attractive, compare suitable ways to express the trade, and
manage risk patiently. Sometimes the correct proposal is no trade.

EDGE is decision-support software, not an automated trading system. It
must explain its reasoning, show evidence and counterarguments, preserve
assumptions and data timestamps, and never promise returns or imply that
a score predicts future performance.

## 2. Explicitly out of scope for the first version

Do not build these yet:

-   Application login, registration, user profiles or multi-tenant user
    management.
-   Payments, subscriptions, billing or commercial SaaS functionality.
-   Live broker execution or automated trading.
-   Naked calls, uncovered puts, speculative long options and complex
    multi-leg options strategies.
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
-   **Charts:** Do not build a custom charting system. Link to an
    established charting service such as TradingView for visual
    inspection; EDGE stores and analyses its own licensed data.
-   **UI:** Tailwind CSS; use a consistent, restrained
    financial-workstation design.
-   **Analysis:** Python for data ingestion, financial calculations,
    scans and backtesting.
-   **Scheduled jobs:** GitHub Actions for scheduled Python analysis
    and ingestion jobs where practical.
-   **Source control:** GitHub.
-   **Access protection:** Cloudflare Access, configured outside the
    application.
-   **AI:** Optional OpenAI API integration, disabled unless an API key
    is configured. Use AI for research synthesis and explanation, not
    for unverified financial arithmetic or unrestricted execution.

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

### Deployment model

-   Deploy the Next.js frontend and its server-side API together as one
    Cloudflare application.
-   Keep Python in this same Git repository, but run its scheduled jobs
    separately in GitHub Actions.
-   Apply D1 schema migrations as a controlled deployment step; do not
    assume database migrations and application code are the same action.
-   Python jobs should call a protected application ingestion endpoint
    (or the single documented supported mechanism) to persist results.
-   Keep the system designed for a possible PostgreSQL move, but do not
    introduce a second database or a separate FastAPI service now.
-   Treat £0/month as a target, not a guarantee. Check free-tier quotas,
    backups, domain costs, data licensing and AI usage before enabling
    paid services.

## 4. Architecture principles

-   Build a **modular monolith**, not microservices.
-   Keep the Next.js frontend and API in one application and one
    deployment. Keep Python analysis and scheduled jobs in the same
    monorepo but execute/deploy them separately through GitHub Actions.
-   Protect the private app with Cloudflare Access; do not build
    application authentication for the personal-use phase.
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

### P0 --- foundation and reliable data

1.  Repository, deployment, D1, migrations and private Cloudflare Access.
2.  Instrument catalogue and provider-adapter framework.
3.  Daily historical OHLCV ingestion, normalisation, validation and
    data-quality visibility.
4.  Initial fundamental data ingestion and source provenance.
5.  Python calculation/test foundation and a minimal research-ready UI.

### P1 --- research and opportunity discovery

-   EDGE Radar for screening and ranking companies.
-   Fundamental, valuation, technical-context and catalyst research.
-   AI-assisted research reports with evidence, bull/bear cases and
    thesis-invalidation conditions.
-   Watchlists and thesis history.
-   Portfolio ledger, CSV import, holdings and performance.
-   Trade proposals and human approval workflow; paper trading only.

### P2 --- options income and validation

-   Options-chain provider integration after coverage, cost and licence
    checks.
-   Cash-secured puts, covered calls and full Wheel lifecycle.
-   Strategy Lab to compare shares, cash-secured puts, covered calls,
    waiting and no-trade scenarios.
-   Portfolio-aware risk engine and monitoring.
-   Backtesting, walk-forward validation and performance attribution.

Do not skip reliable data and financial correctness to rush into AI,
options or automation. The owner may reprioritise modules explicitly.

## 6. Initial conviction framework

Treat this as a configurable hypothesis, not a validated predictive
model. The owner's selected risk profile is **MEDIUM-AGGRESSIVE**. This
means a meaningful appetite for volatility and selective concentration
in well-researched, high-conviction opportunities, but not an
unrestricted mandate to maximise risk. Do not silently interpret this
profile as AGGRESSIVE or CONSERVATIVE.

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

### Risk profile: MEDIUM-AGGRESSIVE

Implement risk preferences as explicit, configurable settings rather
than hard-coded assumptions. The default profile should:

-   Permit selective concentration where conviction and evidence are
    strong, while actively measuring single-name, sector and correlated
    exposure.
-   Accept above-average volatility and meaningful drawdowns, but
    require downside scenarios and a clear thesis-invalidation plan.
-   Prefer patient, opportunity-led allocation over frequent trading.
-   Avoid forcing diversification for its own sake, but flag when
    concentration becomes material.
-   Never equate willingness to take risk with willingness to accept
    undefined or unlimited loss.

Do not invent numerical portfolio limits. Store configurable limits for
maximum position size, sector exposure, options collateral, portfolio
concentration and liquidity. Until the owner configures a limit, show it
as unset and do not pretend a hard control is active. Require explicit
owner approval to change hard risk limits.

Keep the deterministic risk engine separate from AI recommendations.
At minimum, assess position and portfolio exposure, correlation,
sector concentration, liquidity, bid/ask spreads, event/earnings risk,
collateral and severe downside scenarios. Include a manual kill switch
and record any owner override with a reason.

## 7. Strategy requirements

### Engine A: high-conviction ownership

Analyse business quality, competitive advantage, management, revenue and
earnings growth, free cash flow, margins, balance sheet, debt, valuation,
historical multiples, comparable companies, catalysts and thesis risks.
A great company is not automatically a great investment at any price.

A proposal should include valuation assumptions, entry conditions or
zones, expected holding horizon, position-size proposal (subject to the
risk engine), bull and bear cases, downside scenarios, opportunity cost
and explicit thesis-invalidation conditions.

### Engine B: options premium

Initial supported strategies are limited to:

-   Cash-secured puts.
-   Covered calls against shares already owned or shares acquired
    through assignment.
-   The complete Wheel lifecycle as a sequence of those two strategies.

Do not initially support naked calls, uncovered puts, speculative long
calls/puts or complex spreads. No live execution.

For each candidate, calculate deterministically: net premium after
fees, collateral, breakeven, maximum profit/loss, annualised return and
its assumptions, Greeks, implied and historical volatility, liquidity,
bid/ask spread, volume, open interest, earnings/event exposure,
assignment outcomes and underlying downside scenarios. Compare with
buying shares, holding cash or waiting. Covered calls must show capped
upside and assignment risk; cash-secured puts must show the risk of
being assigned a falling stock. Premium is not guaranteed profit.

Do not mechanically sell options. A proposal may conclude that shares,
waiting or no trade is preferable.

### Strategy comparison and decision output

For a promising company, compare buying shares, selling a cash-secured
put, waiting for a better entry and (where shares are already held)
selling a covered call. Keep three scores separate: business quality,
opportunity quality and suitability of the specific trade. A strong
company score must not conceal unattractive valuation, weak evidence or
poor trade suitability.

## 8. AI, analysis and approval architecture

Do not build one monolithic AI agent that owns the entire investment
decision. Use specialised analytical responsibilities coordinated by a
decision layer:

-   Fundamental analyst.
-   Valuation analyst.
-   Technical-context analyst.
-   Options analyst.
-   Catalyst/research analyst.
-   Risk analyst.
-   Decision coordinator that compares evidence and produces a
    structured proposal.

Use deterministic Python for prices, returns, valuation arithmetic,
Greeks, option payoffs, collateral, position sizing, exposure and
performance calculations. Use AI for interpretation, evidence synthesis,
research questions, counterarguments and readable explanations.

Every report/proposal must retain source references, source timestamps,
as-of dates, assumptions, bull and bear cases, missing or weak evidence,
risk scenarios, thesis-invalidation conditions and why the proposed
strategy is suitable. Clearly label facts, calculations, assumptions and
AI interpretation. Do not fabricate confidence or fill missing data with
guesses.

Keep research, strategy selection, risk checks, approval and execution
as separate stages. Initial workflow:

1.  AI researches and proposes.
2.  Owner approves, rejects or edits.
3.  Approved ideas may be paper traded.
4.  Automated paper approval may be considered after validation.
5.  Live execution is out of scope until explicitly authorised and
    separately designed with hard deterministic controls.

AI must never have unrestricted broker access. A human approval action
must be explicit and auditable.

## 9. Data-source strategy

Prefer official, free sources where legally and technically suitable:

-   SEC EDGAR submissions and XBRL company facts for US company filings
    and fundamentals.
-   FRED for macroeconomic series.
-   Free market-data tiers only after checking current quotas, coverage,
    reliability and commercial/licensing restrictions.
-   `yfinance` may be used for development experiments only; it is an
    unofficial interface and must not be treated as a guaranteed
    production feed.
-   Alpha Vantage or another free/low-cost price provider may be used
    only after checking current quotas, history depth, adjusted-price
    behaviour and licensing. Do not assume a free tier supplies full
    historical data or options chains.
-   Options data requires a separately evaluated specialist provider;
    verify chain coverage, Greeks, historical availability, rate limits,
    cost and redistribution rights before committing to it.
-   UK company fundamentals require separate coverage; SEC data does not
    provide comprehensive UK coverage.

Implement provider adapters. Record provider, retrieval time, currency,
units and adjustment methodology. Never silently mix adjusted and
unadjusted prices. Do not scrape sites in breach of their terms. Before
any commercial launch, review redistribution and commercial data
licences.

## 10. Financial correctness and safety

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
-   Preserve point-in-time data where possible so historical research
    and backtests use only information available at the decision date.
-   Keep current, historical and point-in-time datasets distinguishable.
-   Never silently substitute stale, missing or synthetic values.
-   Make data provenance visible: provider, retrieval time, as-of date,
    freshness, coverage, adjustment status and validation state.

Backtesting, when implemented, must guard against look-ahead bias,
survivorship bias and unrealistic fills. Include fees, spreads, slippage
and corporate actions where data permits. Compare against sensible
passive baselines.

## 11. Suggested repository structure

Adapt to the existing repository rather than blindly recreating it.

``` text
edge/
├── apps/
│   └── web/                    # Next.js UI + API, deployed together
│       ├── app/
│       ├── components/
│       └── lib/
│           ├── db/
│           ├── services/
│           └── providers/
├── analysis/                   # Python analysis and scheduled jobs
│   ├── edge/
│   │   ├── data/
│   │   ├── fundamentals/
│   │   ├── valuation/
│   │   ├── technicals/
│   │   ├── discovery/
│   │   ├── research/
│   │   ├── options/
│   │   ├── portfolio/
│   │   ├── risk/
│   │   ├── monitoring/
│   │   └── backtesting/
│   └── tests/
├── database/
│   ├── migrations/
│   └── seed/
├── scripts/
├── .github/workflows/          # Python schedules / CI
├── docs/
├── .env.example
├── .gitignore
└── README.md
```

## 12. Initial database entities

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
-   provider_status / data_quality records where needed

Add thesis history, alerts, strategy definitions, options
contracts/cycles, backtest runs, evidence records and performance
snapshots only when their corresponding features are being implemented.
Keep transaction records as the source of truth for portfolio positions;
if positions are cached/derived, document and test reconciliation.

Do not create `users`, `profiles`, billing or subscription tables in
this personal-only phase. Do not put secrets or credentials in the
database unless there is a clearly justified secure design.

## 13. User interface direction

Build a polished, restrained investment workstation:

-   Dark theme as a considered default, with accessible contrast.
-   Dense but readable information hierarchy.
-   Consistent spacing, typography and number formatting.
-   Clear positive/negative/neutral states; never rely on colour alone.
-   Use external chart links (for example TradingView) for visual chart
    inspection. Do not build custom candlestick charts, drawing tools,
    chart streaming or a charting platform. EDGE may calculate technical
    indicators as analytical inputs, not as a reason to recreate charts.
-   Tables with sorting, filtering and empty/loading/error states.
-   Responsive layout, but prioritise desktop productivity.
-   Avoid decorative dashboard widgets that do not support a decision.

The dashboard should feel like a serious research terminal, not a
generic admin template.

## 14. Development workflow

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

### Milestone 2 --- reliable market and fundamental data

1.  Add instrument search and catalogue.
2.  Implement one provider adapter for daily historical OHLCV.
3.  Ingest, normalise, validate and deduplicate daily prices.
4.  Track provenance, adjustment methodology, coverage and freshness.
5.  Add fundamental ingestion from an appropriate source (SEC EDGAR
    for US filings/XBRL; evaluate separate UK coverage).
6.  Test missing data, duplicate imports, corporate actions and provider
    failures. Do not build custom charting.

### Milestone 3 --- research and Radar

1.  Add fundamental, valuation and technical-context calculations.
2.  Implement transparent screening with separate quality,
    opportunity and evidence-confidence measures.
3.  Persist scan results and evidence snapshots.
4.  Add research reports with bull/bear cases, assumptions, source
    references, risks and thesis-invalidation conditions.
5.  Add specialist AI analysis only after reliable data retrieval
    exists. Use deterministic code for financial calculations.

### Milestone 4 --- portfolio and approval workflow

1.  Implement CSV import preview, validation and idempotency.
2.  Add transaction ledger and holdings/cash views.
3.  Add performance calculations with explicit assumptions and
    benchmark comparisons.
4.  Add trade proposals, human approve/reject/edit decisions and paper
    trading. Do not connect live execution.

Do not skip tests or mark a milestone complete if its acceptance
criteria fail.

## 15. Acceptance criteria for the first usable release

The first release is not complete until:

-   The app deploys to the chosen Cloudflare setup.
-   The owner can access it privately through Cloudflare Access.
-   D1 migrations can be applied reproducibly.
-   Instrument search works against persisted data.
-   At least one real data provider can populate historical daily
    prices.
-   The instrument page shows price history data, key metrics, an
    external chart link and data freshness; it does not depend on a
    custom charting implementation.
-   Radar can run a basic screen and explain why each result appeared.
-   Research reports preserve their source data and generation
    timestamp.
-   CSV import validates rows and prevents duplicate transactions.
-   Financial calculations have automated tests.
-   Risk outputs clearly distinguish configured limits from unset
    limits and include downside/concentration checks.
-   AI-generated proposals contain evidence, assumptions, countercases,
    missing-data disclosures and a clear human approval state.
-   No live broker execution is enabled.
-   No API keys or secrets are committed or exposed to the browser.
-   README explains local development, deployment, migrations, backups
    and known limitations.

## 16. How the coding agent should communicate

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
