CREATE TABLE `animation_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`animation_id` integer NOT NULL,
	`media_id` integer NOT NULL,
	`number` integer NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`current` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`animation_id`) REFERENCES `animations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `animation_versions_media_id_unique` ON `animation_versions` (`media_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `animation_versions_number_idx` ON `animation_versions` (`animation_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `animation_versions_current_idx` ON `animation_versions` (`animation_id`) WHERE "animation_versions"."current" = 1;--> statement-breakpoint
CREATE TABLE `animations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`idea_id` integer NOT NULL,
	`variant_id` integer,
	`label` text NOT NULL,
	FOREIGN KEY (`idea_id`) REFERENCES `ideas`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`variant_id`) REFERENCES `script_variants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `animations_idea_idx` ON `animations` (`idea_id`,`id`);--> statement-breakpoint
CREATE INDEX `animations_variant_idx` ON `animations` (`variant_id`);