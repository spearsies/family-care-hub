import { GOOGLE_CALENDAR_SCOPE, GOOGLE_TOKEN_ENDPOINT } from "./google-auth";
import type { GoogleShiftEvent } from "./projection";

// No default fetch; only explicitly injected transport. Not wired to routes or cron in this slice.
export type Transport = (input: string, init: RequestInit) => Promise<Response>;
export class CalendarProviderError extends Error {
  readonly status: number;
  readonly kind: "reconnect" | "retry" | "conflict" | "rejected";
  constructor(status: number, kind: "reconnect" | "retry" | "conflict" | "rejected") {
    super("Calendar provider request failed");
    this.status = status;
    this.kind = kind;
  }
}
const API = "https://www.googleapis.com/calendar/v3";
const valid = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const classify = (status: number) => status === 401 ? "reconnect" : status === 409 || status === 412 ? "conflict" : status === 429 || status >= 500 ? "retry" : "rejected";
async function request(transport: Transport, url: string, init: RequestInit) {
  let response: Response;
  try { response = await transport(url,{...init,redirect:"error"}); }
  catch { throw new CalendarProviderError(503,"retry"); }
  if (!response.ok) throw new CalendarProviderError(response.status,classify(response.status));
  return response;
}
async function object(response: Response): Promise<Record<string,unknown>> {
  try {
    const v: unknown = await response.json();
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as Record<string,unknown>;
  } catch { throw new CalendarProviderError(502,"retry"); }
}
export async function exchangeGrant(transport: Transport, input: {clientId:string; clientSecret:string; code:string; verifier:string; redirectUri:string}) {
  // The caller must validate and atomically consume the bound pending grant before this call.
  if (![input.clientId,input.clientSecret,input.code,input.verifier,input.redirectUri].every(valid)) throw new Error("Invalid grant exchange");
  const r = await request(transport,GOOGLE_TOKEN_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({
    client_id:input.clientId,client_secret:input.clientSecret,code:input.code,code_verifier:input.verifier,redirect_uri:input.redirectUri,grant_type:"authorization_code",
  })});
  const data = await object(r);
  if (!valid(data.access_token) || !valid(data.refresh_token) || typeof data.token_type !== "string" || data.token_type.toLowerCase() !== "bearer" ||
      data.scope !== GOOGLE_CALENDAR_SCOPE || typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0)
    throw new CalendarProviderError(400,"rejected");
  return {accessToken:data.access_token,refreshToken:data.refresh_token,expiresIn:data.expires_in};
}
function headers(token: string, etag?: string) {
  if (!valid(token)) throw new Error("Missing provider credential");
  return {"Authorization":"Bearer "+token,"Content-Type":"application/json",...(etag?{"If-Match":etag}:{})};
}
function calendarPath(calendarId: string) {
  if (!valid(calendarId) || calendarId.toLowerCase() === "primary") throw new Error("Dedicated calendar required");
  return API+"/calendars/"+encodeURIComponent(calendarId)+"/events";
}
function assertEventId(id: string) {
  if (!/^fch[0-9a-f]{64}$/.test(id)) throw new Error("Invalid managed event ID");
}
function safePayload(event: GoogleShiftEvent) {
  assertEventId(event.id);
  if (event.summary !== "Care coverage" || event.visibility !== "private" || !["confirmed","tentative"].includes(event.status) ||
      event.extendedProperties.private.fchEvent !== event.id || event.start.timeZone !== "America/Phoenix" || event.end.timeZone !== "America/Phoenix" ||
      !Number.isFinite(Date.parse(event.start.dateTime)) || !Number.isFinite(Date.parse(event.end.dateTime)) ||
      Date.parse(event.end.dateTime) <= Date.parse(event.start.dateTime)) throw new Error("Invalid redacted event");
  // Reconstruct explicitly to discard extra fields even from an untyped source.
  return {id:event.id,summary:event.summary,visibility:event.visibility,status:event.status,
    start:{dateTime:new Date(event.start.dateTime).toISOString(),timeZone:event.start.timeZone},
    end:{dateTime:new Date(event.end.dateTime).toISOString(),timeZone:event.end.timeZone},
    extendedProperties:{private:{fchEvent:event.id}}};
}
/** Prototype: callers must supply the persisted app-created calendar after owner/tenant checks. */
export function googleCalendarClient(transport: Transport, accessToken: string) {
  return {
    async createCalendar(): Promise<string> {
      const r = await request(transport,API+"/calendars",{method:"POST",headers:headers(accessToken),
        body:JSON.stringify({summary:"Family Care Schedule",timeZone:"America/Phoenix"})});
      const data = await object(r);
      if (!valid(data.id) || data.id.toLowerCase() === "primary") throw new CalendarProviderError(502,"retry");
      return data.id;
    },
    async inspect(calendarId:string,eventId:string) {
      assertEventId(eventId);
      const response=await request(transport,calendarPath(calendarId)+"/"+eventId,{method:"GET",headers:headers(accessToken)});
      const value=await object(response);
      const props=value.extendedProperties as {private?:{fchEvent?:unknown}}|undefined;
      if(value.id!==eventId || props?.private?.fchEvent!==eventId || !valid(value.etag)) throw new CalendarProviderError(409,"conflict");
      // Never return description/attendees or other provider content to callers.
      const start=value.start as {dateTime?:unknown;timeZone?:unknown}|undefined;
      const end=value.end as {dateTime?:unknown;timeZone?:unknown}|undefined;
      const noExtra=!value.description&&!value.location&&!value.attendees&&!value.recurrence;
      const matches=(expected:GoogleShiftEvent)=>{
        const safe=safePayload(expected);
        return noExtra && value.summary===safe.summary && value.visibility===safe.visibility && value.status===safe.status &&
          typeof start?.dateTime==="string" && typeof end?.dateTime==="string" && Date.parse(start.dateTime)===Date.parse(safe.start.dateTime) &&
          Date.parse(end.dateTime)===Date.parse(safe.end.dateTime) && start.timeZone===safe.start.timeZone && end.timeZone===safe.end.timeZone;
      };
      return {etag:value.etag,matches};
    },
    async insert(calendarId: string,event:GoogleShiftEvent) {
      const r = await request(transport,calendarPath(calendarId),{method:"POST",headers:headers(accessToken),body:JSON.stringify(safePayload(event))});
      const data = await object(r);
      if (data.id !== event.id || !valid(data.etag)) throw new CalendarProviderError(502,"retry");
      return {id:event.id,etag:data.etag};
    },
    async update(calendarId:string,event:GoogleShiftEvent,etag:string) {
      if (!valid(etag)) throw new Error("Missing event version");
      const {id,...body}=safePayload(event);
      const r = await request(transport,calendarPath(calendarId)+"/"+id,{method:"PUT",headers:headers(accessToken,etag),body:JSON.stringify(body)});
      const data=await object(r);
      if(data.id!==id || !valid(data.etag)) throw new CalendarProviderError(502,"retry");
      return {id,etag:data.etag};
    },
    async remove(calendarId:string,eventId:string,etag:string) {
      assertEventId(eventId);
      if (!valid(etag)) throw new Error("Missing event version");
      await request(transport,calendarPath(calendarId)+"/"+eventId,{method:"DELETE",headers:headers(accessToken,etag)});
    },
  };
}

/** Explicitly injected transport; caller rechecks the lease and persists rotated
 * credentials atomically. An omitted refresh token preserves the existing one. */
export async function refreshCalendarToken(transport:Transport,input:{clientId:string;clientSecret:string;refreshToken:string}) {
  if(![input.clientId,input.clientSecret,input.refreshToken].every(valid)) throw new Error("Invalid calendar credential");
  let response:Response;
  try {
    response=await transport(GOOGLE_TOKEN_ENDPOINT,{method:"POST",redirect:"error",headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({client_id:input.clientId,client_secret:input.clientSecret,refresh_token:input.refreshToken,grant_type:"refresh_token"})});
  } catch { throw new CalendarProviderError(503,"retry"); }
  if(!response.ok) {
    if(response.status===400) {
      const err=await object(response);
      if(err.error==="invalid_grant") throw new CalendarProviderError(400,"reconnect");
    }
    throw new CalendarProviderError(response.status,classify(response.status));
  }
  const data=await object(response);
  if(!valid(data.access_token)||typeof data.token_type!=="string"||data.token_type.toLowerCase()!=="bearer"||
    (data.scope!==undefined&&data.scope!==GOOGLE_CALENDAR_SCOPE)||typeof data.expires_in!=="number"||
    !Number.isFinite(data.expires_in)||data.expires_in<=0||(data.refresh_token!==undefined&&!valid(data.refresh_token)))
    throw new CalendarProviderError(400,"rejected");
  return {accessToken:data.access_token,refreshToken:typeof data.refresh_token==="string"?data.refresh_token:input.refreshToken,expiresIn:data.expires_in};
}

/** For a separately authorized revocation workflow, after local work is fenced.
 * Do not place token in query string or logs; no automatic remote cleanup. */
export async function revokeCalendarToken(transport:Transport,token:string) {
  if(!valid(token)) throw new Error("Invalid calendar credential");
  await request(transport,"https://oauth2.googleapis.com/revoke",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({token})});
}
