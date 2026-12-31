# Standalone acceptance and security checklist

Status as of December 28, 2026. This is an internal release checklist, not an independent penetration test, certification or compliance claim.

## Confirmed milestones

- [x] Independent Cloudflare Worker and D1 deployed; original Sites deployment kept separate.
- [x] Owner reports successful live six-digit email-code login and household creation.
- [x] Owner reports family/caregiver membership setup and successful invitation sending.
- [x] Remote migration 0003 applied as reported by owner; GitHub code baseline f345a96 verified.
- [x] Local unit/integration tests (calendar, D1 isolation, roles, conflict handling, invitation sending mock, cooldown, auth boundary) plus TypeScript and build passed at that baseline.
- [x] No existing data import needed for the current independent household per owner.

## Live acceptance — remaining

Use authorized test identities and fictional care records. Do not add another real care household just to test isolation. Use separate browsers for each persona and a dedicated staging environment for multi-household and destructive tests.

| Case | Expected result | Status |
| --- | --- | --- |
| Invited email and code | Member sees allowed household and Pending becomes Joined | Pending |
| Uninvited email / no session | No care data; access rejected | Pending |
| Viewer | Can read but cannot write/manage/export | Pending |
| Caregiver | Can change records, cannot manage roles/export | Pending |
| Admin | Can edit/manage caregivers/viewers/export, not owner/admin management | Pending |
| Owner | Can manage authorized roles, export/delete only its own household | Pending |
| Revoked member | No subsequent household access; other user's access unchanged | Pending |
| Household A vs household B | No cross-household access to list, record, export or membership operations | Pending |
| Concurrent editing | Conflicting record detected; unrelated edits not lost | Pending |
| Mail provider failure/resend | Membership remains authorized; status truthful; limits enforced | Pending live |
| Sign out/expired session | Protected routes deny access | Pending |
| Backups/restore | Restore verified in isolated non-production environment | Pending |
| Google OAuth | Complete callback and verify invited identity | Open defect |
| Microsoft / Apple | Correct provider configuration and verified account acceptance | Planned |

## Security review gates

The [earlier security review](SECURITY_REVIEW.md) reflects main/Sites and should not be taken as the current standalone report. The standalone Worker now strips identity headers and verifies confirmed Supabase user sessions before handing off to the API. First-visitor household claiming has been disabled. Invitation resend has rate limits; broader auth/API volume and abuse controls require further review.

- [ ] Review all auth/role boundaries against current branch and live tests, including spoofed headers and CSRF.
- [ ] Review secret scope/rotation, current dependencies and build/CI; restrict deployment access.
- [ ] Verify logs redact tokens, email and care records as appropriate; enable operational monitoring.
- [ ] Confirm rate limits for auth, mutation and provider mail; monitor quota and failure rates.
- [ ] Confirm retention and backup/restore, safe cancellation and incident response.
- [ ] Complete privacy/terms placeholders and obtain appropriate independent review before wider launch.
- [ ] Add document security/storage permissions separately before implementing uploads or Box.
- [ ] Conduct independent security testing before paying customers or unrelated households.

Do not mark the release as commercially ready until the applicable gates are met. Maintain the ClickUp project status separately from source code; keep the [roadmap](../ROADMAP.md) and [changelog](../CHANGELOG.md) in sync.

## Google Calendar foundation — local mock evidence (2026-12-31)

- [x] Isolated connector and existing calendar regression tests: fictional shifts, recurring/overnight time mapping, generic payload, stable scoped IDs, plan reconciliation and cross-scope rejection, OAuth state/PKCE binding and token cryptography, fake REST responses and sanitized failure handling.
- [x] Targeted strict TypeScript and ESLint checks for connector/test files.
- [ ] Full repository CI/build on a current verified checkout (not executed in the isolated harness).
- [ ] Persistent one-time OAuth state with current owner checks, D1 mappings/outbox/leases, refresh and revoke, authenticated routes and UI, full-stack negative tests.
- [ ] Approved staging Google account configuration and real private calendar create/update/cancel, actual AiMOR profile refresh and privacy acceptance; no live provider operations to date.

Do not interpret local helper tests as authorization, production readiness or end-to-end integration acceptance.

## Google Calendar persistent connector — local mock evidence (2026-12-31)

- [x] Additive migration 0004 applied to fictional in-memory database; existing care data preserved and cross-household foreign keys/cascade checked.
- [x] Owner-only grant management; hashed state, encrypted verifier/refresh token, single-use callback, expiry and generation fencing.
- [x] Duplicate/versioned outbox, exclusive/reclaimed leases, scoped credential lookup, retry state, owner removal and disconnect fences; no actual publisher.
- [x] Mock Google refresh/revoke, invalid grant handling, and existing five-suite npm test command; targeted typecheck/lint.
- [ ] Full current application build/CI; authenticated HTTP routes, transactional source/outbox and mapping commits, provider executor/ownership checks, rotation/revocation orchestration, UI, staging provider and device tests.
- [ ] Explicit approval before remote migration, provider writes or production deployment.

## Google Calendar owner controls — mock-only (2026-12-31)

- Local regression: authenticated callback boundary; spoofed header rejection; owner-only status and actions; cross-household and wrong role denied; exact Origin, state replay/expiry, provider-error redaction and local disconnect. Six npm test suites and targeted TS/lint.
- Runtime feature unavailable; no D1 0004 access on default status route, no live provider transport, no automatic sync. Full app build/CI, responsive UI acceptance, job executor, external grant revocation, safe error recovery and approved staging Google/AiMOR acceptance remain required.

## Calendar increment 4 — mock engine acceptance (2026-12-31)

- Local tests: atomic schedule revision/rollback, non-schedule and household isolation, disabled/owner fence, generic create/update/delete, no duplicate after lost response, sealed token rotation, bounded retry, exclusive tick lock, in-flight revision/consent changes, terminal conflict/stale retry stop. Seven npm suites and targeted TS/ESLint.
- Pending before live acceptance: complete build/CI, real D1 trigger and batch semantics in approved staging, scheduler bounds/quotas, tombstone and ambiguous delete recovery, safe manual review/activation/pause/resume/revocation, actual Google consent and AiMOR event display. No remote migrations or deployed publisher.

## Calendar increment 5 — staging candidate

Eight npm suites and targeted strict TS/lint passed with mocked Google responses, including stage origin/marker/Supabase/owner gates, OAuth callback, bounded scheduled dispatch, pause/resume, conflict stop, failed/successful revocation and marker removal. Local Workerd current-date compatibility and D1 acceptance blocked by installed runtime; current full repository build/CI and remote staging authorization/sync not verified. See [staging runbook](future/CALENDAR_STAGING_RUNBOOK.md). Do not mark live acceptance complete until actual isolated Google events and device tests are verified.
