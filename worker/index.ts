import handler from "vinext/server/fetch-handler";
import { standaloneAuth } from "./standalone-auth";
const SECURITY_HEADERS: Record<string,string> = {
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()",
  "Strict-Transport-Security":"max-age=31536000",
  "X-Frame-Options":"DENY",
};
const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const response = await standaloneAuth(request,env,req=>handler.fetch(req,env,ctx));
    if (response.status===101) return response;
    const secured = new Response(response.body,response);
    for (const [name,value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name,value);
    return secured;
  },
};

export default worker;
