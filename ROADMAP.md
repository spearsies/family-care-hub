# Family Care Hub — implementation roadmap

## 1. Household pilot (current)
- Invite-only shared care dashboard, care shifts and daily/weekly repeat patterns.
- Overlap and missing-shift indicators; appointments, tasks, payment status, contacts and planning.
- Hand off selected shifts to Google Calendar and import iCalendar files into Apple/Google/Outlook. This is not ongoing synchronization.
- Test with fictional data, then with invited family members.

## 2. Standalone web MVP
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
- The current pilot is not a multi-tenant service. No commercial deployment until the requirements above are implemented and verified.
