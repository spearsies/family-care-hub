CREATE TABLE `calendar_connections` (
	`household_id` text NOT NULL,
	`id` text NOT NULL,
	`owner_user_id` text NOT NULL,
	`generation` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`enabled` integer DEFAULT 0 NOT NULL,
	`state_hash` text,
	`pending_verifier` text,
	`redirect_uri` text,
	`expires_at` integer,
	`credential` text,
	`calendar_id` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`household_id`, `id`),
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "calendar_connections_status" CHECK("calendar_connections"."status" IN ('pending','exchanging','connected','disabled')),
	CONSTRAINT "calendar_connections_generation" CHECK("calendar_connections"."generation" > 0),
	CONSTRAINT "calendar_connections_enabled" CHECK("calendar_connections"."enabled" IN (0,1) AND ("calendar_connections"."enabled"=0 OR ("calendar_connections"."status"='connected' AND "calendar_connections"."calendar_id" IS NOT NULL AND "calendar_connections"."credential" IS NOT NULL)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_connections_one_per_household` ON `calendar_connections` (`household_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_connections_state_hash` ON `calendar_connections` (`state_hash`);--> statement-breakpoint
CREATE TABLE `calendar_event_mappings` (
	`household_id` text NOT NULL,
	`connection_id` text NOT NULL,
	`generation` integer NOT NULL,
	`event_id` text NOT NULL,
	`occurrence_date` text NOT NULL,
	`fingerprint` text NOT NULL,
	`etag` text NOT NULL,
	PRIMARY KEY(`household_id`, `connection_id`, `generation`, `event_id`),
	FOREIGN KEY (`household_id`,`connection_id`) REFERENCES `calendar_connections`(`household_id`,`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `calendar_outbox` (
	`household_id` text NOT NULL,
	`connection_id` text NOT NULL,
	`generation` integer NOT NULL,
	`event_id` text NOT NULL,
	`source_version` integer NOT NULL,
	`operation` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempt_count` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`lease_id` text,
	`lease_expires_at` integer,
	PRIMARY KEY(`household_id`, `connection_id`, `generation`, `event_id`, `source_version`),
	FOREIGN KEY (`household_id`,`connection_id`) REFERENCES `calendar_connections`(`household_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "calendar_outbox_status" CHECK("calendar_outbox"."status" IN ('pending','leased','done','failed')),
	CONSTRAINT "calendar_outbox_operation" CHECK("calendar_outbox"."operation" IN ('create','update','delete')),
	CONSTRAINT "calendar_outbox_attempts" CHECK("calendar_outbox"."attempt_count" >= 0 AND "calendar_outbox"."source_version" > 0 AND "calendar_outbox"."generation" > 0)
);
--> statement-breakpoint
CREATE INDEX `calendar_outbox_due` ON `calendar_outbox` (`status`,`next_attempt_at`);