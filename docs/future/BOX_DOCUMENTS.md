# Planned feature: Documents and Box integration

**Status: Backlog — not implemented.** [ClickUp feature](https://app.clickup.com/t/1gaed0v9rgn).

## User goal

Allow a household to organize relevant document references and, when appropriate, add files from Box or a local device. Make it clear which people can read, edit, import or delete each document.

## Proposed phases

1. Document titles, categories, notes and private Box references, optionally linked to care records. Retain Box's own access restrictions and do not create public links.
2. Authorized Box account connection using OAuth 2.0 and least-privilege scopes; file selection with Box UI Elements or a suitable picker. Handle consent, disconnect, token expiry and revocation.
3. Optional explicit file import/copy from Box or local device into private Cloudflare R2, with household-scoped metadata in D1. Clearly distinguish a reference from an independent copy; do not automatically sync/elevate permissions.
4. Search and filter, supported preview/download, authorized deletion, activity history and documented quotas.

## Security prerequisites

- Complete live tenant/role acceptance and security/backup review.
- Define document-specific visibility and least-privilege controls; current household roles alone are not enough for restricted documents.
- Enforce server authorization on each list, import, read, download, edit and delete. No public storage or long-lived sharing links.
- Store tokens securely on server side, isolate tenant credentials, and revoke/disconnect correctly.
- Check file size, content and allowed type; scan/quarantine files before preview and use safe download/preview handling.
- Verify Box account/plan and administrator access policy, storage quotas, costs and data ownership.
- Define retention/deletion, recovery, audit logs (no contents) and revocation semantics for linked vs imported files.
- Complete privacy/legal/security review before storing sensitive medical, legal or financial documents. Test using fictional files.

## Technical references

- [Box platform apps and UI elements](https://developer.box.com/guides/applications/platform-apps/index)
- [Box download API](https://developer.box.com/guides/downloads)
- [Cloudflare R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

This design is intentionally a proposal. No credentials, scopes, data stores or live integrations have been created.
