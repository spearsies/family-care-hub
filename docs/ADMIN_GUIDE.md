# Household administration

## Owner setup

Only the designated standalone owner (configured by the operator) may create households. On first sign-in, select **Set up your household**, enter an appropriate name, and choose **Create household**. The creating user becomes its owner. The backend allows up to three owned households per permitted owner and 50 members per household.

An existing invited person should join the owner's household, not create a separate one. Never enable open enrollment to bypass an access problem.

## Invitations

1. Open the household and **Family access**.
2. Enter the person's exact email address and choose the minimum role needed.
3. Select **Invite**. An email is sent if invitation mail is configured and its migration applied; authorization is independent of delivery.
4. Existing pending members have **Send invitation** or **Resend invitation**. No existing record needs to be removed/re-added.
5. Ask the recipient to sign in using their invited address and a separately requested email code.

Status meanings:

| Status | Meaning |
| --- | --- |
| Pending | Explicit email authorization exists; verified account has not joined |
| Email not sent | No recorded send attempt |
| Email attempt pending confirmation | A send attempt was recorded but outcome is not confirmed |
| Email accepted by sender | Resend accepted the request; this is not proof of delivery |
| Email not confirmed | Send did not return a confirmed acceptance; check provider logs before retrying |
| Joined | Verified identity has been bound to the household; date recorded for new joins after the migration |

Invite attempts are restricted to once per five minutes per address/household and 50 per household/actor per day. An unsuccessful send does not remove the pending authorization. For old memberships a joined date may not be known. Check [Resend logs](https://resend.com/logs) for delivery; share the sign-in URL manually if email sending is unavailable.

## Role matrix

| Capability | Owner | Admin | Caregiver | Viewer |
| --- | --- | --- | --- | --- |
| Read care records | Yes | Yes | Yes | Yes |
| Add/edit/delete care records | Yes | Yes | Yes | No |
| Invite, change or remove caregivers/viewers | Yes | Yes | No | No |
| Manage administrators | Yes | No | No | No |
| Export household data | Yes | Yes | No | No |
| Delete household | Yes | No | No | No |
| Leave household | No | Yes | Yes | Yes |

No one can invite, demote or remove an owner via Family access. Owners decide who is authorized and should select Viewer where edit access is not needed. The permission table in [roles.ts](../lib/care/roles.ts) is authoritative. Record-specific access restrictions are not implemented.

### Remove access

Open Family access and use the remove icon beside an eligible member. Revocation takes effect on the next protected request. It cannot recall files, exports or screenshots that someone saved earlier. Validate that the removed member can no longer retrieve the household.

### Export or delete a household

Owners and admins can select **Export household data** to download a JSON snapshot of the selected household, its members and entries. Treat the exported file as sensitive, store it encrypted and privately, and never attach it to GitHub/ClickUp. It is not a full database/auth backup or a historical audit export.

Only the owner can delete a household via the Family access danger zone. Type the exact household name to confirm. This permanently deletes its live entries, memberships and audit records; provider backup retention may still apply. Verify backups and consequences before deleting. Do not delete a household just to test access.

## Before inviting more family members

Test a trusted invited account in a separate browser session, confirm Pending changes to Joined, verify minimum role access, remove a fictional test invitation and verify revocation. Follow the [acceptance checklist](ACCEPTANCE.md) for a more complete test.

### Google Calendar (feature branch preview)

The owner-only panel on Caregiver Schedule explains the intended private secondary calendar and generic “Care coverage” labels. Live connection is not available; this increment exercises fictional consent only. No appointments, names, notes, contacts or payment data are exported. Local disconnect in the mock does not revoke an external grant. AiMOR setup still requires a future authorized test.

Calendar staging panel now supports enable/pause, redacted scheduler status, disconnect and grant revocation. Busy passes must finish before pause/revoke; conflicts require review, not blind resume. If Google revocation fails, remove the test grant in Google Account connections before confirming. Existing events remain unless manually removed. This is not available on the live production site yet.
