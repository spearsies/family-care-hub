# Security review — Family Care Hub

> Historical review of the original main/Sites implementation. For standalone trust-boundary changes, current release evidence and unresolved security gates see [Standalone acceptance and security checklist](ACCEPTANCE.md). Do not use this historical text as instructions to allow first-visitor ownership or trust incoming headers outside Sites.

**Date:** Dec 28, 2026 · **Scope:** the app and API on `main` after the households change (PR #2), plus this branch. **Method:** code read of every API route, the auth and role layer, the client, and dependencies; automated tests; manual requests against a locally built Worker.

This is an internal engineering review, not an independent penetration test. Have an outside reviewer repeat it before taking paying customers.

## Summary

The household separation holds: every data route goes through one membership check, every query is scoped to the household, and tests prove a member of one household can't read, change or delete another's records, even with the right IDs. This review found one critical dependency issue and several hardening gaps, all fixed on this branch. The biggest remaining risk is the trust placed in sign-in headers if the app ever moves off its current host.

## Findings

| # | Severity | Finding | Status |
|---|----------|---------|--------|
| 1 | Critical | `next` 16.3.4 had published advisories (remote code execution in `next/og`, cache content leak). The app doesn't use `next/og`, and vinext serves the app, but the vulnerable package was still a dependency. | **Fixed:** upgraded `next` and `eslint-config-next` to 16.5.3. |
| 2 | High | `sharp` below 0.35.5 (librsvg CVE), pulled in by local preview tooling. | **Fixed:** override raised to 0.35.5. |
| 3 | High | Other dev-tooling advisories (`es-toolkit`, `source-map-js`, `semver`, `fast-uri`, `baseline-browser-mapping`). | **Fixed** with `npm audit fix` (non-breaking). |
| 4 | Medium | API bodies were parsed as JSON whatever their content type. A cross-site `text/plain` form post skips the browser's CORS preflight; the Origin check blocked it, but that was the only layer. | **Fixed:** bodies must be `application/json`, so such posts are refused (tested). |
| 5 | Medium | No limit on request body size. | **Fixed:** bodies over 100 KB are refused (tested). |
| 6 | Medium | No way for an owner to delete a household and its data, which the privacy policy and data-protection laws expect. | **Fixed:** owner-only deletion with typed-name confirmation; removes records, members and activity history, and for the migrated pilot also the old backup tables (tested). |
| 7 | Low | Responses lacked baseline browser protection headers. | **Fixed:** `nosniff`, `Referrer-Policy`, `Permissions-Policy` and HSTS on every response. Framing headers and a Content-Security-Policy are left out because the host may show the site in its own frame and the framework uses inline scripts; revisit when self-hosting. |
| 8 | Low | API errors were swallowed with no log, so failures and probing were invisible. | **Fixed:** errors are logged by type and message only, never with request bodies or care data. |
| 9 | High (conditional) | Identity comes from `oai-authenticated-user-*` headers set by the hosting platform. That is safe only while the platform strips those headers from incoming requests. On any other host, anyone could send them and become any user. | **Open.** Must be replaced before moving hosting: verify a signed session or token from the new sign-in provider in `lib/care/auth.ts` `identify()`. |
| 10 | Medium | No rate limiting. Limits exist on households per owner (3), entries per household (5,000) and members per household (50), but not on request volume. | **Open.** Add per-user rate limits (Cloudflare rate limiting rules or a Durable Object counter) before a public launch. |
| 11 | Low | Invitations bind to whoever first signs in with the invited email, so security depends on the sign-in provider verifying email addresses. ChatGPT sign-in does. | **Open, accepted** for now. Re-check with the next sign-in provider; consider one-time invite links. |
| 12 | Low | The migrated pilot household can be claimed by the first person to sign in if it had no members when migrated. | **Open, accepted:** sign in yourself right after deploying. |
| 13 | Low | `zod` 3.x advisory (memory exhaustion on oversized collections). Used only by the local connector preview script, not the deployed app. | **Open.** Upgrade to zod 4 when the preview tooling is updated. |
| 14 | Info | Care records are stored as plain JSON in the database; protection relies on the host's encryption at rest. | **Open.** Consider field-level encryption for notes if handling clinical detail. |
| 15 | Info | Backups and restore are the host's (Cloudflare D1 keeps point-in-time recovery). No restore has been practised. | **Open.** Practise one restore and record the steps and how long backups are kept (fill in `backupRetentionDays` in `app/legal-config.ts`). |

## What was checked and held up

- **Access control:** every route under `/api/households/:id` calls `requireMember`; non-members get 404 so household IDs can't be probed; role checks follow the table in `lib/care/roles.ts`. 40+ test assertions cover cross-household access, every role boundary, leaving, removal and deletion.
- **Injection:** all SQL uses bound parameters; the only interpolated value is a constant column list.
- **Input validation:** fields are checked against each section's definition (types, select options, dates, times, sizes); unknown keys are dropped.
- **Cross-site requests:** writes require same origin and JSON bodies.
- **Output:** React escapes all record text; website links render only for `http(s)` URLs; calendar exports escape and fold text and leave out notes (tested).
- **Concurrency:** single-entry saves use version numbers; stale saves get 409 and the current entry.
- **Secrets:** none in the repository; `.env*` and `.dev.vars*` are ignored.

## Before opening to outside families

1. Fill in `app/legal-config.ts` and have a lawyer review the privacy policy and terms; then set `draft: false`.
2. Fix finding 9 as part of any move to your own hosting and sign-in.
3. Add rate limiting (finding 10).
4. Practise a backup restore (finding 15).
5. Re-run `npm audit --omit=dev` and this review after each dependency or auth change.
