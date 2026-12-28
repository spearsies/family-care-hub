import { withDb } from "../../../../../../lib/care/db";
import { deleteEntry, updateEntry } from "../../../../../../lib/care/entries";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string; entryId: string }> };
export const PATCH = async (request: Request, { params }: Ctx) => { const { householdId, entryId } = await params; return withDb(db => updateEntry(request, db, householdId, entryId)); };
export const DELETE = async (request: Request, { params }: Ctx) => { const { householdId, entryId } = await params; return withDb(db => deleteEntry(request, db, householdId, entryId)); };
