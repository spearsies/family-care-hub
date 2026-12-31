# Family Care Hub — implementation roadmap

## 1. Household pilot (original Sites and independent pilot)
- Invite-only shared care dashboard, care shifts and daily/weekly repeat patterns.
- Overlap and missing-shift indicators; appointments, tasks, payment status, contacts and planning.
- Hand off selected shifts to Google Calendar and import iCalendar files into Apple/Google/Outlook. This is not ongoing synchronization.
- Test with fictional data, then with invited family members.

## 2. Standalone web MVP — in development
- Move authentication beyond the Sites pilot to a supported production identity provider. Create authenticated household membership/invites with administrator, caregiver, and read-only roles.
- Replace shared singleton care_state with tenant-keyed records, row-level authorization on every request, robust schema validation, audit history, export/deletion, backups and retention policy. Test cross-tenant isolation before accepting customer records.
- Model care recipients, caregiver availability, scheduling, recurring shift exceptions and notifications.
- Build opt-in Google Calendar OAuth with least-privilege scopes, encrypted tokens, disconnect/revoke, duplicate protection, external event IDs, conflict handling, and sync status. Apple Calendar: either support authorized iOS EventKit integration in the mobile client or Google calendar account syncing on Apple devices; evaluate a revocable read-only feed only with appropriate access controls. Do not distribute public care calendar URLs.
- Web accessible, responsive, deployable independently; privacy policy and security review before launch.

## 3. Mobile clients
- Shared typed API and data model; native or cross-platform iOS and Android app.
- Calendar permissions, reminders, offline cache limited to necessary data, secure local storage, accessible interface.
- Test family invitations and permissions, scheduling, calendar timezone/repeat cases, notification delivery and deletion.

## 4. Subscription beta
- Validate willingness to pay with a limited pilot; decide pricing and plan limits based on interviews.
- Use vetted payment solution for web and review relevant app-store billing policies before implementation. Verify payment webhooks, entitlement state, billing cancellation, and refunds.
- Complete legal/privacy/compliance review; minimize sensitive health/payment details and test incident response. No medical or financial account credentials stored.
- Production monitoring and support; launch only after tenant/security and payment tests pass.

## Guardrails
- Never copy a user's care records, calendar tokens, payment details, API credentials or live identity into source control.
- Household-scoped storage and role checks are implemented, but live tenant isolation and production security acceptance remain outstanding. No commercial deployment until the requirements above are implemented and verified.

## Current independent deployment — December 28, 2026

- Owner confirmed six-digit email sign-in, household setup, family/caregiver membership, D1 migration 0003 and successful invitation sending.
- Continue live invite acceptance, role/revocation and two-household isolation tests.
- Fix Google OAuth callback and then evaluate personal Microsoft/Outlook and Apple account sign-in.
- Configure custom domain, update invitation URL and redirect allowlists, verify monitoring, backups and recovery.
- Continue scheduling/reminder improvements and accessible web/mobile testing.

## Future feature: AiMOR and smart calendar displays

See [Google Calendar and AiMOR integration design](docs/future/GOOGLE_CALENDAR_AIMOR.md), [Google Calendar live connection](https://app.clickup.com/t/1gaed0v9p31) and [AiMOR display backlog](https://app.clickup.com/t/1gaed0va0px). Implement opt-in, one-way publication on a private app-created Google secondary calendar, followed by authenticated AiMOR device validation using fictional events. Generic labels/times only by default, no public calendar links or broad personal-calendar access. Outlook bridge and two-way sync are later options; direct AiMOR API not verified. Not implemented, dependent on Google live sync and device compatibility.

## Future feature: documents and Box

See [feature design](docs/future/BOX_DOCUMENTS.md) and [ClickUp backlog](https://app.clickup.com/t/1gaed0v9rgn). Phase in private document references, Box selection via authorized account, and optional secure upload/import after document-level permissions, scanning, recovery and privacy review. Not implemented.

## Future feature: Family Care Assistant (AI agent)

See [feature proposal](docs/future/AI_ASSISTANT.md) and [ClickUp backlog](https://app.clickup.com/t/1gaed0v9tvf). Start with permission-aware, read-only questions and summaries; add human-approved drafts/actions and opt-in reminders later. OpenAI is the preferred initial provider; model selection, privacy/data controls, tenant isolation, cost limits and security acceptance remain prerequisites. Not implemented.

## Commercial strategy and financial planning

See [business plan and financial projections](docs/business/README.md). Proposed household subscription tiers Free / $9.99 Plus / $19.99 AI; no price or launch approval. Review pilot willingness to pay, measured conversion, churn, acquisition cost, provider fees and cash runway. Complete commercial/security gates before monetization. Reconcile actuals and revise assumptions monthly, review strategy quarterly, and synchronize ClickUp billing and launch milestones. The 2027–2029 financial scenarios are estimates, not delivery deadlines.

## Google Calendar implementation increment — December 31, 2026

Non-production connector foundation in review: scoped redacted shift projection, OAuth PKCE/state helpers, token encryption and mock REST helpers. Next: persistent authorization/outbox and owner-only routes with full-stack tests, followed by approved staging provider setup and AiMOR device acceptance. See [implementation evidence](docs/future/GOOGLE_CALENDAR_AIMOR.md). No live synchronization or change to current release gates.

Calendar implementation increment 2: local persistent consent and sync state, additive migration 0004, lease/generation and owner checks, mock refresh/revoke tested. No live routes, UI, scheduled publication, external data writes or remote migration. Next increment is authenticated routing and the safe synchronization executor, then isolated device acceptance.

- Increment 3 (feature branch, local mock): authenticated owner-only controls, redacted status, simulated callback/provisioning, local disconnect and schedule settings panel. Default runtime disabled. Next: atomic source/outbox integration, fenced executor with mapping/retry/revocation and safe activation controls, complete CI and approved isolated staging Google/AiMOR acceptance. No deploy.

- Increment 4 (feature branch, local mock): atomic schedule revision tracking, bounded reconciliation tick with durable intents, create/update/delete, exact-match duplicate recovery, encrypted refresh rotation, mapping acknowledgment and fail-closed conflict handling. Seven test suites passed. Still pending: scheduler adapter, safe activation/pause/resume and recovery/status/revocation, full build/CI, approved staging migration and Google/AiMOR acceptance. No deploy.

- Increment 5 (feature branch, local mock verified): staging-gated live adapter and separate build template, bounded scheduler, status/pause/resume/revoke, migration 0006, explicit recovery and staging runbook. Owner approved isolated fictional test; live environment resources, full build/current Workerd, actual Google OAuth/writes and AiMOR remain pending. No production deploy.
