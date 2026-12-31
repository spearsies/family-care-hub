import { runCalendarTick,type SyncPilot,type Outcome } from "./sync";

export const STAGING_CRON="*/5 * * * *";
/** A scheduled invocation services only one explicitly allowlisted household.
 * At most three sequential event passes; no cross-tenant discovery. */
export async function runCalendarSchedule(db:D1Database,pilot:SyncPilot,householdId:string,ownerUserId:string):Promise<Outcome> {
  if(pilot.mode==="isolated-staging"&&(pilot.householdId!==householdId||pilot.ownerUserId!==ownerUserId))return "disabled";
  const row=await db.prepare("SELECT c.id,c.generation FROM calendar_connections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner' WHERE c.household_id=? AND c.owner_user_id=? AND c.status='connected' AND c.enabled=1").bind(householdId,ownerUserId).first<{id:string;generation:number}>();
  if(!row)return "disabled";
  const scope=[householdId,row.id,row.generation] as const;
  const blocked=await db.prepare("SELECT 1 FROM calendar_pilot_runs WHERE household_id=? AND connection_id=? AND generation=? AND outcome='review'").bind(...scope).first();
  if(blocked)return "review";
  let outcome:Outcome="idle";
  for(let i=0;i<3;i++){
    outcome=await runCalendarTick(db,{householdId,connectionId:row.id,generation:row.generation},pilot);
    if(outcome!=="published")break;
  }
  if(outcome!=="busy"&&outcome!=="disabled"){
    const now=pilot.now();
    await db.prepare(`INSERT INTO calendar_pilot_runs(household_id,connection_id,generation,last_run_at,outcome)
      SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM calendar_connections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner'
      WHERE c.household_id=? AND c.id=? AND c.generation=? AND c.owner_user_id=? AND c.enabled=1)
      ON CONFLICT(household_id,connection_id,generation) DO UPDATE SET last_run_at=excluded.last_run_at,outcome=excluded.outcome
      WHERE calendar_pilot_runs.outcome<>'review' AND calendar_pilot_runs.last_run_at<=excluded.last_run_at`)
      .bind(...scope,now,outcome,...scope,ownerUserId).run();
  }
  return outcome;
}
