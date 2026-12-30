# Family Care Hub development workflow

Keep GitHub source, documentation, changelog and the [ClickUp Family Care Hub project](https://app.clickup.com/9011834252/v/l/li/1700340000003999) aligned. This is the agreed process for development on the independent Cloudflare application.

Read [AGENTS.md](AGENTS.md) for repository-wide coding-agent instructions; this workflow expands on those requirements.

## 1. Plan

- Record requested features, bugs, acceptance criteria and dependencies in ClickUp. Check for an existing task to avoid duplication.
- Prioritize against [ROADMAP.md](ROADMAP.md) and distinguish a proposal from authorized implementation.
- For sensitive data, authentication, permissions, database migrations, external integrations or costs, agree on the scope and safety prerequisites before implementation.

## 2. Implement and document

- Work from the current `cloudflare-standalone` branch; do not deploy or merge `main` into the independent Worker. Use a separate feature/fix/docs branch and pull request by default. A merge or push to the production-tracked branch can trigger Cloudflare deployment; obtain explicit owner approval before merging or releasing.
- Update code and migration files together. Use least privilege and protect household isolation.
- Update the relevant [documentation guides](docs/README.md): user/admin guides for changed behavior; technical/deployment and operations guides for architecture or configuration; acceptance checklist for new risks or test cases.
- Add a dated entry to [CHANGELOG.md](CHANGELOG.md); update the [roadmap](ROADMAP.md) if scope or status changes.
- Keep secrets, real family records, private exports, provider tokens and unredacted logs out of GitHub and ClickUp.

## 3. Verify and release

Using test identities and fictional data, run the applicable automated checks:

```sh
npx tsc --noEmit
npm test
npm run build
```

Review the diff, document remaining limitations, and record the commit/PR and test evidence. Check migration order and backup/rollback implications before production changes. Obtain separate approval for production migrations or destructive actions. Follow the [operations runbook](docs/OPERATIONS.md). Never assume a pushed commit, successful local test or build means production is deployed. Verify the live version and the authorized end-to-end flow separately.

## 4. Synchronize ClickUp

- Update the corresponding task(s) with relevant commit/PR, docs links, test/release evidence and outstanding steps.
- Backlog: captured/queued; Scoping or Design: requirements/approach; In development: implementation; In review: review pending; Testing: acceptance not complete; Shipped: applicable acceptance criteria satisfied and intended release verified.
- Do not mark wide-scope tasks shipped when only one milestone is done. Preserve task history and note whether evidence is local, live, owner-reported or independently verified.

## Definition of done

- [ ] Scope and acceptance criteria recorded in ClickUp.
- [ ] Code, tests, and migrations (if needed) committed to the correct branch.
- [ ] Relevant documentation and changelog updated; roadmap current.
- [ ] Security/permission and failure cases tested; limitations explicitly documented.
- [ ] Intended deployment and migration verified if release is requested.
- [ ] Applicable live acceptance verified; unresolved work kept open in ClickUp.
- [ ] GitHub commit/PR and test evidence linked in ClickUp.

For documentation-only changes, application tests and migration steps may be not applicable. A docs commit may still trigger a Cloudflare build; do not claim a build ran unless observed.
