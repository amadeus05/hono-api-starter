CREATE TABLE `script_field_values` (
	`variant_id` integer NOT NULL,
	`field_id` integer NOT NULL,
	`text_value` text,
	`normalized_text` text,
	`number_value` real,
	PRIMARY KEY(`variant_id`, `field_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `script_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`field_id`) REFERENCES `custom_fields`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `script_fields_field_idx` ON `script_field_values` (`field_id`);