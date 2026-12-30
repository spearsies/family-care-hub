# Documentation

Current documentation for the **cloudflare-standalone** branch, maintained with the application. See the [project README](../README.md) for release status.

## For families

- [User guide](USER_GUIDE.md) — signing in, finding records and coordinating care.
- [Administrator guide](ADMIN_GUIDE.md) — households, invitations, roles, export and deletion.

## For maintainers

- [Cloudflare deployment guide](cloudflare-standalone.md) — initial setup and runtime configuration.
- [Architecture and API](ARCHITECTURE.md) — system components, data model, auth and routes.
- [Operations runbook](OPERATIONS.md) — updates, troubleshooting, recovery planning and secrets.
- [Release acceptance and security checklist](ACCEPTANCE.md) — evidence, risks and launch gates.
- [Historical security review](SECURITY_REVIEW.md) — earlier review of main/Sites; read with the standalone checklist.
- [Roadmap](../ROADMAP.md) and [changelog](../CHANGELOG.md).
- [Future Box and document integration](future/BOX_DOCUMENTS.md).
- [Future Family Care Assistant (AI agent)](future/AI_ASSISTANT.md).

## Business planning

- [Business plan, three-year financial model and editable assumptions](business/README.md) — proposed commercial strategy and planning scenarios; not approved pricing or launch.

## Documentation maintenance

Read the [repository agent instructions](../AGENTS.md) and follow the agreed [development workflow](../CONTRIBUTING.md) for all future feature and documentation changes.

Update the applicable guide and changelog in the same change as behavior, migrations, permissions or provider configuration. Mark features as planned, implemented locally, or verified live; do not treat a successful build as live acceptance. Do not include real family records, credentials, tokens, live authentication logs, or unredacted screenshots.

- [Authentication recovery verification](AUTH_RECOVERY.md): local changes, test evidence and remaining live gates.
