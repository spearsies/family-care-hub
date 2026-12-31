import assert from "node:assert/strict";
import { projectShifts, planSync } from "../lib/care/calendar/projection.ts";
import { GOOGLE_CALENDAR_SCOPE, prepareGrant, validateGrant, sealRefreshToken, openRefreshToken } from "../lib/care/calendar/google-auth.ts";
import { exchangeGrant, googleCalendarClient, CalendarProviderError } from "../lib/care/calendar/google-client.ts";

const scope = {householdId:"fictional-household",connectionId:"fictional-connection"};
const from = "2027-01-04";
const shift = {id:"fictional-shift",title:"FICTIONAL CAREGIVER",notes:"SECRET FICTIONAL NOTES",owner:"PRIVATE PERSON",date:from,start:"08:00",end:"12:00",status:"Confirmed",cadence:"Weekly",repeatUntil:"2027-01-18"};
const overnight = {...shift,id:"overnight",date:"2027-01-03",start:"22:00",end:"02:00",cadence:"One time"};
const cancelled = {...shift,id:"cancelled",status:"Cancelled"};
const rows = [shift,overnight,cancelled];
const result = await projectShifts(scope,rows,from,21);
assert.equal(result.length,4);
assert.equal(result[0].event.start.dateTime,"2027-01-04T05:00:00.000Z");
assert.equal(result[0].event.end.dateTime,"2027-01-04T09:00:00.000Z");
assert.equal(result[1].event.start.dateTime,"2027-01-04T15:00:00.000Z");
for(const x of result) {
  assert.match(x.event.id,/^fch[0-9a-f]{64}$/);
  assert.equal(x.event.visibility,"private");
  assert.equal(x.event.summary,"Care coverage");
  assert.ok(!JSON.stringify(x).includes("FICTIONAL"));
  assert.ok(!JSON.stringify(x).includes("PRIVATE"));
  assert.ok(!JSON.stringify(x.event).includes(scope.householdId));
}
assert.deepEqual(await projectShifts(scope,rows,from,21),result);
assert.notEqual((await projectShifts({...scope,householdId:"other"},[shift],from,21))[0].event.id,result[1].event.id);
assert.notEqual((await projectShifts({...scope,connectionId:"other"},[shift],from,21))[0].event.id,result[1].event.id);
await assert.rejects(projectShifts(scope,[shift,shift],from,21),/duplicate/);
await assert.rejects(projectShifts(scope,[{...shift,start:"bad"}],from,21),/Invalid scheduled/);
await assert.rejects(projectShifts(scope,[shift],from,61),/Invalid projection/);
const mapped = result.map(x=>({...scope,occurrenceDate:x.occurrenceDate,eventId:x.event.id,fingerprint:x.fingerprint,etag:'"old"'}));
assert.equal(planSync(scope,result,[],from,21).length,4);
assert.deepEqual(planSync(scope,result,mapped,from,21),[]);
const changed = await projectShifts(scope,[{...shift,end:"13:00"},overnight],from,21);
assert.deepEqual(planSync(scope,changed,mapped,from,21).map(x=>x.kind),["update","update","update"]);
const removed = await projectShifts(scope,[cancelled],from,21);
assert.equal(planSync(scope,removed,mapped,from,21).filter(x=>x.kind==="delete").length,3); // prior day never swept
assert.equal(planSync(scope,[],mapped,"2027-02-01",21).length,0);
assert.throws(()=>planSync(scope,result,[{...mapped[0],householdId:"other"}],from,21),/Invalid calendar mapping/);
assert.throws(()=>planSync(scope,result,[mapped[0],mapped[0]],from,21),/Invalid calendar mapping/);
assert.throws(()=>planSync(scope,[{...result[0],householdId:"other"}],[],from,21),/Invalid desired occurrence/);
assert.equal((await projectShifts(scope,[{...shift,status:"Needs confirmation"}],from,1))[0].event.status,"tentative");

const config={clientId:"fake-client",redirectUri:"https://staging.example.invalid/api/integrations/google-calendar/callback"};
const now=Date.parse("2027-01-04T00:00:00Z");
const {url,pending}=await prepareGrant(config,scope,"fictional-owner",now,true);
const auth=new URL(url);
assert.equal(auth.origin,"https://accounts.google.com");
assert.equal(auth.searchParams.get("scope"),GOOGLE_CALENDAR_SCOPE);
assert.equal(auth.searchParams.get("access_type"),"offline");
assert.equal(auth.searchParams.get("code_challenge_method"),"S256");
assert.equal(auth.searchParams.get("redirect_uri"),config.redirectUri);
assert.equal(auth.searchParams.get("state"),pending.state);
assert.ok(!url.includes(pending.verifier));
assert.notEqual((await prepareGrant(config,scope,"fictional-owner",now)).pending.state,pending.state);
const expected={...scope,userId:"fictional-owner",redirectUri:config.redirectUri,isOwner:true};
validateGrant(pending,expected,pending.state,now);
for(const invalid of [{...expected,isOwner:false},{...expected,userId:"other"},{...expected,householdId:"other"},{...expected,connectionId:"other"},{...expected,redirectUri:"https://evil.invalid"}]) {
  assert.throws(()=>validateGrant(pending,invalid,pending.state,now),/Invalid or expired/);
}
assert.throws(()=>validateGrant(pending,expected,"wrong",now),/Invalid or expired/);
assert.throws(()=>validateGrant(pending,expected,pending.state,now+600000),/Invalid or expired/);
await assert.rejects(prepareGrant({...config,redirectUri:"https://staging.example.invalid/wrong"},scope,"fictional-owner",now),/Invalid calendar callback/);
const key = crypto.getRandomValues(new Uint8Array(32));
const secret="fake-refresh-token-do-not-log";
const sealed=await sealRefreshToken(key,"v1",scope,secret);
assert.ok(!JSON.stringify(sealed).includes(secret));
assert.notEqual(sealed.iv,(await sealRefreshToken(key,"v1",scope,secret)).iv);
assert.equal(await openRefreshToken(key,"v1",scope,sealed),secret);
for(const [badKey,version,badScope,record] of [
  [key,"v2",scope,sealed],[key,"v1",{...scope,householdId:"other"},sealed],
  [key,"v1",{...scope,connectionId:"other"},sealed],[crypto.getRandomValues(new Uint8Array(32)),"v1",scope,sealed],
  [key,"v1",scope,{...sealed,ciphertext:(sealed.ciphertext[0]==="A"?"B":"A")+sealed.ciphertext.slice(1)}]
]) await assert.rejects(openRefreshToken(badKey,version,badScope,record),/decryption failed/);

const calls=[];
const fakeToken={access_token:"fake-access",refresh_token:"fake-refresh",token_type:"Bearer",scope:GOOGLE_CALENDAR_SCOPE,expires_in:3600};
const exchange={clientId:"fake-client",clientSecret:"fake-client-secret",code:"fake-code",verifier:pending.verifier,redirectUri:config.redirectUri};
const mockExchange=async (url,init)=>{calls.push({url,init});return Response.json(fakeToken);};
const grant=await exchangeGrant(mockExchange,exchange);
assert.equal(grant.refreshToken,"fake-refresh");
assert.equal(calls[0].url,"https://oauth2.googleapis.com/token");
assert.equal(calls[0].init.body.get("code_verifier"),pending.verifier);
assert.equal(calls[0].init.redirect,"error");
for (const payload of [{...fakeToken,scope:"https://www.googleapis.com/auth/calendar"},{...fakeToken,refresh_token:""},{...fakeToken,expires_in:0}]) {
  await assert.rejects(exchangeGrant(async()=>Response.json(payload),exchange),e=>e instanceof CalendarProviderError && e.kind==="rejected");
}
const event=result[1].event;
const calId="fictional-calendar@group.calendar.google.com";
const mock=async (url,init)=>{calls.push({url,init});if(url.endsWith("/calendars"))return Response.json({id:calId});if(init.method==="DELETE")return new Response(null,{status:204});return Response.json({id:event.id,etag:'"mock-etag"'});};
const client=googleCalendarClient(mock,"fake-access");
assert.equal(await client.createCalendar(),calId);
const inserted=await client.insert(calId,{...event,description:"PRIVATE EXTRA",attendees:[{email:"fake@example.invalid"}]});
assert.equal(inserted.id,event.id);
const write=calls.at(-1);
assert.ok(write.url.includes(encodeURIComponent(calId)));
assert.equal(write.init.method,"POST");
assert.ok(!write.init.body.includes("PRIVATE EXTRA"));
assert.ok(!write.init.body.includes("attendees"));
assert.equal(JSON.parse(write.init.body).extendedProperties.private.fchEvent,event.id);
await client.update(calId,event,'"old"');
assert.equal(calls.at(-1).init.headers["If-Match"],'"old"');
await client.remove(calId,event.id,'"old"');
assert.equal(calls.at(-1).init.method,"DELETE");
await assert.rejects(client.insert("primary",event),/Dedicated calendar required/);
await assert.rejects(client.insert(calId,{...event,summary:"PRIVATE"}),/Invalid redacted/);
await assert.rejects(client.remove(calId,"unmanaged",'"old"'),/Invalid managed event/);
for(const [status,kind] of [[401,"reconnect"],[409,"conflict"],[412,"conflict"],[429,"retry"],[503,"retry"],[403,"rejected"]]) {
  const failing=googleCalendarClient(async()=>new Response("PRIVATE provider error",{status}),"fake-access");
  await assert.rejects(failing.insert(calId,event),e=>e instanceof CalendarProviderError && e.kind===kind && !e.message.includes("PRIVATE"));
}
console.log("Google Calendar pilot: privacy, recurrence, stable IDs, reconciliation, PKCE/state binding, token encryption, mocked REST and provider failures passed.");

const {refreshCalendarToken,revokeCalendarToken}=await import("../lib/care/calendar/google-client.ts");
const refreshInput={clientId:"fake-client",clientSecret:"fake-secret",refreshToken:"fake-old"};
const refreshResult=await refreshCalendarToken(async(url,init)=>{
  assert.equal(url,"https://oauth2.googleapis.com/token");
  assert.equal(init.redirect,"error");
  assert.equal(init.body.get("grant_type"),"refresh_token");
  return Response.json({access_token:"fake-new-access",token_type:"Bearer",expires_in:3600});
},refreshInput);
assert.equal(refreshResult.refreshToken,"fake-old");
assert.equal((await refreshCalendarToken(async()=>Response.json({...fakeToken,refresh_token:"fake-rotated"}),refreshInput)).refreshToken,"fake-rotated");
await assert.rejects(refreshCalendarToken(async()=>Response.json({error:"invalid_grant",error_description:"private raw value"},{status:400}),refreshInput),
  e=>e.kind==="reconnect"&&!e.message.includes("private"));
await assert.rejects(refreshCalendarToken(async()=>Response.json({...fakeToken,scope:"https://www.googleapis.com/auth/calendar"}),refreshInput),e=>e.kind==="rejected");
await revokeCalendarToken(async(url,init)=>{
  assert.equal(url,"https://oauth2.googleapis.com/revoke");
  assert.equal(init.body.get("token"),"fake-old");
  assert.equal(init.redirect,"error");
  return new Response(null,{status:200});
},"fake-old");
console.log("Mock refresh, rotation, rejected grants and revoke passed.");
