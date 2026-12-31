import { identify, requireMember } from "../auth";
import { beginCalendarGrant, calendarStatus, consumeCalendarGrant, disableCalendar, recordCreatedCalendar, storeCalendarConsent } from "./store";
import { confirmManualRevocation, disconnectAndRevoke, pilotStatus, setSyncEnabled } from "./controls";
import type { StagingPilot } from "./staging";
import { exchangeGrant, googleCalendarClient, type Transport } from "./google-client";

const CALLBACK = "/api/integrations/google-calendar/callback";
const HOUSEHOLD = /^\/api\/households\/([^/]+)\/integrations\/google-calendar(?:\/(connect|disconnect|pause|resume|revoke|confirm-revocation))?$/;
const headers = {"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
const json = (body:object,status=200) => Response.json(body,{status,headers});
const error = (message:string,status:number) => json({error:message},status);

/** Test-only dependency injection. No environment variable or production fetch
 * enables this implementation. Fictional .invalid origin and credentials only. */
export type MockCalendarPilot = {
  origin:string;
  key:Uint8Array<ArrayBuffer>;
  transport:Transport;
  now:()=>number;
};

export function isCalendarRoute(path:string) {
  return path===CALLBACK || HOUSEHOLD.test(path);
}

/** Must only be dispatched after standaloneAuth verified the session and stripped
 * incoming identity headers. All state mutations recheck bound owner in SQL. */
export async function calendarRoute(request:Request,db:D1Database|undefined,pilot?:MockCalendarPilot|StagingPilot):Promise<Response> {
  const url=new URL(request.url);
  const who=identify(request);
  if(!who || !who.email) return error("Sign in to access calendar settings.",401);
  if(!db) return error("Calendar settings unavailable.",503);
  const match=HOUSEHOLD.exec(url.pathname);
  if(!match && url.pathname!==CALLBACK) return error("Not found.",404);
  if(request.method!=="GET" && request.method!=="POST") return error("Method not allowed.",405);
  if(request.method==="POST" && request.headers.get("Origin")!==url.origin) return error("Invalid request.",403);
  // No runtime config or caller-provided site can activate the mock provider.
  const stage=pilot && "mode" in pilot && pilot.mode==="isolated-staging" && url.origin===pilot.origin && who.userId===pilot.ownerUserId?pilot:undefined;
  const mock=pilot && !("mode" in pilot) && url.origin===pilot.origin && url.protocol==="https:" && url.hostname.endsWith(".invalid") ? pilot : undefined;
  const config=stage??mock;
  const version=stage?.keyVersion??"fictional-v1";
  const clientId=stage?.clientId??"fictional-client",clientSecret=stage?.clientSecret??"fictional-secret";
  try {
    if (url.pathname===CALLBACK) {
      if(request.method!=="GET") return error("Method not allowed.",405);
      if(!config) return error("Calendar connection is not available.",503);
      const states=url.searchParams.getAll("state"), codes=url.searchParams.getAll("code");
      if(states.length!==1 || codes.length!==1 || (!stage&&codes[0]!=="fictional-code")||codes[0].length>4096 || url.searchParams.has("error")) return error("Calendar authorization could not be completed.",400);
      const keys={key:config.key,version};
      const redirectUri=config.origin+CALLBACK;
      const grant=await consumeCalendarGrant(db,who,states[0],redirectUri,keys,config.now());
      if(stage&&grant.householdId!==stage.householdId)return error("Calendar authorization could not be completed.",403);
      const lock=crypto.randomUUID(),now=config.now();
      const held=await db.prepare("UPDATE calendar_schedule_revisions AS r SET lock_id=?,lock_expires_at=? WHERE household_id=? AND (lock_id IS NULL OR lock_expires_at<=?) AND EXISTS (SELECT 1 FROM calendar_connections c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=c.owner_user_id AND m.role='owner' WHERE c.household_id=r.household_id AND c.id=? AND c.generation=? AND c.owner_user_id=? AND c.status='exchanging') RETURNING revision")
        .bind(lock,now+120000,grant.householdId,now,grant.connectionId,grant.generation,who.userId).first();
      if(!held)return error("Calendar authorization could not be completed.",409);
      try {
        const consent=await exchangeGrant(config.transport,{clientId,clientSecret,code:codes[0],verifier:grant.verifier,redirectUri});
        if(!await storeCalendarConsent(db,who,grant,keys,consent.refreshToken,config.now())) return error("Calendar authorization could not be completed.",409);
        // Separate provisioning from activation. No calendar selection from
        // client input; no retry of ambiguous creation; revoke before restarting.
        const current=await calendarStatus(db,who,grant.householdId);
        if(!current||current.id!==grant.connectionId||current.generation!==grant.generation||current.status!=="connected")return error("Calendar authorization could not be completed.",409);
        const calendarId=await googleCalendarClient(config.transport,consent.accessToken).createCalendar();
        if(!await recordCreatedCalendar(db,who,grant,calendarId,config.now())) return error("Calendar authorization could not be completed.",409);
        return new Response(null,{status:303,headers:{...headers,Location:"/"}});
      }finally{
        await db.prepare("UPDATE calendar_schedule_revisions SET lock_id=NULL,lock_expires_at=NULL WHERE household_id=? AND lock_id=?").bind(grant.householdId,lock).run();
      }
    }
    const householdId=decodeURIComponent(match![1]);
    if(!householdId || householdId.length>256 || householdId.includes("/")) return error("Not found.",404);
    const member=await requireMember(db,who,householdId,"manageHousehold");
    if(member instanceof Response) return error(member.status===404?"Not found.":"Only the household owner can manage calendar settings.",member.status);
    if(stage&&householdId!==stage.householdId)return error("Not found.",404);
    const action=match![2];
    if(!action && request.method==="GET") {
      // In production do not even query the not-yet-applied migration.
      if(!config) return json({available:false,status:"unavailable",syncEnabled:false});
      return json({...await pilotStatus(db,who,householdId),mode:stage?"staging":"mock"});
    }
    if(!action || request.method!=="POST") return error("Method not allowed.",405);
    if(!config) return error("Calendar connection is not available.",503);
    if(action==="connect") {
      const grant=await beginCalendarGrant(db,who,householdId,{clientId,redirectUri:config.origin+CALLBACK},{key:config.key,version},config.now());
      if(stage)return json({authorizationUrl:grant.url});
      // A synthetic callback, never an actual Google authorization navigation.
      const state=new URL(grant.url).searchParams.get("state")!;
      const callback=CALLBACK+"?"+new URLSearchParams({state,code:"fictional-code"});
      return json({callback});
    }
    const current=await calendarStatus(db,who,householdId);
    if(!current)return error("Calendar connection unavailable.",409);
    const fence={householdId,connectionId:current.id,generation:current.generation};
    let changed=false;
    if(action==="pause"||action==="resume")changed=await setSyncEnabled(db,who,fence,action==="resume",config.now());
    else if(action==="revoke")changed=await disconnectAndRevoke(db,who,fence,{key:config.key,version},config.transport,config.now());
    else if(action==="confirm-revocation")changed=await confirmManualRevocation(db,who,fence,config.now());
    else if(action==="disconnect"&&!stage)changed=await disableCalendar(db,who,fence,config.now());
    if(!changed)return error("Calendar connection changed, is busy, or requires review. Refresh and try again.",409);
    return json({...await pilotStatus(db,who,householdId),mode:stage?"staging":"mock"});
  } catch {
    // Never log OAuth codes, provider response bodies, tokens, or care content.
    return error(url.pathname===CALLBACK?"Calendar authorization could not be completed.":"Calendar settings could not be updated.",url.pathname===CALLBACK?400:409);
  }
}
