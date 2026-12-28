CREATE TABLE `standalone_auth_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `standalone_auth_limits_expires` ON `standalone_auth_limits` (`expires_at`);