CREATE TABLE `scheduled_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`available_at` integer NOT NULL,
	`lease_until` integer,
	`lease_token` text,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `scheduled_jobs_ready_idx` ON `scheduled_jobs` (`state`,`available_at`);--> statement-breakpoint
CREATE INDEX `scheduled_jobs_lease_idx` ON `scheduled_jobs` (`state`,`lease_until`);