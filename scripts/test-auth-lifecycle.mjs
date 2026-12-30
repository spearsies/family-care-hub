// Real SDK + mocked provider; no live credentials, email, or household records.
import assert from "node:assert/strict";
import { standaloneAuth } from "../worker/standalone-auth.ts";
import { createD1, migrate } from "./d1-shim.mjs";
import { listHouseholds, createHousehold, exportHousehold } from "../lib/care/households.ts";
import { listEntries, createEntry } from "../lib/care/entries.ts";
import { removeMember } from "../lib/care/members.ts";

const base = "https://hub.test";
const db = createD1();
migrate(db, new URL("../drizzle/", import.meta.url));
const env = {DB: db, SUPABASE_URL: "https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", FCH_OWNER_EMAIL: "owner@example.test"};
const user = (id, email) => ({id, email, email_confirmed_at: "2026-12-28T00:00:00Z", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-28T00:00:00Z"});
let remoteUser = user("owner-id", env.FCH_OWNER_EMAIL);
const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"), Buffer.from(JSON.stringify({sub: "owner-id", exp: Math.floor(Date.now()/1000)+3600})).toString("base64url"), "mock-signature"].join(".");
const session = () => ({access_token: token, refresh_token: "mock-refresh", expires_in: 3600, token_type: "bearer", user: remoteUser});
const sessionCookie = () => "__Host-fch-auth=base64-" + Buffer.from(JSON.stringify({...session(), expires_at: Math.floor(Date.now()/1000)+3600})).toString("base64url");
const cookies = response => response.headers.getSetCookie().map(c => c.split(";",1)[0]).join("; ");
const cleared = response => {
  const writes = response.headers.getSetCookie().filter(c => c.startsWith("__Host-fch-auth="));
  assert.ok(writes.length, "failed completion must clear the session cookie");
  assert.equal(writes.length,1,"failed completion must not emit a usable session cookie first");
  assert.match(writes.at(-1), /Max-Age=0/i);
};
const req = (path, options={}) => new Request(base+path, options);
const post = (path, fields, cookie="") => req(path, {method:"POST", headers:{origin:base,cookie},body:new URLSearchParams(fields)});
const next = async request => Response.json({id:request.headers.get("oai-authenticated-user-id")});
let tokenCalls=0, userStatus=200, logoutStatus=204, exchangeStatus=200;
const originalFetch=globalThis.fetch;
globalThis.fetch=async(input, init)=>{
  const url=new URL(typeof input==="string" ? input : input.url || String(input));
  assert.equal(url.origin, env.SUPABASE_URL, "all auth calls stay in the configured project");
  if(url.pathname==="/auth/v1/token") {
    if(url.searchParams.get("grant_type")==="refresh_token") return Response.json({code:"refresh_token_not_found",msg:"Mock expired session"},{status:400});
    tokenCalls++;
    assert.equal(url.searchParams.get("grant_type"), "pkce");
    const body=JSON.parse(init.body);
    assert.equal(body.auth_code, "mock-code");
    assert.ok(body.code_verifier.length>=43);
    return exchangeStatus===200 ? Response.json(session()) : Response.json({code:"flow_state_expired",msg:"mock failure"},{status:exchangeStatus});
  }
  if(url.pathname==="/auth/v1/user") return userStatus===200 ? Response.json(remoteUser) : Response.json({code:"unexpected_failure",msg:"mock failure"},{status:userStatus});
  if(url.pathname==="/auth/v1/logout") {
    return new Response(null,{status:logoutStatus});
  }
  throw new Error("Unexpected provider operation");
};
try {
  const start=await standaloneAuth(post("/auth/start",{method:"google"}),env,next);
  assert.equal(start.status,303);
  const target=new URL(start.headers.get("location"));
  assert.equal(target.origin,env.SUPABASE_URL);
  assert.equal(target.searchParams.get("redirect_to"),base+"/auth/complete");
  assert.equal(target.searchParams.get("code_challenge_method"),"s256");
  assert.ok(target.searchParams.get("code_challenge"));
  for(const c of start.headers.getSetCookie()) {
    assert.match(c,/Secure/i); assert.match(c,/HttpOnly/i); assert.match(c,/SameSite=Lax/i);
  }
  const pkce=cookies(start);
  assert.ok(pkce.includes("code-verifier"));
  const completed=await standaloneAuth(req("/auth/complete?code=mock-code",{headers:{cookie:pkce}}),env,next);
  assert.equal(completed.headers.get("location"),"/");
  assert.equal(tokenCalls,1);
  const marker=completed.headers.getSetCookie().find(c=>c.startsWith("__Host-fch-session-state="));
  assert.ok(marker); assert.match(marker,/Secure/); assert.match(marker,/Path=\//);
  assert.doesNotMatch(marker,/HttpOnly|owner-id|owner@example|mock-refresh/);
  assert.ok(completed.headers.getSetCookie().filter(c=>c.startsWith("__Host-fch-auth")).every(c=>/HttpOnly/.test(c)));
  assert.match(completed.headers.get("set-cookie"),/__Host-fch-auth=/);

  const before=tokenCalls;
  const missing=await standaloneAuth(req("/auth/complete",{headers:{cookie:sessionCookie()}}),env,next);
  assert.equal(missing.headers.get("location"),"/auth/sign-in?status=retry"); cleared(missing);
  const denied=await standaloneAuth(req("/auth/complete?code=mock-code&error=access_denied&error_description=provider-detail-marker",{headers:{cookie:pkce}}),env,next);
  assert.equal(denied.headers.get("location"),"/auth/sign-in?status=retry");
  assert.equal(tokenCalls,before,"provider-denied callback must not exchange a code");
  assert.ok(!JSON.stringify([...denied.headers]).includes("provider-detail-marker"));
  const noVerifier=await standaloneAuth(req("/auth/complete?code=mock-code"),env,next);
  assert.equal(noVerifier.headers.get("location"),"/auth/sign-in?status=retry");
  assert.equal(tokenCalls,before,"missing PKCE must not reach token exchange");
  exchangeStatus=400;
  const expired=await standaloneAuth(req("/auth/complete?code=mock-code",{headers:{cookie:pkce}}),env,next);
  assert.equal(expired.headers.get("location"),"/auth/sign-in?status=retry"); cleared(expired);
  exchangeStatus=200;
  remoteUser={...remoteUser,email_confirmed_at:null};
  const unconfirmed=await standaloneAuth(req("/auth/complete?code=mock-code",{headers:{cookie:pkce}}),env,next);
  cleared(unconfirmed);
  remoteUser=user("owner-id",env.FCH_OWNER_EMAIL);

  userStatus=503;
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie:sessionCookie()}}),env,next)).status,503,"provider outage is not an invalid login");
  userStatus=401;
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie:sessionCookie()}}),env,next)).status,401);
  userStatus=200;
  logoutStatus=500;
  const signedOut=await standaloneAuth(post("/auth/sign-out",{},sessionCookie()),env,next);
  assert.equal(signedOut.headers.get("location"),"/auth/sign-in"); cleared(signedOut);
  const logoutMarker=signedOut.headers.getSetCookie().find(c=>c.startsWith("__Host-fch-session-state="));
  assert.ok(logoutMarker); assert.notEqual(logoutMarker,marker);

  // SDK failures must still remove chunked browser cookies and PKCE state.
  const chunked=sessionCookie().replace("__Host-fch-auth=","__Host-fch-auth.0=")+"; __Host-fch-auth-code-verifier=stale";
  const chunksOut=await standaloneAuth(post("/auth/sign-out",{},chunked),env,next);
  assert.ok(chunksOut.headers.getSetCookie().some(c=>c.startsWith("__Host-fch-auth.0=") && /Max-Age=0/i.test(c)));
  assert.ok(chunksOut.headers.getSetCookie().some(c=>c.startsWith("__Host-fch-auth-code-verifier=") && /Max-Age=0/i.test(c)));
  const vary=await standaloneAuth(req("/api/households",{headers:{cookie:sessionCookie()}}),env,async()=>new Response(null,{headers:{Vary:"Accept-Encoding"}}));
  assert.equal(vary.headers.get("vary"),"Accept-Encoding, Cookie");
  const expiredCookie="__Host-fch-auth=base64-"+Buffer.from(JSON.stringify({...session(),expires_at:1})).toString("base64url");
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie:expiredCookie}}),env,next)).status,401);
  for (const stored of [{...session(),expires_at:1,refresh_token:""}, {access_token:token}, null]) {
    const malformedCookie="__Host-fch-auth=base64-"+Buffer.from(JSON.stringify(stored)).toString("base64url");
    const rejected=await standaloneAuth(req("/api/households",{headers:{cookie:malformedCookie}}),env,next);
    assert.equal(rejected.status,401); cleared(rejected);
  }
  // Let SDK subscription microtasks settle; malformed storage must not cause
  // an unhandled rejection after the HTTP response has been returned.
  await new Promise(resolve=>setTimeout(resolve,0));
  const huge="method=google&padding="+"x".repeat(5000);
  const large=await standaloneAuth(req("/auth/start",{method:"POST",headers:{origin:base,"content-type":"application/x-www-form-urlencoded"},body:huge}),env,next);
  assert.equal(large.status,400,"actual body is bounded without Content-Length");
  const duplicate=await standaloneAuth(post("/auth/start",[["method","google"],["method","email"]]),env,next);
  assert.equal(duplicate.status,400);
  const badConfig=await standaloneAuth(req("/auth/sign-in"),{...env,SUPABASE_URL:"not-a-url"},next);
  assert.equal(badConfig.status,503);
  const login=await standaloneAuth(req("/auth/sign-in"),env,next);
  assert.ok(login.headers.get("content-security-policy").includes(env.SUPABASE_URL));
  assert.ok(!login.headers.get("content-security-policy").includes("nclxzueixgrddlemgmie"));

  // Exercise the Worker and actual household handlers together.
  const apiReq=(path,method="GET",body)=>req(path,{method,headers:{cookie:sessionCookie(),origin:base,"content-type":"application/json","oai-authenticated-user-id":"supabase:owner-id"},body:body===undefined?undefined:JSON.stringify(body)});
  const make=async name=>(await (await standaloneAuth(apiReq("/api/households","POST",{name}),env,r=>createHousehold(r,db))).json()).household.id;
  const A=await make("Household A"), B=await make("Household B");
  db.raw.prepare("INSERT INTO household_members (household_id,email,role,added_at) VALUES (?,?,'viewer',?)").run(A,"viewer@example.test",new Date().toISOString());
  remoteUser=user("viewer-id","viewer@example.test");
  const joined=await standaloneAuth(apiReq("/api/households"),env,r=>listHouseholds(r,db));
  assert.deepEqual((await joined.json()).households.map(h=>h.id),[A]);
  assert.equal(db.raw.prepare("SELECT user_id FROM household_members WHERE household_id=? AND email=?").get(A,remoteUser.email).user_id,"supabase:viewer-id");
  assert.equal((await standaloneAuth(apiReq(`/api/households/${A}/entries`),env,r=>listEntries(r,db,A))).status,200);
  assert.equal((await standaloneAuth(apiReq(`/api/households/${B}/entries`),env,r=>listEntries(r,db,B))).status,404);
  assert.equal((await standaloneAuth(apiReq(`/api/households/${A}/entries`,"POST",{section:"tasks",data:{title:"Denied write"}}),env,r=>createEntry(r,db,A))).status,403);
  assert.equal((await standaloneAuth(apiReq(`/api/households/${A}/export`),env,r=>exportHousehold(r,db,A))).status,403);
  remoteUser=user("different-id","viewer@example.test");
  assert.equal((await standaloneAuth(apiReq("/api/households"),env,r=>listHouseholds(r,db))).status,401,"bound membership cannot be reassigned");
  remoteUser=user("owner-id",env.FCH_OWNER_EMAIL);
  await standaloneAuth(apiReq(`/api/households/${A}/members?email=viewer%40example.test`,"DELETE"),env,r=>removeMember(r,db,A));
  remoteUser=user("viewer-id","viewer@example.test");
  assert.equal((await standaloneAuth(apiReq(`/api/households/${A}/entries`),env,r=>listEntries(r,db,A))).status,401,"revoked membership stops at the Worker");
} finally {globalThis.fetch=originalFetch;}
console.log("Auth lifecycle, failure cleanup, bounded forms and Worker-to-household isolation tests passed.");
