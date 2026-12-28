# Standalone Family Care Hub
This deployment is separate from ChatGPT Sites. The existing main branch and live database are untouched. Do not deploy main directly using independent Cloudflare credentials: it expects trusted identity headers from Sites.

## Cloudflare Workers
1. Connect GitHub repository `spearsies/family-care-hub` in **Workers & Pages** (Workers, not static Pages). Select the **cloudflare-standalone** production branch. The Worker name must be `family-care-hub` to match `wrangler.jsonc`.
2. Root directory: repository root. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Use Node.js 22 or newer. D1 binding `DB` is already configured to the designated independent database.
3. Add a Worker runtime variable named `FCH_OWNER_EMAIL` with the designated owner's email. The app refuses to authenticate or serve household API requests without this variable. Supabase Project URL and publishable key are in Wrangler config; no Supabase secret/service key is needed.
4. Apply the original Drizzle schema migrations to the new D1 database only. In a local authorized checkout of this branch, run `npm ci` followed by `npx wrangler login` and `npx wrangler d1 migrations apply family-care-hub --remote --config wrangler.jsonc`. Verify the selected account and database ID before approving migration. Do not run on the old hosting database. The build itself does not run migrations automatically.
5. Obtain the Worker HTTPS URL from Cloudflare. In Supabase Authentication → URL Configuration, set the Site URL to that origin and add its exact `/auth/complete` URL to Redirect URLs. Keep Google provider enabled; its Google Console redirect URI stays the Supabase callback URL.
6. Set up Supabase custom SMTP before inviting non-project-team email addresses. For reliable email-code sign-in, change **both** Confirm sign up and Magic link email templates to display `{{ .Token }}` rather than a clickable confirmation URL. The app verifies the six-digit code with Supabase and requires the same verified invited email. Existing magic-link callbacks remain supported if a project elects to retain them. For now Microsoft Entra/Apple OAuth are intentionally omitted.

## Wrong-branch deployment troubleshooting
If Cloudflare reports D1 error 10181 with database ID `00000000-0000-4000-8000-000000000000`, inspect the build's branch and commit. That placeholder is from the original Sites configuration on `main`, not this standalone branch. Set the production branch to `cloudflare-standalone` in Worker Settings → Builds, save, and trigger a fresh commit build. Retrying the old failed build uses its original branch and commit.

## Existing records
On the old site, sign in as owner, open Family access and export each household using **Export household data**. Keep the JSON and any generated SQL private and local. Do not commit them or add them to a deployment bundle. Do not delete or change the old site. After applying the schema, import before anyone creates a new household:

```sh
node scripts/prepare-household-import.mjs /private/path/export.json owner@example.com > /private/path/import.sql
npx wrangler d1 execute family-care-hub --remote --config wrangler.jsonc --file /private/path/import.sql
```

Substitute the actual owner email and path. The script refuses owner mismatch, duplicates, malformed roles and unknown sections. It retains household IDs, roles, entry IDs/content, versions and timestamps and resets legacy identity IDs to NULL; explicit invitations bind to a Supabase ID on first verified sign-in. It cannot recover historical audit rows, which are not in the existing household export. Verify counts in the new database and test read/write role access before changing bookmarks or stopping updates to the old application. If you have entered new data during migration, export again and plan reconciliation rather than re-running the insert script over populated records.

## Security checks
- Worker strips every incoming ChatGPT identity header before forwarding; only the result of Supabase server-side `getUser()` for a verified email is used.
- Only designated owner may create households; nobody automatically claims a pilot by being the first visitor.
- Existing server-side membership, role and record isolation checks remain in place. Invitations are explicit email allowlist entries. Owners share the sign-in page with invitees; no invitation email is sent automatically by the household UI.
- Session cookies are HTTPS-only, HttpOnly, same-site and scoped to the host. Mutating API/auth form requests require the same Origin. Keep email confirmations enabled. Configure rate limits and audit/operational monitoring before broader distribution.
- Run `npm test` and `npm run build` locally. Before entering sensitive records, verify actual Google/magic-link callbacks, revoked access, owner role, logout and access from a browser without a ChatGPT account.
