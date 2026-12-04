CREATE TABLE `idea_attachments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idea_id` integer NOT NULL,
	`variant_id` integer,
	`media_id` integer NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`idea_id`) REFERENCES `ideas`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `script_variants`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idea_attachments_media_id_unique` ON `idea_attachments` (`media_id`);--> statement-breakpoint
CREATE INDEX `idea_attachments_idea_idx` ON `idea_attachments` (`idea_id`,`id`);--> statement-breakpoint
CREATE INDEX `idea_attachments_variant_idx` ON `idea_attachments` (`variant_id`);