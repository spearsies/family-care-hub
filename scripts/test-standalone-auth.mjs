import assert from "node:assert/strict";
import { createD1, migrate } from "./d1-shim.mjs";
import { standaloneRequest, resolveCareIdentity, authMode, configFrom } from "../lib/identity/standalone.ts";
import { listHouseholds } from "../lib/care/households.ts";
import { listEntries } from "../lib/care/entries.ts";

const db = createD1();
migrate(db, new URL("../drizzle/",import.meta.url));
db.raw.prepare("INSERT INTO households VALUES ('pilot','Demo family','2026-12-28','legacy-owner'),('other','Other demo','2026-12-28','other-owner')").run();
db.raw.prepare("INSERT INTO household_members VALUES ('pilot','owner@example.test','legacy-owner','owner','2026-12-28'),('pilot','care@example.test',NULL,'caregiver','2026-12-28'),('other','other@example.test','other-owner','owner','2026-12-28')").run();
const env = { DB: db,FAMILY_CARE_AUTH_MODE:"standalone",FAMILY_CARE_AUTH_URL:"https://demo.supabase.co",FAMILY_CARE_AUTH_PUBLIC_KEY:"sb_publishable_fake",FAMILY_CARE_AUTH_ORIGIN:"https://care.example.test",FAMILY_CARE_AUTH_PROVIDERS:"google,azure,apple,email" };
const origin=env.FAMILY_CARE_AUTH_ORIGIN;
const subject="aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const secondSubject="11111111-2222-3333-4444-555555555555";
const owner={subject,email:"owner@example.test"};
const userToken="header.payload.signature";
let current={id:subject,email:owner.email,email_confirmed_at:"2026-12-28T00:00:00Z"};
let exchange=null, calls=[];
const fake=async(url,init)=>{
  const p=new URL(url);
  assert.equal(p.origin,"https://demo.supabase.co");
  assert.equal(init.headers.apikey,"sb_publishable_fake");
  calls.push(p.pathname);
  if(p.pathname.endsWith("/user")){assert.equal(init.headers.Authorization,"Bearer "+userToken);return Response.json(current);}
  if(p.pathname.endsWith("/token")){exchange=JSON.parse(init.body);return Response.json({access_token:userToken,expires_in:3600,refresh_token:"must-not-expose"});}
  if(p.pathname.endsWith("/verify")){return Response.json({access_token:userToken,expires_in:3600});}
  if(p.pathname.endsWith("/otp"))return Response.json({});
  if(p.pathname.endsWith("/logout"))return Response.json({});
  throw Error("unexpected provider call");
};
const request=(path,method="GET",body,headers={})=>new Request(origin+path,{method,headers:{"content-type":"application/json",...(method==="POST"?{origin}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
const adapter=(r,e=env,native=false)=>standaloneRequest(r,e,native,fake);
const json=async(r)=>({status:r.status,body:await r.json()});
assert.equal(authMode({},false),"disabled");
assert.equal(authMode({},true),"sites");
assert.equal(authMode({FAMILY_CARE_AUTH_MODE:"sites"},false),"disabled");
assert.equal(configFrom({...env,FAMILY_CARE_AUTH_URL:"https://demo.supabase.co.evil.test"}),null);
assert.equal(configFrom({...env,FAMILY_CARE_AUTH_PUBLIC_KEY:"sb_secret_do_not_use"}),null);
assert.equal((await json(await adapter(request("/api/auth/config")))).body.providers.length,4);
// Native Site integration remains functional; a generic deployment does not trust it.
const spoof={"oai-authenticated-user-id":"legacy-owner","oai-authenticated-user-email":owner.email};
assert.equal((await adapter(request("/api/households","GET",undefined,spoof))).status,401);
assert.equal((await adapter(request("/api/households","GET",undefined,spoof),{},false)).status,401);
assert.equal((await adapter(request("/api/households","GET",undefined,spoof),{},true)).headers.get("oai-authenticated-user-id"),"legacy-owner");
assert.equal((await adapter(request("/api/auth/social","POST",{provider:"google"},{origin:"https://evil.test"}))).status,403);
assert.equal((await adapter(request("/api/auth/social","POST",{provider:"bad"}))).status,400);
for (const provider of ["google","azure","apple"]) {
 const response=await adapter(request("/api/auth/social","POST",{provider}));
 assert.equal(response.status,200);
 const target=new URL((await response.json()).url);
 assert.equal(target.searchParams.get("provider"),provider);
 assert.equal(target.searchParams.get("redirect_to"),origin+"/api/auth/callback");
 assert.equal(target.searchParams.get("code_challenge_method"),"s256");
 assert.ok(target.searchParams.get("code_challenge").length===43);
 if(provider==="azure")assert.equal(target.searchParams.get("scopes"),"email");
 const pkce=response.headers.get("Set-Cookie").split(";")[0];
 assert.ok(response.headers.get("Set-Cookie").includes("HttpOnly"));
 const complete=await adapter(request("/api/auth/callback?code=fake","GET",undefined,{cookie:pkce}));
 assert.equal(complete.status,303);
 assert.equal(complete.headers.get("Location"),"/");
 assert.ok(complete.headers.get("Set-Cookie").includes("__Host-fch_access="+userToken));
 assert.ok(!complete.headers.get("Set-Cookie").includes("must-not-expose"));
 assert.ok(exchange.code_verifier.length===43);
}
assert.equal((await adapter(request("/api/auth/callback?code=fake"))).headers.get("Location"),"/?auth=failed");
// An unsolicited callback (for example a link from another site) must not sign the user out.
{
 const forged=await adapter(request("/api/auth/callback?error=denied","GET",undefined,{cookie:"__Host-fch_access="+userToken}));
 assert.equal(forged.headers.get("Location"),"/?auth=failed");
 assert.ok(!(forged.headers.get("Set-Cookie")||"").includes("__Host-fch_access"),"existing session cookie is not touched");
}
// One client's failed callbacks can't use up everyone's sign-in attempts.
{
 const junk="__Host-fch_pkce="+"a".repeat(43);
 for (let i=0;i<25;i++) await adapter(request("/api/auth/callback?code=bad"+i,"GET",undefined,{cookie:junk,"cf-connecting-ip":"203.0.113.9"}));
 assert.equal((await adapter(request("/api/auth/callback?code=bad","GET",undefined,{cookie:junk,"cf-connecting-ip":"203.0.113.9"}))).headers.get("Location"),"/?auth=failed");
 const start=await adapter(request("/api/auth/social","POST",{provider:"google"}));
 const fresh=start.headers.get("Set-Cookie").split(";")[0];
 assert.equal((await adapter(request("/api/auth/callback?code=fake","GET",undefined,{cookie:fresh,"cf-connecting-ip":"198.51.100.7"}))).headers.get("Location"),"/","another client still signs in");
}
const session={"cookie":"__Host-fch_access="+userToken};
const authReq=await adapter(request("/api/households","GET",undefined,{...session,...spoof}));
assert.ok(authReq instanceof Request);
assert.equal(authReq.headers.get("oai-authenticated-user-id"),"legacy-owner");
assert.deepEqual((await json(await listHouseholds(authReq,db))).body.households.map(h=>h.role),["owner"]);
assert.equal((await listEntries(authReq,db,"other")).status,404);
const mobilePath="/api/mobile/dashboard/pilot";
const mobileHeaders={authorization:["Bearer",userToken].join(" "),...spoof};
const mobileReq=await adapter(request(mobilePath,"GET",undefined,mobileHeaders));
assert.ok(mobileReq instanceof Request);
assert.equal(mobileReq.headers.get("oai-authenticated-user-id"),"legacy-owner");
assert.equal((await adapter(request(mobilePath,"GET",undefined,spoof))).status,401);
assert.equal((await adapter(request(mobilePath,"GET",undefined,{...session,authorization:"invalid"}))).status,401);
assert.equal((await adapter(request(mobilePath,"GET",undefined,{authorization:["Bearer","malformed"].join(" ")}))).status,401);
const rejectedProvider=async()=>new Response(null,{status:401});
assert.equal((await standaloneRequest(request(mobilePath,"GET",undefined,mobileHeaders),env,false,rejectedProvider)).status,401);
assert.equal((await adapter(request(mobilePath,"GET",undefined,session))).headers.get("oai-authenticated-user-id"),"legacy-owner");
// Provider-verified nonmember, unconfirmed email, provider-ID rebinding and
// changed mailbox do not grant access.
current={...current,email:"stranger@example.test"};
assert.equal((await adapter(request("/api/households","GET",undefined,session))).status,401);
assert.equal((await adapter(request(mobilePath,"GET",undefined,mobileHeaders))).status,401);
current={id:subject,email:owner.email,email_confirmed_at:null};
assert.equal((await adapter(request("/api/households","GET",undefined,session))).status,401);
assert.equal(await resolveCareIdentity(db,{subject:secondSubject,email:owner.email}),null);
current={id:secondSubject,email:"care@example.test",email_confirmed_at:"2026-12-28T00:00:00Z"};
const caregiver=await adapter(request("/api/households","GET",undefined,{...session,...spoof}));
assert.equal(caregiver.headers.get("oai-authenticated-user-id"),"fch:"+secondSubject);
assert.deepEqual((await json(await listHouseholds(caregiver,db))).body.households.map(h=>h.role),["caregiver"]);
db.raw.prepare("DELETE FROM household_members WHERE email='care@example.test'").run();
assert.equal((await adapter(request("/api/households","GET",undefined,session))).status,401);
assert.equal((await adapter(request(mobilePath,"GET",undefined,mobileHeaders))).status,401);
current={id:subject,email:owner.email,email_confirmed_at:"2026-12-28T00:00:00Z"};
calls=[];
assert.equal((await adapter(request("/api/auth/email/start","POST",{email:"stranger@example.test"}))).status,200);
assert.deepEqual(calls,[]);
assert.equal((await adapter(request("/api/auth/email/start","POST",{email:owner.email}))).status,200);
assert.deepEqual(calls,["/auth/v1/otp"]);
const verify=await adapter(request("/api/auth/email/verify","POST",{email:owner.email,code:"123456"}));
assert.equal(verify.status,200);
assert.ok(verify.headers.get("Set-Cookie").includes("Secure; HttpOnly; SameSite=Lax"));
const logout=await adapter(request("/api/auth/logout","POST",{},session));
assert.ok(logout.headers.get("Set-Cookie").includes("Max-Age=0"));
console.log("Standalone identity tests passed: provider redirects, PKCE, OTP, signed session validation, header spoofing, invite-only membership, existing owner, cross-household isolation and removal.");
