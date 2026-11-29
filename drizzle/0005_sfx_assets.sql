CREATE TABLE `sfx_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`poll_after` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sfx_packs` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL
);
