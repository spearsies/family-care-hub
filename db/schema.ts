import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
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

// Stable identity mapping: a provider's subject is pinned to an existing care
// identity only after the managed provider has verified the invited mailbox.
export const standaloneIdentities = sqliteTable("standalone_identities", {
  subject: text("subject").primaryKey(),
  email: text("email").notNull().unique(),
  careUserId: text("care_user_id").notNull().unique(),
  createdAt: text("created_at").notNull(),
});

// Short-lived counters only; rate-limit keys contain no raw email addresses.
export const standaloneAuthLimits = sqliteTable("standalone_auth_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, t => [index("standalone_auth_limits_expires").on(t.expiresAt)]);
