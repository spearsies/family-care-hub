import assert from "node:assert/strict";
import { createD1,migrate } from "./d1-shim.mjs";
import { calendarRoute,isCalendarRoute } from "../lib/care/calendar/routes.ts";
import { GOOGLE_CALENDAR_SCOPE,GOOGLE_TOKEN_ENDPOINT } from "../lib/care/calendar/google-auth.ts";
import { stripIdentity } from "../worker/standalone-auth.ts";

const db=createD1();
migrate(db,new URL("../drizzle/",import.meta.url),0,4);
db.raw.prepare("INSERT INTO households(id,name,created_at) VALUES ('a','Fictional A','now'),('b','Fictional B','now')").run();
db.raw.prepare("INSERT INTO household_members(household_id,email,user_id,role,added_at) VALUES ('a','a@example.invalid','supabase:a','owner','now'),('b','b@example.invalid','supabase:b','owner','now'),('a','admin@example.invalid','supabase:admin','admin','now'),('a','caregiver@example.invalid','supabase:caregiver','caregiver','now'),('a','viewer@example.invalid','supabase:viewer','viewer','now')").run();
const origin="https://staging.example.invalid", path="/api/households/a/integrations/google-calendar";
const callback="/api/integrations/google-calendar/callback";
let providerCalls=0;
let now=Date.parse("2027-01-04T00:00:00Z");
let failExchange=false;
const pilot={origin,key:crypto.getRandomValues(new Uint8Array(32)),now:()=>now,transport:async (url,init)=>{
  providerCalls++;
  if(url===GOOGLE_TOKEN_ENDPOINT){
    assert.equal(init.body.get("code"),"fictional-code");
    assert.equal(init.body.get("redirect_uri"),origin+callback);
    assert.ok(init.body.get("code_verifier").length>=43);
    if(failExchange) return Response.json({error:"fictional-sensitive-provider-error"},{status:500});
    return Response.json({access_token:"fictional-access",refresh_token:"fictional-refresh",scope:GOOGLE_CALENDAR_SCOPE,token_type:"Bearer",expires_in:3600});
  }
  assert.equal(url,"https://www.googleapis.com/calendar/v3/calendars");
  assert.deepEqual(JSON.parse(init.body),{summary:"Family Care Schedule",timeZone:"America/Phoenix"});
  return Response.json({id:"fictional@group.calendar.google.com"});
}};
function req(p,user="a",method="GET",requestOrigin=origin,host=origin){
  const headers=new Headers({Origin:requestOrigin});
  if(user){headers.set("oai-authenticated-user-id","supabase:"+user);headers.set("oai-authenticated-user-email",user+"@example.invalid");}
  return new Request(host+p,{method,headers});
}
const call=(p,user,method,requestOrigin)=>calendarRoute(req(p,user,method,requestOrigin),db,pilot);
assert.ok(isCalendarRoute(path));assert.ok(isCalendarRoute(callback));assert.ok(!isCalendarRoute(path+"/unrelated"));
const forged=req(path);
assert.equal((await calendarRoute(new Request(forged,{headers:stripIdentity(forged)}),db,pilot)).status,401);
assert.equal((await call(path,null)).status,401);
assert.equal((await call(path,"b")).status,404);
for(const user of ["admin","caregiver","viewer"]){
  assert.equal((await call(path,user)).status,403);
  assert.equal((await call(path+"/connect",user,"POST")).status,403);
}
assert.equal((await call(path+"/connect","a","POST","https://elsewhere.invalid")).status,403);
assert.equal((await calendarRoute(req(path),db)).status,200);
assert.deepEqual(await (await calendarRoute(req(path),db)).json(),{available:false,status:"unavailable",syncEnabled:false});
assert.equal((await calendarRoute(req(path+"/connect","a","POST"),db)).status,503);
assert.equal((await calendarRoute(req(callback),db)).status,503);
assert.equal((await calendarRoute(req(path,"a","GET",origin,"https://fch.example.com"),db,pilot)).status,200);
assert.equal(providerCalls,0);
migrate(db,new URL("../drizzle/",import.meta.url),4);
const start=await call(path+"/connect","a","POST");
assert.equal(start.status,200);
assert.equal(start.headers.get("Cache-Control"),"private, no-store");
const grant=(await start.json()).callback;
assert.ok(grant.startsWith(callback+"?"));
assert.equal((await call(path+"/connect","a","POST")).status,409);
assert.equal((await call(grant,"b")).status,400);
assert.equal((await call(grant,null)).status,401);
assert.equal((await call(grant+"&state=bad","a")).status,400);
assert.equal(providerCalls,0);
const response=await call(grant,"a");
assert.equal(response.status,303);
assert.equal(response.headers.get("Location"),"/");
assert.equal(response.headers.get("Referrer-Policy"),"no-referrer");
assert.equal(providerCalls,2);
assert.equal((await call(grant,"a")).status,400);
assert.equal(providerCalls,2);
const connected=await (await call(path,"a")).json();
assert.equal(connected.available,true);assert.equal(connected.status,"connected");assert.equal(connected.syncEnabled,false);assert.equal(connected.ready,true);assert.equal(connected.mode,"mock");
assert.equal(db.raw.prepare("SELECT enabled FROM calendar_connections WHERE household_id='a'").get().enabled,0);
assert.equal((await call(path+"/disconnect","b","POST")).status,404);
assert.equal((await call(path+"/disconnect","a","POST")).status,200);
assert.equal(db.raw.prepare("SELECT credential FROM calendar_connections WHERE household_id='a'").get().credential,null);
assert.equal(providerCalls,2,"disconnect is local only");
const next=(await (await call(path+"/connect","a","POST")).json()).callback;
now+=600000;
assert.equal((await call(next,"a")).status,400);
assert.equal(providerCalls,2);
const again=(await (await call(path+"/connect","a","POST")).json()).callback;
failExchange=true;
const failed=await call(again,"a");
assert.equal(failed.status,400);
assert.ok(!(await failed.text()).includes("fictional-sensitive-provider-error"));
assert.equal((await call(again,"a")).status,400);
assert.equal(providerCalls,3);
assert.equal((await call(path+"/disconnect","a","POST")).status,200);
console.log("Calendar routes: mock consent, owner isolation, CSRF, replay, redaction, disabled default and local disconnect passed.");
