import { audit, identify, normalizeEmail, requireMember, signInRequired, validEmail, type Membership } from "./auth";
import { badRequest, forbidden, notFound, readBody, respond, sameOrigin } from "./http";
import { canAssign, isRole, type Role } from "./roles";

const MAX_MEMBERS = 50;
type Row = { email: string; user_id: string | null; role: Role; added_at: string };

async function listView(db: D1Database, m: Membership) {
  const { results } = await db
    .prepare("SELECT email,user_id,role,added_at FROM household_members WHERE household_id=? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'caregiver' THEN 2 ELSE 3 END, added_at")
    .bind(m.householdId)
    .all<Row>();
  return respond({
    members: results.map(r => ({ email: r.email, role: r.role, joined: !!r.user_id, addedAt: r.added_at, you: r.user_id === m.userId })),
    role: m.role,
  });
}

const findMember = (db: D1Database, householdId: string, email: string) =>
  db.prepare("SELECT email,user_id,role,added_at FROM household_members WHERE household_id=? AND email=?").bind(householdId, email).first<Row>();

export async function listMembers(request: Request, db: D1Database, householdId: string): Promise<Response> {
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "read");
  if (m instanceof Response) return m;
  return listView(db, m);
}

export async function addMember(request: Request, db: D1Database, householdId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "manageMembers");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
  const role = body?.role ?? "caregiver";
  if (!validEmail(email)) return badRequest("Enter a valid email address.");
  if (!isRole(role) || !canAssign(m.role, role)) return forbidden("You can't give someone that role.");
  if (await findMember(db, householdId, email)) return respond({ error: "That email already has access." }, 409);
  const count = await db.prepare("SELECT COUNT(*) AS n FROM household_members WHERE household_id=?").bind(householdId).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_MEMBERS) return badRequest("This household's member list is full.");
  await db.prepare("INSERT INTO household_members (household_id,email,role,added_at) VALUES (?,?,?,?)").bind(householdId, email, role, new Date().toISOString()).run();
  await audit(db, m, "add_member:" + role);
  return listView(db, m);
}

export async function changeRole(request: Request, db: D1Database, householdId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "manageMembers");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
  const role = body?.role;
  const target = await findMember(db, householdId, email);
  if (!target) return notFound();
  if (!isRole(role) || !canAssign(m.role, target.role) || !canAssign(m.role, role)) return forbidden("You can't change that person's role.");
  await db.prepare("UPDATE household_members SET role=? WHERE household_id=? AND email=?").bind(role, householdId, email).run();
  await audit(db, m, "change_role:" + role);
  return listView(db, m);
}

// Managers remove people they could have added; anyone but the owner may leave.
export async function removeMember(request: Request, db: D1Database, householdId: string): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "read");
  if (m instanceof Response) return m;
  const email = normalizeEmail(new URL(request.url).searchParams.get("email") || "");
  const target = await findMember(db, householdId, email);
  if (!target) return notFound();
  const leaving = target.user_id === m.userId;
  if (target.role === "owner") return forbidden("The owner can't be removed.");
  if (!leaving && !canAssign(m.role, target.role)) return forbidden("You can't remove that person.");
  await db.prepare("DELETE FROM household_members WHERE household_id=? AND email=?").bind(householdId, email).run();
  await audit(db, m, leaving ? "leave" : "remove_member");
  if (leaving) return respond({ left: true });
  return listView(db, m);
}
