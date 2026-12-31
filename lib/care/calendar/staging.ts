import type { StagingSyncPilot } from "./sync";
import { GOOGLE_TOKEN_ENDPOINT } from "./google-auth";

export type CalendarStageEnv={
  DB?:D1Database; SUPABASE_URL?:string;
  FCH_CALENDAR_STAGE_MODE?:string; FCH_CALENDAR_STAGE_ORIGIN?:string;
  FCH_CALENDAR_STAGE_HOUSEHOLD?:string; FCH_CALENDAR_STAGE_OWNER?:string;
  FCH_CALENDAR_STAGE_MARKER?:string; FCH_CALENDAR_STAGE_KEY?:string;
  FCH_CALENDAR_STAGE_CLIENT_ID?:string; FCH_CALENDAR_STAGE_CLIENT_SECRET?:string;
};
export type StagingPilot=StagingSyncPilot & {origin:string};
const allowedOrigin=/^https:\/\/family-care-hub-staging\.[a-z0-9-]+\.workers\.dev$/;
const productionSupabase="https://nclxzueixgrddlemgmie.supabase.co";
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
function keyBytes(value:string){
  if(!/^[A-Za-z0-9_-]{43}$/.test(value))throw new Error("Invalid stage key");
  const key=Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
  if(key.length!==32)throw new Error("Invalid stage key");return key;
}
/** Staging only. Three independent gates: explicit mode, staging-only origin
 * and a manually seeded database marker (never inserted by migration).
 * A copied production configuration cannot activate the connector by default.
 * Only the single configured test household/current owner may be used. */
export async function loadStagingPilot(env:CalendarStageEnv,requestOrigin?:string):Promise<StagingPilot|undefined> {
  const {DB,FCH_CALENDAR_STAGE_ORIGIN:origin,FCH_CALENDAR_STAGE_HOUSEHOLD:householdId,FCH_CALENDAR_STAGE_OWNER:ownerUserId,FCH_CALENDAR_STAGE_MARKER:marker,FCH_CALENDAR_STAGE_KEY:key,FCH_CALENDAR_STAGE_CLIENT_ID:clientId,FCH_CALENDAR_STAGE_CLIENT_SECRET:clientSecret}=env;
  if(env.FCH_CALENDAR_STAGE_MODE!=="isolated-fictional"||!DB||!origin||!allowedOrigin.test(origin)||requestOrigin!==undefined&&requestOrigin!==origin||
    !env.SUPABASE_URL||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(env.SUPABASE_URL)||env.SUPABASE_URL===productionSupabase||
    !householdId||householdId.length>256||!ownerUserId?.startsWith("supabase:")||!marker||marker.length<32||!key||!clientId||!clientSecret) return;
  try {
    const expected=await hash(marker);
    const gate=await DB.prepare("SELECT 1 FROM calendar_stage_guard WHERE id=1 AND marker_hash=?").bind(expected).first();
    if(!gate)return;
    const owner=await DB.prepare("SELECT 1 FROM households h JOIN household_members m ON m.household_id=h.id WHERE h.id=? AND m.user_id=? AND m.role='owner'").bind(householdId,ownerUserId).first();
    if(!owner)return;
    const bytes=keyBytes(key);
    return {mode:"isolated-staging",origin,householdId,ownerUserId,key:bytes,keyVersion:"staging-v1",clientId,clientSecret,now:Date.now,
      transport:async(input,init)=>{
        // Refresh the staging marker and owner gate immediately before each
        // network call. No caller-selected external host, redirects, or logs.
        const permission=await DB.prepare("SELECT 1 FROM calendar_stage_guard g JOIN household_members m ON m.household_id=? AND m.user_id=? AND m.role='owner' WHERE g.id=1 AND g.marker_hash=?").bind(householdId,ownerUserId,expected).first();
        if(!permission)throw new Error("Staging authorization unavailable");
        const target=new URL(input);
        const token=input===GOOGLE_TOKEN_ENDPOINT||input==="https://oauth2.googleapis.com/revoke";
        const calendar=target.origin==="https://www.googleapis.com" && /^\/calendar\/v3\/calendars(?:\/[^/]+\/events(?:\/fch[0-9a-f]{64})?)?$/.test(target.pathname);
        if((!token&&!calendar)||target.username||target.password||target.search||target.hash)throw new Error("Invalid staging provider endpoint");
        return fetch(input,{...init,redirect:"error",signal:AbortSignal.timeout(15000)});
      }};
  }catch{return;}
}
