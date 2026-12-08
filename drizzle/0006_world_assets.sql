CREATE TABLE `world_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`tags` text NOT NULL,
	`personality` text,
	`subject` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `world_assets_kind_status` ON `world_assets` (`kind`,`status`);