declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    FAMILY_CARE_AUTH_MODE?: string;
    FAMILY_CARE_AUTH_URL?: string;
    FAMILY_CARE_AUTH_PUBLIC_KEY?: string;
    FAMILY_CARE_AUTH_ORIGIN?: string;
    FAMILY_CARE_AUTH_PROVIDERS?: string;
    FAMILY_CARE_PILOT_OWNER_EMAIL?: string;
    BUCKET?: R2Bucket;
  }
}
