CREATE TABLE `attachment_tags` (
	`attachment_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`attachment_id`, `tag_id`),
	FOREIGN KEY (`attachment_id`) REFERENCES `idea_attachments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attachment_tags_tag_idx` ON `attachment_tags` (`tag_id`,`attachment_id`);--> statement-breakpoint
CREATE TABLE `attachment_field_values` (
	`attachment_id` integer NOT NULL,
	`field_id` integer NOT NULL,
	`text_value` text,
	`normalized_text` text,
	`number_value` real,
	PRIMARY KEY(`attachment_id`, `field_id`),
	FOREIGN KEY (`attachment_id`) REFERENCES `idea_attachments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`field_id`) REFERENCES `custom_fields`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `attachment_fields_text_idx` ON `attachment_field_values` (`field_id`,`text_value`,`attachment_id`);--> statement-breakpoint
CREATE INDEX `attachment_fields_number_idx` ON `attachment_field_values` (`field_id`,`number_value`,`attachment_id`);