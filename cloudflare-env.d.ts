declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SUPABASE_URL?: string;
    SUPABASE_PUBLISHABLE_KEY?: string;
    FCH_OWNER_EMAIL?: string;
    RESEND_API_KEY?: string;
    FCH_INVITE_FROM?: string;
    FCH_INVITE_ORIGIN?: string;
  }
}
