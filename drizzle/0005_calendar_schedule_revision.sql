CREATE TABLE `calendar_schedule_revisions` (
	`household_id` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`lock_id` text,
	`lock_expires_at` integer,
	FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "calendar_schedule_revision_positive" CHECK("calendar_schedule_revisions"."revision" > 0)
);

--> statement-breakpoint
INSERT INTO calendar_schedule_revisions(household_id) SELECT id FROM households;
--> statement-breakpoint
CREATE TRIGGER calendar_revision_household AFTER INSERT ON households BEGIN
  INSERT INTO calendar_schedule_revisions(household_id) VALUES (NEW.id);
END;
--> statement-breakpoint
CREATE TRIGGER calendar_revision_insert AFTER INSERT ON care_entries WHEN NEW.section='schedules' BEGIN
  UPDATE calendar_schedule_revisions SET revision=revision+1 WHERE household_id=NEW.household_id;
END;
--> statement-breakpoint
CREATE TRIGGER calendar_revision_update AFTER UPDATE ON care_entries WHEN OLD.section='schedules' OR NEW.section='schedules' BEGIN
  UPDATE calendar_schedule_revisions SET revision=revision+1 WHERE household_id=OLD.household_id OR household_id=NEW.household_id;
END;
--> statement-breakpoint
CREATE TRIGGER calendar_revision_delete AFTER DELETE ON care_entries WHEN OLD.section='schedules' BEGIN
  UPDATE calendar_schedule_revisions SET revision=revision+1 WHERE household_id=OLD.household_id;
END;
