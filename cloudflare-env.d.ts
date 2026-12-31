declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    FCH_CALENDAR_STAGE_MODE?: string;
    FCH_CALENDAR_STAGE_ORIGIN?: string;
    FCH_CALENDAR_STAGE_HOUSEHOLD?: string;
    FCH_CALENDAR_STAGE_OWNER?: string;
    FCH_CALENDAR_STAGE_MARKER?: string;
    FCH_CALENDAR_STAGE_KEY?: string;
    FCH_CALENDAR_STAGE_CLIENT_ID?: string;
    FCH_CALENDAR_STAGE_CLIENT_SECRET?: string;
    BUCKET?: R2Bucket;
    SUPABASE_URL?: string;
    SUPABASE_PUBLISHABLE_KEY?: string;
    FCH_OWNER_EMAIL?: string;
    RESEND_API_KEY?: string;
    FCH_INVITE_FROM?: string;
  }
}
