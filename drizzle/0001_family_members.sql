CREATE TABLE `care_members` (
	`email` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`role` text DEFAULT 'member' NOT NULL,
	`added_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `care_members_user_id_unique` ON `care_members` (`user_id`);