import { openRefreshToken,type EncryptedToken } from "./google-auth";
import { revokeCalendarToken,type Transport } from "./google-client";

type Actor={userId:string};
type Fence={householdId:string;connectionId:string;generation:number};
type Keys={key:Uint8Array<ArrayBuffer>;version:string};
const OWNER="EXISTS (SELECT 1 FROM household_members m WHERE m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner')";
const IDLE="EXISTS (SELECT 1 FROM calendar_schedule_revisions r WHERE r.household_id=c.household_id AND (r.lock_id IS NULL OR r.lock_expires_at<=?))";
const scoped=(f:Fence,actor:Actor)=>[f.householdId,f.connectionId,f.generation,actor.userId] as const;
const SCOPE="c.household_id=? AND c.id=? AND c.generation=? AND c.owner_user_id=? AND "+OWNER;
const NO_REVIEW="NOT EXISTS (SELECT 1 FROM calendar_outbox o WHERE o.household_id=c.household_id AND o.connection_id=c.id AND o.generation=c.generation AND o.status='failed') AND NOT EXISTS (SELECT 1 FROM calendar_pilot_runs r WHERE r.household_id=c.household_id AND r.connection_id=c.id AND r.generation=c.generation AND r.outcome='review')";
const NO_LEASE="NOT EXISTS (SELECT 1 FROM calendar_outbox o WHERE o.household_id=c.household_id AND o.connection_id=c.id AND o.generation=c.generation AND o.status='leased' AND o.lease_expires_at>?)";

export async function setSyncEnabled(db:D1Database,actor:Actor,f:Fence,enabled:boolean,now:number) {
  // Pause/resume cannot resurrect an existing in-flight lease. A busy
  // connection must finish its bounded pass before changing its state.
  const result=await db.prepare("UPDATE calendar_connections AS c SET enabled=?,updated_at=? WHERE "+SCOPE+" AND c.status='connected' AND c.calendar_id IS NOT NULL AND c.credential IS NOT NULL AND "+IDLE+" AND "+NO_LEASE+(enabled?" AND "+NO_REVIEW:""))
    .bind(enabled?1:0,now,...scoped(f,actor),now,now).run();
  return result.meta.changes===1;
}

export async function pilotStatus(db:D1Database,actor:Actor,householdId:string) {
  const row=await db.prepare(`SELECT c.status,c.enabled,c.revocation_status,
    c.calendar_id IS NOT NULL AND c.credential IS NOT NULL AS ready,
    (SELECT r.outcome FROM calendar_pilot_runs r WHERE r.household_id=c.household_id AND r.connection_id=c.id AND r.generation=c.generation) AS outcome,
    (SELECT r.last_run_at FROM calendar_pilot_runs r WHERE r.household_id=c.household_id AND r.connection_id=c.id AND r.generation=c.generation) AS lastRunAt,
    (SELECT count(*) FROM calendar_outbox o WHERE o.household_id=c.household_id AND o.connection_id=c.id AND o.generation=c.generation AND o.status IN ('pending','leased')) AS pending,
    (SELECT count(*) FROM calendar_outbox o WHERE o.household_id=c.household_id AND o.connection_id=c.id AND o.generation=c.generation AND o.status='failed') AS failed
    FROM calendar_connections c WHERE c.household_id=? AND c.owner_user_id=? AND ${OWNER}`)
    .bind(householdId,actor.userId).first<{status:string;enabled:number;ready:number;revocation_status:string;outcome:string|null;lastRunAt:number|null;pending:number;failed:number}>();
  return {available:true,status:row?.status??"not_connected",syncEnabled:row?.enabled===1,ready:row?.ready===1,
    outcome:row?.failed?"review":row?.outcome??null,lastRunAt:row?.lastRunAt??null,pending:row?.pending??0,failed:row?.failed??0,revocation:row?.revocation_status??"none"};
}

/** User-initiated revoke: local fence first, then best-effort provider revoke.
 * If the process dies or provider rejects, the persistent pending/manual status
 * blocks reconnect. The owner must revoke via Google account settings; no
 * unbounded token retention or misleading success status. */
export async function disconnectAndRevoke(db:D1Database,actor:Actor,f:Fence,keys:Keys,transport:Transport,now:number) {
  const row=await db.prepare("SELECT c.credential,c.status FROM calendar_connections c WHERE "+SCOPE+" AND "+IDLE+" AND "+NO_LEASE)
    .bind(...scoped(f,actor),now,now).first<{credential:string|null;status:string}>();
  if(!row||row.status==="disabled") return false;
  let token:string|null=null;
  if(row.credential) {
    try{token=await openRefreshToken(keys.key,keys.version,{householdId:f.householdId,connectionId:f.connectionId+":grant:"+f.generation},JSON.parse(row.credential) as EncryptedToken);}
    catch{/* local fence even when decryption unavailable */}
  }
  const revocation=token?"pending":row.credential||row.status==="exchanging"?"manual_required":"none";
  // Compare exact credential + status so a concurrent refresh or callback cannot
  // be detached under the wrong OAuth token.
  const result=await db.prepare("UPDATE calendar_connections AS c SET generation=generation+1,status='disabled',enabled=0,state_hash=NULL,pending_verifier=NULL,redirect_uri=NULL,expires_at=NULL,credential=NULL,calendar_id=NULL,updated_at=?,revocation_status=? WHERE "+SCOPE+" AND c.credential IS ? AND c.status=? AND "+IDLE+" AND "+NO_LEASE)
    .bind(now,revocation,...scoped(f,actor),row.credential,row.status,now,now).run();
  if(result.meta.changes!==1)return false;
  if(token){
    let outcome="manual_required";
    try{await revokeCalendarToken(transport,token);outcome="confirmed";}catch{/* sanitized result only */}
    await db.prepare("UPDATE calendar_connections AS c SET revocation_status=? WHERE "+SCOPE+" AND c.status='disabled' AND c.revocation_status='pending'")
      .bind(outcome,...scoped({...f,generation:f.generation+1},actor)).run();
  }
  return true;
}

/** Explicit owner confirmation after removing the grant in Google settings.
 * Does not claim provider confirmation; only unblocks a new test connection. */
export async function confirmManualRevocation(db:D1Database,actor:Actor,f:Fence,now:number) {
  const result=await db.prepare("UPDATE calendar_connections AS c SET revocation_status='none' WHERE "+SCOPE+" AND c.status='disabled' AND (c.revocation_status='manual_required' OR (c.revocation_status='pending' AND c.updated_at<=?))")
    .bind(...scoped(f,actor),now-120000).run();
  return result.meta.changes===1;
}
