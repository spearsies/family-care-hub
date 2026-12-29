import { audit, identify, normalizeEmail, requireMember, signInRequired, validEmail, type Membership } from "./auth";
import { badRequest, forbidden, notFound, readBody, respond, sameOrigin } from "./http";
import { canAssign, isRole, type Role } from "./roles";

import { mailConfigured, sendInviteMail, type InviteMailConfig } from "./invite-mail";

const MAX_MEMBERS = 50;
type Row = { email: string; user_id: string | null; role: Role; added_at: string; joined_at?: string | null; invite_status?: string | null; invite_attempt_at?: string | null };

async function listView(db: D1Database, m: Membership, notice?: string) {
  const { results } = await db
    .prepare("SELECT * FROM household_members WHERE household_id=? ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'caregiver' THEN 2 ELSE 3 END, added_at")
    .bind(m.householdId)
    .all<Row>();
  return respond({
    members: results.map(r => ({ email: r.email, role: r.role, joined: !!r.user_id, addedAt: r.added_at, joinedAt: r.joined_at ?? (r.role === "owner" && r.user_id ? r.added_at : null), inviteStatus: r.invite_status ?? null, inviteAttemptAt: r.invite_attempt_at ?? null, you: r.user_id === m.userId })),
    role: m.role,
    notice,
  });
}

const findMember = (db: D1Database, householdId: string, email: string) =>
  db.prepare("SELECT * FROM household_members WHERE household_id=? AND email=?").bind(householdId, email).first<Row>();

export async function listMembers(request: Request, db: D1Database, householdId: string): Promise<Response> {
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "read");
  if (m instanceof Response) return m;
  return listView(db, m);
}

export async function addMember(request: Request, db: D1Database, householdId: string, config?: InviteMailConfig): Promise<Response> {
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
  const target = await findMember(db, householdId, email);
  return listView(db, m, target ? await dispatchInvite(db, m, target, config) : undefined);
}

// Reserve attempts atomically through the audit ledger, including across remove/re-add.
// The ledger contains a one-way email hash, not an email address or message content.
async function dispatchInvite(db: D1Database, m: Membership, target: Row, config?: InviteMailConfig): Promise<string> {
  if (!mailConfigured(config)) return "Access added. Invitation email is not configured; share the sign-in link manually.";
  if (!Object.hasOwn(target, "invite_status")) return "Access added. Apply the invitation database migration before sending email.";
  const now = new Date().toISOString();
  const minuteAgo = new Date(Date.now() - 5 * 60_000).toISOString();
  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(target.email)));
  const key = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  const reservation = await db.prepare(`INSERT INTO audit_log (household_id,entry_id,section,user_id,action,at)
    SELECT ?,?,'invitation',?,'invite_attempt',?
    WHERE EXISTS (SELECT 1 FROM household_members WHERE household_id=? AND email=? AND added_at=? AND role=? AND user_id IS NULL)
    AND NOT EXISTS (SELECT 1 FROM audit_log WHERE household_id=? AND entry_id=? AND action='invite_attempt' AND at>?)
    AND (SELECT COUNT(*) FROM audit_log WHERE household_id=? AND action='invite_attempt' AND at>?) < 50
    AND (SELECT COUNT(*) FROM audit_log WHERE user_id=? AND action='invite_attempt' AND at>?) < 50`)
    .bind(m.householdId,key,m.userId,now,m.householdId,target.email,target.added_at,target.role,m.householdId,key,minuteAgo,m.householdId,dayAgo,m.userId,dayAgo).run();
  if (!reservation.meta.changes) return "Invitation not sent. Wait five minutes between attempts; daily sending limits also apply.";
  const claim = await db.prepare("UPDATE household_members SET invite_status='sending',invite_attempt_at=? WHERE household_id=? AND email=? AND added_at=? AND role=? AND user_id IS NULL")
    .bind(now,m.householdId,target.email,target.added_at,target.role).run();
  if (!claim.meta.changes) return "Invitation not sent. Membership changed.";
  const sent = await sendInviteMail(config!, target.email);
  await db.prepare("UPDATE household_members SET invite_status=? WHERE household_id=? AND email=? AND added_at=? AND invite_attempt_at=?")
    .bind(sent ? "accepted" : "failed",m.householdId,target.email,target.added_at,now).run();
  return sent ? "Invitation accepted by the email service. The recipient still needs to sign in." : "Access is authorized, but the email could not be confirmed. Retry later or share the sign-in link.";
}

export async function resendInvite(request: Request, db: D1Database, householdId: string, config?: InviteMailConfig): Promise<Response> {
  if (!sameOrigin(request)) return forbidden("Invalid request.");
  const who = identify(request);
  if (!who) return signInRequired();
  const m = await requireMember(db, who, householdId, "manageMembers");
  if (m instanceof Response) return m;
  const body = await readBody(request);
  const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
  if (!validEmail(email)) return badRequest("Enter a valid email address.");
  const target = await findMember(db, householdId, email);
  if (!target) return notFound();
  if (!canAssign(m.role, target.role)) return forbidden("You can't invite that person.");
  if (target.user_id) return badRequest("This person has already joined.");
  return listView(db, m, await dispatchInvite(db, m, target, config));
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
