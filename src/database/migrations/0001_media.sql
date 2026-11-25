CREATE TABLE `media` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`model_type` text,
	`model_id` integer,
	`collection_name` text DEFAULT 'default' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`file_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`disk` text DEFAULT 'local' NOT NULL,
	`size` integer NOT NULL,
	`custom_properties` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_file_name_unique` ON `media` (`file_name`);--> statement-breakpoint
CREATE INDEX `mediable_idx` ON `media` (`model_type`,`model_id`,`collection_name`);--> statement-breakpoint
CREATE INDEX `media_pending_idx` ON `media` (`model_type`,`model_id`,`created_at`);
