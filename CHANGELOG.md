# Changelog

Standalone branch only. Dates reflect engineering work and owner-reported acceptance; this is not an automatic deployment log.

## 2026-12-31 — assistant prototype groundwork (branch only, not production)

- Added read-only record lookups for the planned Family Care Assistant in `lib/care/assistant/lookups.ts`. No route, screen, AI provider, key or migration is included, so nothing changes for users.
- Every lookup checks membership again and takes the household from the server. Notes, payment amounts, phone numbers, emails and website links are held back; contacts and engagement ideas are not reachable.
- Added two made-up families, 60 test questions with known answers, and isolation, role, revocation and coverage tests to `npm test`.
- `weekShifts` now uses a shared `shiftsBetween`; the calendar behaves as before.

## 2026-12-30 — environment-specific invitation links (PR #10, not production)

- Replace hard-coded production invitation links with validated runtime `FCH_INVITE_ORIGIN`; configure separate preview and production origins and fail closed on missing/invalid values.
- Add mocked email regression coverage. Live staging same-record conflict handling passed; invitation sending correctly reported missing configuration. Fixtures restored; live delivery awaits dedicated staging credentials.

## 2026-12-30 — cross-tab household state clearing (PR #10, not production)

- Unmount loaded records, member lists and drafts after session-marker changes, denied API access, and page restoration. Discard late API results after identity changes.
- Preserve HttpOnly credentials and server-side household authorization; use a non-secret random marker only for display invalidation.
- Added regression coverage; staging verification pending the preview update. See [verification record](docs/AUTH_RECOVERY.md#cross-tab-household-state-recovery--december-30).

## 2026-12-30 — restricted PR #10 staging (not production)

- Recorded isolated Preview D1 and Supabase bindings, matching the approved Access-protected preview host. Production provider/database bindings remain unchanged.
- Updated Wrangler to 4.177.0 for Worker Previews and regenerated its dependency lock. Build, tests, typecheck and lint passed.
- Provider provisioning/configuration and browser acceptance remain pending. Dependency audit findings remain open. See [staging checkpoint](docs/AUTH_RECOVERY.md#restricted-pr-10-staging).

## 2026-12-30 — standalone authentication recovery (local, unreleased)

- Based on standalone e6228d5; preserved separate recovery drafts and historical Sites PRs.
- Failed OAuth/OTP completion now clears session/PKCE cookies, including chunked and newly issued cookies. Logout clears browser state even when provider calls fail. Invalid session storage is rejected before SDK refresh callbacks; provider verification remains mandatory.
- Auth forms enforce a 4 KiB streaming limit and reject duplicate fields. Supabase configuration requires an HTTPS origin, and the sign-in CSP derives its provider origin from that configuration.
- Provider outages return 503 instead of presenting as invalid credentials; callback errors do not reflect provider details. Existing Vary headers are retained.
- Added real-SDK/mock-provider OAuth/PKCE lifecycle, failure, expiry, cookie, input and Worker-to-household isolation/revocation regression tests to npm test.
- Live Google sign-in is not claimed fixed. Microsoft/Apple setup, live invitation/role acceptance, auth-volume controls and production monitoring remain outstanding. No schema, dependency, production configuration or deployment changes. See [recovery verification](docs/AUTH_RECOVERY.md).

## 2026-12-29 — repository governance (documentation only)

- Established root AGENTS.md for coding-agent engineering, privacy/security, testing, change control, deployment approval, documentation, financial planning and ClickUp synchronization. Aligned the development workflow and documentation links. No application, schema, credentials or infrastructure changes.

## 2026-12-29 — business planning (documentation only)

- Added formal business plan, three-year conservative/base/optimistic financial projections, editable assumptions and reproducible monthly/annual CSVs. Linked from README, documentation index and roadmap. No app code, database migration, pricing activation, expenditure or deployment requested.

## 2026-12-29 — roadmap update (planning only)

- Recorded proposed permission-aware Family Care Assistant (AI agent) in GitHub and ClickUp. OpenAI is the preferred initial provider; Responses API proposed for evaluation. No code, provider integration or deployment changes.

## 2026-12-28 — independent invitation-capable family pilot

Baseline [f345a96](https://github.com/spearsies/family-care-hub/commit/f345a96ab6fab8ded41b9ac92b57b77a9d35674f).

### Implemented
- Independent Cloudflare Worker/D1 hosting and verified Supabase identity boundary; invite-only household access and designated-owner household creation.
- Six-digit email-code sign-in and Google callback implementation; Google end-to-end not yet working in reported production test.
- Household membership and roles, per-entry records, owner/admin export, owner deletion and local isolation/conflict tests.
- Generic Resend invitation email, send/resend UI, pending/joined tracking, provider acceptance/failure status and retry limits.
- Additive migration 0003: invite status, invite attempt timestamp and first recorded join timestamp.

### Verified by owner
- Live email-code sign-in, household setup, family/caregiver membership.
- Successful remote migration 0003 and invitation sending.
- Current GitHub branch head verified. No prior record import needed for the independent household.

### Not yet verified or planned
- Live invite acceptance/roles/revocation, cross-household acceptance, Google OAuth resolution, Microsoft and Apple account support, custom domain, recovery/backup and broader security review.
- Document/Box feature, live calendar sync, remaining scheduling/reminder work, mobile and commercial readiness.

### Documentation
- Current standalone README and docs index; user and admin guides, architecture, operations, release acceptance, roadmap and Box proposal. Historical Sites notes remain in prior Git history.
