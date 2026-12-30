import { withDb } from "../../../../../lib/care/db";
import { dashboard } from "../../../../../lib/care/entries";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ householdId: string }> };
export const GET = async (request: Request, { params }: Ctx) => {
  const { householdId } = await params;
  return withDb(db => dashboard(request, db, householdId));
};
