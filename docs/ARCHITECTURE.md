# Standalone architecture and API

## System overview

```mermaid
flowchart LR
    B[Browser] --> W[Cloudflare Worker]
    W --> A[Supabase Auth]
    A --> S[Resend SMTP: sign-in codes]
    W --> V[Verified household API / Vinext]
    V --> D[(Cloudflare D1)]
    V --> M[Resend API: invitations]
    G[GitHub standalone branch] --> C[Cloudflare build and deploy]
    C --> W
```

- React/Vinext renders the responsive app; Vite builds the Worker. TypeScript and Drizzle support the D1 schema.
- Cloudflare Worker is the HTTP boundary. Its auth middleware strips untrusted identity headers and validates the Supabase user server-side with `getUser()`. A valid session must contain a confirmed email; access is restricted to the designated owner or an explicit membership.
- The Worker forwards verified stable identity (prefix `supabase:`) and normalized email internally. Never call the household handlers outside this boundary using untrusted user headers.
- Supabase uses server-side cookie sessions (Secure, HttpOnly, same-site, host scoped). State changes require the correct same-origin request. Existing authenticated IDs are not reassigned to other accounts.
- Two email paths are distinct: Supabase custom SMTP delivers auth codes, and the Worker-side Resend API sends generic invitations. No sign-in token is included in the invitation.
- Existing invite-only records bind to a stable provider identity upon verified access. No first-visitor owner claim exists on this branch.

## Repository map

| File/directory | Purpose |
| --- | --- |
| [app/](../app/) | Dashboard, section fields, user interface, family access and route handlers |
| [app/care-client.ts](../app/care-client.ts) | Browser API client |
| [lib/care/](../lib/care/) | Membership, roles, validation, household/entry handlers, invitation mail |
| [worker/standalone-auth.ts](../worker/standalone-auth.ts) | Auth gate, sign-in/sign-out, OTP and Google callback |
| [worker/index.ts](../worker/index.ts) | Worker entry point and security headers |
| [db/schema.ts](../db/schema.ts) | Drizzle schema |
| [drizzle/](../drizzle/) | SQL migrations |
| [scripts/](../scripts/) | Tests and utilities |
| [wrangler.jsonc](../wrangler.jsonc) | Worker and D1 binding configuration |

## Data isolation and persistence

| Table | Purpose |
| --- | --- |
| households | Household IDs, names and creation metadata |
| household_members | Household/email membership, stable user ID, role, added date and invitation fields |
| care_entries | Household-scoped record ID, section, JSON data, version and timestamps |
| audit_log | Household-scoped action records; invitation attempt rate limiting |
| care_state / care_members | Historical single-pilot tables retained for migration compatibility |

New independent households start with empty records. Each protected route checks membership, each record query is scoped by household ID, and role permissions are enforced server-side. Non-member household access returns 404; missing authentication returns 401. Records use version numbers to detect conflicting updates. Limits currently include three owned households, 50 members per household and 5,000 care entries per household.

Migration history:
- 0000: initial care state.
- 0001: family membership.
- 0002: tenant-keyed household/entry/audit tables and pilot conversion.
- 0003: invitation status, attempt timestamp and joined timestamp.

Do not replay migration scripts over an already migrated database. The older Sites deployment and standalone route use separate databases; their provider IDs are not interchangeable.

## HTTP API (internal, same-origin)

All mutation requests use JSON (except the HTML sign-in forms); sessions use cookies, not user-supplied identity headers. This is an internal API and not a supported third-party public interface.

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/households | List member's households |
| POST | /api/households | Create household; designated owner only |
| DELETE | /api/households/:id | Owner-only deletion with exact name confirmation |
| GET / POST | /api/households/:id/entries | List/create entries |
| PATCH / DELETE | /api/households/:id/entries/:entryId | Update or delete one entry |
| GET / POST | /api/households/:id/members | List/add membership and send invite |
| PUT | /api/households/:id/members | Send/resend invitation to eligible pending member |
| PATCH / DELETE | /api/households/:id/members | Modify role or remove eligible member |
| GET | /api/households/:id/export | Owner/admin JSON export |

Auth routes: `GET /auth/sign-in`, `POST /auth/start`, `POST /auth/verify`, `GET /auth/complete`, `POST /auth/sign-out`. Google callback is implemented but failing in the reported live test; Microsoft and Apple are not part of the deployed auth flow.

Consult the actual route handlers, validation and [role matrix](ADMIN_GUIDE.md) before making changes. Tests in `scripts/test-households.mjs`, `scripts/test-standalone-auth.mjs` and `scripts/test-care-calendar.mjs` are executed with `npm test`.

## Authentication recovery changes (local, unreleased)

The Worker validates session-cookie structure before SDK initialization; this is input validation only. It still uses Supabase `getUser()` to establish identity and D1 membership to authorize access. It does not trust decoded cookie user metadata or replace the SDK with a custom JWT verifier.

Failed login completion clears session and PKCE cookies, including cookie chunks. Each outgoing cookie name has one final value, so a failed verification does not first emit a usable session cookie. Logout clears local cookies even if the provider is unavailable; this does not guarantee remote token revocation during an outage. Transient provider failures return 503; invalid credentials return 401. Auth form bodies are URL-encoded and limited to 4 KiB as they are read, independently of Content-Length.

The configured Supabase HTTPS origin also supplies the sign-in form CSP origin. The OAuth callback continues to use `/auth/complete` with the SDK's PKCE flow. Failure responses omit external error descriptions. See [recovery verification and remaining gates](AUTH_RECOVERY.md).
