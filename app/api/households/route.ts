import { withDb } from "../../../lib/care/db";
import { createHousehold, listHouseholds } from "../../../lib/care/households";
export const dynamic = "force-dynamic";
export const GET = (request: Request) => withDb(db => listHouseholds(request, db));
export const POST = (request: Request) => withDb(db => createHousehold(request, db));
