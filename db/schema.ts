import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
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
