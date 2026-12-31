# Changelog

Standalone branch only. Dates reflect engineering work and owner-reported acceptance; this is not an automatic deployment log.

## 2026-12-31 — delete conflicts and CI on the production line (unreleased)

- Deleting an entry now sends the version the person was viewing. If someone else has changed it since, the API returns 409 with the current entry and removes nothing; the app shows that version and asks for a fresh decision. A delete without a valid version is refused (400), so a tab left open across the release must be refreshed before deleting.
- GitHub checks now run on pushes to `cloudflare-standalone` as well as `main` and pull requests.
- Regression tests cover stale, missing and invalid versions. No schema or configuration change. Not deployed or verified live.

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
