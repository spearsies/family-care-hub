import { withDb } from "../../../../../lib/care/db";
import { exportHousehold } from "../../../../../lib/care/households";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string }> };
export const GET = async (request: Request, { params }: Ctx) => { const { householdId } = await params; return withDb(db => exportHousehold(request, db, householdId)); };
