import { env } from "cloudflare:workers";
import { respond } from "./http";
import { setPilotOwner } from "./pilot-owner";

// Run a handler with the D1 database, turning unexpected errors into a plain 503.
export async function withDb(run: (db: D1Database) => Promise<Response>): Promise<Response> {
  const db = env.DB;
  if (!db) return respond({ error: "Database not available." }, 503);
  try {
    setPilotOwner(db, env.FAMILY_CARE_PILOT_OWNER_EMAIL);
    return await run(db);
  } catch (error) {
    // Log the error type and message only; never request bodies or care data.
    console.error("care api error:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown");
    return respond({ error: "The care hub couldn't complete that just now. Please try again." }, 503);
  }
}
