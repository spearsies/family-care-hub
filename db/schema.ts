import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const careState = sqliteTable("care_state", {
  id: integer("id").primaryKey(),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
// Family members allowed into the hub. The first signed-in visitor becomes the owner;
// the owner adds others by email, and each person's user ID is bound on their first visit.
export const careMembers = sqliteTable("care_members", {
  email: text("email").primaryKey(),
  userId: text("user_id").unique(),
  role: text("role").notNull().default("member"),
  addedAt: text("added_at").notNull(),
});

// Multi-household model. Every care record belongs to exactly one household,
// and every query filters by household_id after a membership check.
export const households = sqliteTable("households", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
  createdBy: text("created_by"),
});
export const householdMembers = sqliteTable("household_members", {
  householdId: text("household_id").notNull(),
  email: text("email").notNull(),
  userId: text("user_id"),
  role: text("role").notNull().default("caregiver"),
  addedAt: text("added_at").notNull(),
  joinedAt: text("joined_at"),
  inviteStatus: text("invite_status"),
  inviteAttemptAt: text("invite_attempt_at"),
}, t => [
  primaryKey({ columns: [t.householdId, t.email] }),
  uniqueIndex("household_members_household_user").on(t.householdId, t.userId),
  index("household_members_user").on(t.userId),
  index("household_members_email").on(t.email),
]);
export const careEntries = sqliteTable("care_entries", {
  householdId: text("household_id").notNull(),
  id: text("id").notNull(),
  section: text("section").notNull(),
  data: text("data").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: text("created_at").notNull(),
  createdBy: text("created_by"),
  updatedAt: text("updated_at").notNull(),
  updatedBy: text("updated_by"),
}, t => [
  primaryKey({ columns: [t.householdId, t.id] }),
  index("care_entries_household_section").on(t.householdId, t.section),
]);
export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: text("household_id").notNull(),
  entryId: text("entry_id"),
  section: text("section"),
  userId: text("user_id"),
  action: text("action").notNull(),
  at: text("at").notNull(),
}, t => [index("audit_log_household").on(t.householdId, t.at)]);

// Calendar consent is independent of sign-in. Credentials are sealed by the
// Worker; no provider secrets are stored as plaintext or exposed in exports.
export const calendarConnections = sqliteTable("calendar_connections", {
  householdId: text("household_id").notNull().references(() => households.id,{onDelete:"cascade"}),
  id: text("id").notNull(),
  ownerUserId: text("owner_user_id").notNull(),
  generation: integer("generation").notNull().default(1),
  status: text("status").notNull().default("pending"),
  enabled: integer("enabled").notNull().default(0),
  stateHash: text("state_hash"),
  pendingVerifier: text("pending_verifier"),
  redirectUri: text("redirect_uri"),
  expiresAt: integer("expires_at"),
  credential: text("credential"),
  calendarId: text("calendar_id"),
  updatedAt: integer("updated_at").notNull(),
  revocationStatus: text("revocation_status").notNull().default("none"),
}, t => [
  primaryKey({columns:[t.householdId,t.id]}),
  check("calendar_connections_revocation",sql`${t.revocationStatus} IN ('none','pending','confirmed','manual_required')`),
  uniqueIndex("calendar_connections_one_per_household").on(t.householdId),
  uniqueIndex("calendar_connections_state_hash").on(t.stateHash),
  check("calendar_connections_status", sql`${t.status} IN ('pending','exchanging','connected','disabled')`),
  check("calendar_connections_generation", sql`${t.generation} > 0`),
  check("calendar_connections_enabled", sql`${t.enabled} IN (0,1) AND (${t.enabled}=0 OR (${t.status}='connected' AND ${t.calendarId} IS NOT NULL AND ${t.credential} IS NOT NULL))`),
]);
export const calendarEventMappings = sqliteTable("calendar_event_mappings", {
  householdId: text("household_id").notNull(),
  connectionId: text("connection_id").notNull(),
  generation: integer("generation").notNull(),
  eventId: text("event_id").notNull(),
  occurrenceDate: text("occurrence_date").notNull(),
  fingerprint: text("fingerprint").notNull(),
  etag: text("etag").notNull(),
}, t => [
  primaryKey({columns:[t.householdId,t.connectionId,t.generation,t.eventId]}),
  foreignKey({columns:[t.householdId,t.connectionId],foreignColumns:[calendarConnections.householdId,calendarConnections.id]}).onDelete("cascade"),
]);
export const calendarOutbox = sqliteTable("calendar_outbox", {
  householdId: text("household_id").notNull(),
  connectionId: text("connection_id").notNull(),
  generation: integer("generation").notNull(),
  eventId: text("event_id").notNull(),
  sourceVersion: integer("source_version").notNull(),
  operation: text("operation").notNull(),
  status: text("status").notNull().default("pending"),
  attemptCount: integer("attempt_count").notNull().default(0),
  nextAttemptAt: integer("next_attempt_at").notNull(),
  leaseId: text("lease_id"),
  leaseExpiresAt: integer("lease_expires_at"),
}, t => [
  primaryKey({columns:[t.householdId,t.connectionId,t.generation,t.eventId,t.sourceVersion]}),
  foreignKey({columns:[t.householdId,t.connectionId],foreignColumns:[calendarConnections.householdId,calendarConnections.id]}).onDelete("cascade"),
  index("calendar_outbox_due").on(t.status,t.nextAttemptAt),
  check("calendar_outbox_status",sql`${t.status} IN ('pending','leased','done','failed')`),
  check("calendar_outbox_operation",sql`${t.operation} IN ('create','update','delete')`),
  check("calendar_outbox_attempts",sql`${t.attemptCount} >= 0 AND ${t.sourceVersion} > 0 AND ${t.generation} > 0`),
]);

// Atomic schedule revision is maintained by triggers in migration 0005.
// Locks serialize a bounded reconciliation pass for a household.
export const calendarScheduleRevisions = sqliteTable("calendar_schedule_revisions", {
  householdId: text("household_id").primaryKey().notNull().references(() => households.id,{onDelete:"cascade"}),
  revision: integer("revision").notNull().default(1),
  lockId: text("lock_id"),
  lockExpiresAt: integer("lock_expires_at"),
}, t => [check("calendar_schedule_revision_positive",sql`${t.revision} > 0`)]);

// Redacted per-generation scheduler status and the outcome of explicit revoke.
// No provider IDs, tokens or event content are exposed via the status API.
export const calendarPilotRuns = sqliteTable("calendar_pilot_runs", {
  householdId: text("household_id").notNull(),
  connectionId: text("connection_id").notNull(),
  generation: integer("generation").notNull(),
  lastRunAt: integer("last_run_at").notNull(),
  outcome: text("outcome").notNull(),
}, t=>[
  primaryKey({columns:[t.householdId,t.connectionId,t.generation]}),
  foreignKey({columns:[t.householdId,t.connectionId],foreignColumns:[calendarConnections.householdId,calendarConnections.id]}).onDelete("cascade"),
  check("calendar_pilot_runs_outcome",sql`${t.outcome} IN ('idle','busy','disabled','published','retry','review','stale')`),
]);

// Explicit staging marker: never seed in normal migrations or production.
// Only a separately provisioned fictional staging database may receive a row.
export const calendarStageGuard = sqliteTable("calendar_stage_guard", {
  id: integer("id").primaryKey(),
  markerHash: text("marker_hash").notNull(),
}, t=>[check("calendar_stage_guard_singleton",sql`${t.id}=1`)]);
