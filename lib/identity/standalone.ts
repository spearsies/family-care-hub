// Standalone web/mobile product identity. Supabase Auth handles social accounts,
// code exchange, email OTP, and verification. Care access remains local to D1.
// No care records or roles are sent to the identity provider.
import { normalizeEmail, validEmail, type Identity } from "../care/auth";
import { respond, readBody } from "../care/http";

export type AuthEnv = {
  FAMILY_CARE_AUTH_MODE?: string;
  FAMILY_CARE_AUTH_URL?: string;
  FAMILY_CARE_AUTH_PUBLIC_KEY?: string;
  FAMILY_CARE_AUTH_ORIGIN?: string;
  FAMILY_CARE_AUTH_PROVIDERS?: string;
  DB?: D1Database;
};
const PROVIDERS = ["google", "azure", "apple", "email"] as const;
type Provider = typeof PROVIDERS[number];
type Config = { endpoint: string; key: string; origin: string; providers: Provider[] };
type VerifiedUser = { subject: string; email: string };
export function authMode(env: AuthEnv, nativeSite: boolean) {
  if (env.FAMILY_CARE_AUTH_MODE === "standalone") return "standalone";
  if (nativeSite && (!env.FAMILY_CARE_AUTH_MODE || env.FAMILY_CARE_AUTH_MODE === "sites")) return "sites";
  return "disabled";
}
export function configFrom(env: AuthEnv): Config | null {
  try {
    const url = new URL(env.FAMILY_CARE_AUTH_URL || "");
    const origin = new URL(env.FAMILY_CARE_AUTH_ORIGIN || "");
    const key = env.FAMILY_CARE_AUTH_PUBLIC_KEY || "";
    if (url.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
      url.origin !== url.href.replace(/\/$/, "") || origin.protocol !== "https:" ||
      origin.origin !== origin.href.replace(/\/$/, "") ||
      !key.startsWith("sb_publishable_") || key.length > 300) return null;
    const ready = new Set((env.FAMILY_CARE_AUTH_PROVIDERS || "").split(",").map(s => s.trim()));
    const providers = PROVIDERS.filter(p => ready.has(p));
    if (!providers.length) return null;
    return { endpoint: url.origin + "/auth/v1", key, origin: origin.origin, providers };
  } catch { return null; }
}
const ACCESS = "__Host-fch_access";
const PKCE = "__Host-fch_pkce";
const COOKIE_OPTS = "; Path=/; Secure; HttpOnly; SameSite=Lax";
const cookie = (name: string, value: string, seconds: number) => name + "=" + value + "; Max-Age=" + seconds + COOKIE_OPTS;
const clear = (name: string) => cookie(name, "", 0);
function readCookie(request: Request, name: string) {
  const entries = (request.headers.get("cookie") || "").split(";").map(s => s.trim()).filter(s => s.startsWith(name + "="));
  return entries.length === 1 ? entries[0].slice(name.length + 1) : "";
}
function b64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
const redirect = (path: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: path, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
};
const validToken = (value: unknown): value is string => typeof value === "string" && value.length < 3700 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(value);
const validSubject = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
async function providerCall(c: Config, path: string, body?: Record<string, unknown>, token?: string, fetcher: typeof fetch = fetch) {
  const headers: Record<string, string> = { apikey: c.key, Accept: "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetcher(c.endpoint + path, { method: body ? "POST" : "GET", headers, body: body ? JSON.stringify(body) : undefined, redirect: "error", signal: AbortSignal.timeout(10000) });
  return res;
}
async function verifyUser(c: Config, token: string, fetcher: typeof fetch): Promise<VerifiedUser | null> {
  if (!validToken(token)) return null;
  const response = await providerCall(c, "/user", undefined, token, fetcher);
  if (!response.ok) return null;
  const user = await response.json() as Record<string, unknown>;
  const email = normalizeEmail(typeof user.email === "string" ? user.email : "");
  // Do not trust user-editable metadata, local JWT payloads, or posted email.
  if (!validSubject(user.id) || !validEmail(email) || typeof user.email_confirmed_at !== "string" ||
      !Number.isFinite(Date.parse(user.email_confirmed_at))) return null;
  return { subject: user.id.toLowerCase(), email };
}
export async function resolveCareIdentity(db: D1Database, user: VerifiedUser): Promise<Identity | null> {
  const members = await db.prepare("SELECT DISTINCT user_id FROM household_members WHERE email=?").bind(user.email).all<{user_id: string | null}>();
  if (!members.results.length) return null; // private invite-only pilot
  const ids = [...new Set(members.results.flatMap(m => m.user_id ? [m.user_id] : []))];
  if (ids.length > 1) return null;
  const existing = await db.prepare("SELECT email,care_user_id FROM standalone_identities WHERE subject=?").bind(user.subject).first<{email: string; care_user_id: string}>();
  if (existing) {
    if (existing.email !== user.email || (ids.length && ids[0] !== existing.care_user_id)) return null;
    return { userId: existing.care_user_id, email: user.email };
  }
  const id = ids[0] || "fch:" + user.subject;
  // Do not attach an existing identity to a different mailbox.
  const mismatch = await db.prepare("SELECT 1 AS n FROM household_members WHERE user_id=? AND email<>? LIMIT 1").bind(id, user.email).first();
  if (mismatch) return null;
  await db.prepare("INSERT OR IGNORE INTO standalone_identities (subject,email,care_user_id,created_at) VALUES (?,?,?,?)").bind(user.subject, user.email, id, new Date().toISOString()).run();
  const pinned = await db.prepare("SELECT email,care_user_id FROM standalone_identities WHERE subject=?").bind(user.subject).first<{email: string; care_user_id: string}>();
  return pinned?.email === user.email && pinned.care_user_id === id ? {userId:id,email:user.email} : null;
}
// Fixed-window counters supplement the identity provider's own rate limits.
// No raw email or IP is retained, and expired counters are removed.
async function rateLimit(db: D1Database, key: string, max: number, seconds: number) {
  const now = Math.floor(Date.now()/1000);
  const window = Math.floor(now/seconds);
  const hashed = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))));
  const bucket = hashed + ":" + window;
  const result = await db.prepare("INSERT INTO standalone_auth_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<?").bind(bucket,(window+1)*seconds,max).run();
  await db.prepare("DELETE FROM standalone_auth_limits WHERE expires_at<=?").bind(now).run();
  return (result.meta.changes || 0) > 0;
}
async function finishLogin(db: D1Database, c: Config, session: Record<string, unknown>, fetcher: typeof fetch) {
  const token = session.access_token;
  if (!validToken(token)) return null;
  const user = await verifyUser(c, token, fetcher);
  if (!user || !await resolveCareIdentity(db, user)) return null;
  const expires = typeof session.expires_in === "number" && Number.isFinite(session.expires_in) ? Math.floor(session.expires_in) : 0;
  if (expires <= 0) return null;
  // No refresh token or provider token is stored. Require reauthentication at expiry.
  return cookie(ACCESS, token, Math.min(expires, 3600));
}
// Only the worker can inject the internal identity after validating the managed
// provider token. Strip ALL incoming platform identity headers in standalone mode.
export async function standaloneRequest(request: Request, env: AuthEnv, nativeSite: boolean, fetcher: typeof fetch = fetch): Promise<Request | Response> {
  const mode = authMode(env, nativeSite);
  const url = new URL(request.url);
  const path = url.pathname;
  const c = mode === "standalone" ? configFrom(env) : null;
  if (path === "/api/auth/config") return respond({ mode, ready: !!c && !!env.DB, providers: c && env.DB ? c.providers : [] });
  if (mode === "sites") return path.startsWith("/api/auth/") ? respond({error:"Unavailable in pilot mode."},404) : request;
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.startsWith("oai-authenticated-user-")) headers.delete(name);
  if (mode === "disabled" || !c || !env.DB) {
    return path.startsWith("/api/") ? respond({error:"Independent sign-in is not configured."}, 401) : new Request(request,{headers});
  }
  const db = env.DB;
  if (url.origin !== c.origin) return respond({error:"This address is not configured for sign-in."},403);
  if (path.startsWith("/api/") && !["GET","HEAD"].includes(request.method) && request.headers.get("origin") !== c.origin)
    return respond({error:"Invalid request origin."},403);
  try {
    if (path === "/api/auth/social" && request.method === "POST") {
      const body = await readBody(request);
      const provider = body?.provider;
      if (provider !== "google" && provider !== "azure" && provider !== "apple") return respond({error:"Unknown sign-in provider."},400);
      if (!c.providers.includes(provider)) return respond({error:"This sign-in method isn't available yet."},503);
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      const target = new URL(c.endpoint + "/authorize");
      target.searchParams.set("provider", provider);
      target.searchParams.set("redirect_to", c.origin + "/api/auth/callback");
      target.searchParams.set("code_challenge", challenge);
      target.searchParams.set("code_challenge_method", "s256");
      if (provider === "azure") target.searchParams.set("scopes", "email");
      return respond({url:target.href}, 200, {"Set-Cookie":cookie(PKCE,verifier,600)});
    }
    if (path === "/api/auth/callback" && request.method === "GET") {
      const verifier = readCookie(request, PKCE);
      const code = url.searchParams.get("code");
      const cookies = [clear(PKCE)];
      const failedCookies = [clear(PKCE),clear(ACCESS)];
      // An unsolicited or malformed callback must not sign an existing user out:
      // clear only the login attempt's PKCE cookie.
      if (!/^[\w-]{43}$/.test(verifier) || !code || code.length > 512 || url.searchParams.has("error")) return redirect("/?auth=failed",cookies);
      // Limit per client before the provider exchange, so one caller can't use up
      // everyone's sign-in attempts.
      const client = request.headers.get("cf-connecting-ip") || "unknown";
      if (!await rateLimit(db,"callback:"+client,20,300)) return redirect("/?auth=failed",cookies);
      const result = await providerCall(c,"/token?grant_type=pkce",{auth_code:code,code_verifier:verifier},undefined,fetcher);
      if (!result.ok) return redirect("/?auth=failed",failedCookies);
      const loggedIn = await finishLogin(db,c,await result.json() as Record<string, unknown>,fetcher);
      if (!loggedIn) return redirect("/?auth=invite",failedCookies);
      return redirect("/",[...cookies,loggedIn]);
    }
    if (path === "/api/auth/email/start" && request.method === "POST") {
      if (!c.providers.includes("email")) return respond({error:"Email sign-in is not available yet."},503);
      const body = await readBody(request);
      const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
      if (!validEmail(email)) return respond({error:"Enter a valid email address."},400);
      // Only invited addresses get a code. Return the same response for unknown
      // addresses and provider throttling; do not expose the household roster.
      const member = await db.prepare("SELECT 1 AS n FROM household_members WHERE email=? LIMIT 1").bind(email).first();
      if (member && await rateLimit(db,"otp:"+email,3,900) && await rateLimit(db,"otp:global",20,300)) await providerCall(c,"/otp",{email,create_user:true},undefined,fetcher);
      return respond({ok:true});
    }
    if (path === "/api/auth/email/verify" && request.method === "POST") {
      if (!c.providers.includes("email")) return respond({error:"Email sign-in is not available yet."},503);
      const body = await readBody(request);
      const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
      const token = typeof body?.code === "string" ? body.code.trim() : "";
      if (!validEmail(email) || !/^\d{6,10}$/.test(token)) return respond({error:"Enter your email and the code from your email."},400);
      const member = await db.prepare("SELECT 1 AS n FROM household_members WHERE email=? LIMIT 1").bind(email).first();
      if (!member || !await rateLimit(db,"verify:"+email,8,900) || !await rateLimit(db,"verify:global",100,300))
        return respond({error:"That code didn't work. Request a new code or check your email."},401);
      const result = await providerCall(c,"/verify",{email,token,type:"email"},undefined,fetcher);
      if (!result.ok) return respond({error:"That code didn't work. Request a new code or check your email."},401);
      const loggedIn = await finishLogin(db,c,await result.json() as Record<string, unknown>,fetcher);
      return loggedIn ? respond({ok:true},200,{"Set-Cookie":loggedIn}) : respond({error:"Ask your family hub owner to invite this exact email address."},403);
    }
    if (path === "/api/auth/logout" && request.method === "POST") {
      const token = readCookie(request,ACCESS);
      if (validToken(token)) {
        // Provider revokes refresh sessions; this pilot never stores refresh tokens.
        try { await providerCall(c,"/logout?scope=local",{},token,fetcher); } catch { /* still clear browser cookie */ }
      }
      const responseHeaders = new Headers({"Cache-Control":"no-store","Content-Type":"application/json"});
      responseHeaders.append("Set-Cookie",clear(ACCESS)); responseHeaders.append("Set-Cookie",clear(PKCE));
      return new Response(JSON.stringify({ok:true}),{headers:responseHeaders});
    }
    if (path.startsWith("/api/auth/")) return respond({error:"Not found."},404);
    if (!path.startsWith("/api/households") && path !== "/api/mobile/dashboard" && !path.startsWith("/api/mobile/dashboard/")) return new Request(request,{headers});
    const authorization = request.headers.get("authorization");
    const parts = authorization?.split(" ") ?? [];
    const token = authorization === null ? readCookie(request,ACCESS) : parts.length === 2 && parts[0].toLowerCase() === "bearer" ? parts[1] : "";
    const user = token ? await verifyUser(c,token,fetcher) : null;
    const id = user ? await resolveCareIdentity(db,user) : null;
    if (!id) return respond({error:"Sign in with your invited account to continue."},401);
    headers.set("oai-authenticated-user-id",id.userId);
    headers.set("oai-authenticated-user-email",id.email);
    return new Request(request,{headers});
  } catch {
    // No email, authentication token, code, provider response, or care data in logs.
    if (path === "/api/auth/callback") return redirect("/?auth=failed",[clear(PKCE),clear(ACCESS)]);
    return respond({error:"Sign-in is temporarily unavailable. Please try again."},503);
  }
}
