import { shiftDay, timezone } from "../../../app/care-calendar";
import type { Entry } from "../../../app/data";
import { CalendarProviderError, googleCalendarClient, refreshCalendarToken, type Transport } from "./google-client";
import { planSync, projectShifts, validateScope, type CalendarScope, type EventMapping } from "./projection";
import { acknowledgeCalendarJob, calendarLeaseCurrent, claimCalendarJob, enqueueCalendarJob, failCalendarJob, finishCalendarJob, loadLeaseCredential, persistLeaseRotation, syncLeaseCurrent, type Lease } from "./store";

type Fence=CalendarScope & {generation:number};
export type MockSyncPilot={mode:"fictional-only";transport:Transport;key:Uint8Array<ArrayBuffer>;keyVersion:string;now:()=>number};
export type StagingSyncPilot={mode:"isolated-staging";transport:Transport;key:Uint8Array<ArrayBuffer>;keyVersion:string;now:()=>number;clientId:string;clientSecret:string;householdId:string;ownerUserId:string};
export type SyncPilot=MockSyncPilot|StagingSyncPilot;
export type Outcome="idle"|"busy"|"disabled"|"published"|"retry"|"review"|"stale";
const ACTIVE = "EXISTS (SELECT 1 FROM calendar_connections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner' WHERE c.household_id=? AND c.id=? AND c.generation=? AND c.status='connected' AND c.enabled=1 AND c.credential IS NOT NULL AND c.calendar_id IS NOT NULL)";
const scopeArgs=(f:Fence)=>[f.householdId,f.connectionId,f.generation] as const;
const LIMIT=14;
const dateAt=(now:number)=>new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now));

/** One bounded, serialized reconciliation tick. No default network transport,
 * no public route or scheduled handler. Only invoke with fictional test data. */
export async function runMockCalendarTick(db:D1Database,f:Fence,pilot:MockSyncPilot):Promise<Outcome> {
  return runCalendarTick(db,f,pilot);
}
export async function runCalendarTick(db:D1Database,f:Fence,pilot:SyncPilot):Promise<Outcome> {
  validateScope(f);
  if(!["fictional-only","isolated-staging"].includes(pilot.mode)||!Number.isSafeInteger(f.generation)||f.generation<1) throw new Error("Invalid mock calendar tick");
  if(pilot.mode==="isolated-staging" && (f.householdId!==pilot.householdId || !await db.prepare("SELECT 1 FROM calendar_connections WHERE household_id=? AND id=? AND generation=? AND owner_user_id=?").bind(...scopeArgs(f),pilot.ownerUserId).first())) return "disabled";
  const now=pilot.now(), lock=crypto.randomUUID(), scope=scopeArgs(f);
  if(!Number.isSafeInteger(now)||now<0) throw new Error("Invalid mock clock");
  const acquired=await db.prepare("UPDATE calendar_schedule_revisions SET lock_id=?,lock_expires_at=? WHERE household_id=? AND (lock_id IS NULL OR lock_expires_at<=?) AND "+ACTIVE+" RETURNING revision")
    .bind(lock,now+120000,f.householdId,now,...scope).first<{revision:number}>();
  if(!acquired) return await db.prepare("SELECT 1 WHERE "+ACTIVE).bind(...scope).first()?"busy":"disabled";
  const revision=acquired.revision, from=dateAt(now);
  let lease:Lease|null=null;
  const locked=async()=>!!await db.prepare("SELECT 1 FROM calendar_schedule_revisions WHERE household_id=? AND lock_id=? AND lock_expires_at>? AND "+ACTIVE)
    .bind(f.householdId,lock,pilot.now(),...scope).first();
  const fresh=async()=>await locked() && !!await db.prepare("SELECT 1 FROM calendar_schedule_revisions WHERE household_id=? AND lock_id=? AND revision=?")
    .bind(f.householdId,lock,revision).first();
  const current=async()=>!!lease&&await syncLeaseCurrent(db,lease,lock,pilot.now());
  const checkBefore=async()=>{if(!await fresh()||!await current()) throw new Error("Calendar source or lease changed");};
  try {
    // A terminal/ambiguous job blocks further publishing until explicit review.
    const failed=await db.prepare("SELECT 1 FROM calendar_outbox WHERE household_id=? AND connection_id=? AND generation=? AND status='failed' LIMIT 1").bind(...scope).first();
    if(failed) return "review";
    const outstanding=await db.prepare("SELECT 1 FROM calendar_outbox WHERE household_id=? AND connection_id=? AND generation=? AND status IN ('pending','leased') LIMIT 1").bind(...scope).first();
    const source=await db.prepare("SELECT id,data FROM care_entries WHERE household_id=? AND section='schedules' ORDER BY id LIMIT 101").bind(f.householdId).all<{id:string;data:string}>();
    if(source.results.length>100) return "review";
    const rows:Entry[]=source.results.map(row=>{
      const data:unknown=JSON.parse(row.data);
      if(!data||typeof data!=="object"||Array.isArray(data)||Object.values(data).some(v=>typeof v!=="string")) throw new Error("Invalid schedule source");
      return {...data,id:row.id} as Entry;
    });
    const desired=await projectShifts(f,rows,from,LIMIT);
    const raw=await db.prepare("SELECT event_id,occurrence_date,fingerprint,etag FROM calendar_event_mappings WHERE household_id=? AND connection_id=? AND generation=? AND occurrence_date>=? AND occurrence_date<=? LIMIT 2001")
      .bind(...scope,shiftDay(from,-1),shiftDay(from,LIMIT-1)).all<{event_id:string;occurrence_date:string;fingerprint:string;etag:string}>();
    if(raw.results.length>2000||!await fresh()) return "stale";
    const mappings:EventMapping[]=raw.results.map(m=>({...f,eventId:m.event_id,occurrenceDate:m.occurrence_date,fingerprint:m.fingerprint,etag:m.etag}));
    const actions=planSync(f,desired,mappings,from,LIMIT);
    if(!outstanding){
      const action=actions[0];
      if(!action) return "idle";
      // Durable intent precedes provider I/O. The revision trigger records source
      // changes in the same transaction as the normal care_entries mutation.
      const id=action.kind==="delete"?action.mapping.eventId:action.desired.event.id;
      if(!await enqueueCalendarJob(db,f,id,revision,action.kind,pilot.now())) return "review";
    }
    lease=await claimCalendarJob(db,f,pilot.now());
    if(!lease) return "retry";
    const attempt=await db.prepare("SELECT attempt_count FROM calendar_outbox WHERE household_id=? AND connection_id=? AND generation=? AND event_id=? AND source_version=?").bind(...scope,lease.eventId,lease.sourceVersion).first<{attempt_count:number}>();
    const action=actions.find(a=>(a.kind==="delete"?a.mapping.eventId:a.desired.event.id)===lease!.eventId && a.kind===lease!.operation);
    // Never silently discard a retried, potentially already-applied intent.
    if(lease.sourceVersion!==revision || !action || !await fresh()){
      if(attempt?.attempt_count===1 && await current()){
        await finishCalendarJob(db,lease,pilot.now());return "stale";
      }
      if(await current()) await failCalendarJob(db,lease,pilot.now(),false);
      return "review";
    }
    const keys={key:pilot.key,version:pilot.keyVersion};
    const credential=await loadLeaseCredential(db,lease,keys,pilot.now());
    if(!credential || !credential.calendarId.endsWith("@group.calendar.google.com")) throw new Error("Dedicated calendar unavailable");
    await checkBefore();
    const token=await refreshCalendarToken(pilot.transport,{clientId:pilot.mode==="isolated-staging"?pilot.clientId:"fictional-client",clientSecret:pilot.mode==="isolated-staging"?pilot.clientSecret:"fictional-secret",refreshToken:credential.refreshToken});
    if(token.refreshToken!==credential.refreshToken && !await persistLeaseRotation(db,lease,keys,token.refreshToken,lock,pilot.now())) return "review";
    await checkBefore();
    const client=googleCalendarClient(pilot.transport,token.accessToken);
    const calendar=credential.calendarId;
    let acknowledgment:{occurrenceDate:string;fingerprint:string;etag:string}|null=null;
    if(action.kind==="delete"){
      const remote=await client.inspect(calendar,action.mapping.eventId);
      if(remote.etag!==action.mapping.etag) throw new CalendarProviderError(412,"conflict");
      await checkBefore();
      await client.remove(calendar,action.mapping.eventId,remote.etag);
    }else{
      const item=action.desired;
      let etag:string;
      if(action.kind==="create"){
        try {etag=(await client.insert(calendar,item.event)).etag;}
        catch(error){
          if(!(error instanceof CalendarProviderError)||error.status!==409) throw error;
          await checkBefore();
          const remote=await client.inspect(calendar,item.event.id);
          if(!remote.matches(item.event)) throw new CalendarProviderError(409,"conflict");
          etag=remote.etag;
        }
      }else{
        const remote=await client.inspect(calendar,item.event.id);
        if(remote.matches(item.event)) etag=remote.etag; // recovered applied update
        else {
          if(remote.etag!==action.mapping.etag) throw new CalendarProviderError(412,"conflict");
          await checkBefore();
          etag=(await client.update(calendar,item.event,remote.etag)).etag;
        }
      }
      acknowledgment={occurrenceDate:item.occurrenceDate,fingerprint:item.fingerprint,etag};
    }
    // Ack actual result even if the schedule changed in flight; next tick
    // reconciles against the latest revision. Never ack after consent/lease loss.
    if(!await locked()||!await calendarLeaseCurrent(db,lease,pilot.now())) return "review";
    return await acknowledgeCalendarJob(db,lease,lock,pilot.now(),acknowledgment)?"published":"review";
  } catch(error) {
    if(lease&&await current()){
      const retry=error instanceof CalendarProviderError&&error.kind==="retry";
      await failCalendarJob(db,lease,pilot.now(),retry);
      return retry?"retry":"review";
    }
    return "review";
  } finally {
    await db.prepare("UPDATE calendar_schedule_revisions SET lock_id=NULL,lock_expires_at=NULL WHERE household_id=? AND lock_id=?").bind(f.householdId,lock).run();
  }
}
