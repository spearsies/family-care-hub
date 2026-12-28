import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const careState = sqliteTable("care_state", {
  id: integer("id").primaryKey(),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});
