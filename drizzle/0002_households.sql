CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`household_id` text NOT NULL,
	`entry_id` text,
	`section` text,
	`user_id` text,
	`action` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_log_household` ON `audit_log` (`household_id`,`at`);--> statement-breakpoint
CREATE TABLE `care_entries` (
	`household_id` text NOT NULL,
	`id` text NOT NULL,
	`section` text NOT NULL,
	`data` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`created_by` text,
	`updated_at` text NOT NULL,
	`updated_by` text,
	PRIMARY KEY(`household_id`, `id`)
);
--> statement-breakpoint
CREATE INDEX `care_entries_household_section` ON `care_entries` (`household_id`,`section`);--> statement-breakpoint
CREATE TABLE `household_members` (
	`household_id` text NOT NULL,
	`email` text NOT NULL,
	`user_id` text,
	`role` text DEFAULT 'caregiver' NOT NULL,
	`added_at` text NOT NULL,
	PRIMARY KEY(`household_id`, `email`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `household_members_household_user` ON `household_members` (`household_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `household_members_user` ON `household_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `household_members_email` ON `household_members` (`email`);--> statement-breakpoint
CREATE TABLE `households` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	`created_by` text
);
--> statement-breakpoint
-- Move the single pilot family into the first household. The old care_state and
-- care_members tables are left in place, unchanged, as a backup.
INSERT INTO `households` (`id`,`name`,`created_at`,`created_by`)
SELECT 'pilot','Our family',strftime('%Y-%m-%dT%H:%M:%fZ','now'),NULL
WHERE EXISTS (SELECT 1 FROM `care_state`) OR EXISTS (SELECT 1 FROM `care_members`);
--> statement-breakpoint
INSERT INTO `household_members` (`household_id`,`email`,`user_id`,`role`,`added_at`)
SELECT 'pilot',`email`,`user_id`,CASE `role` WHEN 'owner' THEN 'owner' ELSE 'caregiver' END,`added_at` FROM `care_members`;
--> statement-breakpoint
INSERT OR IGNORE INTO `care_entries` (`household_id`,`id`,`section`,`data`,`version`,`created_at`,`created_by`,`updated_at`,`updated_by`)
SELECT 'pilot',json_extract(r.value,'$.id'),s.key,r.value,1,cs.updated_at,NULL,cs.updated_at,NULL
FROM `care_state` cs, json_each(cs.payload) s, json_each(s.value) r
WHERE cs.id=1
  AND s.key IN ('schedules','payments','appointments','tasks','contacts','engagement','decisions','facilities')
  AND json_type(r.value)='object' AND json_type(r.value,'$.id')='text';
