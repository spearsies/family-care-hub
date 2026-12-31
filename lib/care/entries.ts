import { audit, identify, requireMember, signInRequired } from "./auth";
import { badRequest, notFound, readBody, respond, sameOrigin, forbidden } from "./http";
import { isSection, validateEntry } from "./validate";

const MAX_ENTRIES = 5000;
type Row = { id: string; section: string; data: string; version: number; updated_at: string; updated_by: string | null };
export type EntryView = { id: string; section: string; data: Record<string, string>; version: number; updatedAt: string };

const view = (row: Row): EntryView => {
  let data: Record<string, string> = {};
  try { data = JSON.parse(row.data) as Record<string, string>; } catch { /* keep empty */ }
  return { id: row.id, section: row.section, data: { ...data, id: row.id }, version: row.version, updatedAt: row.updated_at };
};
const COLUMNS = "id,section,data,version,updated_at,updated_by";
const getRow = (db: D1Database, householdId: string, id: string) =>
  db.prepare(`SELECT ${COLUMNS} FROM care_entries WHERE household_id=? AND id=?`).bind(householdId, id).first<Row>();

export async function listEntries(request: Request, db: D1Database, householdId: string): Promise<Response> {
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "read");
  if (m instanceof Response) return m;
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM care_entries WHERE household_id=? ORDER BY section, id`).bind(householdId).all<Row>();
  return respond({ entries: results.map(view), role: m.role });
}

export async function createEntry(request: Request, db: D1Database, householdId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "write");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  if (!body || !isSection(body.section)) return badRequest("Invalid entry.");
  const checked = validateEntry(body.section, body.data);
  if (!checked.ok) return badRequest(checked.error);
  const count = await db.prepare("SELECT COUNT(*) AS n FROM care_entries WHERE household_id=?").bind(householdId).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_ENTRIES) return badRequest("This household has reached its entry limit. Remove old records first.");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare("INSERT INTO care_entries (household_id,id,section,data,version,created_at,created_by,updated_at,updated_by) VALUES (?,?,?,?,1,?,?,?,?)")
    .bind(householdId, id, body.section, JSON.stringify(checked.data), now, who.userId, now, who.userId)
    .run();
  await audit(db, m, "create", id, body.section);
  const row = await getRow(db, householdId, id);
  return respond({ entry: row ? view(row) : null }, 201);
}

// Saves one entry. The client sends the version it edited; if someone else saved
// this same entry since, the save is refused and the current entry is returned.
export async function updateEntry(request: Request, db: D1Database, householdId: string, entryId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "write");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  if (!body || typeof body.version !== "number" || !Number.isInteger(body.version)) return badRequest("Invalid entry.");
  const current = await getRow(db, householdId, entryId);
  if (!current) return notFound();
  const checked = validateEntry(current.section, body.data);
  if (!checked.ok) return badRequest(checked.error);
  const now = new Date().toISOString();
  const result = await db
    .prepare("UPDATE care_entries SET data=?,version=version+1,updated_at=?,updated_by=? WHERE household_id=? AND id=? AND version=?")
    .bind(JSON.stringify(checked.data), now, who.userId, householdId, entryId, body.version)
    .run();
  if (!result.meta.changes) {
    const latest = await getRow(db, householdId, entryId);
    if (!latest) return notFound();
    return respond({ error: "Someone else just changed this entry. Their version is now showing; reapply your change.", entry: view(latest) }, 409);
  }
  await audit(db, m, "update", entryId, current.section);
  const row = await getRow(db, householdId, entryId);
  return respond({ entry: row ? view(row) : null });
}

// Removes one entry. Like a save, the client sends the version it was looking at,
// so a delete can't silently discard an edit that person hasn't seen.
export async function deleteEntry(request: Request, db: D1Database, householdId: string, entryId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "write");
  if (m instanceof Response) return m;
  const version = new URL(request.url).searchParams.get("version") || "";
  if (!/^[1-9]\d{0,14}$/.test(version)) return badRequest("Refresh the page, then remove this entry again.");
  const current = await getRow(db, householdId, entryId);
  if (!current) return notFound();
  const result = await db.prepare("DELETE FROM care_entries WHERE household_id=? AND id=? AND version=?").bind(householdId, entryId, Number(version)).run();
  if (!result.meta.changes) {
    const latest = await getRow(db, householdId, entryId);
    if (!latest) return notFound();
    return respond({ error: "Someone else just changed this entry, so it wasn't removed. Review their version, then remove it again if you still want to.", entry: view(latest) }, 409);
  }
  await audit(db, m, "delete", entryId, current.section);
  return respond({ deleted: entryId });
}
