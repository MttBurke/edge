ALTER TABLE `data_ingestion_runs` ADD `requests_used` integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE `data_ingestion_runs` ADD `outputsize` text;--> statement-breakpoint
ALTER TABLE `data_ingestion_runs` ADD `note` text;--> statement-breakpoint
ALTER TABLE `market_prices` ADD `adjustment` text;