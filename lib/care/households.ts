import { audit, bindInvites, identify, requireMember, signInRequired } from "./auth";
import { badRequest, forbidden, readBody, respond, sameOrigin } from "./http";
import { isRole } from "./roles";

const MAX_OWNED = 3;
const MAX_NAME = 80;

export async function listHouseholds(request: Request, db: D1Database): Promise<Response> {
  const who = identify(request);
  if (!who) return signInRequired();
  await bindInvites(db, who);
  const { results } = await db
    .prepare("SELECT h.id,h.name,m.role FROM household_members m JOIN households h ON h.id=m.household_id WHERE m.user_id=? ORDER BY h.created_at")
    .bind(who.userId)
    .all<{ id: string; name: string; role: string }>();
  return respond({ households: results.filter(r => isRole(r.role)), email: who.email });
}

export async function createHousehold(request: Request, db: D1Database): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  if (!who.email) return badRequest("Your sign-in didn't include an email address.");
  const body = await readBody(request);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > MAX_NAME) return badRequest("Enter a household name of up to 80 characters.");
  const owned = await db.prepare("SELECT COUNT(*) AS n FROM household_members WHERE user_id=? AND role='owner'").bind(who.userId).first<{ n: number }>();
  if ((owned?.n ?? 0) >= MAX_OWNED) return badRequest("You've reached the limit of households you can own.");
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("INSERT INTO households (id,name,created_at,created_by) VALUES (?,?,?,?)").bind(id, name, now, who.userId),
    db.prepare("INSERT INTO household_members (household_id,email,user_id,role,added_at) VALUES (?,?,?,'owner',?)").bind(id, who.email, who.userId, now),
  ]);
  await audit(db, { ...who, householdId: id, role: "owner" }, "create_household");
  return respond({ household: { id, name, role: "owner" } }, 201);
}

// Everything the household holds, as one JSON file, for its owner or an admin.
export async function exportHousehold(request: Request, db: D1Database, householdId: string): Promise<Response> {
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "export");
  if (m instanceof Response) return m;
  const household = await db.prepare("SELECT id,name,created_at FROM households WHERE id=?").bind(householdId).first();
  const members = await db.prepare("SELECT email,role,added_at FROM household_members WHERE household_id=? ORDER BY added_at").bind(householdId).all();
  const entries = await db.prepare("SELECT id,section,data,version,created_at,updated_at FROM care_entries WHERE household_id=? ORDER BY section,id").bind(householdId).all<{ data: string }>();
  await audit(db, m, "export");
  const body = {
    exportedAt: new Date().toISOString(),
    household,
    members: members.results,
    entries: entries.results.map(e => ({ ...e, data: JSON.parse(e.data) as unknown })),
  };
  return respond(body, 200, { "Content-Disposition": `attachment; filename="family-care-export-${new Date().toISOString().slice(0, 10)}.json"` });
}

// Permanently delete a household and everything in it. Owner only, and the owner
// must type the household's name. For the migrated pilot household this also
// clears the old single-record backup tables, so nothing of it is left behind.
export async function deleteHousehold(request: Request, db: D1Database, householdId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "manageHousehold");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  const household = await db.prepare("SELECT name FROM households WHERE id=?").bind(householdId).first<{ name: string }>();
  if (!household) return respond({ error: "Not found." }, 404);
  if (typeof body?.confirmName !== "string" || body.confirmName.trim() !== household.name) return badRequest("Type the household's name exactly to confirm.");
  const statements = [
    db.prepare("DELETE FROM care_entries WHERE household_id=?").bind(householdId),
    db.prepare("DELETE FROM audit_log WHERE household_id=?").bind(householdId),
    db.prepare("DELETE FROM household_members WHERE household_id=?").bind(householdId),
    db.prepare("DELETE FROM households WHERE id=?").bind(householdId),
  ];
  if (householdId === "pilot") statements.push(db.prepare("DELETE FROM care_state"), db.prepare("DELETE FROM care_members"));
  await db.batch(statements);
  return respond({ deleted: true });
}
