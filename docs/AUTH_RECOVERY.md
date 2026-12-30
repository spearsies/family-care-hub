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
