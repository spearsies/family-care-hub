# Authentication recovery verification — December 30, 2026 (UTC)

Branch: `fix/standalone-auth-recovery`, based on `cloudflare-standalone` commit `e6228d51305787d3e324ff9fd4f8a713d567dc3a`. Implementation verified locally; branch publication and automatic preview deployment are now owner-approved. No merge or production deployment is approved. Original recovery drafts remain unchanged outside this checkout.

## Changes and acceptance

- Keep the independent Worker's Supabase SSR authentication and stable `supabase:` user identities; no custom JWT verifier, mock session acceptance, alternate cookie contract or Sites merge.
- Reject malformed cookie storage before SDK initialization. Cookie parsing never authorizes a user; remote provider verification remains required.
- Clear browser session/PKCE state on failed login completion, including newly issued and chunked cookies. Each cookie has only one final outgoing value.
- Clear local logout state on provider failure. Remote revocation remains a separate provider outcome; copied access tokens may remain valid until expiry.
- Reject oversized, unsupported or ambiguous auth forms. Stream-count actual bytes rather than trusting Content-Length.
- Reject malformed/insecure Supabase endpoint configuration, derive CSP from the configured HTTPS origin, preserve existing Vary response headers and redact callback provider errors.
- Distinguish provider outage (503) from invalid authentication (401).

## Verification

- Installed locked dependencies with `npm ci --ignore-scripts` in the isolated clone. No dependency/version changes.
- Existing tests passed before modifications. The new lifecycle test reproduced failed-callback cookie cleanup gaps before the fix.
- `npm test`: PASS — calendar/status, household migrations/isolation/roles/conflicts/exports, invitation permissions/cooldown, standalone identity boundary, and new lifecycle/integrated Worker tests.
- `npx tsc --noEmit`, `npm run lint`, `npm run build`: PASS. The initial sandboxed build completed but could not write its Wrangler log; an authorized local rebuild passed. Build warnings concern existing Vinext dynamic imports and Node loader deprecation. The build is local only.
- Tests use fictional identities, in-memory SQLite and mocked HTTP provider calls. No live mail sent or production data accessed.
- SDK expiry rejection can emit an expected mock `AuthApiError` diagnostic in the test output. This is not a failing assertion; operational log redaction/monitoring remains a release gate.

## Review reconciliation

[PR #7](https://github.com/spearsies/family-care-hub/pull/7) targets historical main and has unresolved mock-session, async-call, cookie-contract, regex and TypeScript findings. Those draft changes were not imported. [PR #8](https://github.com/spearsies/family-care-hub/pull/8) has no net changes against main; its old review threads are outdated. Neither is the independent production line. This local fix does not resolve their review threads or change their state.

## Remaining work

- Owner screenshot shows the generic retry page with a browser fragment containing `error=server_error`; the detailed error code is truncated. The exact production root cause is not confirmed. Mocked PKCE exchange succeeds; follow the [operations checks](OPERATIONS.md#google-callback-recovery-checks-before-any-approved-release) using an authorized staging identity.
- Microsoft/Apple provider configuration, real invitation and role/revocation acceptance, session/replay acceptance, auth-volume limits and monitoring remain open.
- No schema change or remote migration is included. No production provider settings changed.
- Owner approved publishing this branch and opening a draft PR against `cloudflare-standalone`, including automatic Cloudflare preview deployment. Merge and production deployment still require separate explicit approval. Preview success does not establish live authentication acceptance.


## Restricted PR #10 staging

Owner approved preview access and isolated staging only; production deployment and merge remain prohibited.

- Stable preview: https://fix-standalone-auth-recovery-family-care-hub.stan-spears.workers.dev/
- Cloudflare Access: existing account-member policy, Previews only, 24-hour session. Branch and deployment URLs redirect unauthenticated requests to Access; production root retains its normal auth redirect.
- Preview DB: `family-care-hub-pr10-staging`, separate from production; migrations 0000–0003 applied.
- Preview Auth: separate Supabase project `gpnlupnilxamrdsaiaer` (Family Care Hub PR10 Staging). Only its public URL/publishable key are in `previews.vars`. No production identities or privileged keys copied.
- Wrangler pinned to 4.177.0 for Worker Previews. Top-level production database/provider values remain unchanged; `preview_urls` matches the approved enabled preview host. The build preserves the `previews` block.
- Owner bootstrap must be set only for this Preview using runtime secret `FCH_OWNER_EMAIL`. Do not commit personal tester addresses.
- Invitation mail stays disabled: no staging Resend credentials configured. Existing invitation destination still points to production; fix and test it before enabling staging invitation mail.

At this checkpoint the Supabase project is still provisioning (Coming up); auth controls are disabled. Pending setup: exact stable preview Site URL and `/auth/complete` redirect allowlist; six-digit email OTP and code email template; staging owner; dedicated Google OAuth configuration; controlled mail and real browser acceptance. No successful live application sign-in is claimed.

Local build, npm tests, TypeScript and lint passed after the Wrangler change. npm audit reports 16 findings (including critical React Server Components and Vite advisories); these are unresolved dependency review/release gates, not evidence of exploitation. Do not run blanket audit fix or deploy to production.


### Provider configuration follow-up

Supabase provisioning completed. In the staging project only, saved the stable preview origin as Site URL, added exactly that origin plus `/auth/complete` to the redirect allowlist, and saved six-digit email OTP. Email confirmation remains enabled and anonymous sign-in remains disabled.

Published configuration commit `1286f6265fa3548d7334c44b29765ee92dcc8fed`: CI run 52822023222 passed; Cloudflare reported Preview deployment `8cdc4df9-e77a-4f15-a404-8f264775a6b1`. Dashboard verified the staging URL/publishable key and isolated D1 binding. Added the authorized staging owner as encrypted Preview-only runtime configuration; no personal address was committed. The browser now renders the Family Care Hub sign-in form behind Access. This verifies rendering/configuration, not successful application sign-in.

Email-code acceptance is blocked on dedicated staging SMTP: the Free built-in mail service does not permit editing the default magic-link-only template. SMTP form prepared but not saved; no credentials copied from production and no mail sent. Owner must enter/save a separate scoped SMTP credential. Then update sign-up and magic-link templates to show `{{ .Token }}` and run the authorized email-code acceptance test. Google stays disabled pending dedicated staging OAuth credentials for callback `https://gpnlupnilxamrdsaiaer.supabase.co/auth/v1/callback`. Do not reuse production OAuth secrets or alter production registration without approval.


## Cross-tab household state recovery — December 30

Staging SMTP and both code templates were saved. Two authorized test identities signed in successfully to distinct fictional households. Live checks verified session persistence, logout, both-direction entry/member/export read denial, authorized own-household edits, signed-out write denial, and Gmail-to-Outlook-household update denial. Database verification showed the denied marker absent and record versions unchanged by denied requests. Reverse-direction mutations, live role/revocation and long-lived refresh remain pending.

Testing found old tabs retained already-loaded records and drafts after logout/account switching. The fix adds a random, non-secret `__Host-fch-session-state` display marker on login/logout and cookie clearing. It contains no identity or credentials and is never used for authorization. Existing HttpOnly auth cookies and server verification remain mandatory.

A client boundary unmounts the entire household workspace (including members and dialogs) when the marker changes, on pagehide/back-forward restoration, or when a household API returns 401/403/404. Marker checks run every 500 ms and on focus/visibility/pageshow; suspended tabs check on resume. Reload is explicit so unsaved drafts cannot silently move to another identity. In-flight API results are discarded if the marker changed while awaiting the response. A 404 for a deleted record also conservatively clears the view; ordinary 409 conflicts keep their existing behavior.

Local npm tests, TypeScript, lint and build pass. Tests cover marker lifecycle, background/resume checks, bfcache, denied API responses and late identity-change responses. Existing mock-expiry diagnostics and Vinext dynamic-import warnings remain. Staging verification of this new fix remains pending preview publication; earlier live checks above predate the fix. No production release authorized.


## Invitation destination and concurrent edits — December 30

Live restricted staging: two tabs loaded Household B record version 2. First save succeeded at version 3. The stale second save showed the conflict warning and retained its draft; the displayed record and D1 retained the first save. Restored the record exactly to version 2 afterward. This checks same-record conflict handling; unrelated concurrent edits remain separate coverage.

A Viewer invitation to the authorized second staging identity created Pending access, with truthful “Invitation email is not configured” and “Email not sent” messages. No provider attempt was recorded. The temporary membership was removed. SMTP login codes do not configure Worker invitations.

Found and fixed a hard-coded production sign-in link in invitation messages. `FCH_INVITE_ORIGIN` now explicitly selects the trusted application origin, with separate production and PR-preview configuration. Invalid/missing origins prevent sending; request headers do not choose the destination. Mock tests check the preview URL in text/HTML, no production link, and no provider calls for invalid configuration. Live delivery remains blocked on a separate staging send-only Resend credential and verified sender. Do not enable mail until the preview includes this fix. No production deployment authorized.
