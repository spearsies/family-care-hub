# Standalone Family Care Hub authentication

## What this branch adds

The branded sign-in screen offers Google (including Gmail), Microsoft (personal Outlook/Hotmail and supported organizational accounts), Apple, and an email code. It uses a dedicated **Supabase Auth** project for identity only; no care schedules, payment records, notes, contacts, or role data are sent to this service. Social credentials are entered on the respective providers' official pages, never into Family Care Hub.

Existing Sites authentication is preserved in native hosting mode. This branch does **not** switch the live pilot, change the Site's sharing settings, or copy care data to a new service. Standalone mode explicitly strips any incoming Sites identity headers and is fail-closed when configuration is absent. A generic build without a registered native Site ID does not accept the Sites sign-in headers.

A verified email must match an existing household member or invitation. A stable managed subject is pinned to the care identity after verification; conflicting existing mappings, removed members, unconfirmed email and unknown users are denied. An already joined owner retains their existing care user ID and role. No first-visitor claim in standalone mode. For a fresh standalone database an authorized deployment administrator must provision an initial owner/household securely before enabling access; do not use a public signup endpoint or copy real care data during setup.

## Provider setup (owner authorization required)

1. Create a dedicated [Supabase project](https://supabase.com/dashboard) under the product owner's account. Do not use a shared existing project containing unrelated users. Choose the appropriate region and review the service's privacy/security/contract terms.
2. In Authentication, configure the exact app origin as Site URL and allow ONLY the exact HTTPS callback URL `https://<family-care-host>/api/auth/callback`. Do not add broad wildcard callbacks or local URLs to the production project.
3. Enable providers separately, following official guidance:
   - [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google): create a Google OAuth web client, register the Supabase callback shown in the dashboard, configure the consent screen, and store the client secret inside the provider dashboard.
   - [Microsoft](https://supabase.com/docs/guides/auth/social-sign-in/auth-azure): create a Microsoft Entra application registration supporting personal Microsoft accounts (and organizational accounts if intended); configure the exact callback, enable the recommended verified-domain `xms_edov` claim, disallow unverified email domains, and use the email scope. Test a personal Outlook account. Do not enable the provider with insecure tenant or email-domain settings.
   - [Apple](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple): configure an Apple Developer account, Services ID, verified domain and callback. Manage the Apple OAuth secret rotation (at least every six months for web auth). Apple Hide My Email may give a relay address rather than the invited email; the owner can invite the relay address explicitly or the visitor can use the invited email code instead.
   - [Email codes](https://supabase.com/docs/guides/auth/auth-email-passwordless): configure both new signup confirmation and existing-user magic-link templates to display the one-time code, enable email confirmations, and configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for external visitors. Use a short code expiry and configure provider abuse/rate limits. The default sender is not appropriate for real external users.
4. Review identity-linking rules, rate limits, security logs, email delivery, MFA options and privacy before use. Provider-side authentication accounts can be created by a successful social sign-in, but that does not create a household membership. The app enforces invite-only authorization.

## Secure environment configuration

Store these in the target deployment environment, not in Git, source, a public page, or chat:

| Setting | Value |
|---|---|
| `FAMILY_CARE_AUTH_MODE` | `standalone` only on a verified standalone deployment; native pilot uses `sites` or its existing native default |
| `FAMILY_CARE_AUTH_URL` | HTTPS project origin, e.g. `https://<project-ref>.supabase.co` |
| `FAMILY_CARE_AUTH_PUBLIC_KEY` | Dedicated project's `sb_publishable_...` key (NEVER service-role or secret key) |
| `FAMILY_CARE_AUTH_ORIGIN` | Exact HTTPS origin of the standalone app |
| `FAMILY_CARE_AUTH_PROVIDERS` | Comma-separated subset of `google,azure,apple,email`, only after each has been verified and enabled |

No provider secrets are needed in Family Care Hub code; configure social client secrets within Supabase Auth. The worker uses managed-provider access tokens over HTTPS, HTTP-only secure first-party cookies, PKCE for social login, fresh server-side provider identity validation on household requests, strict same-origin writes in standalone mode, no refresh token storage, limited session duration, and D1 counters in addition to the provider limits. No sign-in tokens or codes are logged. A user signs out by clearing the cookies; the managed access token itself may remain valid until expiry. Production hardening must address session revocation and independent security review.

Mobile dashboard and household requests may also supply the provider access token in the Authorization header. The worker verifies it with the provider and enforces the same invitation and household membership checks as the browser session. An invalid Authorization header is rejected rather than falling back to a cookie.

## Safe rollout checklist

- Keep the existing hosted pilot working. The current managed Sites auth integration is not the standalone hosting target. Use a separately configured HTTPS Worker deployment with its own D1 binding and no native Site ID; confirm deployment support before connecting provider accounts.
- Apply migrations in order to a separate **fictional-data** staging DB: existing `0000`–`0002`, then `0003_standalone_identities` and `0004_standalone_auth_limits`. Do not modify the applied history.
- Run `npm test` and `npx tsc --noEmit --incremental false`; tests use mock provider responses and SQLite, not production secrets or real accounts. Run a real roundtrip with a test Gmail, Outlook and Apple account and separate invited/non-invited test addresses. Verify logout, expiry, removal, callback origin, code resend, role and household isolation. Confirm provider and app rate limits and real email delivery.
- Back up the current database and test restoration. Use explicit D1 export/import on the intended target only when authorized; do not open existing records publicly. Verify owner access and record counts before moving any real data. Keep the existing native pilot available until owner confirms migration and acceptance.
- Only then enable configured providers and move the standalone product to its intended audience. Commercial release separately requires completed legal, privacy, security, billing and restore checks. No account provisioning or production authentication was performed by this branch.
