# Family Care Hub — Business plan
**Version 1.0 · December 29, 2026 · Commercial planning draft for owner review · US market, USD**

## 1. Executive summary
Family Care Hub is a private, household-based care coordination workspace intended to reduce the administrative burden of family caregiving. The mission is to make it easier for families and trusted caregivers to coordinate tasks, schedules, contacts, costs and decisions without scattering information across texts, spreadsheets and calendars. Start with an independently hosted web application, then release iOS and Android clients after security and user acceptance. The current family pilot establishes basic sign-in, household creation, membership and invitation sending; it is not a commercial release.

The proposed business model is a freemium subscription per household, with invited participants included subject to fair-use limits. Proposed operator: Spears IT Services, LLC, subject to owner confirmation of legal entity, ownership, trademark, accounting and insurance arrangements. No pricing, capital commitment, launch date, or distribution agreement is approved by this document.

**Base planning case (2027–2029):** 231 / 867 / 1,984 paying households at year-end; gross subscription revenue of $13,193 / $82,694 / $211,608; annual operating cash result before taxes and founder compensation of -$22,341 / $7,118 / $44,726. Peak modeled funding need is $27,515; with a 20% planning buffer, approximately $33,000. This is an illustrative scenario, not proven demand or a fundraising commitment. See the [financial model](FINANCIAL_PROJECTIONS.md) for alternatives and exclusions.

## 2. Customer problem and market
- Initial buyer: unpaid adult family caregiver coordinating care for an aging parent, spouse or other relative, often with siblings and paid caregivers.
- Users: invited family members, household administrators, caregivers and authorized read-only participants.
- Jobs to be done: see who is responsible, avoid missed tasks and shifts, coordinate appointments, track caregiver payment status (not move money), capture care decisions, and organize future care choices.
- Later segments: families coordinating disability or post-discharge support; professional care agencies only after separate legal, security, contracting and product evaluation.

[AARP/National Alliance for Caregiving's 2025 report](https://www.aarp.org/press/releases/2025-07-24-new-report-reveals-crisis-point-for-americas-63-million-family-caregivers.html) estimates 63 million US family caregivers. These are individuals, not unique addressable households or subscribers. The initial serviceable market is US families with multiple caregivers, internet access and willingness to pay. Its size and conversion are unknown; use measured pilot and acquisition data rather than treating the 63 million as addressable paying accounts.

| Alternative | Competitive implication |
| --- | --- |
| Texts, group chat, spreadsheets and shared calendars | Familiar and usually free; fragmented accountability and permissions. |
| [ianacare organizer](https://support.ianacare.com/hc/en-us/articles/35255469647629-Is-the-Caregiver-Organizer-Tool-available-for-everyone) | Free caregiver organizer; strong reason to validate free-tier value. |
| [Caring Village](https://caringvillage.com/pricing/) | Free and paid plans (listed at $14.99 and $24.99 monthly at research); directly relevant comparison. |
| Agency scheduling and clinical portals | May solve professional or clinical workflows; do not position Family Care Hub as a replacement for medical records or professional care. |

Differentiation hypothesis: a practical, permission-aware family workspace combining care coordination, payment-status tracking, household collaboration, documents and optional AI assistance. Competitors may offer overlapping functionality; validate comparative usability and retention before claiming superiority.

## 3. Product and pricing
| Proposed tier | Monthly price | Proposed scope |
| --- | ---: | --- |
| Free | $0 | One basic household, essential shared tasks/calendar and limited records; limits determined in pilot. |
| Plus | $9.99 | Expanded coordination, recurring scheduling, reminders, reporting, and limited secure document storage when ready. |
| AI | $19.99 | Plus with an opt-in Family Care Assistant and metered usage when validated. |

All tiers must have baseline security, export/deletion and appropriate household permissions. No security paywall. No ads or sale of care data as the proposed policy. Annual billing, storage overages, agency licenses and partnerships are possible later; no such revenue is modeled. Test cancellation and refund experience. Do not charge for capabilities not delivered; prices and entitlements require owner and policy approval.

## 4. Distribution and customer acquisition
1. Start with the existing invite-only pilot; interview 10–25 consenting prospective households using dummy data where appropriate. Document recurring needs, setup friction, accessible design, intent to pay and willingness to invite others.
2. Expand to a controlled US web beta after release gates. Use transparent consent and onboarding, verified invitation flow, and feedback sessions. Target 100 active paying households as a validation milestone, not a promised result.
3. Test caregiver-support groups, educational content, organic search and opt-in referrals. No unsolicited mass contact or patient information for marketing. Track cost per acquired paying household, activation and retention by channel.
4. Once retention and support are sustainable, target 500 then 1,000 paying households, and consider iOS/Android release and a broader campaign. Evaluate partnerships with independent caregiver resource organizations; no partner assumed signed.
5. Avoid scaling acquisition spend until cohorts show positive contribution and sufficient runway.

## 5. Product execution and operations
| Phase | Deliverables and conditions |
| --- | --- |
| Existing pilot | Cloudflare Worker/D1, Supabase authentication, Resend email, household roles and care coordination. Owner reported sign-in/household/invitation success. |
| Hardened web MVP | Live two-household negative tests, role/revocation and invitation acceptance, identity reliability, accessibility, backups and actual restore drills, monitoring, privacy/terms, incident runbook. |
| Commercial web beta | Pricing research, payment processing/verified webhooks, household entitlements, cancellation/refund, support, pilot consent, legal review and owner go/no-go. |
| Mobile | Cross-platform shared API; secure sessions/local storage; calendar and notification permissions, accessible design, app-store review and compliant subscription flows. |
| Documents | Private file references, Box authorization and import or R2 storage, validation/scanning, per-document authorization, explicit retention/deletion and backup controls. |
| AI | OpenAI preferred initially; permission-scoped, read-only answers/summaries first; no automatic clinical advice, unrestricted access or autonomous actions. Later user-approved drafts and actions, consent, audit, evaluation and per-household cost limits. |

See [implementation roadmap](../../ROADMAP.md), [release acceptance](../ACCEPTANCE.md), [Box feature](../future/BOX_DOCUMENTS.md) and [AI feature](../future/AI_ASSISTANT.md). Timeline is gated, not date-promised. Finance assumes revenue beginning April 2027 for modeling only; defer sales if requirements are unmet. If AI isn't ready, defer that tier and rerun the model.

Founder/product lead oversees delivery and prioritization; engineering, support, accounting, legal and privacy/security reviews are workstreams, not evidence of staffed positions. Use a limited support workload and documented escalation; reassess staffing and insurance with growth. Cloudflare, Supabase and Resend are current technical dependencies. Document provider outages, restore procedures and exit plans. Use GitHub for versioned decisions and ClickUp for ownership, status and evidence.

## 6. Privacy, security and commercial risk
The product handles potentially sensitive care information. Apply data minimization, verified access, least privilege, encryption as appropriate, secure sessions, secret management, event logging without sensitive payloads, abuse/rate limits, private document controls, incident response and tested deletion/export and restore. Never put real family records in GitHub or ClickUp. Review applicable US privacy and health-data rules, consumer subscription rules, accessibility, app-store requirements and contractual obligations with qualified counsel; obtain insurance quotes. Do not market the service as HIPAA compliant or medically certified without documented assessment and evidence. No emergency response, clinical diagnosis, banking access or money movement. Review vendor data use, retention and available contractual controls before sending sensitive data to an AI provider; require informed user opt-in and review of generated content.

| Risk | Mitigation |
| --- | --- |
| Low willingness to pay or high churn | Pilot interviews, cohort metrics, test pricing, stop paid promotion if retention deteriorates. |
| Sensitive data exposure / access errors | Independent security review, negative tenant tests, restore drills and incident response before public use. |
| App-store approval or policy changes | Recheck current rules by market, budget fees and delay launch when necessary. |
| AI/storage cost or incorrect outputs | Usage caps, permission-scoped retrieval, evaluation, clear limitations and human approval. |
| Underfunding / founder capacity | Monthly runway checks, staged spend, founder time accounting and contingency; pause expansion when targets fail. |
| Provider outages or lock-in | Exportability, monitoring, recovery tests, documented alternatives. |

## 7. Financial strategy and decision gates
Use a subscription model in USD with no assumed debt, investment or payments revenue. Model includes startup cost, refunds, fees, acquisition, support, hosting, free usage and maintenance. Track actuals monthly. No personal money or budget is authorized. The conservative case remains loss-making through 2029; the optimistic case is contingent on substantially stronger acquisition and retention. The base case is cash-positive cumulatively only in August 2029, excluding founder compensation and taxes.

Initial validation targets (proposals, not measured): activation (household setup plus invite and useful record within 7 days) at least 60%; paid monthly churn at most 4%; blended CAC at most $35; contribution margin after fees and variable costs at least 65%; incident response and backup/restore acceptance passed. Measure invitation acceptance, free-to-paid conversion, paid churn, revenue per household, costs by provider, support load and available runway. Use 3+ months of cohort results and sufficient sample size before increasing spend. If CAC exceeds plan for two months, runway drops below six months, or security gates fail, pause expansion and review with owner.

## 8. Maintenance and governance
- [Editable assumptions](assumptions.json), [monthly CSV](monthly-projection.csv), [annual CSV](annual-projection.csv), [financial model](FINANCIAL_PROJECTIONS.md) and [generator](generate-projection.mjs) are the versioned planning record. CSVs open in Excel.
- Monthly after actuals become available: reconcile subscriptions, refunds, fees, acquisition, invoices and support; compare actuals vs forecast, revise assumptions, regenerate CSVs, update narrative and changelog, and synchronize ClickUp. Quarterly revisit market, pricing, scope, runway, risks and go/no-go. This is a proposed review cadence, not an unattended scheduled automation.
- Each update records date, author/reviewer, assumptions changed, results, reason and decision; owner approval for material prices, spending, launch and legal commitments. Keep forecasts distinct from actuals.

Research sources reviewed December 29, 2026: linked market and competitor pages above; pricing and platform references in [financial model](FINANCIAL_PROJECTIONS.md). Revalidate before commitments.
