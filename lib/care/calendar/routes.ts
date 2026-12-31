import { identify, requireMember } from "../auth";
import { beginCalendarGrant, calendarStatus, consumeCalendarGrant, disableCalendar, recordCreatedCalendar, storeCalendarConsent } from "./store";
import { exchangeGrant, googleCalendarClient, type Transport } from "./google-client";

const CALLBACK = "/api/integrations/google-calendar/callback";
const HOUSEHOLD = /^\/api\/households\/([^/]+)\/integrations\/google-calendar(?:\/(connect|disconnect))?$/;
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
export async function calendarRoute(request:Request,db:D1Database|undefined,pilot?:MockCalendarPilot):Promise<Response> {
  const url=new URL(request.url);
  const who=identify(request);
  if(!who || !who.email) return error("Sign in to access calendar settings.",401);
  if(!db) return error("Calendar settings unavailable.",503);
  const match=HOUSEHOLD.exec(url.pathname);
  if(!match && url.pathname!==CALLBACK) return error("Not found.",404);
  if(request.method!=="GET" && request.method!=="POST") return error("Method not allowed.",405);
  if(request.method==="POST" && request.headers.get("Origin")!==url.origin) return error("Invalid request.",403);
  // No runtime config or caller-provided site can activate the mock provider.
  const mock=pilot && url.origin===pilot.origin && url.protocol==="https:" && url.hostname.endsWith(".invalid") ? pilot : undefined;
  try {
    if (url.pathname===CALLBACK) {
      if(request.method!=="GET") return error("Method not allowed.",405);
      if(!mock) return error("Calendar connection is not available.",503);
      const states=url.searchParams.getAll("state"), codes=url.searchParams.getAll("code");
      if(states.length!==1 || codes.length!==1 || codes[0]!=="fictional-code" || url.searchParams.has("error")) return error("Calendar authorization could not be completed.",400);
      const keys={key:mock.key,version:"fictional-v1"};
      const redirectUri=mock.origin+CALLBACK;
      const grant=await consumeCalendarGrant(db,who,states[0],redirectUri,keys,mock.now());
      const consent=await exchangeGrant(mock.transport,{clientId:"fictional-client",clientSecret:"fictional-secret",code:codes[0],verifier:grant.verifier,redirectUri});
      if(!await storeCalendarConsent(db,who,grant,keys,consent.refreshToken,mock.now())) return error("Calendar authorization could not be completed.",409);
      // Only the injected mock transport is allowed in this increment. No event
      // publishing, enabling, retrying ambiguous creation or real provisioning.
      const calendarId=await googleCalendarClient(mock.transport,consent.accessToken).createCalendar();
      if(!await recordCreatedCalendar(db,who,grant,calendarId,mock.now())) return error("Calendar authorization could not be completed.",409);
      return new Response(null,{status:303,headers:{...headers,Location:"/"}});
    }
    const householdId=decodeURIComponent(match![1]);
    if(!householdId || householdId.length>256 || householdId.includes("/")) return error("Not found.",404);
    const member=await requireMember(db,who,householdId,"manageHousehold");
    if(member instanceof Response) return error(member.status===404?"Not found.":"Only the household owner can manage calendar settings.",member.status);
    const action=match![2];
    if(!action && request.method==="GET") {
      // In production do not even query the not-yet-applied migration.
      if(!mock) return json({available:false,status:"unavailable",syncEnabled:false});
      const status=await calendarStatus(db,who,householdId);
      return json({available:true,status:status?.status??"not_connected",syncEnabled:false});
    }
    if(!action || request.method!=="POST") return error("Method not allowed.",405);
    if(!mock) return error("Calendar connection is not available.",503);
    if(action==="connect") {
      const grant=await beginCalendarGrant(db,who,householdId,{clientId:"fictional-client",redirectUri:mock.origin+CALLBACK},{key:mock.key,version:"fictional-v1"},mock.now());
      // A synthetic callback, never an actual Google authorization navigation.
      const state=new URL(grant.url).searchParams.get("state")!;
      const callback=CALLBACK+"?"+new URLSearchParams({state,code:"fictional-code"});
      return json({callback});
    }
    const current=await calendarStatus(db,who,householdId);
    if(current && !await disableCalendar(db,who,{householdId,connectionId:current.id,generation:current.generation},mock.now())) return error("Calendar connection changed. Refresh and try again.",409);
    return json({available:true,status:"disabled",syncEnabled:false});
  } catch {
    // Never log OAuth codes, provider response bodies, tokens, or care content.
    return error(url.pathname===CALLBACK?"Calendar authorization could not be completed.":"Calendar settings could not be updated.",url.pathname===CALLBACK?400:409);
  }
}
