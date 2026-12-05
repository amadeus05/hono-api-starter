CREATE TABLE `custom_fields` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_id` integer NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`kind` text NOT NULL,
	-- Select fields store an ordered JSON array of {id, label} objects.
	`options` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_fields_owner_name_uidx` ON `custom_fields` (`owner_id`,`normalized_name`);--> statement-breakpoint
CREATE TABLE `idea_field_values` (
	`idea_id` integer NOT NULL,
	`field_id` integer NOT NULL,
	`text_value` text,
	`normalized_text` text,
	`number_value` real,
	PRIMARY KEY(`idea_id`, `field_id`),
	FOREIGN KEY (`idea_id`) REFERENCES `ideas`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`field_id`) REFERENCES `custom_fields`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idea_fields_text_idx` ON `idea_field_values` (`field_id`,`text_value`,`idea_id`);--> statement-breakpoint
CREATE INDEX `idea_fields_number_idx` ON `idea_field_values` (`field_id`,`number_value`,`idea_id`);
