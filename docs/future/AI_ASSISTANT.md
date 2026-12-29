# Planned feature: Family Care Assistant (AI agent)

**Status: Backlog.** [ClickUp feature](https://app.clickup.com/t/1gaed0v9tvf). No implementation, provider selection or production access has been approved.

## Purpose

Help authorized family members keep track of care logistics. Example questions:
- What appointments, shifts and tasks are coming up this week?
- Are there uncovered caregiver shifts or unconfirmed payments?
- Summarize the latest care coordination notes and outstanding decisions.
- Prepare a handoff checklist or a draft family update.

## Proposed rollout

1. Read-only assistant grounded in authorized household records. Show record links and dates; distinguish missing information from facts. Do not infer that an action occurred.
2. Draft workflow support for tasks, appointments, checklists, summaries and handoffs. Preview changes and require explicit user approval before every write or external action; enforce role restrictions server-side. No autonomous payments, access changes or invitations.
3. Opt-in scheduled summaries and reminders with destination verification, notification preferences, quiet hours, auditability and opt-out.

## Proposed technical design

A server-side assistant route behind the existing Cloudflare/Supabase authentication boundary; narrow typed tools to query approved D1 records and propose permitted actions. Reuse existing membership and validation helpers on every tool call. No unrestricted SQL, arbitrary HTTP requests, shared model context across households or privileged service keys in browser code. A model provider will be selected after pricing, data processing and retention review; implement per-household usage quotas and spend caps.

## Safety, privacy and acceptance

- Live role/revocation and household isolation tests are prerequisites.
- Use fictional data first. Retrieve only the minimum necessary permitted facts; do not send sensitive information to any model provider before privacy and contract review. Avoid medical, legal or financial documents as context by default. Future Box/document integration must not widen the bot's access.
- Treat stored notes and documents as untrusted input; protect against prompt injection. No secret exposure, cross-household data or unapproved tool actions.
- Provide provenance, clear AI labeling, correction/feedback and graceful refusal when data is unavailable; audit proposed and approved actions without recording sensitive conversation contents unnecessarily.
- Not a clinician, medical decision-maker, payment processor or emergency monitoring tool. Do not provide diagnoses, prescribe medication or act on high-stakes care decisions. Direct urgent situations to appropriate human help.
- Validate read-only access, role boundaries, revocation, cross-household isolation, grounding, prompt injection, confirmation gates, notification controls and cost limits before wider release.

This proposal does not authorize any changes to the live app, data sharing or provider charges.
