# Family Care Hub

A private, invitation-only workspace for families coordinating care. This is the **independently hosted early family pilot**, not a commercially approved or medically certified service.

[Open the application](https://family-care-hub.stan-spears.workers.dev) · [Documentation](docs/README.md) · [Roadmap](ROADMAP.md) · [Release history](CHANGELOG.md) · [Development workflow](CONTRIBUTING.md) · [Agent instructions](AGENTS.md)

## What it does

- Organizes caregiver shifts, weekly payment status, appointments, recurring tasks and important contacts.
- Tracks engagement ideas, family decisions and research into future care options.
- Shows upcoming items and records needing attention.
- Offers a weekly caregiver calendar, recurrence and overlap checks, and calendar exports.
- Supports household-scoped records, owner/admin/caregiver/viewer roles, six-digit email sign-in and branded invitations.

The app is a coordination tool, not a medical record, bank, emergency response system or payment processor. Do not store passwords, account numbers, government IDs or detailed medical records. File upload, Box integration, live calendar synchronization and additional identity providers are future features.

## Start here

| Audience | Guide |
| --- | --- |
| Invited family members and caregivers | [User guide](docs/USER_GUIDE.md) |
| Household owners and admins | [Administration and invitations](docs/ADMIN_GUIDE.md) |
| Developers and maintainers | [Architecture and API](docs/ARCHITECTURE.md) |
| Deployment operators | [Cloudflare setup](docs/cloudflare-standalone.md) and [Operations runbook](docs/OPERATIONS.md) |
| Security and release reviewers | [Security and acceptance checklist](docs/ACCEPTANCE.md) |
| Business planning | [Business plan and financial model](docs/business/README.md) |
| Product planning | [Roadmap](ROADMAP.md) and [Box/documents feature](docs/future/BOX_DOCUMENTS.md) |

## Development

Production branch: `cloudflare-standalone`. **Do not deploy `main` to independent Cloudflare or merge this branch into the original Sites deployment without an explicit migration plan.** The trust boundaries and databases differ.

Requirements: Node.js 22.13 or newer, npm, and authorized GitHub/Cloudflare access for deployment.

```sh
npm ci
npx tsc --noEmit
npm test
npm run build
```

Tests use fictional records and mock email/provider calls; they do not establish production acceptance. Read the operations guide before running any remote migration or deployment. For local auth testing, use a dedicated test Supabase project and test database, not live credentials.

## Release status

As of December 28, 2026 the independent owner sign-in, household setup, D1 migrations through `0003_clammy_starbolt.sql`, and actual invitation sending were confirmed by the owner. Role enforcement and invite flow have local test coverage; live invited-member acceptance, cross-household tests, Google OAuth, further providers, backups/restore and production security review remain open.

The original Sites-oriented README is available in [repository history](https://github.com/spearsies/family-care-hub/blob/f345a96ab6fab8ded41b9ac92b57b77a9d35674f/README.md). Its older setup/first-visitor ownership notes are not instructions for this branch.

Do not commit credentials, production data, household exports, provider tokens or screenshots containing personal information.
