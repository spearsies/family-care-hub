# Standalone Family Care Hub
This deployment is separate from ChatGPT Sites. The existing main branch and live database are untouched. Do not deploy main directly using independent Cloudflare credentials: it expects trusted identity headers from Sites.

## Cloudflare Workers
1. Connect GitHub repository `spearsies/family-care-hub` in **Workers & Pages** (Workers, not static Pages). Select the **cloudflare-standalone** production branch. The Worker name must be `family-care-hub` to match `wrangler.jsonc`.
2. Root directory: repository root. Build command: `npm run build`. Deploy command: `npx wrangler deploy`. Use Node.js 22 or newer. D1 binding `DB` is already configured to the designated independent database.
3. Add a Worker runtime variable named `FCH_OWNER_EMAIL` with the designated owner's email. The app refuses to authenticate or serve household API requests without this variable. Supabase Project URL and publishable key are in Wrangler config; no Supabase secret/service key is needed.
4. Apply the reviewed Drizzle schema migrations to the independent D1 database only. For an existing deployment, start with the pending migration list and verify backup/recovery options. In a local authorized checkout of this branch, run `npm ci` followed by `npx wrangler login` and `npx wrangler d1 migrations apply family-care-hub --remote --config wrangler.jsonc`. Verify the selected account and database ID before approving migration. Do not run on the old hosting database. The build itself does not run migrations automatically.
5. Obtain the Worker HTTPS URL from Cloudflare. In Supabase Authentication → URL Configuration, set the Site URL to that origin and add its exact `/auth/complete` URL to Redirect URLs. For Google OAuth troubleshooting, its Google Console redirect URI is the Supabase callback URL, while the application's callback is the allowed Worker redirect. Email-code sign-in is the verified live path.
6. Set up Supabase custom SMTP before inviting non-project-team email addresses. For reliable email-code sign-in, change **both** Confirm sign up and Magic link email templates to display `{{ .Token }}` rather than a clickable confirmation URL. Set Email OTP Length to 6 in the Email provider. The app verifies the six-digit code with Supabase and requires the same verified invited email. Existing magic-link callbacks remain supported if a project elects to retain them. For now Microsoft Entra/Apple OAuth are intentionally omitted.

## Wrong-branch deployment troubleshooting
If Cloudflare reports D1 error 10181 with database ID `00000000-0000-4000-8000-000000000000`, inspect the build's branch and commit. That placeholder is from the original Sites configuration on `main`, not this standalone branch. Set the production branch to `cloudflare-standalone` in Worker Settings → Builds, save, and trigger a fresh commit build. Retrying the old failed build uses its original branch and commit.

## Automatic invitation email
- Apply the new additive D1 migration `0003_clammy_starbolt.sql` from this branch using `npx wrangler d1 migrations apply family-care-hub --remote --config wrangler.jsonc`. Verify the database ID and pending migration before approving. Existing memberships and care entries are preserved. Until migration completes, the app continues to authorize and sign in existing members but cannot send invitations.
- In Resend create a separate **Sending access** API key restricted to the verified sender domain. In Cloudflare Worker Settings → Variables and Secrets add `RESEND_API_KEY` as a Secret, and `FCH_INVITE_FROM` as a text variable (e.g. `noreply@spears-it-services.org` if that exact domain is verified). Do not put API keys in GitHub, Wrangler vars or chat. Leave Supabase SMTP alone. Set `FCH_INVITE_ORIGIN` to the exact application HTTPS origin for that environment; no path, query, fragment or credentials. The PR preview config uses its restricted preview origin. Missing or invalid origins disable invitation sending.
- Open Family access: new invites send automatically; existing pending members have a Send invitation button. No bulk emails are sent automatically on deployment. Resend is limited to one attempt per address/household every five minutes and 50 attempts per household/actor per day. Failed email does not revoke membership. Dates of earlier joins are unknown; new joins are recorded.
- The UI reports provider acceptance or failure, not actual inbox delivery. Check Resend logs to confirm final delivery. A recipient must still verify their invited email with a separate code. Invitation messages have no household name, care/financial details, or login token.
- Before changing to a custom domain, update the fixed invitation sign-in URL in `lib/care/invite-mail.ts` and Supabase redirects.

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
- Existing server-side membership, role and record isolation checks remain in place. Invitations are explicit email allowlist entries. Invitation delivery is separate from identity verification. Only owner/admin roles with assignment permission can send or resend emails; existing verification and manual sharing remain available.
- Session cookies are HTTPS-only, HttpOnly, same-site and scoped to the host. Mutating API/auth form requests require the same Origin. Keep email confirmations enabled. Configure rate limits and audit/operational monitoring before broader distribution.
- Run `npm test` and `npm run build` locally. Before entering sensitive records, verify invited-user email sign-in, role restrictions, revoked access, owner role, logout and access from a browser without a ChatGPT account. Google/magic-link callbacks should be tested separately if enabled.

## Current verified milestones and maintenance

As of December 28, 2026, the owner reported successful live email-code login, household setup, family/caregiver membership, application of migration 0003 and a successful invitation. No data import was needed for the independent household. Google callback remains a reported defect; Microsoft/Apple are not configured. Before introducing sensitive records, follow the [acceptance checklist](ACCEPTANCE.md). For updates and recovery planning, follow the [operations runbook](OPERATIONS.md).
