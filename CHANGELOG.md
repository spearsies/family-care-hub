# Changelog

Standalone branch only. Dates reflect engineering work and owner-reported acceptance; this is not an automatic deployment log.

## 2026-12-31 — Google Calendar staging candidate (local mock verification)

- Added guarded isolated staging adapter, bounded cron dispatcher, owner sync status/pause/resume and explicit revoke/manual recovery, additive migration 0006 and staging build template/runbook. Eight npm test suites and targeted TS/lint passed. No remote migration, deployed staging Worker, actual OAuth or live event writes verified.

## 2026-12-31 — Google Calendar synchronization engine (mock-only)

- Added migration 0005 with atomic schedule revision triggers and household reconciliation lock; bounded one-event tick, redacted create/update/delete, exact-match duplicate recovery, mapping/lease acknowledgment, encrypted token rotation and retry/conflict stop. Seven npm test suites and targeted TypeScript/lint passed locally. No cron, live provider, remote migration, deployment or activation.

## 2026-12-31 — Google Calendar owner controls (mock-only)

- Added verified Worker routing, owner-only status/connect/local-disconnect handling, a caregiver schedule integration panel, and simulated callback/provisioning with explicit test injection. Runtime remains disabled without even reading migration 0004; no real Google authorization or event writes, scheduler, remote revocation or deployment.

## 2026-12-31 — Google Calendar persistent connector (local mock testing only)

- Added migration 0004 and scoped consent, mapping and outbox tables; atomic one-use grant state, encrypted credentials, owner checks, generation/lease fencing, mock refresh/revoke and retry state. All five npm test suites and targeted TypeScript/lint passed in isolated harness. No live routes, scheduler, provider setup, remote migration or deployment.

## 2026-12-31 — Google Calendar connector foundation (local mock testing only)

- Added isolated server-side redacted schedule projection and reconciliation planning, OAuth PKCE/state helpers, AES-GCM token sealing and injected-transport Google REST helpers. Mock connector and existing calendar tests, targeted TypeScript and lint passed. Full repository CI, persistent state/outbox, routes, UI, credentials and device acceptance pending; no live calendar writes or deployment.

## 2026-12-31 — calendar integration research (planning only)

- Added AiMOR smart display roadmap/backlog and Google Calendar REST/OAuth one-way sync design: dedicated app-created private calendar, token security, outbox/idempotence, event privacy, test gates and quota research. No implementation, provider configuration, calendar writes, or deployment.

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
