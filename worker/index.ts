import handler from "vinext/server/fetch-handler";
import { calendarRoute, isCalendarRoute } from "../lib/care/calendar/routes";
import { loadStagingPilot } from "../lib/care/calendar/staging";
import { runCalendarSchedule, STAGING_CRON } from "../lib/care/calendar/scheduler";
import { standaloneAuth } from "./standalone-auth";
const SECURITY_HEADERS: Record<string,string> = {
  "X-Content-Type-Options":"nosniff",
  // Preserve Origin on same-origin HTML POST forms; never send referrers off-site.
  "Referrer-Policy":"same-origin",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()",
  "Strict-Transport-Security":"max-age=31536000",
  "X-Frame-Options":"DENY",
};
const worker = {
  async scheduled(controller: ScheduledController, env: Cloudflare.Env) {
    if(controller.cron!==STAGING_CRON||!env.DB)return;
    const pilot=await loadStagingPilot(env);
    if(pilot)await runCalendarSchedule(env.DB,pilot,pilot.householdId,pilot.ownerUserId);
  },
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const response = await standaloneAuth(request,env,async req=>isCalendarRoute(new URL(req.url).pathname) ? calendarRoute(req,env.DB,await loadStagingPilot(env,new URL(req.url).origin)) : handler.fetch(req,env,ctx));
    if (response.status===101) return response;
    const secured = new Response(response.body,response);
    for (const [name,value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name,value);
    // The one-time OAuth code must not become a referrer after callback.
    if (new URL(request.url).pathname === "/auth/complete" || isCalendarRoute(new URL(request.url).pathname)) secured.headers.set("Referrer-Policy","no-referrer");
    return secured;
  },
};

export default worker;
