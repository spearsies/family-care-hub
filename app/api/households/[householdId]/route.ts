import { withDb } from "../../../../../lib/care/db";
import { deleteHousehold } from "../../../../../lib/care/households";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string }> };
export const DELETE = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => deleteHousehold(request, db, householdId)); };
