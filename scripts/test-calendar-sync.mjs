import assert from "node:assert/strict";
import { createD1,migrate } from "./d1-shim.mjs";
import { beginCalendarGrant,consumeCalendarGrant,storeCalendarConsent,recordCreatedCalendar,enableCalendar,disableCalendar } from "../lib/care/calendar/store.ts";
import { runMockCalendarTick } from "../lib/care/calendar/sync.ts";
import { GOOGLE_CALENDAR_SCOPE,GOOGLE_TOKEN_ENDPOINT,openRefreshToken } from "../lib/care/calendar/google-auth.ts";

const db=createD1(), migrations=new URL("../drizzle/",import.meta.url);
migrate(db,migrations,0,5);
db.raw.prepare("INSERT INTO households(id,name,created_at) VALUES ('a','Fictional A','now'),('b','Fictional B','now')").run();
db.raw.prepare("INSERT INTO household_members(household_id,email,user_id,role,added_at) VALUES ('a','a@example.invalid','owner-a','owner','now'),('b','b@example.invalid','owner-b','owner','now')").run();
const shift={title:"FICTIONAL PRIVATE NAME",date:"2027-01-04",start:"08:00",end:"12:00",cadence:"One time",status:"Confirmed",notes:"FICTIONAL PRIVATE NOTES"};
const insert=(house,id,section,data)=>db.raw.prepare("INSERT INTO care_entries(household_id,id,section,data,created_at,updated_at) VALUES (?,?,?,?, 'now','now')").run(house,id,section,JSON.stringify(data));
const update=(house,id,data)=>db.raw.prepare("UPDATE care_entries SET data=?,version=version+1 WHERE household_id=? AND id=?").run(JSON.stringify(data),house,id);
insert("a","s","schedules",shift);
insert("b","s","schedules",{...shift,start:"01:00"});
migrate(db,migrations,5);
const revision=house=>db.raw.prepare("SELECT revision FROM calendar_schedule_revisions WHERE household_id=?").get(house).revision;
assert.equal(revision("a"),1);
insert("a","private","appointments",{title:"FICTIONAL PRIVATE APPOINTMENT"});
assert.equal(revision("a"),1);
const mutate=()=>update("a","s",{...shift,start:"09:00"});
mutate();assert.equal(revision("a"),2);assert.equal(revision("b"),1);
db.raw.exec("BEGIN");update("a","s",shift);assert.equal(revision("a"),3);db.raw.exec("ROLLBACK");assert.equal(revision("a"),2);
let now=Date.parse("2027-01-04T15:00:00Z"),key=crypto.getRandomValues(new Uint8Array(32));
const keys={key,version:"fictional-v1"}, config={clientId:"fictional-client",redirectUri:"https://staging.example.invalid/api/integrations/google-calendar/callback"};
const owner={userId:"owner-a"};
const started=await beginCalendarGrant(db,owner,"a",config,keys,now);
const f={...started.scope,generation:started.generation};
let activeFence=f;
await consumeCalendarGrant(db,owner,new URL(started.url).searchParams.get("state"),config.redirectUri,keys,now);
await storeCalendarConsent(db,owner,f,keys,"fictional-refresh",now);
await recordCreatedCalendar(db,owner,f,"fictional@group.calendar.google.com",now);
const events=new Map(),calls=[];
let lostInsert=false,rotate=true,failRefresh=false,changeDuringInsert=false,disconnectDuringInsert=false,version=0,holdRefresh=null;
const etag=()=>'"v'+(++version)+'"';
const pilot={mode:"fictional-only",key,keyVersion:keys.version,now:()=>now,transport:async(url,init)=>{
  calls.push([url,init.method]);
  if(url===GOOGLE_TOKEN_ENDPOINT){
    if(holdRefresh) await holdRefresh();
    if(failRefresh)return new Response(null,{status:503});
    const token={access_token:"fictional-access",token_type:"Bearer",scope:GOOGLE_CALENDAR_SCOPE,expires_in:3600};
    if(rotate){rotate=false;token.refresh_token="fictional-rotated";}
    return Response.json(token);
  }
  assert.ok(url.includes(encodeURIComponent("fictional@group.calendar.google.com")));
  if(init.method==="POST"){
    const body=JSON.parse(init.body);
    assert.equal(body.summary,"Care coverage");assert.equal(body.visibility,"private");
    assert.ok(!init.body.includes("FICTIONAL PRIVATE"));
    if(events.has(body.id))return new Response(null,{status:409});
    const value={...body,etag:etag()};events.set(body.id,value);
    if(changeDuringInsert){changeDuringInsert=false;update("a","s",{...shift,start:"10:00"});}
    if(disconnectDuringInsert){disconnectDuringInsert=false;await disableCalendar(db,owner,activeFence,now);}
    if(lostInsert){lostInsert=false;throw Error("fictional lost response");}
    return Response.json(value);
  }
  const id=url.split("/").at(-1),old=events.get(id);
  if(!old)return new Response(null,{status:404});
  if(init.method==="GET")return Response.json(old);
  assert.equal(init.headers["If-Match"],old.etag);
  if(init.method==="DELETE"){events.delete(id);return new Response(null,{status:204});}
  assert.equal(init.method,"PUT");
  const value={...JSON.parse(init.body),id,etag:etag()};events.set(id,value);return Response.json(value);
}};
const tick=()=>runMockCalendarTick(db,f,pilot);
assert.equal(await tick(),"disabled");
assert.equal(await runMockCalendarTick(db,{...f,householdId:"b"},pilot),"disabled");
assert.equal(calls.length,0);
await enableCalendar(db,owner,f,now);
lostInsert=true;
assert.equal(await tick(),"retry");
assert.equal(events.size,1);
assert.equal(db.raw.prepare("SELECT count(*) n FROM calendar_event_mappings").get().n,0);
assert.equal(await tick(),"retry");
now+=30000;
assert.equal(await tick(),"published","recover duplicate create only after exact match");
assert.equal(events.size,1);
assert.equal(db.raw.prepare("SELECT count(*) n FROM calendar_event_mappings").get().n,1);
const sealed=db.raw.prepare("SELECT credential FROM calendar_connections WHERE household_id='a'").get().credential;
assert.equal(await openRefreshToken(key,keys.version,{...f,connectionId:f.connectionId+":grant:"+f.generation},JSON.parse(sealed)),"fictional-rotated");
const count=calls.length;assert.equal(await tick(),"idle");assert.equal(calls.length,count);
update("a","s",{...shift,start:"10:00"});assert.equal(await tick(),"published");
assert.equal([...events.values()][0].start.dateTime,"2027-01-04T17:00:00.000Z");
update("a","s",{...shift,status:"Cancelled"});assert.equal(await tick(),"published");assert.equal(events.size,0);
assert.equal(db.raw.prepare("SELECT count(*) n FROM calendar_event_mappings").get().n,0);
// Keep stable ID recovery realistic: provider may retain tombstones; current
// mock permits reuse, live tombstone semantics remain a release gate.
update("a","s",shift);changeDuringInsert=true;
assert.equal(await tick(),"published","ack actual side effect despite in-flight source edit");
assert.equal(await tick(),"published","next tick catches revised source");
assert.equal([...events.values()][0].start.dateTime,"2027-01-04T17:00:00.000Z");
// Parallel tick cannot claim while first tick owns the household lock.
update("a","s",{...shift,start:"11:00"});
let resume, entered;
const waiting=new Promise(r=>entered=r);
holdRefresh=()=>{entered();return new Promise(r=>resume=r);};
const first=tick();await waiting;assert.equal(await tick(),"busy");resume();holdRefresh=null;assert.equal(await first,"published");
// Provider throttling/retry and no cross-household or sensitive data.
update("a","s",shift);failRefresh=true;assert.equal(await tick(),"retry");failRefresh=false;now+=30000;assert.equal(await tick(),"published");
assert.equal(events.size,1);
// Changed remote etag without matching desired payload is terminal review.
const item=[...events.values()][0];item.etag='"external"';item.summary="External change";
update("a","s",{...shift,start:"07:00"});
assert.equal(await tick(),"review");const blocked=calls.length;assert.equal(await tick(),"review");assert.equal(calls.length,blocked);
// A new household automatically receives a revision; deleting it cascades.
db.raw.exec("INSERT INTO households(id,name,created_at) VALUES ('c','Fictional C','now')");
assert.equal(revision("c"),1);db.raw.exec("DELETE FROM households WHERE id='c'");
assert.equal(db.raw.prepare("SELECT count(*) n FROM calendar_schedule_revisions WHERE household_id='c'").get().n,0);
// Explicit local disconnect invalidates pending work and prevents any calls.
await disableCalendar(db,owner,f,now);assert.equal(await tick(),"disabled");
assert.equal(calls.length,blocked);
// A new fictional grant and calendar: an in-flight disconnect must not ack.
events.clear();
const restart=await beginCalendarGrant(db,owner,"a",config,keys,now);
activeFence={...restart.scope,generation:restart.generation};
await consumeCalendarGrant(db,owner,new URL(restart.url).searchParams.get("state"),config.redirectUri,keys,now);
await storeCalendarConsent(db,owner,activeFence,keys,"fictional-refresh",now);
await recordCreatedCalendar(db,owner,activeFence,"fictional@group.calendar.google.com",now);
await enableCalendar(db,owner,activeFence,now);
disconnectDuringInsert=true;
assert.equal(await runMockCalendarTick(db,activeFence,pilot),"review");
assert.equal(events.size,1,"in-flight response cannot be recalled");
assert.equal(db.raw.prepare("SELECT count(*) n FROM calendar_event_mappings WHERE generation=?").get(activeFence.generation).n,0);
const afterDisconnect=calls.length;
assert.equal(await runMockCalendarTick(db,activeFence,pilot),"disabled");
assert.equal(calls.length,afterDisconnect);
// Stale retry with unknown provider outcome is blocked rather than swept.
events.clear();
const restart3=await beginCalendarGrant(db,owner,"a",config,keys,now);
activeFence={...restart3.scope,generation:restart3.generation};
await consumeCalendarGrant(db,owner,new URL(restart3.url).searchParams.get("state"),config.redirectUri,keys,now);
await storeCalendarConsent(db,owner,activeFence,keys,"fictional-refresh",now);
await recordCreatedCalendar(db,owner,activeFence,"fictional@group.calendar.google.com",now);
await enableCalendar(db,owner,activeFence,now);
lostInsert=true;
assert.equal(await runMockCalendarTick(db,activeFence,pilot),"retry");
update("a","s",{...shift,status:"Cancelled"});
now+=30000;
const beforeStale=calls.length;
assert.equal(await runMockCalendarTick(db,activeFence,pilot),"review");
assert.equal(calls.length,beforeStale,"ambiguous stale intent needs review; no more I/O");
assert.equal(await runMockCalendarTick(db,activeFence,pilot),"review");
console.log("Calendar sync: atomic source revision, serial lock, redacted create/update/delete, lost-response recovery, token rotation, retries, in-flight edit, conflict stop and disconnect passed.");
