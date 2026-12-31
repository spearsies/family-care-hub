CREATE TABLE `calendar_pilot_runs` (
	`household_id` text NOT NULL,
	`connection_id` text NOT NULL,
	`generation` integer NOT NULL,
	`last_run_at` integer NOT NULL,
	`outcome` text NOT NULL,
	PRIMARY KEY(`household_id`, `connection_id`, `generation`),
	FOREIGN KEY (`household_id`,`connection_id`) REFERENCES `calendar_connections`(`household_id`,`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "calendar_pilot_runs_outcome" CHECK("calendar_pilot_runs"."outcome" IN ('idle','busy','disabled','published','retry','review','stale'))
);
--> statement-breakpoint
CREATE TABLE `calendar_stage_guard` (
	`id` integer PRIMARY KEY NOT NULL,
	`marker_hash` text NOT NULL,
	CONSTRAINT "calendar_stage_guard_singleton" CHECK("calendar_stage_guard"."id"=1)
);
--> statement-breakpoint
ALTER TABLE calendar_connections ADD COLUMN revocation_status TEXT NOT NULL DEFAULT 'none' CONSTRAINT calendar_connections_revocation CHECK(revocation_status IN ('none','pending','confirmed','manual_required'));
