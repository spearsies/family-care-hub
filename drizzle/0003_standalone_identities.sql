CREATE TABLE `standalone_identities` (
	`subject` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`care_user_id` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `standalone_identities_email_unique` ON `standalone_identities` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `standalone_identities_care_user_id_unique` ON `standalone_identities` (`care_user_id`);