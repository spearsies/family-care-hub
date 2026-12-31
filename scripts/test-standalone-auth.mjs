import assert from "node:assert/strict";
import { standaloneAuth, stripIdentity } from "../worker/standalone-auth.ts";
const owner = "owner@example.test";
const invite = "invited@example.test";
const env = {
  SUPABASE_URL:"https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",
  FCH_OWNER_EMAIL:owner,
  DB:{prepare(){return {bind(email,id){return {first:async()=>email===invite && (!id || id==="supabase:invited-id") ? {ok:1}:null}}}}}
};
const base = "https://hub.test";
const userHeader = {"oai-authenticated-user-id":"spoof","oai-authenticated-user-email":"attacker@example.test"};
const req = (path,init={}) => new Request(base+path, {...init, headers:{...userHeader,...init.headers}});
let forwarded=0;
const next = async r => {forwarded++;return Response.json({id:r.headers.get("oai-authenticated-user-id"),email:r.headers.get("oai-authenticated-user-email")})};
assert.equal(stripIdentity(req("/")).get("oai-authenticated-user-id"),null);
assert.equal((await standaloneAuth(req("/api/households"),{},next)).status,503);
assert.equal((await standaloneAuth(req("/api/households"),env,next)).status,401);
assert.equal((await standaloneAuth(req("/api/integrations/google-calendar/callback?code=fictional"),env,next)).status,401);
assert.equal(forwarded,0,"anonymous and forged identities never reach household API");
assert.equal((await standaloneAuth(req("/auth/start",{method:"POST",headers:{origin:"https://evil.test"},body:"method=google"}),env,next)).status,403);
const login=await standaloneAuth(req("/auth/sign-in"),env,next);
assert.equal(login.status,200);
const loginHtml=await login.text();
assert.match(loginHtml,/Continue with Google/);
assert.match(loginHtml,/Verify code and sign in/);
const otpForm = new URLSearchParams({email:owner,token:"123456"});
assert.equal((await standaloneAuth(req("/auth/verify",{method:"POST",headers:{origin:"https://evil.test"},body:otpForm}),env,next)).status,403);
const malformed = await standaloneAuth(req("/auth/verify",{method:"POST",headers:{origin:base},body:new URLSearchParams({email:owner,token:"invalid"})}),env,next);
assert.equal(malformed.headers.get("location"),"/auth/sign-in?status=code");
const publicResult = await standaloneAuth(req("/privacy"),env,next);
assert.deepEqual(await publicResult.json(),{id:null,email:null},"public routes never receive caller identity headers");
const origFetch=globalThis.fetch;
const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url"),Buffer.from(JSON.stringify({sub:"id",exp:Math.floor(Date.now()/1000)+3600})).toString("base64url"),"fake"].join(".");
const session = {access_token:token,refresh_token:"test-refresh",expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:"bearer",user:{id:"untrusted-cookie-id",email:"untrusted-cookie@example.test"}};
const cookie = "__Host-fch-auth=base64-"+Buffer.from(JSON.stringify(session)).toString("base64url");
let remoteUser={id:"owner-id",email:owner,email_confirmed_at:"2026-12-28T00:00:00Z",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{},created_at:"2026-12-28T00:00:00Z"};
let verified=0;
globalThis.fetch=async (input,init)=>{
  const u=typeof input==="string"?input:input.url||String(input);
  if (u.includes("/auth/v1/verify")) {
    const data=JSON.parse(init.body);
    assert.deepEqual({email:data.email,token:data.token,type:data.type},{email:owner,token:"123456",type:"email"});
    return Response.json({...session,user:remoteUser});
  }
  if (u.includes("/auth/v1/user")) {
    verified++;
    const a=new Headers(init?.headers).get("authorization");
    assert.equal(a,"Bearer "+token);
    return Response.json(remoteUser);
  }
  throw new Error("Unexpected remote call: "+u);
};
try {
  const otpResponse=await standaloneAuth(req("/auth/verify",{method:"POST",headers:{origin:base},body:otpForm}),env,next);
  assert.equal(otpResponse.status,303);
  assert.equal(otpResponse.headers.get("location"),"/");
  assert.match(otpResponse.headers.get("set-cookie")||"",/HttpOnly/i);
  const ownerResponse=await standaloneAuth(req("/api/households",{headers:{cookie}}),env,next);
  assert.equal(ownerResponse.status,200);
  assert.deepEqual(await ownerResponse.json(),{id:"supabase:owner-id",email:owner});
  assert.equal(verified,2,"server verified token with supplied Supabase project");
  const callbackResponse=await standaloneAuth(req("/api/integrations/google-calendar/callback?code=fictional",{headers:{cookie}}),env,next);
  assert.deepEqual(await callbackResponse.json(),{id:"supabase:owner-id",email:owner});
  remoteUser={...remoteUser,id:"uninvited-id",email:"stranger@example.test"};
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie}}),env,next)).status,401);
  remoteUser={...remoteUser,id:"invited-id",email:invite};
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie}}),env,next)).status,200);
  assert.equal((await standaloneAuth(req("/api/households",{method:"POST",headers:{cookie,origin:base},body:"{}"}),env,next)).status,403);
  assert.equal((await standaloneAuth(req("/api/households/a",{method:"DELETE",headers:{cookie,origin:"https://evil.test"}}),env,next)).status,403);
  remoteUser={...remoteUser,email_confirmed_at:null};
  assert.equal((await standaloneAuth(req("/api/households",{headers:{cookie}}),env,next)).status,401);
} finally {globalThis.fetch=origFetch}
console.log("Standalone auth boundary, spoofed headers, remote identity, invitation, owner and CSRF checks passed.");
