import { env } from "cloudflare:workers";
import { authorize, listMembers, normalizeEmail, validEmail } from "../../../care-access";
export const dynamic = "force-dynamic";
const MAX_MEMBERS = 50;
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const sameOrigin = (request: Request) => {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
};
const view = (members: Awaited<ReturnType<typeof listMembers>>, me: string) =>
  members.map(m => ({ email: m.email, role: m.role, joined: !!m.userId, addedAt: m.addedAt, you: m.email === me }));

export async function GET(request: Request) {
  const db = env.DB;
  if (!db) return respond({ error: "Database not available" }, 503);
  try {
    const access = await authorize(request, db);
    if (!access.ok) return respond({ error: access.error }, access.status);
    return respond({ members: view(await listMembers(db), access.member.email), canManage: access.member.role === "owner" });
  } catch {
    return respond({ error: "Family access could not be loaded." }, 503);
  }
}

export async function POST(request: Request) {
  const db = env.DB;
  if (!db) return respond({ error: "Database not available" }, 503);
  if (!sameOrigin(request)) return respond({ error: "Invalid request." }, 403);
  try {
    const access = await authorize(request, db);
    if (!access.ok) return respond({ error: access.error }, access.status);
    if (access.member.role !== "owner") return respond({ error: "Only the hub owner can add family members." }, 403);
    const input: unknown = await request.json();
    const raw = input && typeof input === "object" && "email" in input && typeof input.email === "string" ? input.email : "";
    const email = normalizeEmail(raw);
    if (!validEmail(email)) return respond({ error: "Enter a valid email address." }, 400);
    const members = await listMembers(db);
    if (members.some(m => m.email === email)) return respond({ error: "That email already has access." }, 409);
    if (members.length >= MAX_MEMBERS) return respond({ error: "The family list is full." }, 400);
    await db.prepare("INSERT INTO care_members (email,role,added_at) VALUES (?,'member',?)").bind(email, new Date().toISOString()).run();
    return respond({ members: view(await listMembers(db), access.member.email), canManage: true });
  } catch {
    return respond({ error: "Unable to add that family member." }, 500);
  }
}

export async function DELETE(request: Request) {
  const db = env.DB;
  if (!db) return respond({ error: "Database not available" }, 503);
  if (!sameOrigin(request)) return respond({ error: "Invalid request." }, 403);
  try {
    const access = await authorize(request, db);
    if (!access.ok) return respond({ error: access.error }, access.status);
    if (access.member.role !== "owner") return respond({ error: "Only the hub owner can remove family members." }, 403);
    const email = normalizeEmail(new URL(request.url).searchParams.get("email") || "");
    const result = await db.prepare("DELETE FROM care_members WHERE email=? AND role<>'owner'").bind(email).run();
    if (!result.meta.changes) return respond({ error: "That person can't be removed." }, 400);
    return respond({ members: view(await listMembers(db), access.member.email), canManage: true });
  } catch {
    return respond({ error: "Unable to remove that family member." }, 500);
  }
}
