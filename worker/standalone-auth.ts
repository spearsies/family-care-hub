import { createServerClient, parseCookieHeader, serializeCookieHeader, combineChunks, stringFromBase64URL } from "@supabase/ssr";

type AuthEnv = { DB?: D1Database; SUPABASE_URL?: string; SUPABASE_PUBLISHABLE_KEY?: string; FCH_OWNER_EMAIL?: string };
const AUTH_COOKIE = "__Host-fch-auth";
const MAX_AUTH_BODY = 4096;
const normalize = (email: string) => email.trim().toLowerCase();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json = (error: string, status: number) => Response.json({error}, {status, headers:{"Cache-Control":"private, no-store"}});
const redirect = (path: string) => new Response(null, {status:303, headers:{Location:path, "Cache-Control":"private, no-store"}});
// Auth forms are small URL-encoded bodies. Enforce the limit while reading,
// including chunked requests with an absent or inaccurate Content-Length.
async function readAuthForm(request: Request): Promise<URLSearchParams | null> {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/x-www-form-urlencoded" ||
      Number(request.headers.get("content-length") || 0) > MAX_AUTH_BODY || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_AUTH_BODY) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const form = new URLSearchParams(new TextDecoder("utf-8", {fatal: true}).decode(bytes));
    for (const key of form.keys()) if (form.getAll(key).length !== 1) return null;
    return form;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

// This is only structural validation, never proof of identity. Reject malformed
// storage before the SDK starts its asynchronous session/refresh callbacks.
// Authentication still requires the configured provider's getUser response.
async function validSessionCookie(jar: Map<string, string>): Promise<boolean> {
  const raw = await combineChunks(AUTH_COOKIE, name => jar.get(name));
  if (!raw) return true;
  try {
    const value: unknown = JSON.parse(raw.startsWith("base64-") ? stringFromBase64URL(raw.slice(7)) : raw);
    if (!value || typeof value !== "object") return false;
    const session = value as Record<string, unknown>;
    return typeof session.access_token === "string" && session.access_token.length > 0 &&
      typeof session.refresh_token === "string" && session.refresh_token.length > 0 &&
      typeof session.expires_at === "number" && Number.isFinite(session.expires_at) && session.expires_at > 0;
  } catch { return false; }
}

function providerOrigin(value?: string): string | null {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password &&
      url.pathname === "/" && !url.search && !url.hash ? url.origin : null;
  } catch { return null; }
}

const messages = {
  check: "If your address is authorized, check your inbox for a sign-in code or secure link. Enter your emailed code below.",
  code: "The code could not be verified. Use the latest code from your email, or request another if it has expired.",
  denied: "This account does not have access. Ask the household owner to invite your exact email address.",
  retry: "We couldn't complete sign-in. Start again in this browser, or use an email code.",
};
type Message = keyof typeof messages;
function loginPage(authOrigin: string, message?: Message) {
  const status = message ? '<p role="status" class="notice">'+messages[message]+'</p>' : "";
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign in · Family Care Hub</title><link rel="icon" href="/care-icon-192.png"><style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#eef3f0;color:#18332c;font:16px/1.55 system-ui,sans-serif;padding:24px}main{width:min(100%,440px);padding:36px;background:white;border:1px solid #d9e4dc;border-radius:24px;box-shadow:0 16px 50px #25453612}img{width:54px;height:54px;border-radius:12px}h1{font-size:29px;line-height:1.2;margin:14px 0 8px}p{color:#546b60}form{display:grid;gap:10px;margin-top:20px}label{font-weight:600}input,button{font:inherit;border-radius:10px;min-height:48px;padding:12px 14px}input{width:100%;border:1px solid #aebdb5;color:#18332c}button{cursor:pointer;font-weight:650;border:1px solid #28664f;background:#28664f;color:white}button.secondary{background:white;color:#234839;border:1px solid #aebdb5}.or{display:flex;align-items:center;gap:12px;font-size:14px;margin-top:20px}.or:before,.or:after{content:"";height:1px;background:#dce5df;flex:1}.notice{background:#eef5ed;color:#2c5d48;border-radius:10px;padding:12px}footer{font-size:13px;color:#546b60;margin-top:24px}a{color:#28664f}</style></head><body><main><img src="/care-icon-192.png" alt=""><h1>Family Care Hub</h1><p>Sign in to your private family workspace.</p>${status}<form method="post" action="/auth/start"><input type="hidden" name="method" value="google"><button class="secondary" type="submit">Continue with Google</button></form><div class="or">or</div><form method="post" action="/auth/start"><input type="hidden" name="method" value="email"><label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required><button type="submit">Send sign-in code</button></form><div class="or">Already have a code?</div><form method="post" action="/auth/verify"><label for="verify-email">Email address</label><input id="verify-email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required><label for="token">Email verification code</label><input id="token" name="token" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit code" required><button class="secondary" type="submit">Verify code and sign in</button></form><footer>Access is by invitation only. <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></footer></main></body></html>`, {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self' "+authOrigin+" https://accounts.google.com; base-uri 'none'; frame-ancestors 'none'"}});
}

export function stripIdentity(request: Request) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    if (name.toLowerCase().startsWith("oai-authenticated-user-")) headers.delete(name);
  }
  return headers;
}

async function invited(db: D1Database, email: string, id?: string) {
  // Existing stable identities are never reassigned to a different account.
  const query = id
    ? db.prepare("SELECT 1 AS ok FROM household_members WHERE email=? AND (user_id IS NULL OR user_id=?) LIMIT 1").bind(email, id)
    : db.prepare("SELECT 1 AS ok FROM household_members WHERE email=? LIMIT 1").bind(email);
  return !!(await query.first());
}

// All public requests pass this boundary; neither incoming identity headers nor
// unverified session claims are accepted. Supabase getUser validates remotely.
export async function standaloneAuth(request: Request, env: AuthEnv, next: (request: Request) => Promise<Response>): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const headers = stripIdentity(request);
  const clean = () => new Request(request, {headers});
  const api = path === "/api/households" || path.startsWith("/api/households/");
  const authRoute = path.startsWith("/auth/");
  const root = path === "/";
  if (!api && !authRoute && !root) return next(clean());
  const owner = normalize(env.FCH_OWNER_EMAIL || "");
  const authOrigin = providerOrigin(env.SUPABASE_URL);
  if (!env.DB || !authOrigin || !env.SUPABASE_PUBLISHABLE_KEY || !emailPattern.test(owner)) {
    return json("Family Care Hub authentication is not configured.", 503);
  }

  const cookieJar = new Map(parseCookieHeader(request.headers.get("cookie") || "").map(c => [c.name, c.value ?? ""]));
  const outgoing = new Map<string, string>();
  if (!await validSessionCookie(cookieJar)) clearAuthCookies();
  const supabase = createServerClient(authOrigin, env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: {name:AUTH_COOKIE, path:"/", secure:true, httpOnly:true, sameSite:"lax"},
    cookies: {
      getAll: () => [...cookieJar].map(([name,value]) => ({name,value})),
      setAll: (cookies) => {
        for (const {name,value,options} of cookies) {
          cookieJar.set(name,value);
          outgoing.set(name,serializeCookieHeader(name,value,{...options, path:"/", domain:undefined, secure:true, httpOnly:true, sameSite:"lax"}));
        }
      },
    },
  });
  function finish(response: Response) {
    const h = new Headers(response.headers);
    h.set("Cache-Control","private, no-store");
    const vary = h.get("Vary");
    if (vary !== "*" && !vary?.split(",").some(v => v.trim().toLowerCase() === "cookie")) h.set("Vary", vary ? vary+", Cookie" : "Cookie");
    if (path === "/auth/complete") h.set("Referrer-Policy","no-referrer");
    for (const cookie of outgoing.values()) h.append("Set-Cookie",cookie);
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
  }
  function signalSessionChange() {
    // Random display marker contains no identity or credential. HttpOnly auth
    // cookies and remote getUser verification remain the security boundary.
    outgoing.set("__Host-fch-session-state", serializeCookieHeader("__Host-fch-session-state",crypto.randomUUID(),{path:"/",secure:true,sameSite:"lax"}));
  }
  function clearAuthCookies() {
    // Include cookies issued earlier in this request, plus incoming chunks and
    // PKCE cookies. Clear locally even if provider logout is unavailable.
    if ([...cookieJar].some(([name,value]) => name.startsWith(AUTH_COOKIE) && value)) signalSessionChange();
    const names = new Set([AUTH_COOKIE, ...cookieJar.keys()]);
    for (const name of names) if (name.startsWith(AUTH_COOKIE)) {
      cookieJar.delete(name);
      outgoing.set(name,serializeCookieHeader(name,"",{path:"/",secure:true,httpOnly:true,sameSite:"lax",maxAge:0}));
    }
  }
  const completingLogin = path === "/auth/complete" || path === "/auth/verify";
  const back = (message: Message) => {
    if (completingLogin) clearAuthCookies();
    return finish(redirect("/auth/sign-in?status="+message));
  };
  const originOk = request.headers.get("origin") === url.origin;
  try {
    if (path === "/auth/sign-in" && request.method === "GET") {
      const message = url.searchParams.get("status");
      return finish(loginPage(authOrigin, message && Object.hasOwn(messages,message) ? message as Message : undefined));
    }
    if (path === "/auth/start" && request.method === "POST") {
      if (!originOk) return json("Invalid request.",403);
      const data = await readAuthForm(request);
      if (!data) return json("Invalid request.",400);
      const callback = url.origin + "/auth/complete";
      if (data.get("method") === "google") {
        const {data: result,error} = await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:callback,skipBrowserRedirect:true}});
        return error || !result.url ? back("retry") : finish(redirect(result.url));
      }
      const email = normalize(String(data.get("email") || ""));
      if (data.get("method") !== "email" || email.length>254 || !emailPattern.test(email)) return back("retry");
      if (email === owner || await invited(env.DB,email)) {
        const {error} = await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:callback,shouldCreateUser:true}});
        if (error) return back("retry");
      }
      return back("check");
    }
    if (path === "/auth/sign-out" && request.method === "POST") {
      if (!originOk) return json("Invalid request.",403);
      try { await supabase.auth.signOut({scope:"local"}); }
      catch { /* Browser sign-out must not depend on provider availability. */ }
      finally { clearAuthCookies(); signalSessionChange(); }
      return finish(redirect("/auth/sign-in"));
    }
    const completingEmailCode = path === "/auth/verify" && request.method === "POST";
    if (completingEmailCode) {
      if (!originOk) return json("Invalid request.",403);
      const data = await readAuthForm(request);
      if (!data) return json("Invalid request.",400);
      const email = normalize(String(data.get("email") || ""));
      const token = String(data.get("token") || "").trim();
      if (email.length>254 || !emailPattern.test(email) || !/^[0-9]{6}$/.test(token)) return back("code");
      if (email !== owner && !await invited(env.DB,email)) return back("code");
      const {error} = await supabase.auth.verifyOtp({email,token,type:"email"});
      if (error) return back("code");
    } else if (path === "/auth/complete" && request.method === "GET") {
      const code = url.searchParams.get("code");
      if (url.searchParams.has("error") || url.searchParams.has("error_code") ||
          url.searchParams.getAll("code").length !== 1 || !code || code.length > 2048) return back("retry");
      const {error} = await supabase.auth.exchangeCodeForSession(code);
      if (error) return back("retry");
    } else if (authRoute) {
      return json("Not found.",404);
    }
    const {data:{user},error} = await supabase.auth.getUser();
    if (error || !user?.id || !user.email || !user.email_confirmed_at || !Number.isFinite(Date.parse(user.email_confirmed_at))) {
      if (completingLogin) return back("retry");
      if (error && (!error.status || error.status >= 500 || error.status === 429))
        return finish(json("Authentication service is temporarily unavailable. Please try again.",503));
      clearAuthCookies();
      return finish(api ? json("Sign in to access the care hub.",401) : redirect("/auth/sign-in"));
    }
    const email = normalize(user.email);
    const id = "supabase:"+user.id;
    if (email !== owner && !await invited(env.DB,email,id)) {
      if (completingLogin) {
        try { await supabase.auth.signOut({scope:"local"}); }
        catch { /* Always clear browser state even if remote revocation fails. */ }
      }
      clearAuthCookies();
      return finish(api ? json("This account is not invited to the care hub.",401) : redirect("/auth/sign-in?status=denied"));
    }
    if (path === "/auth/complete" || completingEmailCode) {
      signalSessionChange();
      return finish(redirect("/"));
    }
    if (api && !["GET","HEAD"].includes(request.method) && !originOk) return finish(json("Invalid request.",403));
    if (api && path === "/api/households" && request.method === "POST" && email !== owner) {
      return finish(json("Only the designated owner can create households.",403));
    }
    headers.set("oai-authenticated-user-id",id);
    headers.set("oai-authenticated-user-email",email);
    return finish(await next(clean()));
  } catch {
    if (completingLogin) return back("retry");
    return finish(api ? json("Authentication or data service is temporarily unavailable.",503) : redirect("/auth/sign-in?status=retry"));
  }
}
