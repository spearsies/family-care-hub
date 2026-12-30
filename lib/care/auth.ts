import { can, isRole, type Permission, type Role } from './roles.ts';
import { forbidden, notFound, respond } from './http.ts';
import { isPilotOwner } from './pilot-owner.ts';
import { verifyToken } from './jwt.ts';

export type Identity = { userId: string; email: string };
export type Membership = Identity & { householdId: string; role: Role };

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const validEmail = (value: string) => value.length <= 254 && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value);

/**
 * Identity resolution.
 * Supports three modes:
 * 1. 'sites' mode: Trusts hosting headers (Legacy/Pilot).
 * 2. 'standalone' (Web): Validates secure session cookie.
 * 3. 'standalone' (Mobile): Validates Bearer token in Authorization header.
 */
export async function identify(request: Request, db?: D1Database): Promise<Identity | null> {
  const mode = process.env.FAMILY_CARE_AUTH_MODE;

  if (mode === "standalone") {
    const publicKey = process.env.FAMILY_CARE_AUTH_PUBLIC_KEY;
    if (!publicKey) {
      console.error("Missing FAMILY_CARE_AUTH_PUBLIC_KEY");
      return null;
    }

    // 1. Try Bearer Token (Mobile API)
    const authHeader = request.headers.get("Authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const verified = await verifyToken(token, publicKey);
      if (verified && db) {
        const row = await db
          .prepare("SELECT email, care_user_id FROM standalone_identities WHERE subject=?")
          .bind(verified.sub)
          .first();
        if (row) return { userId: row.care_user_id, email: normalizeEmail(row.email) };
      }
    }

    // 2. Try Session Cookie (Web App)
    const cookieHeader = request.headers.get("cookie") || "";
    const cookies = cookieHeader.split(";").reduce((acc, curr) => {
      const [k, v] = curr.split("=");
      if (k && v) acc[k.trim()] = v.trim();
      return acc;
    }, {} as Record<string, string>);
    
    const sessionToken = cookies["care_session"];
    if (sessionToken) {
      const verified = await verifyToken(sessionToken, publicKey);
      if (verified && db) {
        const row = await db
          .prepare("SELECT email, care_user_id FROM standalone_identities WHERE subject=?")
          .bind(verified.sub)
          .first();
        if (row) return { userId: row.care_user_id, email: normalizeEmail(row.email) };
      }
    }

    return null;
  }

  const userId = request.headers.get("oai-authenticated-user-id");
  if (!userId) return null;
  return { userId, email: normalizeEmail(request.headers.get("oai-authenticated-user-email") || "") };
}

export const signInRequired = () => respond({ error: "Sign in to access the care hub." }, 401);

export async function bindInvites(db: D1Database, who: Identity): Promise<void> {
  if (!who.email) return;
  const now = new Date().toISOString();
  if (isPilotOwner(db, who.email)) await db
    .prepare("INSERT INTO household_members (household_id,email,user_id,role,added_at) SELECT h.id,?,?,'owner',? FROM households h WHERE h.id='pilot' AND NOT EXISTS (SELECT 1 FROM household_members m WHERE m.household_id=h.id)")
    .bind(who.email, who.userId, now)
    .run();
  await db
    .prepare("UPDATE household_members SET user_id=? WHERE email=? AND user_id IS NULL AND household_id NOT IN (SELECT household_id FROM household_members WHERE user_id=?)")
    .bind(who.userId, who.email, who.userId)
    .run();
}

export async function requireMember(db: D1Database, who: Identity, householdId: string, permission: Permission): Promise<Membership | Response> {
  let row = await db
    .prepare("SELECT role FROM household_members WHERE household_id=? AND user_id=?")
    .bind(householdId, who.userId)
    .first();
  if (!row && who.email) {
    await bindInvites(db, who);
    row = await db
      .prepare("SELECT role FROM household_members WHERE household_id=? AND user_id=?")
      .bind(householdId, who.userId)
      .first();
  }
  if (!row || !isRole(row.role)) return notFound();
  if (!can(row.role, permission)) return forbidden();
  return { ...who, householdId, role: row.role };
}

export async function audit(db: D1Database, m: Membership, action: string, entryId: string | null = null, section: string | null = null) {
  await db
    .prepare("INSERT INTO audit_log (household_id,entry_id,section,user_id,action,at) VALUES (?,?,?,?,?,?)")
    .bind(m.householdId, entryId, section, m.userId, action, new Date().toISOString())
    .run();
}
