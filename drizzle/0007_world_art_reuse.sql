CREATE TABLE `world_paint_jobs` (
	`fingerprint` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`image_id` text,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `world_paint_expiry` ON `world_paint_jobs` (`expires_at`);--> statement-breakpoint
ALTER TABLE `world_assets` ADD `match_key` text;--> statement-breakpoint
ALTER TABLE `world_assets` ADD `use_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `world_assets` ADD `last_used` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `world_assets_lookup` ON `world_assets` (`match_key`,`status`,`last_used`);--> statement-breakpoint
CREATE INDEX `world_assets_recent` ON `world_assets` (`status`,`last_used`);