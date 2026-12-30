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

## December 30 recovery regression coverage (local, unreleased)

`npm test` now includes `scripts/test-auth-lifecycle.mjs`, using the installed Supabase SDK with mocked provider responses and an in-memory D1 shim. It covers Google start/callback PKCE continuity, missing/denied/expired callback handling, unconfirmed users, failed-session cleanup, expired/invalid session storage, provider outages, logout failures, cookie chunks, form body bounds, duplicate fields and configured CSP origin. Integrated Worker/handler checks cover invited-user binding, cross-household denial, viewer write/export denial, stable-ID mismatch and revocation. Existing tests retain the full role matrix, concurrency and invitation cooldown coverage.

These checks do not close live acceptance rows above. Remaining gates include the actual Google failure, Microsoft/Apple setup, live invitation/role/revocation checks, provider-side logout/replay semantics, auth-volume limits, monitoring and restore acceptance. See [verification record](AUTH_RECOVERY.md).


### PR #10 cross-tab regression

Verify on the restricted staging preview: open an authorized fictional record and edit dialog in one tab; sign out in a second tab; the first tab must replace all household content with a reload prompt. Sign in as the other authorized identity and confirm reload lists only that identity's household. Repeat with a denied API response and browser back/forward restoration. Confirm that pending responses cannot restore old records. Test implementation and staging evidence are tracked in [AUTH_RECOVERY.md](AUTH_RECOVERY.md#cross-tab-household-state-recovery--december-30); this does not close production or full role/revocation acceptance.


### PR #10 concurrent-edit and invitation checkpoint

Restricted staging same-record conflict passed: two tabs editing version 2, first save retained at version 3, stale second save rejected with warning and retained draft. Record restored exactly afterward. Invitation creation passed the unconfigured-mail path (Pending access, Email not sent, no provider attempt); temporary access removed. Live inbox delivery and provider failure/resend remain open until staging-only Resend configuration is supplied and the environment-specific invitation link fix is deployed to preview. See [verification record](AUTH_RECOVERY.md#invitation-destination-and-concurrent-edits--december-30).
