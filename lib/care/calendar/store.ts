import { openRefreshToken, prepareGrant, sealRefreshToken, type EncryptedToken, type OAuthConfig } from "./google-auth";
import { validateScope, type CalendarScope } from "./projection";

type Actor = { userId: string };
type Keys = { key: Uint8Array<ArrayBuffer>; version: string };
type Connection = { household_id:string; id:string; owner_user_id:string; generation:number; status:string; enabled:number; calendar_id:string|null };
type Fence = CalendarScope & { generation:number };
type PendingRow = Connection & { state_hash:string; pending_verifier:string; redirect_uri:string; expires_at:number };
export type Lease = Fence & { eventId:string; sourceVersion:number; operation:"create"|"update"|"delete"; leaseId:string; leaseExpiresAt:number };
const OWNER = "EXISTS (SELECT 1 FROM household_members m JOIN households h ON h.id=m.household_id WHERE m.household_id=? AND m.user_id=? AND m.role='owner')";
const CURRENT_OWNER = "EXISTS (SELECT 1 FROM household_members m JOIN households h ON h.id=m.household_id WHERE m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner')";
const ttl = 60_000;
const required = (v:unknown):v is string => typeof v === "string" && v.length > 0 && v.length <= 256;
const validTime = (now:number) => Number.isSafeInteger(now) && now >= 0;
const validGeneration = (v:number) => Number.isSafeInteger(v) && v > 0;
function checked(f:Fence,now:number) {
  validateScope(f);
  if(!validGeneration(f.generation)||!validTime(now)) throw new Error("Invalid calendar operation");
}
function actorCheck(actor:Actor,householdId:string) {
  if(!required(actor.userId)||!required(householdId)) throw new Error("Invalid calendar actor");
}
const stateHash = async (state:string) => {
  if(!/^[A-Za-z0-9_-]{43}$/.test(state)) throw new Error("Invalid calendar authorization");
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(state))),b=>b.toString(16).padStart(2,"0")).join("");
};
// Separate encryption domain so a PKCE verifier cannot be substituted for a refresh token.
const verifierScope = (scope:CalendarScope, hash:string):CalendarScope => ({...scope,connectionId:scope.connectionId+":pkce:"+hash});
const credentialScope = (f:Fence):CalendarScope => ({householdId:f.householdId,connectionId:f.connectionId+":grant:"+f.generation});
const parseSeal = (value:string):EncryptedToken => JSON.parse(value) as EncryptedToken;

/** Only invoke from verified Worker identity, never from client-supplied IDs.
 * SQL additionally rechecks current bound ownership at every mutation. Not wired to HTTP. */
export async function beginCalendarGrant(db:D1Database,actor:Actor,householdId:string,config:OAuthConfig,keys:Keys,now:number) {
  actorCheck(actor,householdId);
  if(!validTime(now)) throw new Error("Invalid calendar authorization");
  const existing=await db.prepare("SELECT id FROM calendar_connections WHERE household_id=? AND "+OWNER)
    .bind(householdId,householdId,actor.userId).first<{id:string}>();
  // Repeat ownership inside atomic write, including if an owner was removed after lookup.
  const scope={householdId,connectionId:existing?.id??crypto.randomUUID()};
  const {url,pending}=await prepareGrant(config,scope,actor.userId,now);
  const hash=await stateHash(pending.state);
  const verifier=JSON.stringify(await sealRefreshToken(keys.key,keys.version,verifierScope(scope,hash),pending.verifier));
  const row=await db.prepare(`INSERT INTO calendar_connections
    (household_id,id,owner_user_id,generation,status,enabled,state_hash,pending_verifier,redirect_uri,expires_at,updated_at)
    SELECT ?,?,?,1,'pending',0,?,?,?,?,? WHERE ${OWNER}
    ON CONFLICT(household_id) DO UPDATE SET owner_user_id=excluded.owner_user_id,generation=calendar_connections.generation+1,
      status='pending',enabled=0,revocation_status='none',state_hash=excluded.state_hash,pending_verifier=excluded.pending_verifier,
      redirect_uri=excluded.redirect_uri,expires_at=excluded.expires_at,credential=NULL,calendar_id=NULL,updated_at=excluded.updated_at
    WHERE calendar_connections.id=excluded.id AND calendar_connections.revocation_status NOT IN ('pending','manual_required') AND
      (calendar_connections.status='disabled' OR (calendar_connections.status='pending' AND calendar_connections.expires_at<=?))
    RETURNING generation`)
    .bind(householdId,scope.connectionId,actor.userId,hash,verifier,config.redirectUri,pending.expiresAt,now,householdId,actor.userId,now)
    .first<{generation:number}>();
  if(!row) throw new Error("Calendar connection unavailable");
  return {url,scope,generation:row.generation};
}

/** Returns server-held verifier only after successful one-use compare-and-consume. */
export async function consumeCalendarGrant(db:D1Database,actor:Actor,state:string,redirectUri:string,keys:Keys,now:number) {
  if(!required(actor.userId)||!validTime(now)) throw new Error("Invalid calendar authorization");
  const hash=await stateHash(state);
  const row=await db.prepare(`SELECT c.* FROM calendar_connections c WHERE c.state_hash=? AND c.owner_user_id=? AND c.status='pending'
    AND c.redirect_uri=? AND c.expires_at>? AND ${CURRENT_OWNER}`).bind(hash,actor.userId,redirectUri,now).first<PendingRow>();
  if(!row) throw new Error("Invalid calendar authorization");
  const scope={householdId:row.household_id,connectionId:row.id};
  const verifier=await openRefreshToken(keys.key,keys.version,verifierScope(scope,hash),parseSeal(row.pending_verifier));
  const consumed=await db.prepare(`UPDATE calendar_connections AS c SET status='exchanging',state_hash=NULL,pending_verifier=NULL,
    redirect_uri=NULL,expires_at=NULL,updated_at=? WHERE household_id=? AND id=? AND generation=? AND owner_user_id=?
    AND status='pending' AND state_hash=? AND redirect_uri=? AND expires_at>? AND ${CURRENT_OWNER} RETURNING generation`)
    .bind(now,scope.householdId,scope.connectionId,row.generation,actor.userId,hash,redirectUri,now).first<{generation:number}>();
  if(!consumed) throw new Error("Invalid calendar authorization");
  return { ...scope,generation:consumed.generation,verifier,redirectUri };
}

/** No external requests here: caller has exchanged code and validated minimal scope. */
export async function storeCalendarConsent(db:D1Database,actor:Actor,f:Fence,keys:Keys,refreshToken:string,now:number) {
  actorCheck(actor,f.householdId);checked(f,now);
  const credential=JSON.stringify(await sealRefreshToken(keys.key,keys.version,credentialScope(f),refreshToken));
  const r=await db.prepare(`UPDATE calendar_connections AS c SET status='connected',enabled=0,credential=?,updated_at=?
    WHERE household_id=? AND id=? AND generation=? AND owner_user_id=? AND status='exchanging' AND ${CURRENT_OWNER}`)
    .bind(credential,now,f.householdId,f.connectionId,f.generation,actor.userId).run();
  return r.meta.changes===1;
}

/** Only trusted provisioning code may pass the ID returned by app-created calendar creation.
 * No arbitrary calendar selection or external writes are exposed by this module. */
export async function recordCreatedCalendar(db:D1Database,actor:Actor,f:Fence,calendarId:string,now:number) {
  actorCheck(actor,f.householdId);checked(f,now);
  if(!required(calendarId)||!calendarId.endsWith("@group.calendar.google.com")) throw new Error("Dedicated secondary calendar required");
  const r=await db.prepare(`UPDATE calendar_connections AS c SET calendar_id=?,updated_at=?
    WHERE household_id=? AND id=? AND generation=? AND owner_user_id=? AND status='connected'
    AND enabled=0 AND calendar_id IS NULL AND credential IS NOT NULL AND ${CURRENT_OWNER}`)
    .bind(calendarId,now,f.householdId,f.connectionId,f.generation,actor.userId).run();
  return r.meta.changes===1;
}
export async function enableCalendar(db:D1Database,actor:Actor,f:Fence,now:number) {
  actorCheck(actor,f.householdId);checked(f,now);
  const r=await db.prepare(`UPDATE calendar_connections AS c SET enabled=1,updated_at=?
    WHERE household_id=? AND id=? AND generation=? AND owner_user_id=? AND status='connected'
    AND calendar_id IS NOT NULL AND credential IS NOT NULL AND ${CURRENT_OWNER}`)
    .bind(now,f.householdId,f.connectionId,f.generation,actor.userId).run();
  return r.meta.changes===1;
}

/** Redacted status; never return token, verifier, state hash or external calendar ID. */
export async function calendarStatus(db:D1Database,actor:Actor,householdId:string) {
  actorCheck(actor,householdId);
  return db.prepare("SELECT id,generation,status,enabled,updated_at FROM calendar_connections WHERE household_id=? AND "+OWNER)
    .bind(householdId,householdId,actor.userId).first<{id:string;generation:number;status:string;enabled:number;updated_at:number}>();
}

/** Fence before any future revoke call. Local credentials removed even if provider unreachable.
 * Remote grant revocation and existing event cleanup require separate orchestration. */
export async function disableCalendar(db:D1Database,actor:Actor,f:Fence,now:number) {
  actorCheck(actor,f.householdId);checked(f,now);
  const r=await db.prepare(`UPDATE calendar_connections AS c SET generation=generation+1,status='disabled',enabled=0,
    state_hash=NULL,pending_verifier=NULL,redirect_uri=NULL,expires_at=NULL,credential=NULL,calendar_id=NULL,updated_at=?
    WHERE household_id=? AND id=? AND generation=? AND ${CURRENT_OWNER} AND owner_user_id=?`)
    .bind(now,f.householdId,f.connectionId,f.generation,actor.userId).run();
  return r.meta.changes===1;
}
const ACTIVE = `EXISTS (SELECT 1 FROM calendar_connections c WHERE c.household_id=calendar_outbox.household_id
  AND c.id=calendar_outbox.connection_id AND c.generation=calendar_outbox.generation
  AND c.enabled=1 AND c.status='connected' AND c.credential IS NOT NULL AND c.calendar_id IS NOT NULL AND ${CURRENT_OWNER})`;
const LATEST = `NOT EXISTS (SELECT 1 FROM calendar_outbox newer WHERE newer.household_id=calendar_outbox.household_id
  AND newer.connection_id=calendar_outbox.connection_id AND newer.generation=calendar_outbox.generation
  AND newer.event_id=calendar_outbox.event_id AND newer.source_version>calendar_outbox.source_version)`;
const EVENT = /^fch[0-9a-f]{64}$/;

/** Outbox rows have only opaque event IDs; no titles, notes, or provider secrets.
 * The next increment must atomically persist source mutation + job and reread source before publishing. */
export async function enqueueCalendarJob(db:D1Database,f:Fence,eventId:string,sourceVersion:number,operation:Lease["operation"],now:number) {
  checked(f,now);
  if(!EVENT.test(eventId)||!validGeneration(sourceVersion)||!["create","update","delete"].includes(operation)) throw new Error("Invalid calendar job");
  const r=await db.prepare(`INSERT INTO calendar_outbox (household_id,connection_id,generation,event_id,source_version,operation,next_attempt_at)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM calendar_connections c WHERE c.household_id=? AND c.id=? AND c.generation=?
      AND c.status='connected' AND c.enabled=1 AND c.credential IS NOT NULL AND c.calendar_id IS NOT NULL AND ${CURRENT_OWNER})
    ON CONFLICT(household_id,connection_id,generation,event_id,source_version) DO NOTHING`)
    .bind(f.householdId,f.connectionId,f.generation,eventId,sourceVersion,operation,now,f.householdId,f.connectionId,f.generation).run();
  return r.meta.changes===1;
}

export async function claimCalendarJob(db:D1Database,f:Fence,now:number):Promise<Lease|null> {
  checked(f,now);
  // Exhausted expired leases become terminal rather than remaining stuck forever.
  await db.prepare("UPDATE calendar_outbox SET status='failed',lease_id=NULL,lease_expires_at=NULL WHERE household_id=? AND connection_id=? AND generation=? AND status='leased' AND lease_expires_at<=? AND attempt_count>=5 AND "+ACTIVE)
    .bind(f.householdId,f.connectionId,f.generation,now).run();
  const leaseId=crypto.randomUUID(), leaseExpiresAt=now+ttl;
  const row=await db.prepare(`UPDATE calendar_outbox SET status='leased',lease_id=?,lease_expires_at=?,attempt_count=attempt_count+1
    WHERE rowid=(SELECT rowid FROM calendar_outbox WHERE household_id=? AND connection_id=? AND generation=?
      AND next_attempt_at<=? AND attempt_count<5 AND (status='pending' OR (status='leased' AND lease_expires_at<=?))
      AND ${ACTIVE} AND ${LATEST} ORDER BY next_attempt_at,event_id,source_version LIMIT 1)
    RETURNING event_id,source_version,operation`)
    .bind(leaseId,leaseExpiresAt,f.householdId,f.connectionId,f.generation,now,now)
    .first<{event_id:string;source_version:number;operation:Lease["operation"]}>();
  return row?{...f,eventId:row.event_id,sourceVersion:row.source_version,operation:row.operation,leaseId,leaseExpiresAt}:null;
}
const leaseWhere = `household_id=? AND connection_id=? AND generation=? AND event_id=? AND source_version=? AND operation=?
  AND status='leased' AND lease_id=? AND lease_expires_at>? AND ${ACTIVE} AND ${LATEST}`;
const leaseArgs = (l:Lease,now:number) => [l.householdId,l.connectionId,l.generation,l.eventId,l.sourceVersion,l.operation,l.leaseId,now] as const;
/** A publisher must recheck immediately before provider I/O. This cannot cancel an in-flight request. */
export async function calendarLeaseCurrent(db:D1Database,l:Lease,now:number) {
  checked(l,now);
  return !!await db.prepare("SELECT 1 AS ok FROM calendar_outbox WHERE "+leaseWhere).bind(...leaseArgs(l,now)).first();
}
export async function finishCalendarJob(db:D1Database,l:Lease,now:number) {
  checked(l,now);
  const r=await db.prepare("UPDATE calendar_outbox SET status='done',lease_id=NULL,lease_expires_at=NULL WHERE "+leaseWhere)
    .bind(...leaseArgs(l,now)).run();
  return r.meta.changes===1;
}

/** Server-only credential read restricted to a currently valid lease and generation.
 * Recheck after decryption and immediately before provider I/O. No network calls here. */
export async function loadLeaseCredential(db:D1Database,l:Lease,keys:Keys,now:number) {
  checked(l,now);
  if(!await calendarLeaseCurrent(db,l,now)) return null;
  const row=await db.prepare("SELECT credential,calendar_id FROM calendar_connections c WHERE household_id=? AND id=? AND generation=? AND status='connected' AND enabled=1 AND "+CURRENT_OWNER)
    .bind(l.householdId,l.connectionId,l.generation).first<{credential:string|null;calendar_id:string|null}>();
  if(!row?.credential||!row.calendar_id) return null;
  const refreshToken=await openRefreshToken(keys.key,keys.version,credentialScope(l),parseSeal(row.credential));
  if(!await calendarLeaseCurrent(db,l,now)) return null;
  return {refreshToken,calendarId:row.calendar_id};
}

/** Record bounded retry or terminal failure without copying provider errors to D1. */
export async function failCalendarJob(db:D1Database,l:Lease,now:number,retry:boolean) {
  checked(l,now);
  const delay=30_000; // simple fixed lower bound; production backoff/jitter/Retry-After pending
  const r=await db.prepare("UPDATE calendar_outbox SET status=CASE WHEN ?=1 AND attempt_count<5 THEN 'pending' ELSE 'failed' END,next_attempt_at=?,lease_id=NULL,lease_expires_at=NULL WHERE "+leaseWhere)
    .bind(retry?1:0,now+delay,...leaseArgs(l,now)).run();
  return r.meta.changes===1;
}

// A reconciliation pass owns a household lock in addition to its event lease.
// Both are checked in the same SQL as acknowledgment/credential persistence.
const lockWhere = "EXISTS (SELECT 1 FROM calendar_schedule_revisions r WHERE r.household_id=calendar_outbox.household_id AND r.lock_id=? AND r.lock_expires_at>?)";
export async function syncLeaseCurrent(db:D1Database,l:Lease,lockId:string,now:number) {
  checked(l,now);
  return !!await db.prepare("SELECT 1 FROM calendar_outbox WHERE "+leaseWhere+" AND "+lockWhere).bind(...leaseArgs(l,now),lockId,now).first();
}
export async function persistLeaseRotation(db:D1Database,l:Lease,keys:Keys,token:string,lockId:string,now:number) {
  checked(l,now);
  const credential=JSON.stringify(await sealRefreshToken(keys.key,keys.version,credentialScope(l),token));
  const r=await db.prepare("UPDATE calendar_connections SET credential=? WHERE household_id=? AND id=? AND generation=? AND EXISTS (SELECT 1 FROM calendar_outbox WHERE "+leaseWhere+" AND "+lockWhere+")")
    .bind(credential,l.householdId,l.connectionId,l.generation,...leaseArgs(l,now),lockId,now).run();
  return r.meta.changes===1;
}

/** Atomically acknowledge the actual provider result and the event lease.
 * Source changes during a provider call must not erase the actual recorded side
 * effect; the next reconciliation will compare against the new source revision. */
export async function acknowledgeCalendarJob(db:D1Database,l:Lease,lockId:string,now:number,mapping:{occurrenceDate:string;fingerprint:string;etag:string}|null) {
  checked(l,now);
  const guard="EXISTS (SELECT 1 FROM calendar_outbox WHERE "+leaseWhere+" AND "+lockWhere+")";
  const args=[...leaseArgs(l,now),lockId,now];
  const scoped=[l.householdId,l.connectionId,l.generation,l.eventId];
  if(mapping && (!/^\d{4}-\d{2}-\d{2}$/.test(mapping.occurrenceDate)||!/^[a-f0-9]{64}$/.test(mapping.fingerprint)||!required(mapping.etag))) throw new Error("Invalid calendar acknowledgment");
  if((l.operation==="delete")!==(!mapping)) throw new Error("Invalid calendar acknowledgment");
  const mutation=mapping
    ? db.prepare("INSERT INTO calendar_event_mappings(household_id,connection_id,generation,event_id,occurrence_date,fingerprint,etag) SELECT ?,?,?,?,?,?,? WHERE "+guard+" ON CONFLICT(household_id,connection_id,generation,event_id) DO UPDATE SET occurrence_date=excluded.occurrence_date,fingerprint=excluded.fingerprint,etag=excluded.etag")
      .bind(...scoped,mapping.occurrenceDate,mapping.fingerprint,mapping.etag,...args)
    : db.prepare("DELETE FROM calendar_event_mappings WHERE household_id=? AND connection_id=? AND generation=? AND event_id=? AND "+guard).bind(...scoped,...args);
  const done=db.prepare("UPDATE calendar_outbox SET status='done',lease_id=NULL,lease_expires_at=NULL WHERE "+leaseWhere+" AND "+lockWhere+" AND "+(mapping?"EXISTS":"NOT EXISTS")+" (SELECT 1 FROM calendar_event_mappings m WHERE m.household_id=calendar_outbox.household_id AND m.connection_id=calendar_outbox.connection_id AND m.generation=calendar_outbox.generation AND m.event_id=calendar_outbox.event_id)")
    .bind(...args);
  const results=await db.batch([mutation,done]);
  return results[0].meta.changes===1 && results[1].meta.changes===1;
}
