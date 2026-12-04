CREATE TABLE `idea_title_variants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idea_id` integer NOT NULL,
	`title` text NOT NULL,
	`normalized_title` text NOT NULL,
	FOREIGN KEY (`idea_id`) REFERENCES `ideas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idea_title_variants_idea_title_idx` ON `idea_title_variants` (`idea_id`,`normalized_title`);