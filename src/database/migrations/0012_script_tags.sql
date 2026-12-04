CREATE TABLE `script_tags` (
	`variant_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	PRIMARY KEY(`variant_id`, `tag_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `script_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `script_tags_tag_idx` ON `script_tags` (`tag_id`);