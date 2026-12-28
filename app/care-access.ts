// Family-only access for the care hub API. Signing in proves who someone is;
// this decides whether they belong to this household.
export type Role = "owner" | "member";
export type Member = { email: string; userId: string | null; role: Role; addedAt: string };
export type AccessResult = { ok: true; member: Member } | { ok: false; status: 401 | 403; error: string };

type MemberRow = { email: string; user_id: string | null; role: Role; added_at: string };
const toMember = (row: MemberRow): Member => ({ email: row.email, userId: row.user_id, role: row.role, addedAt: row.added_at });

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const validEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function authorize(request: Request, db: D1Database): Promise<AccessResult> {
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = normalizeEmail(request.headers.get("oai-authenticated-user-email") || "");
  if (!userId) return { ok: false, status: 401, error: "Sign in to access the care hub." };
  const now = new Date().toISOString();
  // First signed-in visitor claims the hub as its owner. One statement, so two
  // simultaneous first visits cannot both become owner.
  if (email) {
    await db
      .prepare("INSERT INTO care_members (email,user_id,role,added_at) SELECT ?,?,'owner',? WHERE NOT EXISTS (SELECT 1 FROM care_members)")
      .bind(email, userId, now)
      .run();
  }
  const byId = () => db.prepare("SELECT email,user_id,role,added_at FROM care_members WHERE user_id=?").bind(userId).first<MemberRow>();
  let row = await byId();
  if (!row && email) {
    // Invited by email: bind the stable user ID on first visit, so a later email change keeps access.
    await db.prepare("UPDATE care_members SET user_id=? WHERE email=? AND user_id IS NULL").bind(userId, email).run();
    row = await byId();
  }
  if (!row) return { ok: false, status: 403, error: "This care hub is limited to invited family members." };
  return { ok: true, member: toMember(row) };
}

export async function listMembers(db: D1Database): Promise<Member[]> {
  const { results } = await db.prepare("SELECT email,user_id,role,added_at FROM care_members ORDER BY role DESC, added_at").all<MemberRow>();
  return results.map(toMember);
}
