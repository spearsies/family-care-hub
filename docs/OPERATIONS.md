# Operations runbook

This is a maintainer guide for the independent Worker. Do not execute remote commands against the original Sites database. Use fictional data in test environments.

## Configuration and release

See [Cloudflare setup](cloudflare-standalone.md). Check that the Cloudflare build tracks `cloudflare-standalone`, not `main`. Verify the Worker name, D1 binding/database, Git commit, and account before changing anything.

| Runtime setting | Purpose | Where |
| --- | --- | --- |
| DB | D1 database binding | Wrangler configuration |
| SUPABASE_URL | Auth project endpoint | Worker config |
| SUPABASE_PUBLISHABLE_KEY | Public client identifier/key | Worker config; not a service-role key |
| FCH_OWNER_EMAIL | Designated owner email | Worker runtime variable |
| RESEND_API_KEY | Send-only invitation API key | Encrypted Worker Secret |
| FCH_INVITE_FROM | Verified invitation sender email | Worker runtime variable |
| FCH_INVITE_ORIGIN | Trusted HTTPS application origin for invitation links; separate preview/production values | Worker config |
| Custom SMTP | Auth-code delivery | Supabase Authentication SMTP settings, separate Resend key |

Use restricted sending-only keys; do not paste them into source, tickets, chat or logs. Keep secrets separate for production and staging; confirm `keep_vars`/runtime settings are retained after deploying. Rotate exposed credentials immediately and verify both mail paths afterwards.

### Applying updates

1. Open the [standalone branch](https://github.com/spearsies/family-care-hub/tree/cloudflare-standalone). Pull the latest branch with an authorized Git client or download a fresh ZIP while signed into GitHub. Extract into a new directory. Old ZIPs do not update automatically.
2. From that directory, confirm `wrangler.jsonc` and `drizzle/` belong to the intended version. Install and test:

```sh
npm ci
npx tsc --noEmit
npm test
npm run build
```

3. Review release changes, confirm backup/recovery options and migration compatibility. Authenticate to Cloudflare if necessary with `npx wrangler login`. Read pending migrations:

```sh
npx wrangler d1 migrations list DB --remote
```

4. Only after verifying the selected production account/database and expected pending files and arranging a safe maintenance window, apply the reviewed migrations:

```sh
npx wrangler d1 migrations apply DB --remote
```

5. Verify Cloudflare build/deployment succeeded at the intended commit. GitHub-connected Workers can build on branch updates; builds do not automatically apply D1 migrations. Do not deploy from an old ZIP. Test the sign-in page, owner access, email, pending membership list and authorized test records. Use the [acceptance checklist](ACCEPTANCE.md).
6. If a rollout fails, inspect the Worker build/runtime logs. Roll back code only to a schema-compatible release; do not assume code rollback reverses a migration.

### Sign-in and invitation troubleshooting

| Symptom | Check |
| --- | --- |
| Entra asks for work/school tenant account or 6-digit MFA | Personal Outlook email can use the app's own email sign-in. Microsoft OAuth is not configured on this deployment. Do not change Authenticator or truncate an unrelated code. |
| Email arrives with 8-digit code | Supabase Email OTP Length must match this app's six-digit form; change setting to 6, save, request a new code. |
| Supabase /otp 500, sender domain not verified | Resend requires the SMTP sender domain to be verified. Sender is the verified domain address, not the recipient's Outlook email. |
| Email sign-in says verification failed | Check newest code, same exact email, expiry and rate limits; check Supabase Auth logs without copying tokens. |
| Google callback 500 unable to exchange external code | Review Supabase Auth log details and Google OAuth web-client credentials/redirect registration; exact externally reported error is not yet diagnosed. Google provider callback is the Supabase /auth/v1/callback; Supabase allowed application redirect is the Worker /auth/complete. |
| D1 binding 10181 / all-zero database identifier | Wrong branch or old configuration. Check build branch and actual DB binding; never use placeholder IDs. |
| No pending migrations but schema is out of date | Confirm correct updated checkout and list SQL files. Do not manually reapply an already recorded migration. |
| Invitation email not configured | Set runtime RESEND_API_KEY Secret, verified FCH_INVITE_FROM and FCH_INVITE_ORIGIN; check deployment and migration 0003. |
| Email accepted but not received | Check Resend logs/spam; no proof of inbox delivery in the UI. Respect retry cooldown. |
| Access denied or missing household | Check invite exact email, role and owner setting. Do not create replacement households or bypass authorization. |

Logs can contain personal identifiers or authentication tokens. Redact values before sharing. Do not disable security controls just to make a trial pass.

## Backups and recovery (planned; restore not yet tested)

The household JSON export is convenient but does not include auth users, all audit records or database metadata. It is not a full backup.

- Confirm D1 Time Travel availability and retention for the actual account/plan. Record recovery objectives, owner, retention and escalation steps.
- Plan regular encrypted database backups in approved private storage; use the Cloudflare D1 CLI export or documented backups and verify file readability. Keep private exports out of source, cloud build artifacts, shared links and ticket attachments.
- Supabase auth identities/configuration are separate; plan recovery of the auth project and verified email-to-membership mapping as well as D1.
- Test restores into a separate authorized non-production database with fictional records. Validate household isolation, membership mapping and counts; never overwrite production for a drill.
- For an actual incident, suspend affected writes if needed, preserve evidence, assess recovery point and authorization, and obtain explicit operator approval before any destructive restore. Follow official docs; a Time Travel restore changes the target database and is not a dry run.
- Confirm deletion/retention policies and verify the privacy policy matches real retention before commercial use.

## Official references

- [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/)
- [D1 CLI](https://developers.cloudflare.com/d1/cli-commands/)
- [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
- [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [Supabase redirects](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Resend logs](https://resend.com/logs)

## Google callback recovery checks (before any approved release)

The owner screenshot shows the retry page after returning to Family Care Hub, with `error=server_error` in the browser fragment; the detailed code is truncated. URL fragments are not sent in the HTTP request, so the server cannot diagnose that category from the callback request alone. A local real-SDK/mock-provider test exercises `/auth/start` → PKCE cookie → `/auth/complete` → session cookie → verified identity successfully. This cannot validate production Google credentials, Supabase redirect settings, browser cookie delivery, or invitation state.

1. Use an authorized staging identity and the same browser/device for initiation and callback. Restart the flow rather than reusing a callback URL/code. Do not copy callback URLs, cookies, provider tokens or raw logs into tickets.
2. In Google OAuth web-client settings, the registered redirect is the Supabase project's `/auth/v1/callback`. In Supabase's application redirect allowlist, the permitted destination is the exact application origin plus `/auth/complete`. These are different redirects. Verify settings read-only first; changes require authorization.
3. If the browser returns to `/` instead of `/auth/complete`, review the application's allowed redirect URL. If it returns to `/auth/complete` but cannot exchange the code, verify the host-scoped PKCE cookie is present, the host has not changed, and the flow was not restarted in another tab.
4. If exchange succeeds but access is denied, confirm the provider-verified email matches the intended invitation and that an existing stable user ID is not being reassigned. Do not remove/recreate membership or bypass the check to make login pass.
5. Record only the failure stage, status and approved generic error category. Provider diagnostics must be inspected privately; no unredacted payloads. The Google root cause remains unconfirmed until an authorized live/staging reproduction.

References: [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [PKCE flow](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [redirect allowlist](https://supabase.com/docs/guides/auth/redirect-urls). Microsoft/Apple remain separate provider-configuration and acceptance work. No live settings changed by this recovery.
