import { withDb } from "../../../../../lib/care/db";
import { createEntry, listEntries } from "../../../../../lib/care/entries";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string }> };
export const GET = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => listEntries(request, db, householdId)); };
export const POST = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => createEntry(request, db, householdId)); };
