import { withDb } from "../../../../../lib/care/db";
import { addMember, changeRole, listMembers, removeMember } from "../../../../../lib/care/members";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string }> };
export const GET = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => listMembers(request, db, householdId)); };
export const POST = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => addMember(request, db, householdId)); };
export const PATCH = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => changeRole(request, db, householdId)); };
export const DELETE = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => removeMember(request, db, householdId)); };
