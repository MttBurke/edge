CREATE TABLE `data_ingestion_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`status` text NOT NULL,
	`records_processed` integer DEFAULT 0,
	`error` text,
	`started_at` integer DEFAULT (unixepoch()),
	`finished_at` integer
);
--> statement-breakpoint
CREATE TABLE `import_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`file_name` text,
	`row_count` integer DEFAULT 0,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE TABLE `instruments` (
	`id` text PRIMARY KEY NOT NULL,
	`symbol` text NOT NULL,
	`name` text NOT NULL,
	`asset_type` text NOT NULL,
	`exchange` text,
	`currency` text DEFAULT 'USD' NOT NULL,
	`provider` text,
	`provider_id` text,
	`created_at` integer DEFAULT (unixepoch()),
	`updated_at` integer DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE TABLE `market_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`instrument_id` text NOT NULL,
	`date` text NOT NULL,
	`open` text,
	`high` text,
	`low` text,
	`close` text,
	`volume` integer,
	`adjusted_close` text,
	`provider` text,
	`retrieved_at` integer DEFAULT (unixepoch()),
	`created_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `opportunities` (
	`id` text PRIMARY KEY NOT NULL,
	`instrument_id` text NOT NULL,
	`scan_id` text,
	`score` integer,
	`label` text,
	`rationale` text,
	`created_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `paper_trade_events` (
	`id` text PRIMARY KEY NOT NULL,
	`paper_trade_id` text NOT NULL,
	`type` text NOT NULL,
	`price_minor` integer,
	`quantity` text,
	`created_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`paper_trade_id`) REFERENCES `paper_trades`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `paper_trades` (
	`id` text PRIMARY KEY NOT NULL,
	`instrument_id` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`entry_price_minor` integer,
	`exit_price_minor` integer,
	`quantity` text,
	`currency` text NOT NULL,
	`opened_at` integer DEFAULT (unixepoch()),
	`closed_at` integer,
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `portfolios` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'Main' NOT NULL,
	`base_currency` text DEFAULT 'GBP' NOT NULL,
	`created_at` integer DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE TABLE `research_reports` (
	`id` text PRIMARY KEY NOT NULL,
	`instrument_id` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`ai_generated` integer DEFAULT 0,
	`source_data` text,
	`generated_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`portfolio_id` text NOT NULL,
	`instrument_id` text,
	`type` text NOT NULL,
	`amount_minor` integer NOT NULL,
	`currency` text NOT NULL,
	`price_minor` integer,
	`quantity` text,
	`fee_minor` integer DEFAULT 0,
	`date` text NOT NULL,
	`note` text,
	`source_row` text,
	`import_batch_id` text,
	`created_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`portfolio_id`) REFERENCES `portfolios`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`import_batch_id`) REFERENCES `import_batches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `watchlist_items` (
	`id` text PRIMARY KEY NOT NULL,
	`watchlist_id` text NOT NULL,
	`instrument_id` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (unixepoch()),
	FOREIGN KEY (`watchlist_id`) REFERENCES `watchlists`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instrument_id`) REFERENCES `instruments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `watchlists` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch())
);
